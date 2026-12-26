package com.neonledger.offline;

import android.Manifest;
import android.content.ComponentName;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Matrix;
import android.graphics.Paint;
import android.graphics.Rect;
import android.graphics.pdf.PdfDocument;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.CancellationSignal;
import android.os.Environment;
import android.os.ParcelFileDescriptor;
import android.os.PowerManager;
import android.print.PageRange;
import android.print.PrintAttributes;
import android.print.PrintDocumentAdapter;
import android.print.PrintDocumentInfo;
import android.print.PrintManager;
import android.print.pdf.PrintedPdfDocument;
import android.provider.MediaStore;
import android.provider.Settings;
import android.provider.Telephony;
import android.text.TextUtils;
import android.util.Base64;

import androidx.annotation.NonNull;
import androidx.biometric.BiometricManager;
import androidx.biometric.BiometricPrompt;
import androidx.core.content.ContextCompat;
import androidx.core.content.FileProvider;
import androidx.fragment.app.FragmentActivity;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.ArrayList;
import java.util.Iterator;
import java.util.List;
import java.util.Locale;
import java.util.concurrent.Executor;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicReference;
import java.util.regex.Pattern;

/**
 * Capacitor 原生桥接插件（v3.5 零无障碍版）：
 * 1) 通知监听 / 短信读取 / 相册截屏读取 / 电池白名单 / 悬浮窗权限管理；
 * 2) 原生 BiometricPrompt 指纹识别锁；
 * 3) 原生 HTTPS POST JSON（绕过 Android WebView CORS，彻底打通智谱等全厂商 AI API）；
 * 4) 三指截屏双引擎识账 + 侧边快捷悬浮条 + 顶部审核弹窗控制；
 * 5) 局域网免服务器 NSD 发现与临时 Socket 双向加密同步。
 */
@CapacitorPlugin(
        name = "AutoLedger",
        permissions = {
                @Permission(
                        alias = "sms",
                        strings = {
                                Manifest.permission.READ_SMS,
                                Manifest.permission.RECEIVE_SMS
                        }
                ),
                @Permission(
                        alias = "postNotifications",
                        strings = {
                                Manifest.permission.POST_NOTIFICATIONS
                        }
                ),
                @Permission(
                        alias = "mediaImages33",
                        strings = {
                                Manifest.permission.READ_MEDIA_IMAGES
                        }
                ),
                @Permission(
                        alias = "mediaImagesLegacy",
                        strings = {
                                Manifest.permission.READ_EXTERNAL_STORAGE
                        }
                )
        }
)
public class AutoLedgerPlugin extends Plugin {

    private static final Pattern SMS_FINANCE_HINT = Pattern.compile(
            "消费|支出|扣款|支付|转出|转入|收入|入账|到账|退款|刷卡|工资|代发|银行|财付通|支付宝|银联|花呗|充值|缴费|交费"
    );
    private static final Pattern SMS_NOISE_HINT = Pattern.compile("验证码|动态码|校验码|请勿泄露");
    private static final Pattern AMOUNT_NUM = Pattern.compile("\\d+(?:,\\d{3})*(?:\\.\\d{1,2})?");

    private final ExecutorService networkExecutor = Executors.newCachedThreadPool();
    private final AtomicBoolean apkDownloadCancelled = new AtomicBoolean(false);
    private final AtomicReference<HttpURLConnection> activeApkConn = new AtomicReference<>(null);
    private LanSyncServer lanSyncServer;

    @Override
    public void load() {
        super.load();
        lanSyncServer = new LanSyncServer(getContext());
        // 原生有新截屏审核入账 / 银行短信 / 通知入队时，实时通知前端拉取刷新（前台零延迟可见！）
        AutoEventStore.setOnEventEnqueuedListener(() -> {
            JSObject payload = new JSObject();
            payload.put("timestamp", System.currentTimeMillis());
            notifyListeners("nativeEventEnqueued", payload);
        });
    }

    @Override
    protected void handleOnDestroy() {
        AutoEventStore.setOnEventEnqueuedListener(null);
        if (lanSyncServer != null) {
            lanSyncServer.stop();
        }
        networkExecutor.shutdownNow();
        super.handleOnDestroy();
    }

    @PluginMethod
    public void getPermissionStatus(PluginCall call) {
        Context ctx = getContext();
        JSObject ret = new JSObject();
        ret.put("notificationListenerEnabled", isNotificationListenerEnabled(ctx));
        ret.put("smsPermissionGranted", hasSmsPermission(ctx));
        ret.put("mediaImagesPermissionGranted", FloatingCaptureService.hasFullMediaImagesPermission(ctx));
        ret.put("mediaImagesPartialOnly", FloatingCaptureService.isPartialMediaImagesOnly(ctx));
        ret.put("ignoringBatteryOptimizations", isIgnoringBatteryOptimizations(ctx));
        ret.put("overlayPermissionGranted", Settings.canDrawOverlays(ctx));
        ret.put("deviceManufacturer", Build.MANUFACTURER != null ? Build.MANUFACTURER : "");
        ret.put("deviceBrand", Build.BRAND != null ? Build.BRAND : "");
        ret.put("sdkInt", Build.VERSION.SDK_INT);
        call.resolve(ret);
    }

