import Foundation
import Network
import Darwin

/// 零云端服务器 · iOS 原生 Bonjour 局域网发现 + 临时 TCP/HTTP 双向加密同步服务
/// 与 Android 端 LanSyncServer.java 100% 字节级协议互通：
/// - Bonjour / NSD 服务类型：_neonledger._tcp
/// - 服务命名规则：NL_<mode>_<shortGroup>_<safeName>
/// - HTTP 端点：/invite/join（6 位配对码）与 /sync/exchange（groupId + groupSecret 双向鉴权）
/// 仅在用户点击「局域网同步」或「发起邀请」时临时开启，关闭弹窗即停止，0 后台耗电。
public final class LanSyncServer: NSObject {
    public static let serviceType = "_neonledger._tcp"

    private let queue = DispatchQueue(label: "com.neonledger.offline.lansync", qos: .userInitiated)
    private let lock = NSLock()

    private var listener: NWListener?
    private var registeredServiceName: String = ""

    private var activeMode: String = "sync"
    private var activeGroupId: String = ""
    private var activeGroupSecret: String = ""
    private var activeInvitePin: String = ""
    private var activeInvitePayloadJson: String = "{}"
    private var activeSyncPayloadJson: String = "{}"

    private var incomingBatches: [[String: String]] = []

    // Bonjour 发现会话状态
    private var browser: NetServiceBrowser?
    private var resolvingServices: [NetService] = []
    private var discoveredPeers: [String: [String: Any]] = [:]
    private var discoverCompletion: (([[String: Any]]) -> Void)?

    public func start(
        mode: String,
        deviceName: String,
        groupId: String,
        groupSecret: String,
        invitePin: String,
        invitePayloadJson: String,
        syncPayloadJson: String,
        completion: @escaping (Result<(port: Int, localIp: String), Error>) -> Void
    ) {
        stop()

        lock.lock()
        activeMode = mode.isEmpty ? "sync" : mode
        activeGroupId = groupId
        activeGroupSecret = groupSecret
        activeInvitePin = invitePin
        activeInvitePayloadJson = invitePayloadJson.isEmpty ? "{}" : invitePayloadJson
        activeSyncPayloadJson = syncPayloadJson.isEmpty ? "{}" : syncPayloadJson
        lock.unlock()

        do {
            let params = NWParameters.tcp
            params.allowLocalEndpointReuse = true
            let newListener = try NWListener(using: params)

            let svcName = buildServiceName(deviceName: deviceName, mode: activeMode, groupId: groupId)
            registeredServiceName = svcName
            newListener.service = NWListener.Service(name: svcName, type: Self.serviceType)

            var didResolveStart = false
            let finishStart: (Result<(port: Int, localIp: String), Error>) -> Void = { result in
                if didResolveStart { return }
                didResolveStart = true
                DispatchQueue.main.async {
                    completion(result)
                }
            }

            newListener.stateUpdateHandler = { [weak self] state in
                guard let self = self else { return }
                switch state {
                case .ready:
                    let port = Int(newListener.port?.rawValue ?? 0)
                    let ip = Self.getLocalWifiIp()
                    finishStart(.success((port: port, localIp: ip)))
                case .failed(let err):
                    self.stop()
                    finishStart(.failure(err))
                default:
                    break
                }
            }

            newListener.newConnectionHandler = { [weak self] connection in
                self?.handleConnection(connection)
            }

            self.listener = newListener
            newListener.start(queue: queue)

            // 超时兜底（防止无本地网络权限时永久挂起）
            queue.asyncAfter(deadline: .now() + 6.0) {
                finishStart(.failure(NSError(
                    domain: "LanSyncServer",
                    code: 408,
                    userInfo: [NSLocalizedDescriptionKey: "启动局域网服务超时，请在系统设置中开启「本地网络」权限"]
                )))
            }
        } catch {
            DispatchQueue.main.async {
                completion(.failure(error))
            }
        }
    }

    public func stop() {
        listener?.stateUpdateHandler = nil
        listener?.newConnectionHandler = nil
        listener?.cancel()
        listener = nil
        registeredServiceName = ""
    }

    public func consumeIncomingBatches() -> [[String: String]] {
        lock.lock()
        let out = incomingBatches
        incomingBatches.removeAll()
        lock.unlock()
        return out
    }

    private func enqueueIncomingBatch(groupId: String, payloadJson: String) {
        lock.lock()
        incomingBatches.append([
            "groupId": groupId,
            "payloadJson": payloadJson
        ])
        if incomingBatches.count > 20 {
            incomingBatches.removeFirst(incomingBatches.count - 20)
        }
        lock.unlock()
    }

