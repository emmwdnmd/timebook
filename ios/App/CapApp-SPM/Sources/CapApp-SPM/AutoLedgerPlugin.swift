import Foundation
import UIKit
import Capacitor
import LocalAuthentication
import Photos
import UserNotifications

/// 时光记本 iOS 原生桥接插件（纯 Swift，完整对齐 Android AutoLedgerPlugin 接口 + iOS 原生增强）：
/// 1) Face ID / Touch ID / 设备密码生物识别解锁（LocalAuthentication）
/// 2) 原生 URLSession HTTPS POST/GET（绕过 WKWebView CORS，打通智谱/DeepSeek/汇率/更新）
/// 3) Apple Vision 纯离线中文截屏识账（PHPhotoLibrary + VNRecognizeTextRequest）
/// 4) iPhone / iPad 跨平台局域网免服务器同步（Bonjour _neonledger._tcp，与 Android 100% 互通）
/// 5) AirPrint 彩色打印 & 导出标准 A4/B5/A5/A6 多页高清 PDF（UIGraphicsPDFRenderer + UIPrintInteractionController）
/// 6) 原生保存高清手绘日记到相册（PHPhotoLibrary）与导出账单到「文件」App/AirDrop（UIActivityViewController）
/// 7) 本地日程/定期账单通知排程（UNUserNotificationCenter）
/// 8) iPhone 线性马达 Taptic Engine 原生微震动反馈（UIImpactFeedbackGenerator）
@objc(AutoLedgerPlugin)
public class AutoLedgerPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "AutoLedgerPlugin"
    public let jsName = "AutoLedger"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "getPermissionStatus", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "requestMediaImagesPermission", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "openAppDetailsSettings", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "openExternalUrl", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "consumePendingEvents", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "scanLatestScreenshotNow", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "setCaptureConfig", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "getCaptureDiagnostics", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "checkBiometricAvailable", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "authenticateBiometric", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "httpPostJson", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "httpGetText", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "requestPostNotificationPermission", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "scheduleReminder", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "cancelReminder", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "startLanServer", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "stopLanServer", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "discoverLanPeers", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "consumeLanIncomingSync", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "saveImageToGallery", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "saveDocumentToDownloads", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "printDiaryImages", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "hapticImpact", returnType: CAPPluginReturnPromise),
        // 安卓专属占位接口，防止前端旧调用链抛未实现异常
        CAPPluginMethod(name: "openNotificationListenerSettings", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "openOverlaySettings", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "requestSmsPermissions", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "requestIgnoreBatteryOptimizations", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "scanRecentSms", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "openSmsMessage", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "triggerFloatingCaptureNow", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "canInstallPackages", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "openInstallPermissionSettings", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "downloadApkUpdate", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "cancelApkDownload", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "installDownloadedApk", returnType: CAPPluginReturnPromise)
    ]

    private let lanSyncServer = LanSyncServer()
    private let eventLock = NSLock()
    private var pendingEvents: [[String: Any]] = []
    private var captureLogs: [String] = []
    private var deleteScreenshotDefault: Bool = false
    private var screenshotWatchEnabled: Bool = false

    public override init() {
        super.init()
    }

    private func appendLog(_ message: String) {
        let fmt = DateFormatter()
        fmt.dateFormat = "HH:mm:ss"
        let line = "[\(fmt.string(from: Date()))] \(message)"
        eventLock.lock()
        captureLogs.append(line)
        if captureLogs.count > 25 {
            captureLogs.removeFirst(captureLogs.count - 25)
        }
        eventLock.unlock()
    }

    private func enqueueNativeEvent(_ event: [String: Any]) {
        eventLock.lock()
        pendingEvents.append(event)
        if pendingEvents.count > 40 {
            pendingEvents.removeFirst(pendingEvents.count - 40)
        }
        eventLock.unlock()
        notifyListeners("nativeEventEnqueued", data: [
            "timestamp": Int64(Date().timeIntervalSince1970 * 1000)
        ])
    }

    deinit {
        lanSyncServer.stop()
    }

    // MARK: - 权限状态与系统设置

    @objc func getPermissionStatus(_ call: CAPPluginCall) {
        let photoFull = VisionOcrEngine.shared.hasFullPhotoPermission()
        let photoPartial = VisionOcrEngine.shared.isPartialPhotoPermissionOnly()
        let modelName = UIDevice.current.model

        UNUserNotificationCenter.current().getNotificationSettings { settings in
            let notifGranted = settings.authorizationStatus == .authorized
                || settings.authorizationStatus == .provisional
                || settings.authorizationStatus == .ephemeral
            call.resolve([
                "notificationListenerEnabled": notifGranted,
                "smsPermissionGranted": false,
                "mediaImagesPermissionGranted": photoFull,
                "mediaImagesPartialOnly": photoPartial,
                "ignoringBatteryOptimizations": true,
                "overlayPermissionGranted": false,
                "deviceManufacturer": "Apple",
                "deviceBrand": modelName,
                "sdkInt": Int(ProcessInfo.processInfo.operatingSystemVersion.majorVersion)
            ])
        }
    }

    @objc func requestMediaImagesPermission(_ call: CAPPluginCall) {
        VisionOcrEngine.shared.requestPhotoPermission { full, limited in
            self.appendLog(full ? "相册权限已全部允许" : (limited ? "相册权限为部分允许" : "相册权限被拒绝"))
            call.resolve([
                "granted": full || limited,
                "fullGranted": full,
                "partialOnly": limited
            ])
        }
    }

    @objc func openAppDetailsSettings(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            if let url = URL(string: UIApplication.openSettingsURLString),
               UIApplication.shared.canOpenURL(url) {
                UIApplication.shared.open(url, options: [:]) { _ in
                    call.resolve()
                }
            } else {
                call.resolve()
            }
        }
    }

    @objc func openExternalUrl(_ call: CAPPluginCall) {
        let raw = (call.getString("url") ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        guard !raw.isEmpty, let url = URL(string: raw) else {
            call.reject("链接不能为空")
            return
        }
        DispatchQueue.main.async {
            UIApplication.shared.open(url, options: [:]) { opened in
                call.resolve(["opened": opened])
            }
        }
    }

    // MARK: - Apple Vision 离线截屏识账

    @objc func setCaptureConfig(_ call: CAPPluginCall) {
        screenshotWatchEnabled = call.getBool("screenshotWatchEnabled") ?? false
        deleteScreenshotDefault = call.getBool("deleteScreenshotDefault") ?? false
        call.resolve()
    }

    @objc func scanLatestScreenshotNow(_ call: CAPPluginCall) {
        let deleteAfter = call.getBool("deleteAfter") ?? deleteScreenshotDefault
        appendLog("开始离线 Vision 识别相册最新截屏")
        VisionOcrEngine.shared.scanLatestScreenshot(deleteAfter: deleteAfter) { [weak self] result in
            guard let self = self else { return }
            switch result {
            case .success(let event):
                self.appendLog("离线识账成功，已推入待入账队列")
                self.enqueueNativeEvent(event)
                call.resolve([
                    "scanned": true,
                    "event": event
                ])
            case .failure(let err):
                self.appendLog("识账未命中：\(err.localizedDescription)")
                call.reject(err.localizedDescription)
            }
        }
    }

    @objc func consumePendingEvents(_ call: CAPPluginCall) {
        eventLock.lock()
        let out = pendingEvents
        pendingEvents.removeAll()
        eventLock.unlock()
        call.resolve(["events": out])
    }

    @objc func getCaptureDiagnostics(_ call: CAPPluginCall) {
        eventLock.lock()
        let logsCopy = captureLogs
        eventLock.unlock()
        call.resolve([
            "serviceRunning": true,
            "watchedDirsCount": 1,
            "mediaObserverActive": VisionOcrEngine.shared.hasAnyPhotoPermission(),
            "screenshotWatchEnabled": screenshotWatchEnabled,
            "hasMediaPermission": VisionOcrEngine.shared.hasAnyPhotoPermission(),
            "hasOverlayPermission": false,
            "logs": logsCopy
        ])
    }

    // MARK: - Face ID / Touch ID 生物识别

    @objc func checkBiometricAvailable(_ call: CAPPluginCall) {
        let context = LAContext()
        var authError: NSError?
        let canBio = context.canEvaluatePolicy(.deviceOwnerAuthenticationWithBiometrics, error: &authError)
        if canBio {
            let typeLabel: String
            switch context.biometryType {
            case .faceID:
                typeLabel = "已检测到可用面容 ID（Face ID）"
            case .touchID:
                typeLabel = "已检测到可用触控 ID（Touch ID）"
            default:
                typeLabel = "已检测到可用生物识别硬件"
            }
            call.resolve([
                "available": true,
                "statusText": typeLabel,
                "biometryType": context.biometryType == .faceID ? "faceID" : (context.biometryType == .touchID ? "touchID" : "biometric")
            ])
            return
        }

        // 若未录入生物识别但设置了 iPhone 锁屏密码，也允许回退设备密码
        var passError: NSError?
        if context.canEvaluatePolicy(.deviceOwnerAuthentication, error: &passError) {
            call.resolve([
                "available": true,
                "statusText": "已检测到 iPhone 锁屏密码验证可用（可在系统设置中开启面容 ID）",
                "biometryType": "passcode"
            ])
            return
        }

        call.resolve([
            "available": false,
            "statusText": authError?.localizedDescription ?? "当前设备未启用面容 ID / 触控 ID"
        ])
    }

    @objc func authenticateBiometric(_ call: CAPPluginCall) {
        let reason = call.getString("subtitle") ?? call.getString("title") ?? "请验证面容 ID 或触控 ID 以进入时光记本"
        let context = LAContext()
        context.localizedFallbackTitle = "使用设备密码"

        var error: NSError?
        let policy: LAPolicy = context.canEvaluatePolicy(.deviceOwnerAuthentication, error: &error)
            ? .deviceOwnerAuthentication
            : .deviceOwnerAuthenticationWithBiometrics

        context.evaluatePolicy(policy, localizedReason: reason) { success, evalErr in
            DispatchQueue.main.async {
                if success {
                    call.resolve(["authenticated": true])
                } else {
                    call.resolve([
                        "authenticated": false,
                        "error": evalErr?.localizedDescription ?? "身份验证已取消"
                    ])
                }
            }
        }
    }

    // MARK: - 原生 HTTPS POST / GET（彻底绕过 WKWebView CORS）

    @objc func httpPostJson(_ call: CAPPluginCall) {
        let urlStr = (call.getString("url") ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        let bodyStr = call.getString("body") ?? "{}"
        let timeoutMs = call.getInt("timeoutMs") ?? 45000
        let headersObj = call.getObject("headers") ?? [:]

        guard !urlStr.isEmpty, let url = URL(string: urlStr) else {
            call.reject("请求地址不能为空")
            return
        }

        var request = URLRequest(url: url, timeoutInterval: max(5.0, Double(timeoutMs) / 1000.0))
        request.httpMethod = "POST"
        request.setValue("application/json; charset=utf-8", forHTTPHeaderField: "Content-Type")
        request.setValue("application/json", forHTTPHeaderField: "Accept")
        for (k, v) in headersObj {
            if let sv = v as? String, !sv.isEmpty {
                request.setValue(sv, forHTTPHeaderField: k)
            }
        }
        request.httpBody = bodyStr.data(using: .utf8)

        URLSession.shared.dataTask(with: request) { data, response, err in
            if let err = err {
                call.reject("网络请求异常：\(err.localizedDescription)")
                return
            }
            let status = (response as? HTTPURLResponse)?.statusCode ?? 0
            let text = data.flatMap { String(data: $0, encoding: .utf8) } ?? ""
            call.resolve([
                "status": status,
                "body": text
            ])
        }.resume()
    }

    @objc func httpGetText(_ call: CAPPluginCall) {
        let urlStr = (call.getString("url") ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        let timeoutMs = call.getInt("timeoutMs") ?? 15000

        guard !urlStr.isEmpty, let url = URL(string: urlStr) else {
            call.reject("URL 不能为空")
            return
        }

        var request = URLRequest(url: url, timeoutInterval: max(3.0, Double(timeoutMs) / 1000.0))
        request.httpMethod = "GET"
        request.setValue("application/vnd.github+json, application/json", forHTTPHeaderField: "Accept")
        request.setValue("TimeBook-iOS/3.0.0", forHTTPHeaderField: "User-Agent")

        URLSession.shared.dataTask(with: request) { data, response, err in
            if let err = err {
                call.reject("网络请求失败：\(err.localizedDescription)")
                return
            }
            let status = (response as? HTTPURLResponse)?.statusCode ?? 0
            let text = data.flatMap { String(data: $0, encoding: .utf8) } ?? ""
            call.resolve([
                "status": status,
                "body": text
            ])
        }.resume()
    }

    // MARK: - 本地日程与定期账单通知提醒

    @objc func requestPostNotificationPermission(_ call: CAPPluginCall) {
        UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .sound, .badge]) { granted, _ in
            call.resolve(["granted": granted])
        }
    }

    @objc func scheduleReminder(_ call: CAPPluginCall) {
        let id = call.getString("id") ?? UUID().uuidString
        let title = call.getString("title") ?? "行程提醒"
        let body = call.getString("body") ?? ""
        let triggerAtMs = call.getDouble("triggerAtMs") ?? 0
        let interval = (triggerAtMs / 1000.0) - Date().timeIntervalSince1970

        guard interval > 1.0 else {
            call.resolve(["scheduled": false])
            return
        }

        let content = UNMutableNotificationContent()
        content.title = title
        content.body = body
        content.sound = .default

        let trigger = UNTimeIntervalNotificationTrigger(timeInterval: interval, repeats: false)
        let req = UNNotificationRequest(identifier: "timebook_rem_\(id)", content: content, trigger: trigger)

        UNUserNotificationCenter.current().add(req) { err in
            call.resolve(["scheduled": err == nil])
        }
    }

    @objc func cancelReminder(_ call: CAPPluginCall) {
        let id = call.getString("id") ?? ""
        if !id.isEmpty {
            UNUserNotificationCenter.current().removePendingNotificationRequests(withIdentifiers: ["timebook_rem_\(id)"])
        }
        call.resolve()
    }

    // MARK: - 局域网跨平台双向加密同步

    @objc func startLanServer(_ call: CAPPluginCall) {
        let mode = call.getString("mode") ?? "sync"
        let deviceName = call.getString("deviceName") ?? UIDevice.current.name
        let groupId = call.getString("groupId") ?? ""
        let groupSecret = call.getString("groupSecret") ?? ""
        let invitePin = call.getString("invitePin") ?? ""
        let invitePayloadJson = call.getString("invitePayloadJson") ?? "{}"
        let syncPayloadJson = call.getString("syncPayloadJson") ?? "{}"

        lanSyncServer.start(
            mode: mode,
            deviceName: deviceName,
            groupId: groupId,
            groupSecret: groupSecret,
            invitePin: invitePin,
            invitePayloadJson: invitePayloadJson,
            syncPayloadJson: syncPayloadJson
        ) { result in
            switch result {
            case .success(let info):
                call.resolve([
                    "port": info.port,
                    "localIp": info.localIp
                ])
            case .failure(let err):
                call.reject("启动局域网服务失败：\(err.localizedDescription)")
            }
        }
    }

    @objc func stopLanServer(_ call: CAPPluginCall) {
        lanSyncServer.stop()
        call.resolve()
    }

    @objc func discoverLanPeers(_ call: CAPPluginCall) {
        let timeoutMs = call.getInt("timeoutMs") ?? 3500
        lanSyncServer.discoverPeers(timeoutMs: timeoutMs) { peers in
            call.resolve(["peers": peers])
        }
    }

    @objc func consumeLanIncomingSync(_ call: CAPPluginCall) {
        let batches = lanSyncServer.consumeIncomingBatches()
        call.resolve(["batches": batches])
    }

    // MARK: - 保存手绘日记到 iPhone 相册

    @objc func saveImageToGallery(_ call: CAPPluginCall) {
        let rawB64 = call.getString("base64Data") ?? ""
        let fileName = call.getString("fileName") ?? "timebook_diary.png"
        guard !rawB64.isEmpty else {
            call.reject("图片数据为空")
            return
        }

        let cleanB64: String
        if let comma = rawB64.firstIndex(of: ",") {
            cleanB64 = String(rawB64[rawB64.index(after: comma)...])
        } else {
            cleanB64 = rawB64
        }

        guard let data = Data(base64Encoded: cleanB64, options: .ignoreUnknownCharacters),
              let image = UIImage(data: data) else {
            call.reject("图片解码失败")
            return
        }

        PHPhotoLibrary.requestAuthorization(for: .addOnly) { status in
            guard status == .authorized || status == .limited else {
                call.reject("未授予写入相册权限，请在系统设置中开启「照片 → 仅添加照片」")
                return
            }
            PHPhotoLibrary.shared().performChanges({
                PHAssetChangeRequest.creationRequestForAsset(from: image)
            }) { success, err in
                if success {
                    call.resolve([
                        "saved": true,
                        "path": "系统相册 / \(fileName)"
                    ])
                } else {
                    call.reject("保存相册失败：\(err?.localizedDescription ?? "未知错误")")
                }
            }
        }
    }

    // MARK: - 导出账单文件（调起 iOS 系统共享/存储到「文件」App，兼容 iPad Popover）

    @objc func saveDocumentToDownloads(_ call: CAPPluginCall) {
        let fileName = (call.getString("fileName") ?? "时光记本_账单导出.csv")
            .replacingOccurrences(of: "/", with: "_")
        let contentBase64 = call.getString("contentBase64") ?? ""
        guard !contentBase64.isEmpty,
              let data = Data(base64Encoded: contentBase64, options: .ignoreUnknownCharacters) else {
            call.reject("导出内容为空")
            return
        }

        let docsDir = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask).first
            ?? FileManager.default.temporaryDirectory
        let exportDir = docsDir.appendingPathComponent("TimeBookExports", isDirectory: true)
        try? FileManager.default.createDirectory(at: exportDir, withIntermediateDirectories: true)
        let fileUrl = exportDir.appendingPathComponent(fileName)

        do {
            try data.write(to: fileUrl, options: .atomic)
        } catch {
            call.reject("写入导出文件失败：\(error.localizedDescription)")
            return
        }

        DispatchQueue.main.async { [weak self] in
            guard let self = self, let vc = self.bridge?.viewController else {
                call.resolve([
                    "saved": true,
                    "path": "文件/时光记本/\(fileName)"
                ])
                return
            }
            let activityVC = UIActivityViewController(activityItems: [fileUrl], applicationActivities: nil)
            if let pop = activityVC.popoverPresentationController {
                pop.sourceView = vc.view
                pop.sourceRect = CGRect(x: vc.view.bounds.midX, y: vc.view.bounds.maxY - 60, width: 1, height: 1)
                pop.permittedArrowDirections = [.down]
            }
            vc.present(activityVC, animated: true) {
                call.resolve([
                    "saved": true,
                    "path": "文件/时光记本/\(fileName)"
                ])
            }
        }
    }

    // MARK: - AirPrint 彩色打印与 A4/B5/A5/A6 多页真 PDF 渲染

    @objc func printDiaryImages(_ call: CAPPluginCall) {
        let rawList = (call.getArray("imagesBase64") ?? []).compactMap { $0 as? String }
        let jobName = call.getString("jobName") ?? "时光记本·手绘日记"
        let paperSize = (call.getString("paperSize") ?? "A4").uppercased()

        guard !rawList.isEmpty else {
            call.reject("没有可打印的日记页")
            return
        }

        // 标准 ISO/JIS 纸张尺寸（72pt/inch 换算）
        let pageRect: CGRect
        switch paperSize {
        case "A5":
            pageRect = CGRect(x: 0, y: 0, width: 419.53, height: 595.28)
        case "B5":
            pageRect = CGRect(x: 0, y: 0, width: 515.91, height: 728.50)
        case "A6":
            pageRect = CGRect(x: 0, y: 0, width: 297.64, height: 419.53)
        default: // A4
            pageRect = CGRect(x: 0, y: 0, width: 595.28, height: 841.89)
        }

        DispatchQueue.global(qos: .userInitiated).async {
            let renderer = UIGraphicsPDFRenderer(bounds: pageRect)
            let pdfData = renderer.pdfData { ctx in
                for raw in rawList {
                    let clean: String
                    if let comma = raw.firstIndex(of: ",") {
                        clean = String(raw[raw.index(after: comma)...])
                    } else {
                        clean = raw
                    }
                    guard let imgData = Data(base64Encoded: clean, options: .ignoreUnknownCharacters),
                          let img = UIImage(data: imgData) else { continue }

                    ctx.beginPage()
                    UIColor.white.setFill()
                    UIRectFill(pageRect)

                    let scale = min(pageRect.width / max(1, img.size.width), pageRect.height / max(1, img.size.height))
                    let drawW = img.size.width * scale
                    let drawH = img.size.height * scale
                    let drawRect = CGRect(
                        x: (pageRect.width - drawW) * 0.5,
                        y: (pageRect.height - drawH) * 0.5,
                        width: drawW,
                        height: drawH
                    )
                    img.draw(in: drawRect)
                }
            }

            DispatchQueue.main.async {
                guard UIPrintInteractionController.isPrintingAvailable,
                      UIPrintInteractionController.canPrint(pdfData) else {
                    call.reject("当前设备暂不支持系统彩印服务")
                    return
                }
                let printController = UIPrintInteractionController.shared
                let printInfo = UIPrintInfo(dictionary: nil)
                printInfo.jobName = jobName
                printInfo.outputType = .photo
                printController.printInfo = printInfo
                printController.printingItem = pdfData

                let presentCompletion: UIPrintInteractionController.CompletionHandler = { _, _, err in
                    if let err = err {
                        CAPLog.print("[AutoLedgerPlugin] AirPrint 异常：\(err.localizedDescription)")
                    }
                }

                if UIDevice.current.userInterfaceIdiom == .pad, let view = self.bridge?.viewController?.view {
                    let rect = CGRect(x: view.bounds.midX, y: view.bounds.midY, width: 1, height: 1)
                    printController.present(from: rect, in: view, animated: true, completionHandler: presentCompletion)
                } else {
                    printController.present(animated: true, completionHandler: presentCompletion)
                }
                call.resolve(["started": true])
            }
        }
    }

    // MARK: - iPhone 线性马达 Taptic Engine 原生微震动

    @objc func hapticImpact(_ call: CAPPluginCall) {
        let style = call.getString("style") ?? "light"
        DispatchQueue.main.async {
            switch style {
            case "success":
                let gen = UINotificationFeedbackGenerator()
                gen.prepare()
                gen.notificationOccurred(.success)
            case "medium":
                let gen = UIImpactFeedbackGenerator(style: .medium)
                gen.prepare()
                gen.impactOccurred()
            default:
                let gen = UIImpactFeedbackGenerator(style: .light)
                gen.prepare()
                gen.impactOccurred()
            }
            call.resolve()
        }
    }

    // MARK: - Android 专属占位接口（安全优雅返回，绝不抛异常）

    @objc func openNotificationListenerSettings(_ call: CAPPluginCall) { call.resolve() }
    @objc func openOverlaySettings(_ call: CAPPluginCall) { call.resolve() }
    @objc func requestSmsPermissions(_ call: CAPPluginCall) { call.resolve(["granted": false]) }
    @objc func requestIgnoreBatteryOptimizations(_ call: CAPPluginCall) { call.resolve() }
    @objc func scanRecentSms(_ call: CAPPluginCall) { call.resolve(["events": []]) }
    @objc func openSmsMessage(_ call: CAPPluginCall) {
        let sender = (call.getString("sender") ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        guard !sender.isEmpty, let url = URL(string: "sms:\(sender)") else {
            call.resolve(["opened": false])
            return
        }
        DispatchQueue.main.async {
            UIApplication.shared.open(url, options: [:]) { opened in
                call.resolve(["opened": opened, "sender": sender])
            }
        }
    }
    @objc func triggerFloatingCaptureNow(_ call: CAPPluginCall) { call.resolve() }
    @objc func canInstallPackages(_ call: CAPPluginCall) { call.resolve(["granted": false]) }
    @objc func openInstallPermissionSettings(_ call: CAPPluginCall) { call.resolve(["opened": false]) }
    @objc func downloadApkUpdate(_ call: CAPPluginCall) { call.reject("iOS 端不支持安装安卓 APK，请通过 App Store / TestFlight 或 iOS 安装包更新") }
    @objc func cancelApkDownload(_ call: CAPPluginCall) { call.resolve() }
    @objc func installDownloadedApk(_ call: CAPPluginCall) { call.resolve(["started": false, "needsPermission": false]) }
}
