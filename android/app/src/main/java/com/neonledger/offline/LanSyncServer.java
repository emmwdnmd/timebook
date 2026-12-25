package com.neonledger.offline;

import android.content.Context;
import android.net.nsd.NsdManager;
import android.net.nsd.NsdServiceInfo;
import android.os.Handler;
import android.os.Looper;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.net.Inet4Address;
import java.net.InetAddress;
import java.net.NetworkInterface;
import java.net.ServerSocket;
import java.net.Socket;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Enumeration;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * 零云端服务器 · 局域网 NSD 发现与临时 HTTP 双向同步服务：
 * - 仅在用户点击「局域网同步」或「发起邀请」时临时开启，平时完全关闭，0 耗电；
 * - 使用 groupId + groupSecret 或 6 位限时邀请码严格鉴权，杜绝同 Wi-Fi 陌生人访问。
 */
public final class LanSyncServer {

    public static final String SERVICE_TYPE = "_neonledger._tcp.";

    private final Context appContext;
    private final ExecutorService pool = Executors.newCachedThreadPool();

    private ServerSocket serverSocket;
    private volatile boolean running = false;

    private NsdManager nsdManager;
    private NsdManager.RegistrationListener regListener;
    private String registeredServiceName = "";

    private volatile String activeMode = "sync";
    private volatile String activeGroupId = "";
    private volatile String activeGroupSecret = "";
    private volatile String activeInvitePin = "";
    private volatile String activeInvitePayloadJson = "{}";
    private volatile String activeSyncPayloadJson = "{}";

    public LanSyncServer(Context context) {
        this.appContext = context.getApplicationContext();
        this.nsdManager = (NsdManager) appContext.getSystemService(Context.NSD_SERVICE);
    }

    public synchronized JSONObject start(
            String mode,
            String deviceName,
            String groupId,
            String groupSecret,
            String invitePin,
            String invitePayloadJson,
            String syncPayloadJson
    ) throws Exception {
        stop();

        this.activeMode = mode != null ? mode : "sync";
        this.activeGroupId = groupId != null ? groupId : "";
        this.activeGroupSecret = groupSecret != null ? groupSecret : "";
        this.activeInvitePin = invitePin != null ? invitePin : "";
        this.activeInvitePayloadJson = invitePayloadJson != null ? invitePayloadJson : "{}";
        this.activeSyncPayloadJson = syncPayloadJson != null ? syncPayloadJson : "{}";

        serverSocket = new ServerSocket(0);
        final int port = serverSocket.getLocalPort();
        running = true;

        pool.execute(() -> {
            while (running && serverSocket != null && !serverSocket.isClosed()) {
                try {
                    Socket client = serverSocket.accept();
                    pool.execute(() -> handleClient(client));
                } catch (Exception ignored) {
                    if (!running) break;
                }
            }
        });

        registerNsdService(deviceName, this.activeMode, this.activeGroupId, port);

        JSONObject res = new JSONObject();
        res.put("port", port);
        res.put("localIp", getLocalWifiIp());
        return res;
    }

    public synchronized void stop() {
        running = false;
        if (regListener != null && nsdManager != null) {
            try {
                nsdManager.unregisterService(regListener);
            } catch (Exception ignored) {
            }
            regListener = null;
        }
        if (serverSocket != null) {
            try {
                serverSocket.close();
            } catch (Exception ignored) {
            }
            serverSocket = null;
        }
        registeredServiceName = "";
    }