    public func discoverPeers(timeoutMs: Int, completion: @escaping ([[String: Any]]) -> Void) {
        let clampedMs = max(1500, min(8000, timeoutMs))
        DispatchQueue.main.async { [weak self] in
            guard let self = self else {
                completion([])
                return
            }
            self.stopBrowserLocked()
            self.discoveredPeers.removeAll()
            self.resolvingServices.removeAll()
            self.discoverCompletion = completion

            let newBrowser = NetServiceBrowser()
            newBrowser.delegate = self
            self.browser = newBrowser
            newBrowser.searchForServices(ofType: Self.serviceType + ".", inDomain: "local.")

            DispatchQueue.main.asyncAfter(deadline: .now() + .milliseconds(clampedMs)) { [weak self] in
                guard let self = self else { return }
                let peers = Array(self.discoveredPeers.values)
                let cb = self.discoverCompletion
                self.discoverCompletion = nil
                self.stopBrowserLocked()
                cb?(peers)
            }
        }
    }

    private func stopBrowserLocked() {
        browser?.stop()
        browser?.delegate = nil
        browser = nil
        for svc in resolvingServices {
            svc.stop()
            svc.delegate = nil
        }
        resolvingServices.removeAll()
    }

    // MARK: - 轻量 HTTP 请求解析与响应

    private func handleConnection(_ connection: NWConnection) {
        connection.start(queue: queue)
        receiveHttpRequest(on: connection, buffer: Data())
    }

    private func receiveHttpRequest(on connection: NWConnection, buffer: Data) {
        connection.receive(minimumIncompleteLength: 1, maximumLength: 65536) { [weak self] data, _, isComplete, error in
            guard let self = self else {
                connection.cancel()
                return
            }
            var acc = buffer
            if let chunk = data, !chunk.isEmpty {
                acc.append(chunk)
            }
            if acc.count > 5_200_000 {
                self.sendHttpResponse(on: connection, status: "413 Payload Too Large", body: "{\"error\":\"payload too large\"}")
                return
            }

            if let headerRange = acc.range(of: Data("\r\n\r\n".utf8)) {
                let headerData = acc.subdata(in: 0..<headerRange.lowerBound)
                let bodyStart = headerRange.upperBound
                let headerStr = String(data: headerData, encoding: .utf8) ?? ""
                let contentLength = self.parseContentLength(from: headerStr)
                let currentBodyCount = acc.count - bodyStart

                if currentBodyCount >= contentLength || isComplete || error != nil {
                    let bodySliceEnd = min(acc.count, bodyStart + max(0, contentLength))
                    let bodyData = acc.subdata(in: bodyStart..<bodySliceEnd)
                    let bodyStr = String(data: bodyData, encoding: .utf8) ?? ""
                    let path = self.parseRequestPath(from: headerStr)
                    self.routeHttpRequest(on: connection, path: path, body: bodyStr)
                    return
                }
            }

            if isComplete || error != nil {
                connection.cancel()
                return
            }

            self.receiveHttpRequest(on: connection, buffer: acc)
        }
    }

    private func parseRequestPath(from header: String) -> String {
        let firstLine = header.components(separatedBy: "\r\n").first ?? ""
        let parts = firstLine.split(separator: " ")
        return parts.count >= 2 ? String(parts[1]) : "/"
    }

    private func parseContentLength(from header: String) -> Int {
        for line in header.components(separatedBy: "\r\n") {
            let lower = line.lowercased()
            if lower.hasPrefix("content-length:") {
                let raw = line.dropFirst("content-length:".count).trimmingCharacters(in: .whitespaces)
                return Int(raw) ?? 0
            }
        }
        return 0
    }

    private func routeHttpRequest(on connection: NWConnection, path: String, body: String) {
        lock.lock()
        let mode = activeMode
        let groupId = activeGroupId
        let groupSecret = activeGroupSecret
        let invitePin = activeInvitePin
        let invitePayload = activeInvitePayloadJson
        let syncPayload = activeSyncPayloadJson
        lock.unlock()

        var status = "200 OK"
        var respBody = "{\"ok\":true}"

        let reqObj = (try? JSONSerialization.jsonObject(with: Data(body.utf8))) as? [String: Any] ?? [:]

        if path == "/invite/join" && mode == "invite" {
            let pin = (reqObj["pin"] as? String) ?? ""
            if !invitePin.isEmpty && invitePin == pin {
                respBody = invitePayload
            } else {
                status = "403 Forbidden"
                respBody = "{\"error\":\"配对口令错误或已过期\"}"
            }
        } else if path == "/sync/exchange" {
            let gid = (reqObj["groupId"] as? String) ?? ""
            let sec = (reqObj["groupSecret"] as? String) ?? ""
            if !groupId.isEmpty && groupId == gid && groupSecret == sec {
                enqueueIncomingBatch(groupId: gid, payloadJson: body)
                respBody = syncPayload
            } else {
                status = "403 Forbidden"
                respBody = "{\"error\":\"分组密钥校验未通过\"}"
            }
        } else {
            status = "404 Not Found"
            respBody = "{\"error\":\"unknown endpoint\"}"
        }

        sendHttpResponse(on: connection, status: status, body: respBody)
    }