    @PluginMethod
    public void openNotificationListenerSettings(PluginCall call) {
        Intent intent = new Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS);
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        getContext().startActivity(intent);
        call.resolve();
    }

    @PluginMethod
    public void openOverlaySettings(PluginCall call) {
        Context ctx = getContext();
        Intent intent = new Intent(
                Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
                Uri.parse("package:" + ctx.getPackageName())
        );
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        ctx.startActivity(intent);
        call.resolve();
    }

    @PluginMethod
    public void openAppDetailsSettings(PluginCall call) {
        Context ctx = getContext();
        Intent intent = new Intent(
                Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                Uri.parse("package:" + ctx.getPackageName())
        );
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        ctx.startActivity(intent);
        call.resolve();
    }

    @PluginMethod
    public void requestIgnoreBatteryOptimizations(PluginCall call) {
        Context ctx = getContext();
        try {
            Intent intent = new Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS);
            intent.setData(Uri.parse("package:" + ctx.getPackageName()));
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            ctx.startActivity(intent);
        } catch (Exception e) {
            Intent fallback = new Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS);
            fallback.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            ctx.startActivity(fallback);
        }
        call.resolve();
    }

    @PluginMethod
    public void requestSmsPermissions(PluginCall call) {
        if (hasSmsPermission(getContext())) {
            JSObject ret = new JSObject();
            ret.put("granted", true);
            call.resolve(ret);
            return;
        }
        requestPermissionForAlias("sms", call, "smsPermissionCallback");
    }

    @PermissionCallback
    private void smsPermissionCallback(PluginCall call) {
        JSObject ret = new JSObject();
        boolean granted = getPermissionState("sms") == PermissionState.GRANTED
                || hasSmsPermission(getContext());
        ret.put("granted", granted);
        call.resolve(ret);
    }

    @PluginMethod
    public void requestMediaImagesPermission(PluginCall call) {
        if (FloatingCaptureService.hasFullMediaImagesPermission(getContext())) {
            JSObject ret = new JSObject();
            ret.put("granted", true);
            call.resolve(ret);
            return;
        }
        String alias = Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU
                ? "mediaImages33"
                : "mediaImagesLegacy";
        requestPermissionForAlias(alias, call, "mediaImagesPermissionCallback");
    }

    @PermissionCallback
    private void mediaImagesPermissionCallback(PluginCall call) {
        JSObject ret = new JSObject();
        boolean granted = FloatingCaptureService.hasFullMediaImagesPermission(getContext());
        if (FloatingCaptureService.hasMediaImagesPermission(getContext())) {
            FloatingCaptureService.syncServiceState(getContext());
        }
        ret.put("granted", granted);
        call.resolve(ret);
    }

    @PluginMethod
    public void consumePendingEvents(PluginCall call) {
        JSONArray pending = AutoEventStore.consumeAll(getContext());
        JSArray out = new JSArray();
        for (int i = 0; i < pending.length(); i++) {
            JSONObject obj = pending.optJSONObject(i);
            if (obj != null) {
                try {
                    out.put(JSObject.fromJSONObject(obj));
                } catch (Exception ignored) {
                }
            }
        }
        JSObject ret = new JSObject();
        ret.put("events", out);
        call.resolve(ret);
    }

    @PluginMethod
    public void scanRecentSms(PluginCall call) {
        Context ctx = getContext();
        if (!hasSmsPermission(ctx)) {
            call.reject("未授予读取短信权限");
            return;
        }

        Long startMsObj = call.getLong("startMs", 0L);
        Long endMsObj = call.getLong("endMs", 0L);
        long startMs = startMsObj != null ? startMsObj : 0L;
        long endMs = endMsObj != null ? endMsObj : 0L;

        long sinceMs;
        long untilMs;
        if (startMs > 0L) {
            sinceMs = startMs;
            untilMs = endMs >= startMs ? endMs : System.currentTimeMillis();
        } else {
            int days = call.getInt("days", 14);
            if (days < 1) days = 1;
            if (days > 365) days = 365;
            untilMs = System.currentTimeMillis();
            sinceMs = untilMs - (days * 86400_000L);
        }

        JSArray events = new JSArray();
        Cursor cursor = null;
        try {
            String[] projection = new String[]{
                    Telephony.Sms._ID,
                    Telephony.Sms.THREAD_ID,
                    Telephony.Sms.ADDRESS,
                    Telephony.Sms.BODY,
                    Telephony.Sms.DATE
            };
            String selection = Telephony.Sms.DATE + " >= ? AND " + Telephony.Sms.DATE + " <= ?";
            String[] selectionArgs = new String[]{
                    String.valueOf(sinceMs),
                    String.valueOf(untilMs)
            };

            cursor = ctx.getContentResolver().query(
                    Telephony.Sms.Inbox.CONTENT_URI,
                    projection,
                    selection,
                    selectionArgs,
                    Telephony.Sms.DATE + " DESC"
            );

            if (cursor != null) {
                int idxId = cursor.getColumnIndex(Telephony.Sms._ID);
                int idxThread = cursor.getColumnIndex(Telephony.Sms.THREAD_ID);
                int idxAddr = cursor.getColumnIndex(Telephony.Sms.ADDRESS);
                int idxBody = cursor.getColumnIndex(Telephony.Sms.BODY);
                int idxDate = cursor.getColumnIndex(Telephony.Sms.DATE);

                int scanned = 0;
                while (cursor.moveToNext() && scanned < 1000) {
                    scanned++;
                    String addr = idxAddr >= 0 ? cursor.getString(idxAddr) : "";
                    String body = idxBody >= 0 ? cursor.getString(idxBody) : "";
                    long ts = idxDate >= 0 ? cursor.getLong(idxDate) : System.currentTimeMillis();
                    String smsId = idxId >= 0 ? cursor.getString(idxId) : String.valueOf(ts);
                    String threadId = idxThread >= 0 ? cursor.getString(idxThread) : "";

                    if (body == null || body.trim().isEmpty()) continue;
                    if (SMS_NOISE_HINT.matcher(body).find()) continue;
                    if (!SMS_FINANCE_HINT.matcher(body).find() || !AMOUNT_NUM.matcher(body).find()) {
                        continue;
                    }

                    JSObject item = new JSObject();
                    item.put("id", "sms_" + smsId);
                    item.put("source", "sms");
                    item.put("packageOrSender", addr != null ? addr : "");
                    item.put("threadId", threadId != null ? threadId : "");
                    item.put("title", "");
                    item.put("content", body.trim());
                    item.put("timestamp", ts);
                    events.put(item);
                }
            }
        } catch (Exception e) {
            call.reject("扫描短信异常: " + e.getMessage());
            return;
        } finally {
            if (cursor != null) cursor.close();
        }

        JSObject ret = new JSObject();
        ret.put("events", events);
        call.resolve(ret);
    }

    /**
     * 一键跳转至系统短信 App 中对应的原短信会话（支持按号码、threadId 或按旧账单时间/正文反查发件人！）
     */
    @PluginMethod
    public void openSmsMessage(PluginCall call) {
        Context ctx = getContext();
        String sender = call.getString("sender", "");
        String threadId = call.getString("threadId", "");
        String rawText = call.getString("rawText", "");
        Long tsObj = call.getLong("timestamp", 0L);
        long timestamp = tsObj != null ? tsObj : 0L;

        if (sender == null) sender = "";
        if (threadId == null) threadId = "";
        sender = sender.trim();
        threadId = threadId.trim();

        // 兼容历史已入账的老短信账单：若未存发件号码/threadId，则利用短信权限按时间和正文片段实时反查！
        if ((sender.isEmpty() || threadId.isEmpty()) && hasSmsPermission(ctx)) {
            Cursor c = null;
            try {
                String[] proj = new String[]{
                        Telephony.Sms.ADDRESS,
                        Telephony.Sms.THREAD_ID,
                        Telephony.Sms.BODY,
                        Telephony.Sms.DATE
                };
                String sel = null;
                String[] selArgs = null;
                if (timestamp > 0) {
                    sel = Telephony.Sms.DATE + " >= ? AND " + Telephony.Sms.DATE + " <= ?";
                    selArgs = new String[]{
                            String.valueOf(timestamp - 300_000L),
                            String.valueOf(timestamp + 300_000L)
                    };
                }
                c = ctx.getContentResolver().query(
                        Telephony.Sms.Inbox.CONTENT_URI,
                        proj,
                        sel,
                        selArgs,
                        Telephony.Sms.DATE + " DESC"
                );
                if (c != null) {
                    String probe = rawText != null ? rawText.replaceAll("\\s+", "") : "";
                    String snippet = probe.length() > 14 ? probe.substring(0, 14) : probe;
                    int idxA = c.getColumnIndex(Telephony.Sms.ADDRESS);
                    int idxT = c.getColumnIndex(Telephony.Sms.THREAD_ID);
                    int idxB = c.getColumnIndex(Telephony.Sms.BODY);
                    int count = 0;
                    while (c.moveToNext() && count < 80) {
                        count++;
                        String b = idxB >= 0 ? c.getString(idxB) : "";
                        String bn = b != null ? b.replaceAll("\\s+", "") : "";
                        if (snippet.isEmpty() || bn.contains(snippet) || (!bn.isEmpty() && probe.contains(bn.substring(0, Math.min(12, bn.length()))))) {
                            if (sender.isEmpty() && idxA >= 0 && c.getString(idxA) != null) {
                                sender = c.getString(idxA).trim();
                            }
                            if (threadId.isEmpty() && idxT >= 0 && c.getString(idxT) != null) {
                                threadId = c.getString(idxT).trim();
                            }
                            break;
                        }
                    }
                }
            } catch (Exception ignored) {
            } finally {
                if (c != null) c.close();
            }
        }

        String defaultSmsPkg = Telephony.Sms.getDefaultSmsPackage(ctx);
        boolean opened = false;

        // 策略 1：优先用默认短信 App + smsto:<发件号码>（在 iQOO OriginOS / vivo / 小米 / 华为等系统上最稳直达对应会话！）
        if (!sender.isEmpty()) {
            opened = tryStartActivity(ctx, buildSmsUriIntent("smsto:" + sender, defaultSmsPkg));
            if (!opened) {
                opened = tryStartActivity(ctx, buildSmsUriIntent("smsto:" + sender, null));
            }
            if (!opened) {
                opened = tryStartActivity(ctx, buildSmsUriIntent("sms:" + sender, defaultSmsPkg));
            }
        }

        // 策略 2：按系统会话 threadId 直达
        if (!opened && !threadId.isEmpty()) {
            Intent tidIntent = new Intent(Intent.ACTION_VIEW, Uri.parse("content://mms-sms/conversations/" + threadId));
            if (!TextUtils.isEmpty(defaultSmsPkg)) tidIntent.setPackage(defaultSmsPkg);
            tidIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            opened = tryStartActivity(ctx, tidIntent);
        }

        // 策略 3：兜底打开系统默认短信 App
        if (!opened && !TextUtils.isEmpty(defaultSmsPkg)) {
            Intent launch = ctx.getPackageManager().getLaunchIntentForPackage(defaultSmsPkg);
            if (launch != null) {
                launch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                opened = tryStartActivity(ctx, launch);
            }
        }

        JSObject ret = new JSObject();
        ret.put("opened", opened);
        ret.put("sender", sender);
        call.resolve(ret);
    }

    private Intent buildSmsUriIntent(String uriStr, String pkg) {
        Intent intent = new Intent(Intent.ACTION_VIEW, Uri.parse(uriStr));
        if (!TextUtils.isEmpty(pkg)) {
            intent.setPackage(pkg);
        }
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        return intent;
    }

    private boolean tryStartActivity(Context ctx, Intent intent) {
        try {
            ctx.startActivity(intent);
            return true;
        } catch (Exception e) {
            return false;
        }
    }

    @PluginMethod
    public void httpPostJson(PluginCall call) {
        final String urlStr = call.getString("url", "");
        final String bodyStr = call.getString("body", "{}");
        final int timeoutMs = call.getInt("timeoutMs", 45000);
        final JSObject headersObj = call.getObject("headers", new JSObject());

        if (urlStr == null || urlStr.trim().isEmpty()) {
            call.reject("请求地址不能为空");
            return;
        }

        networkExecutor.execute(() -> {
            HttpURLConnection conn = null;
            try {
                URL url = new URL(urlStr.trim());
                conn = (HttpURLConnection) url.openConnection();
                conn.setRequestMethod("POST");
                conn.setConnectTimeout(Math.min(20000, timeoutMs));
                conn.setReadTimeout(timeoutMs);
                conn.setDoInput(true);
                conn.setDoOutput(true);
                conn.setRequestProperty("Content-Type", "application/json; charset=utf-8");
                conn.setRequestProperty("Accept", "application/json");

                if (headersObj != null) {
                    Iterator<String> keys = headersObj.keys();
                    while (keys.hasNext()) {
                        String k = keys.next();
                        String v = headersObj.optString(k, "");
                        if (k != null && !v.isEmpty()) {
                            conn.setRequestProperty(k, v);
                        }
                    }
                }

                byte[] bytes = bodyStr.getBytes(StandardCharsets.UTF_8);
                try (OutputStream os = conn.getOutputStream()) {
                    os.write(bytes);
                    os.flush();
                }

                int status = conn.getResponseCode();
                InputStream is = (status >= 200 && status < 400)
                        ? conn.getInputStream()
                        : conn.getErrorStream();

                StringBuilder sb = new StringBuilder();
                if (is != null) {
                    try (BufferedReader br = new BufferedReader(new InputStreamReader(is, StandardCharsets.UTF_8))) {
                        String line;
                        while ((line = br.readLine()) != null) {
                            sb.append(line);
                        }
                    }
                }

                JSObject ret = new JSObject();
                ret.put("status", status);
                ret.put("body", sb.toString());
                call.resolve(ret);
            } catch (Exception e) {
                call.reject("网络请求异常：" + e.getMessage());
            } finally {
                if (conn != null) conn.disconnect();
            }
        });
    }

    @PluginMethod
    public void setCaptureConfig(PluginCall call) {
        boolean floatingEnabled = call.getBoolean("floatingEnabled", false);
        boolean screenshotWatchEnabled = call.getBoolean("screenshotWatchEnabled", false);
        boolean deleteScreenshotDefault = call.getBoolean("deleteScreenshotDefault", false);
        String zhipuKey = call.getString("zhipuApiKey", null);
        String expenseCatsJson = call.getString("expenseCategoriesJson", null);
        String incomeCatsJson = call.getString("incomeCategoriesJson", null);
        Context ctx = getContext();
        AutoEventStore.saveCaptureConfig(
                ctx,
                floatingEnabled,
                screenshotWatchEnabled,
                deleteScreenshotDefault,
                zhipuKey,
                expenseCatsJson,
                incomeCatsJson
        );
        FloatingCaptureService.syncServiceState(ctx);
        call.resolve();
    }

    @PluginMethod
    public void requestPostNotificationPermission(PluginCall call) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU ||
                ContextCompat.checkSelfPermission(getContext(), Manifest.permission.POST_NOTIFICATIONS)
                        == PackageManager.PERMISSION_GRANTED) {
            JSObject ret = new JSObject();
            ret.put("granted", true);
            call.resolve(ret);
            return;
        }
        requestPermissionForAlias("postNotifications", call, "postNotificationsCallback");
    }

    @PermissionCallback
    private void postNotificationsCallback(PluginCall call) {
        boolean granted = Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU ||
                ContextCompat.checkSelfPermission(getContext(), Manifest.permission.POST_NOTIFICATIONS)
                        == PackageManager.PERMISSION_GRANTED;
        JSObject ret = new JSObject();
        ret.put("granted", granted);
        call.resolve(ret);
    }

    @PluginMethod
    public void scheduleReminder(PluginCall call) {
        String id = call.getString("id", "");
        String title = call.getString("title", "行程提醒");
        String body = call.getString("body", "");
        Long triggerAtObj = call.getLong("triggerAtMs", 0L);
        long triggerAtMs = triggerAtObj != null ? triggerAtObj : 0L;
        boolean isAlarm = call.getBoolean("isAlarm", false);

        boolean ok = ScheduleAlarmReceiver.scheduleReminder(
                getContext().getApplicationContext(),
                id,
                title,
                body,
                triggerAtMs,
                isAlarm
        );
        JSObject ret = new JSObject();
        ret.put("scheduled", ok);
        call.resolve(ret);
    }

    @PluginMethod
    public void cancelReminder(PluginCall call) {
        String id = call.getString("id", "");
        ScheduleAlarmReceiver.cancelReminder(getContext().getApplicationContext(), id);
        call.resolve();
    }

    @PluginMethod
    public void triggerFloatingCaptureNow(PluginCall call) {
        FloatingCaptureService.triggerCaptureNow(getContext());
        call.resolve();
    }

    @PluginMethod
    public void scanLatestScreenshotNow(PluginCall call) {
        FloatingCaptureService.scanLatestScreenshotManually(getContext());
        call.resolve();
    }

    @PluginMethod
    public void getCaptureDiagnostics(PluginCall call) {
        Context ctx = getContext();
        FloatingCaptureService svc = FloatingCaptureService.instance;
        JSObject ret = new JSObject();
        ret.put("serviceRunning", svc != null);
        ret.put("watchedDirsCount", svc != null ? svc.getWatchedDirCount() : 0);
        ret.put("mediaObserverActive", svc != null && svc.isMediaObserverActive());
        ret.put("screenshotWatchEnabled", AutoEventStore.isScreenshotWatchEnabled(ctx));
        ret.put("hasMediaPermission", FloatingCaptureService.hasMediaImagesPermission(ctx));
        ret.put("hasOverlayPermission", Settings.canDrawOverlays(ctx));
        JSONArray logs = AutoEventStore.getCaptureLogs(ctx);
        JSArray outLogs = new JSArray();
        for (int i = 0; i < logs.length(); i++) {
            outLogs.put(logs.optString(i, ""));
        }
        ret.put("logs", outLogs);
        call.resolve(ret);
    }

    @PluginMethod
    public void startLanServer(PluginCall call) {
        final String mode = call.getString("mode", "sync");
        final String deviceName = call.getString("deviceName", "Member");
        final String groupId = call.getString("groupId", "");
        final String groupSecret = call.getString("groupSecret", "");
        final String invitePin = call.getString("invitePin", "");
        final String invitePayloadJson = call.getString("invitePayloadJson", "{}");
        final String syncPayloadJson = call.getString("syncPayloadJson", "{}");

        networkExecutor.execute(() -> {
            try {
                JSONObject started = lanSyncServer.start(
                        mode,
                        deviceName,
                        groupId,
                        groupSecret,
                        invitePin,
                        invitePayloadJson,
                        syncPayloadJson
                );
                call.resolve(JSObject.fromJSONObject(started));
            } catch (Exception e) {
                call.reject("启动局域网服务失败：" + e.getMessage());
            }
        });
    }

    @PluginMethod
    public void stopLanServer(PluginCall call) {
        if (lanSyncServer != null) {
            lanSyncServer.stop();
        }
        call.resolve();
    }

    @PluginMethod
    public void discoverLanPeers(PluginCall call) {
        int timeoutMs = call.getInt("timeoutMs", 3500);
        lanSyncServer.discoverPeers(timeoutMs, peers -> {
            JSArray arr = new JSArray();
            for (int i = 0; i < peers.length(); i++) {
                JSONObject o = peers.optJSONObject(i);
                if (o != null) {
                    try {
                        arr.put(JSObject.fromJSONObject(o));
                    } catch (Exception ignored) {
                    }
                }
            }
            JSObject ret = new JSObject();
            ret.put("peers", arr);
            call.resolve(ret);
        });
    }

    @PluginMethod
    public void consumeLanIncomingSync(PluginCall call) {
        JSONArray pending = AutoEventStore.consumeLanSyncBatches(getContext());
        JSArray out = new JSArray();
        for (int i = 0; i < pending.length(); i++) {
            JSONObject obj = pending.optJSONObject(i);
            if (obj != null) {
                try {
                    out.put(JSObject.fromJSONObject(obj));
                } catch (Exception ignored) {
                }
            }
        }
        JSObject ret = new JSObject();
        ret.put("batches", out);
        call.resolve(ret);
    }

    @PluginMethod
    public void checkBiometricAvailable(PluginCall call) {
        Context ctx = getContext();
        BiometricManager bm = BiometricManager.from(ctx);
        int authenticators = Build.VERSION.SDK_INT >= Build.VERSION_CODES.R
                ? (BiometricManager.Authenticators.BIOMETRIC_STRONG
                    | BiometricManager.Authenticators.BIOMETRIC_WEAK
                    | BiometricManager.Authenticators.DEVICE_CREDENTIAL)
                : (BiometricManager.Authenticators.BIOMETRIC_WEAK
                    | BiometricManager.Authenticators.DEVICE_CREDENTIAL);

        int status = bm.canAuthenticate(authenticators);
        JSObject ret = new JSObject();
        switch (status) {
            case BiometricManager.BIOMETRIC_SUCCESS:
                ret.put("available", true);
                ret.put("statusText", "已检测到可用指纹/生物识别硬件");
                break;
            case BiometricManager.BIOMETRIC_ERROR_NONE_ENROLLED:
                ret.put("available", false);
                ret.put("statusText", "手机尚未录入指纹，请先在系统设置中录入指纹");
                break;
            case BiometricManager.BIOMETRIC_ERROR_NO_HARDWARE:
                ret.put("available", false);
                ret.put("statusText", "当前设备不支持指纹/生物识别硬件");
                break;
            case BiometricManager.BIOMETRIC_ERROR_HW_UNAVAILABLE:
                ret.put("available", false);
                ret.put("statusText", "指纹传感器暂时不可用，请稍后再试");
                break;
            default:
                ret.put("available", false);
                ret.put("statusText", "生物识别不可用（状态码：" + status + "）");
                break;
        }
        call.resolve(ret);
    }

    @PluginMethod
    public void authenticateBiometric(PluginCall call) {
        final String title = call.getString("title", "时光记本身份验证");
        final String subtitle = call.getString("subtitle", "请验证本人指纹以继续");

        if (!(getActivity() instanceof FragmentActivity)) {
            JSObject ret = new JSObject();
            ret.put("authenticated", false);
            ret.put("error", "当前页面环境不支持生物识别弹窗");
            call.resolve(ret);
            return;
        }

        final FragmentActivity activity = (FragmentActivity) getActivity();
        final AtomicBoolean resolved = new AtomicBoolean(false);

        activity.runOnUiThread(() -> {
            try {
                Executor executor = ContextCompat.getMainExecutor(activity);
                BiometricPrompt prompt = new BiometricPrompt(
                        activity,
                        executor,
                        new BiometricPrompt.AuthenticationCallback() {
                            @Override
                            public void onAuthenticationSucceeded(@NonNull BiometricPrompt.AuthenticationResult result) {
                                super.onAuthenticationSucceeded(result);
                                if (resolved.compareAndSet(false, true)) {
                                    JSObject ret = new JSObject();
                                    ret.put("authenticated", true);
                                    call.resolve(ret);
                                }
                            }

                            @Override
                            public void onAuthenticationError(int errorCode, @NonNull CharSequence errString) {
                                super.onAuthenticationError(errorCode, errString);
                                if (resolved.compareAndSet(false, true)) {
                                    JSObject ret = new JSObject();
                                    ret.put("authenticated", false);
                                    ret.put("error", errString != null ? errString.toString() : "验证已取消");
                                    call.resolve(ret);
                                }
                            }

                            @Override
                            public void onAuthenticationFailed() {
                                super.onAuthenticationFailed();
                            }
                        }
                );

                BiometricPrompt.PromptInfo.Builder builder = new BiometricPrompt.PromptInfo.Builder()
                        .setTitle(title)
                        .setSubtitle(subtitle);

                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                    builder.setAllowedAuthenticators(
                            BiometricManager.Authenticators.BIOMETRIC_STRONG
                                    | BiometricManager.Authenticators.BIOMETRIC_WEAK
                                    | BiometricManager.Authenticators.DEVICE_CREDENTIAL
                    );
                } else {
                    builder.setDeviceCredentialAllowed(true);
                }

                prompt.authenticate(builder.build());
            } catch (Exception e) {
                if (resolved.compareAndSet(false, true)) {
                    JSObject ret = new JSObject();
                    ret.put("authenticated", false);
                    ret.put("error", "调起指纹失败：" + e.getMessage());
                    call.resolve(ret);
                }
            }
        });
    }

    /**
     * 使用系统外部浏览器/下载器打开链接（用于下载新版 APK 或外链，绕过 WebView target=_blank 限制）
     */
    @PluginMethod
    public void openExternalUrl(PluginCall call) {
        String url = call.getString("url", "");
        if (TextUtils.isEmpty(url)) {
            call.reject("链接不能为空");
            return;
        }
        try {
            Intent intent = new Intent(Intent.ACTION_VIEW, Uri.parse(url.trim()));
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(intent);
            JSObject ret = new JSObject();
            ret.put("opened", true);
            call.resolve(ret);
        } catch (Exception e) {
            call.reject("打开外部链接失败：" + e.getMessage());
        }
    }

    @PluginMethod
    public void canInstallPackages(PluginCall call) {
        boolean granted = Build.VERSION.SDK_INT < Build.VERSION_CODES.O
                || getContext().getPackageManager().canRequestPackageInstalls();
        JSObject ret = new JSObject();
        ret.put("granted", granted);
        call.resolve(ret);
    }

    @PluginMethod
    public void openInstallPermissionSettings(PluginCall call) {
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                Intent intent = new Intent(
                        Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                        Uri.parse("package:" + getContext().getPackageName())
                );
                intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                getContext().startActivity(intent);
            }
            JSObject ret = new JSObject();
            ret.put("opened", true);
            call.resolve(ret);
        } catch (Exception e) {
            call.reject("无法打开安装权限设置：" + e.getMessage());
        }
    }

    @PluginMethod
    public void cancelApkDownload(PluginCall call) {
        apkDownloadCancelled.set(true);
        HttpURLConnection conn = activeApkConn.getAndSet(null);
        if (conn != null) {
            try {
                conn.disconnect();
            } catch (Exception ignored) {
            }
        }
        call.resolve();
    }

    /**
     * 应用内多线路加速流式下载 APK：
     * - 自动轮询多条国内高速镜像 + 官方直链；
     * - 手动处理跨协议 301/302/307/308 重定向；
     * - 首块校验 ZIP/APK 魔数 PK\x03\x04（瞬间拦截报错 HTML 页并秒切下一线路）；
     * - 边下边算 SHA-256 防篡改校验，并通过 apkDownloadProgress 实时回传进度与网速！
     */
    @PluginMethod
    public void downloadApkUpdate(PluginCall call) {
        final JSArray urlsArr = call.getArray("urls");
        final JSArray labelsArr = call.getArray("labels");
        final String rawFileName = call.getString("fileName", "TimeBook-update.apk");
        final String expectedSha256 = call.getString("expectedSha256", "").trim().toLowerCase(Locale.US);
        final long expectedSize = call.getLong("expectedSize", 0L);

        final List<String> urlList = new ArrayList<>();
        final List<String> labelList = new ArrayList<>();
        if (urlsArr != null) {
            for (int i = 0; i < urlsArr.length(); i++) {
                String u = urlsArr.optString(i, "").trim();
                if (!u.isEmpty()) {
                    urlList.add(u);
                    String lbl = (labelsArr != null && i < labelsArr.length())
                            ? labelsArr.optString(i, "加速线路 " + (i + 1))
                            : "加速线路 " + (i + 1);
                    labelList.add(lbl);
                }
            }
        }
        if (urlList.isEmpty()) {
            call.reject("未提供有效的安装包下载地址");
            return;
        }

        final String safeFileName = rawFileName.replaceAll("[^a-zA-Z0-9._-]", "_");
        final String finalFileName = safeFileName.endsWith(".apk") ? safeFileName : (safeFileName + ".apk");

        apkDownloadCancelled.set(false);

        networkExecutor.execute(() -> {
            Context ctx = getContext();
            File updateDir = new File(ctx.getCacheDir(), "updates");
            if (!updateDir.exists()) updateDir.mkdirs();

            File targetApk = new File(updateDir, finalFileName);
            File partFile = new File(updateDir, finalFileName + ".part");

            // 清理其它旧版本安装包缓存，不占手机空间
            File[] existingFiles = updateDir.listFiles();
            if (existingFiles != null) {
                for (File f : existingFiles) {
                    if (!f.getName().equals(finalFileName) && !f.getName().equals(partFile.getName())) {
                        //noinspection ResultOfMethodCallIgnored
                        f.delete();
                    }
                }
            }

            // 如果之前已完整下好且 SHA-256 100% 匹配，直接复用缓存秒装！
            if (targetApk.exists() && targetApk.length() > 1_000_000L) {
                try {
                    String cachedSha = computeFileSha256(targetApk);
                    boolean validCache = expectedSha256.isEmpty()
                            ? (expectedSize <= 0 || targetApk.length() == expectedSize)
                            : cachedSha.equalsIgnoreCase(expectedSha256);
                    if (validCache) {
                        emitApkProgress("done", 100, targetApk.length(), targetApk.length(), 0L, 0, urlList.size(), "已缓存安装包");
                        JSObject ret = new JSObject();
                        ret.put("downloaded", true);
                        ret.put("filePath", targetApk.getAbsolutePath());
                        ret.put("sha256", cachedSha);
                        ret.put("nodeLabel", "本地缓存（秒装）");
                        ret.put("bytes", targetApk.length());
                        call.resolve(ret);
                        return;
                    }
                } catch (Exception ignored) {
                }
                //noinspection ResultOfMethodCallIgnored
                targetApk.delete();
            }

            String lastErr = "网络连接失败";
            for (int i = 0; i < urlList.size(); i++) {
                if (apkDownloadCancelled.get()) {
                    //noinspection ResultOfMethodCallIgnored
                    partFile.delete();
                    call.reject("已取消下载");
                    return;
                }

                String urlStr = urlList.get(i);
                String nodeLabel = labelList.get(i);
                emitApkProgress(i == 0 ? "connecting" : "switching", 0, 0L, expectedSize, 0L, i + 1, urlList.size(), nodeLabel);

                HttpURLConnection conn = null;
                try {
                    conn = openConnectionFollowRedirects(urlStr, 9500, 18000);
                    activeApkConn.set(conn);
                    int code = conn.getResponseCode();
                    if (code < 200 || code >= 300) {
                        lastErr = nodeLabel + " 返回状态 " + code;
                        continue;
                    }

                    long contentLen = conn.getContentLengthLong();
                    long totalBytes = contentLen > 0 ? contentLen : expectedSize;

                    if (partFile.exists()) {
                        //noinspection ResultOfMethodCallIgnored
                        partFile.delete();
                    }

                    MessageDigest sha = MessageDigest.getInstance("SHA-256");
                    long downloaded = 0L;
                    long lastEmitMs = System.currentTimeMillis();
                    long lastEmitBytes = 0L;
                    boolean magicChecked = false;
                    byte[] magicBuf = new byte[4];
                    int magicFilled = 0;

                    try (InputStream is = conn.getInputStream();
                         FileOutputStream fos = new FileOutputStream(partFile)) {
                        byte[] buf = new byte[32768];
                        int read;
                        while ((read = is.read(buf)) != -1) {
                            if (apkDownloadCancelled.get()) {
                                throw new InterruptedException("CANCELLED");
                            }
                            if (!magicChecked) {
                                int copyLen = Math.min(4 - magicFilled, read);
                                System.arraycopy(buf, 0, magicBuf, magicFilled, copyLen);
                                magicFilled += copyLen;
                                if (magicFilled == 4) {
                                    // APK 本质为 ZIP 文件，首 4 字节必为 50 4B 03 04，立即拦截代理 HTML 报错页！
                                    if (magicBuf[0] != 0x50 || magicBuf[1] != 0x4B
                                            || magicBuf[2] != 0x03 || magicBuf[3] != 0x04) {
                                        throw new Exception("该线路返回了非安装包内容，已自动切换下一高速通道");
                                    }
                                    magicChecked = true;
                                }
                            }

                            fos.write(buf, 0, read);
                            sha.update(buf, 0, read);
                            downloaded += read;

                            long nowMs = System.currentTimeMillis();
                            long diffMs = nowMs - lastEmitMs;
                            if (diffMs >= 220) {
                                long speed = (long) (((downloaded - lastEmitBytes) * 1000.0) / Math.max(1L, diffMs));
                                int pct = totalBytes > 0
                                        ? (int) Math.min(99L, (downloaded * 100L) / totalBytes)
                                        : 0;
                                emitApkProgress("downloading", pct, downloaded, totalBytes, speed, i + 1, urlList.size(), nodeLabel);
                                lastEmitMs = nowMs;
                                lastEmitBytes = downloaded;
                            }
                        }
                        fos.flush();
                    }

                    if (!magicChecked || downloaded < 1_000_000L) {
                        throw new Exception("安装包下载不完整");
                    }

                    emitApkProgress("verifying", 99, downloaded, Math.max(downloaded, totalBytes), 0L, i + 1, urlList.size(), nodeLabel);
                    String actualSha = bytesToHex(sha.digest());

                    if (!expectedSha256.isEmpty() && !actualSha.equalsIgnoreCase(expectedSha256)) {
                        //noinspection ResultOfMethodCallIgnored
                        partFile.delete();
                        lastErr = "安全校验未通过（SHA-256 不匹配），已自动切换线路重试";
                        continue;
                    }

                    if (targetApk.exists()) {
                        //noinspection ResultOfMethodCallIgnored
                        targetApk.delete();
                    }
                    if (!partFile.renameTo(targetApk)) {
                        throw new Exception("写入更新包缓存失败");
                    }

                    emitApkProgress("done", 100, downloaded, downloaded, 0L, i + 1, urlList.size(), nodeLabel);
                    JSObject ret = new JSObject();
                    ret.put("downloaded", true);
                    ret.put("filePath", targetApk.getAbsolutePath());
                    ret.put("sha256", actualSha);
                    ret.put("nodeLabel", nodeLabel);
                    ret.put("bytes", downloaded);
                    call.resolve(ret);
                    return;
                } catch (InterruptedException ie) {
                    //noinspection ResultOfMethodCallIgnored
                    partFile.delete();
                    call.reject("已取消下载");
                    return;
                } catch (Exception e) {
                    //noinspection ResultOfMethodCallIgnored
                    partFile.delete();
                    lastErr = nodeLabel + "：" + (e.getMessage() != null ? e.getMessage() : "连接超时");
                } finally {
                    activeApkConn.compareAndSet(conn, null);
                    if (conn != null) {
                        try {
                            conn.disconnect();
                        } catch (Exception ignored) {
                        }
                    }
                }
            }

            call.reject("所有加速线路均下载失败（" + lastErr + "），请稍后重试或换用其他网络");
        });
    }

    /**
     * 通过 FileProvider 安全调起安卓系统原生安装确认弹窗，用户点「安装」即可无损升级！
     */
    @PluginMethod
    public void installDownloadedApk(PluginCall call) {
        String filePath = call.getString("filePath", "");
        if (TextUtils.isEmpty(filePath)) {
            call.reject("安装包路径不能为空");
            return;
        }
        Context ctx = getContext();
        File apkFile = new File(filePath);
        if (!apkFile.exists() || !apkFile.isFile()) {
            call.reject("安装包不存在或已被系统清理，请重新下载");
            return;
        }

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
                && !ctx.getPackageManager().canRequestPackageInstalls()) {
            JSObject ret = new JSObject();
            ret.put("started", false);
            ret.put("needsPermission", true);
            call.resolve(ret);
            return;
        }

        try {
            Uri apkUri = FileProvider.getUriForFile(
                    ctx,
                    ctx.getPackageName() + ".fileprovider",
                    apkFile
            );
            Intent intent = new Intent(Intent.ACTION_VIEW);
            intent.setDataAndType(apkUri, "application/vnd.android.package-archive");
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            ctx.startActivity(intent);

            JSObject ret = new JSObject();
            ret.put("started", true);
            ret.put("needsPermission", false);
            call.resolve(ret);
        } catch (Exception e) {
            call.reject("调起系统安装界面失败：" + e.getMessage());
        }
    }

    private void emitApkProgress(
            String phase,
            int percent,
            long downloadedBytes,
            long totalBytes,
            long speedBytesPerSec,
            int nodeIndex,
            int nodeCount,
            String nodeLabel
    ) {
        JSObject payload = new JSObject();
        payload.put("phase", phase);
        payload.put("percent", percent);
        payload.put("downloadedBytes", downloadedBytes);
        payload.put("totalBytes", totalBytes);
        payload.put("speedBytesPerSec", speedBytesPerSec);
        payload.put("nodeIndex", nodeIndex);
        payload.put("nodeCount", nodeCount);
        payload.put("nodeLabel", nodeLabel);
        notifyListeners("apkDownloadProgress", payload);
    }

    private HttpURLConnection openConnectionFollowRedirects(String initialUrl, int connectMs, int readMs) throws Exception {
        String current = initialUrl;
        for (int hops = 0; hops < 6; hops++) {
            URL url = new URL(current);
            HttpURLConnection conn = (HttpURLConnection) url.openConnection();
            conn.setInstanceFollowRedirects(false);
            conn.setRequestMethod("GET");
            conn.setConnectTimeout(connectMs);
            conn.setReadTimeout(readMs);
            conn.setRequestProperty("User-Agent", "TimeBook-Android/2.2.0");
            conn.setRequestProperty("Accept", "*/*");
            int code = conn.getResponseCode();
            if (code == HttpURLConnection.HTTP_MOVED_PERM
                    || code == HttpURLConnection.HTTP_MOVED_TEMP
                    || code == HttpURLConnection.HTTP_SEE_OTHER
                    || code == 307
                    || code == 308) {
                String loc = conn.getHeaderField("Location");
                conn.disconnect();
                if (TextUtils.isEmpty(loc)) {
                    throw new Exception("重定向地址为空");
                }
                current = new URL(url, loc).toString();
                continue;
            }
            return conn;
        }
        throw new Exception("重定向次数过多");
    }

    private String computeFileSha256(File file) throws Exception {
        MessageDigest sha = MessageDigest.getInstance("SHA-256");
        try (FileInputStream fis = new FileInputStream(file)) {
            byte[] buf = new byte[32768];
            int n;
            while ((n = fis.read(buf)) != -1) {
                sha.update(buf, 0, n);
            }
        }
        return bytesToHex(sha.digest());
    }

    private String bytesToHex(byte[] bytes) {
        StringBuilder sb = new StringBuilder(bytes.length * 2);
        for (byte b : bytes) {
            sb.append(String.format(Locale.US, "%02x", b));
        }
        return sb.toString();
    }

    /**
     * 原生 HTTPS GET（用于检查 GitHub Releases 更新等，绕过 WebView CORS）
     */
    @PluginMethod
    public void httpGetText(PluginCall call) {
        final String targetUrl = call.getString("url", "");
        final int timeoutMs = call.getInt("timeoutMs", 15000);
        if (TextUtils.isEmpty(targetUrl)) {
            call.reject("URL 不能为空");
            return;
        }
        networkExecutor.execute(() -> {
            HttpURLConnection conn = null;
            try {
                URL url = new URL(targetUrl);
                conn = (HttpURLConnection) url.openConnection();
                conn.setRequestMethod("GET");
                conn.setConnectTimeout(timeoutMs);
                conn.setReadTimeout(timeoutMs);
                conn.setRequestProperty("Accept", "application/vnd.github+json, application/json");
                conn.setRequestProperty("User-Agent", "TimeBook-Android/5.21");
                int code = conn.getResponseCode();
                InputStream stream = (code >= 200 && code < 400) ? conn.getInputStream() : conn.getErrorStream();
                StringBuilder sb = new StringBuilder();
                if (stream != null) {
                    try (BufferedReader br = new BufferedReader(new InputStreamReader(stream, StandardCharsets.UTF_8))) {
                        String line;
                        while ((line = br.readLine()) != null) {
                            sb.append(line).append('\n');
                        }
                    }
                }
                JSObject ret = new JSObject();
                ret.put("status", code);
                ret.put("body", sb.toString());
                call.resolve(ret);
            } catch (Exception e) {
                call.reject("网络请求失败：" + e.getMessage());
            } finally {
                if (conn != null) conn.disconnect();
            }
        });
    }

    /**
     * 将手绘日记高清画报保存到手机相册（Pictures/TimeBook/）
     */
    @PluginMethod
    public void saveImageToGallery(PluginCall call) {
        final String base64Raw = call.getString("base64Data", "");
        final String fileName = call.getString("fileName", "timebook_diary_" + System.currentTimeMillis() + ".png");
        if (TextUtils.isEmpty(base64Raw)) {
            call.reject("图片数据为空");
            return;
        }
        networkExecutor.execute(() -> {
            try {
                String cleanB64 = base64Raw;
                int comma = cleanB64.indexOf(',');
                if (comma >= 0) cleanB64 = cleanB64.substring(comma + 1);
                byte[] bytes = Base64.decode(cleanB64, Base64.DEFAULT);
                boolean isJpg = fileName.toLowerCase().endsWith(".jpg") || fileName.toLowerCase().endsWith(".jpeg");
                String mime = isJpg ? "image/jpeg" : "image/png";

                Context ctx = getContext();
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    ContentValues values = new ContentValues();
                    values.put(MediaStore.Images.Media.DISPLAY_NAME, fileName);
                    values.put(MediaStore.Images.Media.MIME_TYPE, mime);
                    values.put(MediaStore.Images.Media.RELATIVE_PATH, Environment.DIRECTORY_PICTURES + "/TimeBook");
                    values.put(MediaStore.Images.Media.IS_PENDING, 1);
                    Uri uri = ctx.getContentResolver().insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, values);
                    if (uri == null) {
                        call.reject("创建相册文件失败");
                        return;
                    }
                    try (OutputStream os = ctx.getContentResolver().openOutputStream(uri)) {
                        if (os == null) throw new Exception("无法写入相册输出流");
                        os.write(bytes);
                        os.flush();
                    }
                    values.clear();
                    values.put(MediaStore.Images.Media.IS_PENDING, 0);
                    ctx.getContentResolver().update(uri, values, null, null);
                } else {
                    File dir = new File(Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_PICTURES), "TimeBook");
                    if (!dir.exists()) dir.mkdirs();
                    File outFile = new File(dir, fileName);
                    try (FileOutputStream fos = new FileOutputStream(outFile)) {
                        fos.write(bytes);
                        fos.flush();
                    }
                    Intent scan = new Intent(Intent.ACTION_MEDIA_SCANNER_SCAN_FILE, Uri.fromFile(outFile));
                    ctx.sendBroadcast(scan);
                }
                JSObject ret = new JSObject();
                ret.put("saved", true);
                ret.put("path", "Pictures/TimeBook/" + fileName);
                call.resolve(ret);
            } catch (Exception e) {
                call.reject("保存相册失败：" + e.getMessage());
            }
        });
    }

    /**
     * 调起 Android 原生系统彩色打印/导出 PDF 服务（支持单页或整本多页绘本彩印）
     */
    @PluginMethod
    public void printDiaryImages(PluginCall call) {
        final JSArray arr = call.getArray("imagesBase64");
        final String jobName = call.getString("jobName", "时光记本·手绘日记");
        final String paperSize = call.getString("paperSize", "A4");
        if (arr == null || arr.length() == 0) {
            call.reject("没有可打印的日记页");
            return;
        }
        final List<String> b64Pages = new ArrayList<>();
        for (int i = 0; i < arr.length(); i++) {
            String item = arr.optString(i, "");
            if (!TextUtils.isEmpty(item)) b64Pages.add(item);
        }
        if (b64Pages.isEmpty()) {
            call.reject("图片页面为空");
            return;
        }

        if (getActivity() == null) {
            call.reject("当前页面无法调起系统打印");
            return;
        }

        final PrintAttributes.MediaSize resolvedMediaSize;
        if ("A5".equalsIgnoreCase(paperSize)) {
            resolvedMediaSize = PrintAttributes.MediaSize.ISO_A5;
        } else if ("B5".equalsIgnoreCase(paperSize)) {
            resolvedMediaSize = PrintAttributes.MediaSize.JIS_B5;
        } else if ("A6".equalsIgnoreCase(paperSize)) {
            resolvedMediaSize = PrintAttributes.MediaSize.ISO_A6;
        } else {
            resolvedMediaSize = PrintAttributes.MediaSize.ISO_A4;
        }

        getActivity().runOnUiThread(() -> {
            try {
                PrintManager pm = (PrintManager) getActivity().getSystemService(Context.PRINT_SERVICE);
                if (pm == null) {
                    call.reject("当前设备未开启系统打印服务");
                    return;
                }
                PrintAttributes attrs = new PrintAttributes.Builder()
                        .setColorMode(PrintAttributes.COLOR_MODE_COLOR)
                        .setMediaSize(resolvedMediaSize)
                        .setMinMargins(PrintAttributes.Margins.NO_MARGINS)
                        .build();

                PrintDocumentAdapter adapter = new PrintDocumentAdapter() {
                    private PrintAttributes currentAttrs;

                    @Override
                    public void onLayout(
                            PrintAttributes oldAttributes,
                            PrintAttributes newAttributes,
                            CancellationSignal cancellationSignal,
                            LayoutResultCallback callback,
                            Bundle extras
                    ) {
                        this.currentAttrs = newAttributes;
                        if (cancellationSignal.isCanceled()) {
                            callback.onLayoutCancelled();
                            return;
                        }
                        PrintDocumentInfo info = new PrintDocumentInfo.Builder(jobName + ".pdf")
                                .setContentType(PrintDocumentInfo.CONTENT_TYPE_DOCUMENT)
                                .setPageCount(b64Pages.size())
                                .build();
                        callback.onLayoutFinished(info, true);
                    }

                    @Override
                    public void onWrite(
                            PageRange[] pages,
                            ParcelFileDescriptor destination,
                            CancellationSignal cancellationSignal,
                            WriteResultCallback callback
                    ) {
                        PrintedPdfDocument pdf = new PrintedPdfDocument(getActivity(), currentAttrs);
                        try {
                            Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG | Paint.FILTER_BITMAP_FLAG);
                            for (int i = 0; i < b64Pages.size(); i++) {
                                if (cancellationSignal.isCanceled()) {
                                    callback.onWriteCancelled();
                                    return;
                                }
                                String raw = b64Pages.get(i);
                                int comma = raw.indexOf(',');
                                if (comma >= 0) raw = raw.substring(comma + 1);
                                byte[] bytes = Base64.decode(raw, Base64.DEFAULT);
                                Bitmap bmp = BitmapFactory.decodeByteArray(bytes, 0, bytes.length);
                                if (bmp == null) continue;

                                PdfDocument.Page page = pdf.startPage(i);
                                Canvas canvas = page.getCanvas();
                                canvas.drawColor(Color.WHITE);
                                int cw = canvas.getWidth();
                                int ch = canvas.getHeight();
                                float scale = Math.min((float) cw / bmp.getWidth(), (float) ch / bmp.getHeight());
                                int dw = Math.round(bmp.getWidth() * scale);
                                int dh = Math.round(bmp.getHeight() * scale);
                                int left = (cw - dw) / 2;
                                int top = (ch - dh) / 2;
                                Rect dst = new Rect(left, top, left + dw, top + dh);
                                canvas.drawBitmap(bmp, null, dst, paint);
                                pdf.finishPage(page);
                                bmp.recycle();
                            }
                            try (FileOutputStream fos = new FileOutputStream(destination.getFileDescriptor())) {
                                pdf.writeTo(fos);
                            }
                            callback.onWriteFinished(new PageRange[]{PageRange.ALL_PAGES});
                        } catch (Exception e) {
                            callback.onWriteFailed(e.getMessage());
                        } finally {
                            pdf.close();
                        }
                    }
                };

                pm.print(jobName, adapter, attrs);
                JSObject ret = new JSObject();
                ret.put("started", true);
                call.resolve(ret);
            } catch (Exception e) {
                call.reject("调起彩印服务失败：" + e.getMessage());
            }
        });
    }

    /**
     * 将导出的 CSV / Excel / Markdown / JSON / TXT 账单文档写入手机「Download/TimeBook」目录
     */
    @PluginMethod
    public void saveDocumentToDownloads(PluginCall call) {
        String fileName = call.getString("fileName", "时光记本_账单导出.csv");
        String contentBase64 = call.getString("contentBase64", "");
        String mimeType = call.getString("mimeType", "text/csv");
        if (TextUtils.isEmpty(contentBase64)) {
            call.reject("导出内容为空");
            return;
        }
        try {
            byte[] data = Base64.decode(contentBase64, Base64.DEFAULT);
            Context ctx = getContext();
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                android.content.ContentValues values = new android.content.ContentValues();
                values.put(MediaStore.Downloads.DISPLAY_NAME, fileName);
                values.put(MediaStore.Downloads.MIME_TYPE, mimeType);
                values.put(MediaStore.Downloads.RELATIVE_PATH, android.os.Environment.DIRECTORY_DOWNLOADS + "/TimeBook");
                values.put(MediaStore.Downloads.IS_PENDING, 1);

                android.net.Uri uri = ctx.getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values);
                if (uri == null) {
                    call.reject("无法创建下载文件");
                    return;
                }
                try (java.io.OutputStream os = ctx.getContentResolver().openOutputStream(uri)) {
                    if (os != null) {
                        os.write(data);
                        os.flush();
                    }
                }
                values.clear();
                values.put(MediaStore.Downloads.IS_PENDING, 0);
                ctx.getContentResolver().update(uri, values, null, null);

                JSObject ret = new JSObject();
                ret.put("saved", true);
                ret.put("path", "Download/TimeBook/" + fileName);
                call.resolve(ret);
            } else {
                java.io.File dir = new java.io.File(
                        android.os.Environment.getExternalStoragePublicDirectory(android.os.Environment.DIRECTORY_DOWNLOADS),
                        "TimeBook"
                );
                if (!dir.exists()) dir.mkdirs();
                java.io.File out = new java.io.File(dir, fileName);
                try (FileOutputStream fos = new FileOutputStream(out)) {
                    fos.write(data);
                    fos.flush();
                }
                JSObject ret = new JSObject();
                ret.put("saved", true);
                ret.put("path", out.getAbsolutePath());
                call.resolve(ret);
            }
        } catch (Exception e) {
            call.reject("保存导出文件失败：" + e.getMessage());
        }
    }

    private boolean hasSmsPermission(Context ctx) {
        return ContextCompat.checkSelfPermission(ctx, Manifest.permission.READ_SMS)
                == PackageManager.PERMISSION_GRANTED;
    }

    private boolean isNotificationListenerEnabled(Context ctx) {
        String flat = Settings.Secure.getString(ctx.getContentResolver(), "enabled_notification_listeners");
        if (TextUtils.isEmpty(flat)) return false;
        ComponentName cn = new ComponentName(ctx, LedgerNotificationService.class);
        return flat.contains(cn.flattenToString()) || flat.contains(ctx.getPackageName());
    }

    private boolean isIgnoringBatteryOptimizations(Context ctx) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.M) return true;
        PowerManager pm = (PowerManager) ctx.getSystemService(Context.POWER_SERVICE);
        return pm != null && pm.isIgnoringBatteryOptimizations(ctx.getPackageName());
    }
}