    private void registerNsdService(String deviceName, String mode, String groupId, int port) {
        if (nsdManager == null) return;
        try {
            String safeName = (deviceName == null || deviceName.trim().isEmpty() ? "Member" : deviceName)
                    .replaceAll("[^a-zA-Z0-9\\u4e00-\\u9fa5_-]", "");
            if (safeName.length() > 14) safeName = safeName.substring(0, 14);
            String shortGroup = groupId.length() > 12 ? groupId.substring(0, 12) : groupId;
            String svcName = "NL_" + mode + "_" + shortGroup + "_" + safeName;

            NsdServiceInfo info = new NsdServiceInfo();
            info.setServiceName(svcName);
            info.setServiceType(SERVICE_TYPE);
            info.setPort(port);

            regListener = new NsdManager.RegistrationListener() {
                @Override
                public void onServiceRegistered(NsdServiceInfo nsdServiceInfo) {
                    registeredServiceName = nsdServiceInfo.getServiceName();
                }
                @Override
                public void onRegistrationFailed(NsdServiceInfo nsdServiceInfo, int errorCode) {}
                @Override
                public void onServiceUnregistered(NsdServiceInfo nsdServiceInfo) {}
                @Override
                public void onUnregistrationFailed(NsdServiceInfo nsdServiceInfo, int errorCode) {}
            };
            nsdManager.registerService(info, NsdManager.PROTOCOL_DNS_SD, regListener);
        } catch (Exception ignored) {
        }
    }

    public interface DiscoverCallback {
        void onComplete(JSONArray peers);
    }

    public void discoverPeers(int timeoutMs, DiscoverCallback callback) {
        if (nsdManager == null) {
            callback.onComplete(new JSONArray());
            return;
        }
        final Map<String, JSONObject> foundMap = Collections.synchronizedMap(new HashMap<>());
        final NsdManager.DiscoveryListener[] holder = new NsdManager.DiscoveryListener[1];

        NsdManager.DiscoveryListener listener = new NsdManager.DiscoveryListener() {
            @Override
            public void onStartDiscoveryFailed(String serviceType, int errorCode) {}
            @Override
            public void onStopDiscoveryFailed(String serviceType, int errorCode) {}
            @Override
            public void onDiscoveryStarted(String regType) {}
            @Override
            public void onDiscoveryStopped(String serviceType) {}

            @Override
            public void onServiceFound(NsdServiceInfo service) {
                String name = service.getServiceName();
                if (name == null || !name.startsWith("NL_")) return;
                if (name.equals(registeredServiceName)) return;

                try {
                    nsdManager.resolveService(service, new NsdManager.ResolveListener() {
                        @Override
                        public void onResolveFailed(NsdServiceInfo serviceInfo, int errorCode) {}

                        @Override
                        public void onServiceResolved(NsdServiceInfo resolved) {
                            InetAddress host = resolved.getHost();
                            if (host == null) return;
                            String ip = host.getHostAddress();
                            if (ip == null || ip.equals(getLocalWifiIp())) return;

                            String sName = resolved.getServiceName();
                            String[] parts = sName.split("_", 4);
                            String mode = parts.length >= 2 ? parts[1] : "sync";
                            String groupPrefix = parts.length >= 3 ? parts[2] : "";
                            String devName = parts.length >= 4 ? parts[3] : sName;

                            try {
                                JSONObject item = new JSONObject();
                                item.put("serviceName", sName);
                                item.put("deviceName", devName);
                                item.put("host", ip);
                                item.put("port", resolved.getPort());
                                item.put("mode", mode);
                                item.put("groupId", groupPrefix);
                                foundMap.put(ip + ":" + resolved.getPort(), item);
                            } catch (Exception ignored) {
                            }
                        }
                    });
                } catch (Exception ignored) {
                }
            }

            @Override
            public void onServiceLost(NsdServiceInfo service) {}
        };
        holder[0] = listener;

        try {
            nsdManager.discoverServices(SERVICE_TYPE, NsdManager.PROTOCOL_DNS_SD, listener);
        } catch (Exception e) {
            callback.onComplete(new JSONArray());
            return;
        }

        new Handler(Looper.getMainLooper()).postDelayed(() -> {
            try {
                nsdManager.stopServiceDiscovery(holder[0]);
            } catch (Exception ignored) {
            }
            JSONArray out = new JSONArray();
            List<JSONObject> values = new ArrayList<>(foundMap.values());
            for (JSONObject obj : values) out.put(obj);
            callback.onComplete(out);
        }, Math.max(1500, Math.min(8000, timeoutMs)));
    }