    private func sendHttpResponse(on connection: NWConnection, status: String, body: String) {
        let bodyData = Data(body.utf8)
        let header = "HTTP/1.1 \(status)\r\n"
            + "Content-Type: application/json; charset=utf-8\r\n"
            + "Content-Length: \(bodyData.count)\r\n"
            + "Connection: close\r\n\r\n"
        var payload = Data(header.utf8)
        payload.append(bodyData)

        connection.send(content: payload, completion: .contentProcessed { _ in
            connection.cancel()
        })
    }

    private func buildServiceName(deviceName: String, mode: String, groupId: String) -> String {
        let raw = deviceName.trimmingCharacters(in: .whitespacesAndNewlines)
        let base = raw.isEmpty ? "iPhone" : raw
        let filtered = base.replacingOccurrences(
            of: #"[^\p{Han}a-zA-Z0-9_-]"#,
            with: "",
            options: .regularExpression
        )
        let safeName = String((filtered.isEmpty ? "iPhone" : filtered).prefix(14))
        let shortGroup = String(groupId.prefix(12))
        return "NL_\(mode)_\(shortGroup)_\(safeName)"
    }

    // MARK: - 本机局域网 Wi-Fi IPv4 获取

    public static func getLocalWifiIp() -> String {
        var ifaddr: UnsafeMutablePointer<ifaddrs>?
        guard getifaddrs(&ifaddr) == 0, let firstAddr = ifaddr else {
            return "127.0.0.1"
        }
        defer { freeifaddrs(ifaddr) }

        var fallbackIp: String?
        var ptr: UnsafeMutablePointer<ifaddrs>? = firstAddr
        while let current = ptr {
            let interface = current.pointee
            let flags = Int32(interface.ifa_flags)
            let isUp = (flags & (IFF_UP | IFF_RUNNING)) == (IFF_UP | IFF_RUNNING)
            let isLoopback = (flags & IFF_LOOPBACK) == IFF_LOOPBACK

            if isUp && !isLoopback, let sa = interface.ifa_addr, sa.pointee.sa_family == UInt8(AF_INET) {
                let ifName = String(cString: interface.ifa_name)
                var hostname = [CChar](repeating: 0, count: Int(NI_MAXHOST))
                if getnameinfo(
                    sa,
                    socklen_t(sa.pointee.sa_len),
                    &hostname,
                    socklen_t(hostname.count),
                    nil,
                    0,
                    NI_NUMERICHOST
                ) == 0 {
                    let ip = String(cString: hostname)
                    if ip.hasPrefix("192.168.") || ip.hasPrefix("10.") || ip.hasPrefix("172.") {
                        if ifName == "en0" {
                            return ip
                        }
                        if fallbackIp == nil {
                            fallbackIp = ip
                        }
                    }
                }
            }
            ptr = interface.ifa_next
        }
        return fallbackIp ?? "127.0.0.1"
    }

    private static func extractIPv4(from addresses: [Data]?) -> String? {
        guard let addresses = addresses else { return nil }
        for addrData in addresses {
            var ipFound: String?
            addrData.withUnsafeBytes { rawBuf in
                guard let baseAddr = rawBuf.baseAddress else { return }
                let sockaddrPtr = baseAddr.assumingMemoryBound(to: sockaddr.self)
                if sockaddrPtr.pointee.sa_family == UInt8(AF_INET) {
                    var hostBuf = [CChar](repeating: 0, count: Int(NI_MAXHOST))
                    if getnameinfo(
                        sockaddrPtr,
                        socklen_t(addrData.count),
                        &hostBuf,
                        socklen_t(hostBuf.count),
                        nil,
                        0,
                        NI_NUMERICHOST
                    ) == 0 {
                        ipFound = String(cString: hostBuf)
                    }
                }
            }
            if let ip = ipFound, !ip.isEmpty, ip != "127.0.0.1" {
                return ip
            }
        }
        return nil
    }
}

// MARK: - NetServiceBrowserDelegate & NetServiceDelegate

extension LanSyncServer: NetServiceBrowserDelegate, NetServiceDelegate {
    public func netServiceBrowser(_ browser: NetServiceBrowser, didFind service: NetService, moreComing: Bool) {
        let name = service.name
        guard name.hasPrefix("NL_"), name != registeredServiceName else { return }
        service.delegate = self
        resolvingServices.append(service)
        service.resolve(withTimeout: 3.0)
    }

    public func netServiceDidResolveAddress(_ sender: NetService) {
        guard let ip = Self.extractIPv4(from: sender.addresses) else { return }
        let myIp = Self.getLocalWifiIp()
        if ip == myIp { return }

        let sName = sender.name
        let parts = sName.split(separator: "_", maxSplits: 3, omittingEmptySubsequences: false).map(String.init)
        let mode = parts.count >= 2 ? parts[1] : "sync"
        let groupPrefix = parts.count >= 3 ? parts[2] : ""
        let devName = parts.count >= 4 ? parts[3] : sName

        let key = "\(ip):\(sender.port)"
        discoveredPeers[key] = [
            "serviceName": sName,
            "deviceName": devName,
            "host": ip,
            "port": sender.port,
            "mode": mode,
            "groupId": groupPrefix
        ]
    }
}