    private void handleClient(Socket socket) {
        try (Socket s = socket) {
            s.setSoTimeout(8000);
            BufferedReader reader = new BufferedReader(
                    new InputStreamReader(s.getInputStream(), StandardCharsets.UTF_8)
            );
            String requestLine = reader.readLine();
            if (requestLine == null) return;
            String[] tokens = requestLine.split(" ");
            String path = tokens.length >= 2 ? tokens[1] : "/";

            int contentLength = 0;
            String line;
            while ((line = reader.readLine()) != null && !line.isEmpty()) {
                String lower = line.toLowerCase();
                if (lower.startsWith("content-length:")) {
                    try {
                        contentLength = Integer.parseInt(line.substring(15).trim());
                    } catch (Exception ignored) {
                    }
                }
            }

            StringBuilder bodySb = new StringBuilder();
            if (contentLength > 0 && contentLength < 5_000_000) {
                char[] buf = new char[Math.min(contentLength, 8192)];
                int remaining = contentLength;
                while (remaining > 0) {
                    int read = reader.read(buf, 0, Math.min(buf.length, remaining));
                    if (read <= 0) break;
                    bodySb.append(buf, 0, read);
                    remaining -= read;
                }
            }

            String reqBody = bodySb.toString();
            String respStatus = "200 OK";
            String respBody = "{\"ok\":true}";

            if ("/invite/join".equals(path) && "invite".equals(activeMode)) {
                JSONObject req = new JSONObject(reqBody);
                String pin = req.optString("pin", "");
                if (!activeInvitePin.isEmpty() && activeInvitePin.equals(pin)) {
                    respBody = activeInvitePayloadJson;
                } else {
                    respStatus = "403 Forbidden";
                    respBody = "{\"error\":\"配对口令错误或已过期\"}";
                }
            } else if ("/sync/exchange".equals(path)) {
                JSONObject req = new JSONObject(reqBody);
                String gid = req.optString("groupId", "");
                String sec = req.optString("groupSecret", "");
                if (!activeGroupId.isEmpty() && activeGroupId.equals(gid) && activeGroupSecret.equals(sec)) {
                    AutoEventStore.enqueueLanSyncBatch(appContext, gid, reqBody);
                    respBody = activeSyncPayloadJson;
                } else {
                    respStatus = "403 Forbidden";
                    respBody = "{\"error\":\"分组密钥校验未通过\"}";
                }
            } else {
                respStatus = "404 Not Found";
                respBody = "{\"error\":\"unknown endpoint\"}";
            }

            byte[] respBytes = respBody.getBytes(StandardCharsets.UTF_8);
            String headers = "HTTP/1.1 " + respStatus + "\r\n"
                    + "Content-Type: application/json; charset=utf-8\r\n"
                    + "Content-Length: " + respBytes.length + "\r\n"
                    + "Connection: close\r\n\r\n";

            OutputStream os = s.getOutputStream();
            os.write(headers.getBytes(StandardCharsets.UTF_8));
            os.write(respBytes);
            os.flush();
        } catch (Exception ignored) {
        }
    }

    public static String getLocalWifiIp() {
        try {
            Enumeration<NetworkInterface> ifaces = NetworkInterface.getNetworkInterfaces();
            while (ifaces.hasMoreElements()) {
                NetworkInterface nif = ifaces.nextElement();
                if (!nif.isUp() || nif.isLoopback()) continue;
                Enumeration<InetAddress> addrs = nif.getInetAddresses();
                while (addrs.hasMoreElements()) {
                    InetAddress addr = addrs.nextElement();
                    if (addr instanceof Inet4Address && !addr.isLoopbackAddress()) {
                        String ip = addr.getHostAddress();
                        if (ip != null && (ip.startsWith("192.168.") || ip.startsWith("10.") || ip.startsWith("172."))) {
                            return ip;
                        }
                    }
                }
            }
        } catch (Exception ignored) {
        }
        return "127.0.0.1";
    }
}
