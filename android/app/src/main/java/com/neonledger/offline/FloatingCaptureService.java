package com.neonledger.offline;

import android.Manifest;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.Service;
import android.content.ContentUris;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.pm.ServiceInfo;
import android.database.ContentObserver;
import android.database.Cursor;
import android.graphics.Bitmap;
import android.graphics.Color;
import android.graphics.PixelFormat;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.os.FileObserver;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;
import android.provider.MediaStore;
import android.provider.Settings;
import android.text.Editable;
import android.text.InputType;
import android.text.TextUtils;
import android.text.TextWatcher;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.view.WindowManager;
import android.widget.Button;
import android.widget.CheckBox;
import android.widget.EditText;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import android.widget.Toast;

import androidx.core.content.ContextCompat;

import java.io.File;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * 三指截屏自动识账 + 顶部智能审核弹窗服务（v3.7）：
 * - 平时屏幕零常驻悬浮条；
 * - 审核弹窗点击「🏷 分类」在原位紧凑展开最多 7 个用户常用分类 + 第 8 格「更多 +」；
 * - 点击「更多 +」在屏幕中央弹出全分类搜索 & 新建自定义分类窗口，新建即用并永久同步回主 APP。
 */
public class FloatingCaptureService extends Service {

    public static volatile FloatingCaptureService instance = null;

    public static final String ACTION_REFRESH = "com.neonledger.action.REFRESH_FLOAT";
    public static final String ACTION_TRIGGER_CAPTURE = "com.neonledger.action.TRIGGER_CAPTURE";
    public static final String ACTION_MANUAL_TEST_LATEST = "com.neonledger.action.MANUAL_TEST_LATEST";
    public static final String ACTION_PROCESS_URI = "com.neonledger.action.PROCESS_URI";
    public static final String EXTRA_IMAGE_URI = "extra_image_uri";
    public static final String EXTRA_ALLOW_DELETE = "extra_allow_delete";

    private static final String CHANNEL_ID = "neon_ledger_float_channel_v2";
    private static final int FOREGROUND_ID = 20261;

    private WindowManager wm;
    private View reviewPopupView;
    private View moreCategoryDialogView;
    private View scanningToastView;

    private ContentObserver screenshotObserver;
    private final List<FileObserver> fileObservers = new ArrayList<>();
    /** 双通道去重表：key 为 "id:<mediaId>" 或 "name:<lowercaseFileName>"，value 为处理时间戳 */
    private final ConcurrentHashMap<String, Long> handledScreenshotKeys = new ConcurrentHashMap<>();
    private final Handler mainHandler = new Handler(Looper.getMainLooper());
    private final ExecutorService executor = Executors.newFixedThreadPool(2);
    private Runnable leadingScanRunnable;
    private Runnable midScanRunnable;
    private Runnable trailingScanRunnable;
    private Runnable lateScanRunnable;
    private volatile long lastImmediateScanAt = 0L;
    private static final long[] RETRY_DELAYS_MS = new long[]{90L, 180L, 320L, 520L, 800L, 1200L};

    private static final String[] SCREENSHOT_REL_DIRS = new String[]{
            "Pictures/Screenshots",
            "DCIM/Screenshots",
            "Screenshots",
            "Pictures/截屏",
            "DCIM/截屏",
            "Pictures/屏幕截图",
            "DCIM/屏幕截图",
            "Pictures/ScreenShots",
            "DCIM/ScreenShots",
            "DCIM/Capture",
            "Pictures/Capture",
            "DCIM/ScreenCapture",
            "Pictures/ScreenCapture",
            "DCIM/Meizu/Screenshots",
            "Pictures/Huawei/Screenshots",
            "截屏",
            "屏幕截图"
    };

    public int getWatchedDirCount() {
        return fileObservers.size();
    }

    public boolean isMediaObserverActive() {
        return screenshotObserver != null;
    }

    private interface CategorySelectedCallback {
        void onSelected(String categoryName);
    }

    public static boolean hasFullMediaImagesPermission(Context ctx) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            return ContextCompat.checkSelfPermission(ctx, Manifest.permission.READ_MEDIA_IMAGES)
                    == PackageManager.PERMISSION_GRANTED;
        }
        return ContextCompat.checkSelfPermission(ctx, Manifest.permission.READ_EXTERNAL_STORAGE)
                == PackageManager.PERMISSION_GRANTED;
    }

    /**
     * Android 14+（SDK 34+）用户若在弹窗中误选「仅允许访问选定照片」，系统不会给新截屏读权限。
     * 单独检测此状态以便在设置页醒目提醒切换为「始终全部允许」。
     */
    public static boolean isPartialMediaImagesOnly(Context ctx) {
        if (Build.VERSION.SDK_INT < 34) return false;
        boolean full = ContextCompat.checkSelfPermission(ctx, Manifest.permission.READ_MEDIA_IMAGES)
                == PackageManager.PERMISSION_GRANTED;
        if (full) return false;
        return ContextCompat.checkSelfPermission(ctx, "android.permission.READ_MEDIA_VISUAL_USER_SELECTED")
                == PackageManager.PERMISSION_GRANTED;
    }

    public static boolean hasMediaImagesPermission(Context ctx) {
        return hasFullMediaImagesPermission(ctx) || isPartialMediaImagesOnly(ctx);
    }

    public static void syncServiceState(Context ctx) {
        boolean wantScreenshot = AutoEventStore.isScreenshotWatchEnabled(ctx) && hasMediaImagesPermission(ctx);
        if (wantScreenshot) {
            FloatingCaptureService active = instance;
            if (active != null) {
                active.mainHandler.post(active::syncScreenshotObserver);
                return;
            }
            Intent intent = new Intent(ctx, FloatingCaptureService.class);
            intent.setAction(ACTION_REFRESH);
            startCompat(ctx, intent);
        } else {
            Intent intent = new Intent(ctx, FloatingCaptureService.class);
            ctx.stopService(intent);
        }
    }

    public static void triggerCaptureNow(Context ctx) {
        if (!Settings.canDrawOverlays(ctx)) {
            Toast.makeText(ctx, "请先在时光记本「设置」中授悬浮窗权限", Toast.LENGTH_SHORT).show();
            return;
        }
        FloatingCaptureService active = instance;
        if (active != null) {
            active.mainHandler.post(active::handleManualQuickTrigger);
            return;
        }
        Intent intent = new Intent(ctx, FloatingCaptureService.class);
        intent.setAction(ACTION_TRIGGER_CAPTURE);
        startCompat(ctx, intent);
    }

    public static void processSharedImage(Context ctx, Uri imageUri) {
        if (imageUri == null) return;
        FloatingCaptureService active = instance;
        if (active != null) {
            active.analyzeImageAndReview(imageUri, false, false);
            return;
        }
        Intent intent = new Intent(ctx, FloatingCaptureService.class);
        intent.setAction(ACTION_PROCESS_URI);
        intent.putExtra(EXTRA_IMAGE_URI, imageUri.toString());
        intent.putExtra(EXTRA_ALLOW_DELETE, false);
        startCompat(ctx, intent);
    }

    public static void scanLatestScreenshotManually(Context ctx) {
        if (!hasMediaImagesPermission(ctx)) {
            Toast.makeText(ctx, "请先授予相册读取权限（建议选「始终全部允许」）", Toast.LENGTH_LONG).show();
            return;
        }
        FloatingCaptureService active = instance;
        if (active != null) {
            active.mainHandler.post(active::handleManualLatestScreenshotTest);
            return;
        }
        Intent intent = new Intent(ctx, FloatingCaptureService.class);
        intent.setAction(ACTION_MANUAL_TEST_LATEST);
        startCompat(ctx, intent);
    }

    private static void startCompat(Context ctx, Intent intent) {
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                ctx.startForegroundService(intent);
            } else {
                ctx.startService(intent);
            }
        } catch (Exception ignored) {
            try {
                ctx.startService(intent);
            } catch (Exception ignored2) {
            }
        }
    }

    @Override
    public void onCreate() {
        super.onCreate();
        instance = this;
        wm = (WindowManager) getSystemService(WINDOW_SERVICE);
        promoteToSilentForeground();
        syncScreenshotObserver();
        // 后台提前预热中文 OCR 模型，彻底消除首次三指截屏 1 秒左右的冷启动卡顿
        executor.execute(ScreenshotOcrEngine::warmUp);
    }

    private void promoteToSilentForeground() {
        try {
            NotificationManager nm = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && nm != null) {
                // 使用 IMPORTANCE_LOW（静音无弹窗但系统保活优先级远高于 IMPORTANCE_MIN，显著降低 OriginOS/MIUI 后台冻结概率）
                NotificationChannel ch = new NotificationChannel(
                        CHANNEL_ID,
                        "时光记本 · 三指截屏极速识账",
                        NotificationManager.IMPORTANCE_LOW
                );
                ch.setShowBadge(false);
                ch.setSound(null, null);
                ch.enableVibration(false);
                ch.setLockscreenVisibility(Notification.VISIBILITY_SECRET);
                nm.createNotificationChannel(ch);
            }

            Notification.Builder nb = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
                    ? new Notification.Builder(this, CHANNEL_ID)
                    : new Notification.Builder(this);

            Notification notification = nb
                    .setSmallIcon(android.R.drawable.ic_menu_camera)
                    .setContentTitle("时光记本 · 三指截屏识账运行中")
                    .setContentText("在微信/支付宝截屏，自动毫秒级识别并弹出审核框")
                    .setOngoing(true)
                    .setCategory(Notification.CATEGORY_SERVICE)
                    .build();

            if (Build.VERSION.SDK_INT >= 34) {
                startForeground(FOREGROUND_ID, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE);
            } else {
                startForeground(FOREGROUND_ID, notification);
            }
        } catch (Exception ignored) {
        }
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        // Android 12+ 每次 startForegroundService 必须确保前台状态就绪，杜绝 FGS 超时异常杀进程
        promoteToSilentForeground();
        syncScreenshotObserver();

        String action = intent != null ? intent.getAction() : ACTION_REFRESH;
        if (ACTION_TRIGGER_CAPTURE.equals(action)) {
            handleManualQuickTrigger();
        } else if (ACTION_MANUAL_TEST_LATEST.equals(action)) {
            handleManualLatestScreenshotTest();
        } else if (ACTION_PROCESS_URI.equals(action) && intent != null) {
            String uriStr = intent.getStringExtra(EXTRA_IMAGE_URI);
            boolean allowDelete = intent.getBooleanExtra(EXTRA_ALLOW_DELETE, false);
            if (uriStr != null && !uriStr.isEmpty()) {
                analyzeImageAndReview(Uri.parse(uriStr), false, allowDelete);
            }
        }

        boolean wantScreenshot = AutoEventStore.isScreenshotWatchEnabled(this) && hasMediaImagesPermission(this);
        if (!wantScreenshot && ACTION_REFRESH.equals(action)) {
            stopSelf();
            return START_NOT_STICKY;
        }
        return START_STICKY;
    }

    private void syncScreenshotObserver() {
        boolean shouldWatch = AutoEventStore.isScreenshotWatchEnabled(this) && hasMediaImagesPermission(this);
        if (shouldWatch) {
            if (screenshotObserver == null) {
                screenshotObserver = new ContentObserver(mainHandler) {
                    @Override
                    public void onChange(boolean selfChange, Uri uri) {
                        super.onChange(selfChange, uri);
                        scheduleFastMediaScan(uri);
                    }

                    @Override
                    public void onChange(boolean selfChange) {
                        super.onChange(selfChange);
                        scheduleFastMediaScan(null);
                    }
                };
                try {
                    getContentResolver().registerContentObserver(
                            MediaStore.Images.Media.EXTERNAL_CONTENT_URI,
                            true,
                            screenshotObserver
                    );
                } catch (Exception ignored) {
                    screenshotObserver = null;
                }
            }
            if (fileObservers.isEmpty()) {
                startScreenshotFileObservers();
            }
        } else {
            if (screenshotObserver != null) {
                try {
                    getContentResolver().unregisterContentObserver(screenshotObserver);
                } catch (Exception ignored) {
                }
                screenshotObserver = null;
            }
            stopScreenshotFileObservers();
        }
    }

    /**
     * 通道 1：内核级 FileObserver 直连监听各厂商截屏目录（含 vivo/iQOO 路径），
     * 截屏文件落盘那一瞬间立即触发 OCR，完全无需等待 MediaStore 异步建索引。
     */
    private void startScreenshotFileObservers() {
        stopScreenshotFileObservers();
        try {
            File ext = Environment.getExternalStorageDirectory();
            if (ext == null) return;
            // 同时监听 CREATE / CLOSE_WRITE / MOVED_TO，兼容不同厂商的原子落盘方式
            int mask = FileObserver.CREATE | FileObserver.CLOSE_WRITE | FileObserver.MOVED_TO;
            for (String rel : SCREENSHOT_REL_DIRS) {
                final File dir = new File(ext, rel);
                if (!dir.exists() || !dir.isDirectory()) continue;
                FileObserver obs;
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    obs = new FileObserver(dir, mask) {
                        @Override
                        public void onEvent(int event, String path) {
                            onScreenshotFileEvent(dir, path);
                        }
                    };
                } else {
                    //noinspection deprecation
                    obs = new FileObserver(dir.getAbsolutePath(), mask) {
                        @Override
                        public void onEvent(int event, String path) {
                            onScreenshotFileEvent(dir, path);
                        }
                    };
                }
                obs.startWatching();
                fileObservers.add(obs);
            }
            AutoEventStore.appendCaptureLog(
                    getApplicationContext(),
                    "监听就绪：目录=" + fileObservers.size() + " + 相册通道=" + (screenshotObserver != null ? "开" : "关")
            );
        } catch (Exception ignored) {
        }
    }

    private void stopScreenshotFileObservers() {
        for (FileObserver obs : fileObservers) {
            try {
                obs.stopWatching();
            } catch (Exception ignored) {
            }
        }
        fileObservers.clear();
    }

    private void onScreenshotFileEvent(File dir, String fileName) {
        if (fileName == null || fileName.isEmpty()) return;
        String lower = fileName.toLowerCase(Locale.ROOT);
        // 过滤系统临时文件与隐藏文件
        if (lower.startsWith(".") || lower.contains(".pending") || lower.endsWith(".tmp")) return;
        if (!(lower.endsWith(".png") || lower.endsWith(".jpg") || lower.endsWith(".jpeg") || lower.endsWith(".webp"))) {
            return;
        }
        final File target = new File(dir, fileName);
        if (isKeyHandledRecently("name:" + lower)) return;
        // 零等待直接提交后台线程解码，未落盘完毕会自动 80ms 级快速重试
        executor.execute(() -> processObservedFile(target, 0));
    }

    private void processObservedFile(File file, int retryCount) {
        if (file == null || !AutoEventStore.isScreenshotWatchEnabled(this)) return;
        String nameKey = "name:" + file.getName().toLowerCase(Locale.ROOT);
        if (isKeyHandledRecently(nameKey)) return;

        // 校验文件已完整落盘（两次检查长度均 >= 8KB 且稳定），防止读到半截黑图导致 OCR 识别为空
        long len1 = file.exists() ? file.length() : 0L;
        if (len1 < 8192L) {
            scheduleFileRetry(file, retryCount);
            return;
        }
        try {
            Thread.sleep(50L);
        } catch (InterruptedException ignored) {
            return;
        }
        long len2 = file.exists() ? file.length() : 0L;
        if (len2 != len1 || len2 < 8192L) {
            scheduleFileRetry(file, retryCount);
            return;
        }

        // 先查 MediaStore Uri（Android 13/14/15 Scoped Storage 下 content:// 权限往往比 File 直接读更稳）
        Uri resolvedUri = findMediaUriByFileName(file.getName());
        // 1600px 精准命中 inSampleSize=2，杜绝 2400~2800px 手机截屏被砍成 inSampleSize=4 马赛克！
        Bitmap bmp = ScreenshotOcrEngine.loadScaledBitmapFromFile(file, 1600);
        if (bmp == null && resolvedUri != null) {
            bmp = ScreenshotOcrEngine.loadScaledBitmap(getApplicationContext(), resolvedUri, 1600);
        }
        if (bmp == null) {
            scheduleFileRetry(file, retryCount);
            return;
        }

        // 解码真正成功后再写入去重表（防止并发双通道重复处理，也绝不会误拉黑未写完的文件）
        if (!tryMarkKeyHandled(nameKey)) {
            bmp.recycle();
            return;
        }

        Uri effectiveUri = resolvedUri != null ? resolvedUri : Uri.fromFile(file);
        String idKey = null;
        if (resolvedUri != null) {
            try {
                long mediaId = ContentUris.parseId(resolvedUri);
                if (mediaId >= 0) {
                    idKey = "id:" + mediaId;
                    tryMarkKeyHandled(idKey);
                }
            } catch (Exception ignored) {
            }
        }

        AutoEventStore.appendCaptureLog(
                getApplicationContext(),
                "目录直连捕获：" + file.getName()
        );

        boolean ok = analyzePreloadedAndReview(effectiveUri, bmp, true, true);
        // 若极少数情况下截屏仍未完全刷新导致 OCR 一字未出，撤销去重标记允许 MediaStore 补扫一次
        if (!ok && retryCount < 2) {
            handledScreenshotKeys.remove(nameKey);
            if (idKey != null) handledScreenshotKeys.remove(idKey);
            scheduleFileRetry(file, retryCount + 1);
        }
    }

    private void scheduleFileRetry(File file, int retryCount) {
        if (retryCount < RETRY_DELAYS_MS.length) {
            long delay = RETRY_DELAYS_MS[retryCount];
            mainHandler.postDelayed(
                    () -> executor.execute(() -> processObservedFile(file, retryCount + 1)),
                    delay
            );
        }
    }

    /**
     * 通道 2：MediaStore 四段梯次探测（80ms / 420ms / 1100ms / 2200ms）：
     * - 完整覆盖 iQOO / OriginOS 带底部预览动画的慢落盘周期（IS_PENDING=1 常持续 400~1500ms）；
     * - 前面一旦命中，双键去重表 O(1) 直接跳过后续扫描，零多余耗电。
     */
    private void scheduleFastMediaScan(final Uri changedUri) {
        long now = System.currentTimeMillis();
        if (leadingScanRunnable == null && now - lastImmediateScanAt > 180L) {
            lastImmediateScanAt = now;
            leadingScanRunnable = () -> {
                leadingScanRunnable = null;
                executor.execute(() -> checkLatestScreenshotInternal(changedUri, 45_000L, true, 0));
            };
            mainHandler.postDelayed(leadingScanRunnable, 80L);
        }

        if (midScanRunnable != null) mainHandler.removeCallbacks(midScanRunnable);
        midScanRunnable = () -> {
            midScanRunnable = null;
            executor.execute(() -> checkLatestScreenshotInternal(changedUri, 45_000L, true, 0));
        };
        mainHandler.postDelayed(midScanRunnable, 420L);

        if (trailingScanRunnable != null) mainHandler.removeCallbacks(trailingScanRunnable);
        trailingScanRunnable = () -> {
            trailingScanRunnable = null;
            executor.execute(() -> checkLatestScreenshotInternal(changedUri, 45_000L, true, 0));
        };
        mainHandler.postDelayed(trailingScanRunnable, 1100L);

        if (lateScanRunnable != null) mainHandler.removeCallbacks(lateScanRunnable);
        lateScanRunnable = () -> {
            lateScanRunnable = null;
            executor.execute(() -> checkLatestScreenshotInternal(null, 45_000L, true, 0));
        };
        mainHandler.postDelayed(lateScanRunnable, 2200L);
    }

    private boolean isKeyHandledRecently(String key) {
        Long ts = handledScreenshotKeys.get(key);
        return ts != null && (System.currentTimeMillis() - ts < 180_000L);
    }

    private boolean tryMarkKeyHandled(String key) {
        long now = System.currentTimeMillis();
        if (handledScreenshotKeys.size() > 160) {
            for (Map.Entry<String, Long> e : handledScreenshotKeys.entrySet()) {
                if (now - e.getValue() > 180_000L) {
                    handledScreenshotKeys.remove(e.getKey());
                }
            }
        }
        Long prev = handledScreenshotKeys.putIfAbsent(key, now);
        if (prev == null) return true;
        if (now - prev >= 180_000L) {
            handledScreenshotKeys.put(key, now);
            return true;
        }
        return false;
    }

    private Uri findMediaUriByFileName(String fileName) {
        if (fileName == null || fileName.isEmpty() || !hasMediaImagesPermission(this)) return null;
        try (Cursor c = getContentResolver().query(
                MediaStore.Images.Media.EXTERNAL_CONTENT_URI,
                new String[]{MediaStore.Images.Media._ID},
                MediaStore.Images.Media.DISPLAY_NAME + " = ?",
                new String[]{fileName},
                MediaStore.Images.Media.DATE_ADDED + " DESC"
        )) {
            if (c != null && c.moveToFirst()) {
                long id = c.getLong(0);
                if (id >= 0) {
                    return ContentUris.withAppendedId(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, id);
                }
            }
        } catch (Exception ignored) {
        }
        return null;
    }

    private void handleManualQuickTrigger() {
        if (hasMediaImagesPermission(this)) {
            executor.execute(() -> {
                ScreenshotCandidate cand = queryLatestScreenshot(null, 90_000L, false);
                if (cand != null && !cand.isPending) {
                    analyzeImageAndReview(cand.uri, false, true);
                } else {
                    mainHandler.post(() -> showTopReviewPopup(
                            "expense", 0.0, "", "其他支出", "",
                            "", "quick_overlay", "快速记账", null, false
                    ));
                }
            });
        } else {
            showTopReviewPopup(
                    "expense", 0.0, "", "其他支出", "",
                    "", "quick_overlay", "快速记账", null, false
            );
        }
    }

    private void handleManualLatestScreenshotTest() {
        executor.execute(() -> {
            // 策略 1：查 MediaStore 最近 7 天截屏（扫描最近 60 张，不限于前 8 张）
            ScreenshotCandidate cand = queryLatestScreenshot(null, 7L * 24 * 3600_000L, false, false);
            // 策略 2：直扫物理截屏目录（防止 iQOO/OriginOS 刚截完图 MediaStore 还没建好索引）
            if (cand == null) {
                cand = findLatestPhysicalScreenshotFile(7L * 24 * 3600_000L);
            }
            // 策略 3：最终兜底——直接取相册里最新的一张图片，确保测试按钮 100% 能读到你刚截的图！
            if (cand == null) {
                cand = queryLatestScreenshot(null, 7L * 24 * 3600_000L, false, true);
            }
            if (cand == null) {
                mainHandler.post(() -> Toast.makeText(
                        this,
                        "相册暂无可读图片（Android 14/15 请在系统设置→权限→照片和视频中设为「始终全部允许」）",
                        Toast.LENGTH_LONG
                ).show());
                return;
            }
            analyzeImageAndReview(cand.uri, false, true);
        });
    }

    private ScreenshotCandidate findLatestPhysicalScreenshotFile(long maxAgeMs) {
        try {
            File ext = Environment.getExternalStorageDirectory();
            if (ext == null) return null;
            long cutoff = System.currentTimeMillis() - maxAgeMs;
            File newest = null;
            long newestTime = 0L;
            for (String rel : SCREENSHOT_REL_DIRS) {
                File dir = new File(ext, rel);
                if (!dir.exists() || !dir.isDirectory()) continue;
                File[] files = dir.listFiles();
                if (files == null) continue;
                for (File f : files) {
                    if (f == null || !f.isFile() || !f.canRead() || f.length() < 4096L) continue;
                    String lower = f.getName().toLowerCase(Locale.ROOT);
                    if (lower.startsWith(".") || lower.contains(".pending") || lower.endsWith(".tmp")) continue;
                    if (!(lower.endsWith(".png") || lower.endsWith(".jpg") || lower.endsWith(".jpeg") || lower.endsWith(".webp"))) {
                        continue;
                    }
                    long lm = f.lastModified();
                    if (lm >= cutoff && lm > newestTime) {
                        newestTime = lm;
                        newest = f;
                    }
                }
            }
            if (newest != null) {
                ScreenshotCandidate out = new ScreenshotCandidate();
                out.id = -1L;
                out.displayName = newest.getName();
                Uri mediaUri = findMediaUriByFileName(newest.getName());
                out.uri = mediaUri != null ? mediaUri : Uri.fromFile(newest);
                out.isPending = false;
                return out;
            }
        } catch (Exception ignored) {
        }
        return null;
    }

    private static class ScreenshotCandidate {
        long id;
        String displayName;
        Uri uri;
        boolean isPending;
    }

    private void checkLatestScreenshotInternal(Uri hintUri, long maxAgeMs, boolean strictBillFilter, int retryCount) {
        if (!hasMediaImagesPermission(this)) return;
        ScreenshotCandidate cand = queryLatestScreenshot(hintUri, maxAgeMs, true, false);
        // 若 MediaStore 暂未建索引或厂商目录命名特殊，顺手直扫一次最近 20 秒的物理截屏目录
        if (cand == null) {
            ScreenshotCandidate phys = findLatestPhysicalScreenshotFile(Math.min(maxAgeMs, 20_000L));
            if (phys != null && phys.displayName != null
                    && !isKeyHandledRecently("name:" + phys.displayName.toLowerCase(Locale.ROOT))) {
                cand = phys;
            }
        }
        if (cand == null) return;

        String idKey = cand.id >= 0 ? ("id:" + cand.id) : null;
        String nameKey = (cand.displayName != null && !cand.displayName.isEmpty())
                ? ("name:" + cand.displayName.toLowerCase(Locale.ROOT))
                : null;
        if ((idKey != null && isKeyHandledRecently(idKey))
                || (nameKey != null && isKeyHandledRecently(nameKey))) {
            return;
        }

        if (cand.isPending) {
            if (retryCount < RETRY_DELAYS_MS.length) {
                long delay = RETRY_DELAYS_MS[retryCount];
                final Uri retryUri = cand.uri;
                mainHandler.postDelayed(
                        () -> executor.execute(() -> checkLatestScreenshotInternal(retryUri, maxAgeMs, strictBillFilter, retryCount + 1)),
                        delay
                );
            }
            return;
        }

        // 1600px 精准命中 inSampleSize=2，确保文字清晰可识别；解码成功后再拉入去重表
        Bitmap bmp = ScreenshotOcrEngine.loadScaledBitmap(getApplicationContext(), cand.uri, 1600);
        if (bmp == null) {
            if (retryCount < RETRY_DELAYS_MS.length) {
                long delay = RETRY_DELAYS_MS[retryCount];
                final Uri retryUri = cand.uri;
                mainHandler.postDelayed(
                        () -> executor.execute(() -> checkLatestScreenshotInternal(retryUri, maxAgeMs, strictBillFilter, retryCount + 1)),
                        delay
                );
            }
            return;
        }

        boolean markedId = (idKey == null) || tryMarkKeyHandled(idKey);
        boolean markedName = (nameKey == null) || tryMarkKeyHandled(nameKey);
        if (!markedId || !markedName) {
            bmp.recycle();
            return;
        }

        AutoEventStore.appendCaptureLog(
                getApplicationContext(),
                "捕获截屏：" + (cand.displayName != null ? cand.displayName : "未知文件")
        );

        boolean ok = analyzePreloadedAndReview(cand.uri, bmp, strictBillFilter, true);
        if (!ok && retryCount < 2) {
            if (idKey != null) handledScreenshotKeys.remove(idKey);
            if (nameKey != null) handledScreenshotKeys.remove(nameKey);
            long delay = RETRY_DELAYS_MS[Math.min(retryCount + 1, RETRY_DELAYS_MS.length - 1)];
            final Uri retryUri = cand.uri;
            mainHandler.postDelayed(
                    () -> executor.execute(() -> checkLatestScreenshotInternal(retryUri, maxAgeMs, strictBillFilter, retryCount + 1)),
                    delay
            );
        }
    }

    private ScreenshotCandidate queryLatestScreenshot(Uri hintUri, long maxAgeMs, boolean skipHandled) {
        return queryLatestScreenshot(hintUri, maxAgeMs, skipHandled, false);
    }

    private ScreenshotCandidate queryLatestScreenshot(
            Uri hintUri,
            long maxAgeMs,
            boolean skipHandled,
            boolean allowAnyImage
    ) {
        long minTimeMs = System.currentTimeMillis() - maxAgeMs;
        long minDateSec = minTimeMs / 1000L;
        String[] projection;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            projection = new String[]{
                    MediaStore.Images.Media._ID,
                    MediaStore.Images.Media.DISPLAY_NAME,
                    MediaStore.Images.Media.RELATIVE_PATH,
                    MediaStore.Images.Media.DATE_ADDED,
                    MediaStore.Images.Media.DATE_MODIFIED,
                    MediaStore.Images.Media.IS_PENDING,
                    MediaStore.Images.Media.WIDTH,
                    MediaStore.Images.Media.HEIGHT
            };
        } else {
            projection = new String[]{
                    MediaStore.Images.Media._ID,
                    MediaStore.Images.Media.DISPLAY_NAME,
                    MediaStore.Images.Media.DATA,
                    MediaStore.Images.Media.DATE_ADDED,
                    MediaStore.Images.Media.DATE_MODIFIED,
                    MediaStore.Images.Media.WIDTH,
                    MediaStore.Images.Media.HEIGHT
            };
        }

        // 如果系统回调给了具体的图片 item Uri，先直查这一条（耗时 < 2ms，极快）
        if (hintUri != null) {
            try {
                long hintId = ContentUris.parseId(hintUri);
                if (hintId >= 0) {
                    ScreenshotCandidate direct = querySingleScreenshotById(hintId, projection, minDateSec, skipHandled);
                    if (direct != null) return direct;
                }
            } catch (Exception ignored) {
            }
        }

        // 不在 SQL 层硬卡 DATE_ADDED（规避部分机型毫秒/秒混存导致查询为 0 条），改为按 DATE_ADDED DESC 扫最近 60 条再校验时间
        try (Cursor c = getContentResolver().query(
                MediaStore.Images.Media.EXTERNAL_CONTENT_URI,
                projection,
                null,
                null,
                MediaStore.Images.Media.DATE_ADDED + " DESC, " + MediaStore.Images.Media._ID + " DESC"
        )) {
            if (c == null) return null;
            int idxId = c.getColumnIndex(MediaStore.Images.Media._ID);
            int idxName = c.getColumnIndex(MediaStore.Images.Media.DISPLAY_NAME);
            int idxPath = Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q
                    ? c.getColumnIndex(MediaStore.Images.Media.RELATIVE_PATH)
                    : c.getColumnIndex(MediaStore.Images.Media.DATA);
            int idxAdded = c.getColumnIndex(MediaStore.Images.Media.DATE_ADDED);
            int idxMod = c.getColumnIndex(MediaStore.Images.Media.DATE_MODIFIED);
            int idxPending = Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q
                    ? c.getColumnIndex(MediaStore.Images.Media.IS_PENDING)
                    : -1;
            int idxW = c.getColumnIndex(MediaStore.Images.Media.WIDTH);
            int idxH = c.getColumnIndex(MediaStore.Images.Media.HEIGHT);

            int checked = 0;
            while (c.moveToNext() && checked < 60) {
                checked++;
                long id = idxId >= 0 ? c.getLong(idxId) : -1;
                if (id < 0) continue;

                long added = idxAdded >= 0 ? c.getLong(idxAdded) : 0L;
                long mod = idxMod >= 0 ? c.getLong(idxMod) : 0L;
                long bestTs = Math.max(added, mod);
                // 兼容秒级时间戳与毫秒级时间戳
                long bestMs = bestTs > 1_000_000_000_000L ? bestTs : bestTs * 1000L;
                if (bestMs > 0 && bestMs < minTimeMs) continue;

                String name = idxName >= 0 ? c.getString(idxName) : "";
                String path = idxPath >= 0 ? c.getString(idxPath) : "";
                int imgW = idxW >= 0 ? c.getInt(idxW) : 0;
                int imgH = idxH >= 0 ? c.getInt(idxH) : 0;
                if (skipHandled) {
                    if (isKeyHandledRecently("id:" + id)) continue;
                    if (name != null && !name.isEmpty()
                            && isKeyHandledRecently("name:" + name.toLowerCase(Locale.ROOT))) {
                        continue;
                    }
                }
                boolean matched = allowAnyImage
                        || looksLikeScreenshotPath(name, path)
                        || looksLikeScreenResolutionScreenshot(path, imgW, imgH, bestMs);
                if (!matched) continue;

                ScreenshotCandidate out = new ScreenshotCandidate();
                out.id = id;
                out.displayName = name;
                out.uri = ContentUris.withAppendedId(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, id);
                out.isPending = idxPending >= 0 && c.getInt(idxPending) != 0;
                return out;
            }
        } catch (Exception ignored) {
        }
        return null;
    }

    private ScreenshotCandidate querySingleScreenshotById(
            long id,
            String[] projection,
            long minDateSec,
            boolean skipHandled
    ) {
        if (skipHandled && isKeyHandledRecently("id:" + id)) return null;
        Uri itemUri = ContentUris.withAppendedId(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, id);
        try (Cursor c = getContentResolver().query(itemUri, projection, null, null, null)) {
            if (c == null || !c.moveToFirst()) return null;
            int idxName = c.getColumnIndex(MediaStore.Images.Media.DISPLAY_NAME);
            int idxPath = Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q
                    ? c.getColumnIndex(MediaStore.Images.Media.RELATIVE_PATH)
                    : c.getColumnIndex(MediaStore.Images.Media.DATA);
            int idxAdded = c.getColumnIndex(MediaStore.Images.Media.DATE_ADDED);
            int idxMod = c.getColumnIndex(MediaStore.Images.Media.DATE_MODIFIED);
            int idxPending = Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q
                    ? c.getColumnIndex(MediaStore.Images.Media.IS_PENDING)
                    : -1;
            int idxW = c.getColumnIndex(MediaStore.Images.Media.WIDTH);
            int idxH = c.getColumnIndex(MediaStore.Images.Media.HEIGHT);

            long added = idxAdded >= 0 ? c.getLong(idxAdded) : 0L;
            long mod = idxMod >= 0 ? c.getLong(idxMod) : 0L;
            long bestTs = Math.max(added, mod);
            long bestMs = bestTs > 1_000_000_000_000L ? bestTs : bestTs * 1000L;
            if (bestMs > 0 && bestMs < minDateSec * 1000L) return null;

            String name = idxName >= 0 ? c.getString(idxName) : "";
            String path = idxPath >= 0 ? c.getString(idxPath) : "";
            int imgW = idxW >= 0 ? c.getInt(idxW) : 0;
            int imgH = idxH >= 0 ? c.getInt(idxH) : 0;
            if (skipHandled && name != null && !name.isEmpty()
                    && isKeyHandledRecently("name:" + name.toLowerCase(Locale.ROOT))) {
                return null;
            }
            if (!looksLikeScreenshotPath(name, path)
                    && !looksLikeScreenResolutionScreenshot(path, imgW, imgH, bestMs)) {
                return null;
            }

            ScreenshotCandidate out = new ScreenshotCandidate();
            out.id = id;
            out.displayName = name;
            out.uri = itemUri;
            out.isPending = idxPending >= 0 && c.getInt(idxPending) != 0;
            return out;
        } catch (Exception ignored) {
            return null;
        }
    }

    private boolean looksLikeScreenshotPath(String name, String path) {
        String lowerName = name != null ? name.toLowerCase(Locale.ROOT) : "";
        String combined = (lowerName + " " + (path != null ? path : ""))
                .toLowerCase(Locale.ROOT);
        if (combined.contains("screenshot")
                || combined.contains("screen_shot")
                || combined.contains("screen_")
                || combined.contains("screencap")
                || combined.contains("capture")
                || combined.contains("snapshot")
                || combined.contains("屏幕截图")
                || combined.contains("截屏")
                || combined.contains("截图")) {
            return true;
        }
        // 兼容 vivo / iQOO / 魅族 / 三星等部分厂商自定义截屏命名（如 S61226-123011.jpg / S20261226 / shot_...）
        return lowerName.matches("^(s\\d{5,}|shot[_-]|cap[_-]).*\\.(png|jpg|jpeg|webp)$");
    }

    /**
     * 全机型无视目录名兜底：最近 18 秒内新增图片，只要不在相机/微信/QQ目录，且宽高像素匹配本机真实屏幕分辨率（±8%），
     * 即 100% 判定为截屏！彻底免疫任何厂商奇葩截屏路径或时间戳命名。
     */
    private boolean looksLikeScreenResolutionScreenshot(String path, int imgW, int imgH, long bestMs) {
        if (imgW <= 0 || imgH <= 0) return false;
        long now = System.currentTimeMillis();
        if (bestMs > 0 && Math.abs(now - bestMs) > 18_000L) return false;
        String lowerPath = path != null ? path.toLowerCase(Locale.ROOT) : "";
        if (lowerPath.contains("camera") || lowerPath.contains("weixin")
                || lowerPath.contains("wechat") || lowerPath.contains("qq_images")
                || lowerPath.contains("download")) {
            return false;
        }
        android.util.DisplayMetrics dm = getResources().getDisplayMetrics();
        int sw = Math.min(dm.widthPixels, dm.heightPixels);
        int sh = Math.max(dm.widthPixels, dm.heightPixels);
        int iw = Math.min(imgW, imgH);
        int ih = Math.max(imgW, imgH);
        if (sw <= 0 || sh <= 0) return false;
        // 允许状态栏/导航栏差异或长截屏（宽严格匹配屏幕宽，高 >= 屏幕高 85%）
        boolean widthMatch = Math.abs(iw - sw) <= Math.max(48, (int) (sw * 0.08));
        boolean heightMatch = ih >= (int) (sh * 0.82);
        return widthMatch && heightMatch;
    }

    private PowerManager.WakeLock acquireShortOcrWakeLock() {
        try {
            PowerManager pm = (PowerManager) getSystemService(POWER_SERVICE);
            if (pm != null) {
                PowerManager.WakeLock wl = pm.newWakeLock(
                        PowerManager.PARTIAL_WAKE_LOCK,
                        "TimeBook:ScreenshotOcr"
                );
                wl.setReferenceCounted(false);
                wl.acquire(5000L);
                return wl;
            }
        } catch (Exception ignored) {
        }
        return null;
    }

    private void showScanningPill() {
        if (!Settings.canDrawOverlays(this)) return;
        mainHandler.post(() -> {
            removeScanningPillImmediate();
            try {
                WindowManager.LayoutParams params = new WindowManager.LayoutParams(
                        WindowManager.LayoutParams.WRAP_CONTENT,
                        WindowManager.LayoutParams.WRAP_CONTENT,
                        getOverlayWindowType(),
                        WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE
                                | WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE
                                | WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN,
                        PixelFormat.TRANSLUCENT
                );
                params.gravity = Gravity.TOP | Gravity.CENTER_HORIZONTAL;
                params.y = dp(42);

                TextView pill = new TextView(this);
                pill.setText("⚡ 时光记本 · 极速识账中…");
                pill.setTextColor(Color.WHITE);
                pill.setTextSize(TypedValue.COMPLEX_UNIT_SP, 12);
                pill.getPaint().setFakeBoldText(true);
                pill.setPadding(dp(16), dp(8), dp(16), dp(8));

                GradientDrawable bg = new GradientDrawable(
                        GradientDrawable.Orientation.LEFT_RIGHT,
                        new int[]{Color.parseColor("#E64F46E5"), Color.parseColor("#E606B6D4")}
                );
                bg.setCornerRadius(dp(99));
                pill.setBackground(bg);
                pill.setElevation(dp(10));

                wm.addView(pill, params);
                scanningToastView = pill;
            } catch (Exception ignored) {
            }
        });
    }

    private void removeScanningPillImmediate() {
        if (scanningToastView != null) {
            try {
                wm.removeView(scanningToastView);
            } catch (Exception ignored) {
            }
            scanningToastView = null;
        }
    }

    private void hideScanningPill() {
        mainHandler.post(this::removeScanningPillImmediate);
    }

    private void analyzeImageAndReview(final Uri imageUri, final boolean strictBillFilter, final boolean allowDelete) {
        executor.execute(() -> {
            PowerManager.WakeLock wl = acquireShortOcrWakeLock();
            showScanningPill();
            try {
                ScreenshotOcrEngine.OcrBillResult res =
                        ScreenshotOcrEngine.recognizeOffline(getApplicationContext(), imageUri, strictBillFilter);
                deliverOcrResult(imageUri, res, strictBillFilter, allowDelete);
            } finally {
                hideScanningPill();
                if (wl != null && wl.isHeld()) {
                    try { wl.release(); } catch (Exception ignored) {}
                }
            }
        });
    }

    /**
     * @return true 表示图片已有效识别出文字（无论是否为账单）；false 表示图片几乎无字（可能尚未完全落盘，允许上层再试一次）
     */
    private boolean analyzePreloadedAndReview(
            final Uri imageUri,
            final Bitmap preloadedBmp,
            final boolean strictBillFilter,
            final boolean allowDelete
    ) {
        PowerManager.WakeLock wl = acquireShortOcrWakeLock();
        showScanningPill();
        try {
            ScreenshotOcrEngine.OcrBillResult res = ScreenshotOcrEngine.recognizeOfflineWithBitmap(
                    getApplicationContext(), imageUri, preloadedBmp, strictBillFilter
            );
            boolean hasText = res != null && res.rawText != null && !res.rawText.trim().isEmpty();
            deliverOcrResult(imageUri, res, strictBillFilter, allowDelete);
            return hasText;
        } finally {
            hideScanningPill();
            if (preloadedBmp != null && !preloadedBmp.isRecycled()) {
                preloadedBmp.recycle();
            }
            if (wl != null && wl.isHeld()) {
                try { wl.release(); } catch (Exception ignored) {}
            }
        }
    }

    private void deliverOcrResult(
            final Uri imageUri,
            final ScreenshotOcrEngine.OcrBillResult initialRes,
            final boolean strictBillFilter,
            final boolean allowDelete
    ) {
        ScreenshotOcrEngine.OcrBillResult res = initialRes;

        // 若本地 OCR 识别出疑似支付页但没抽到明确金额，且用户已配置智谱免费 Key，自动补跑一次视觉精识！
        if ((res == null || res.amount <= 0) && imageUri != null && (res == null || res.isPaymentLike || !strictBillFilter)) {
            String zhipuKey = AutoEventStore.getZhipuKey(getApplicationContext());
            if (zhipuKey != null && !zhipuKey.trim().isEmpty()) {
                ScreenshotOcrEngine.OcrBillResult aiFallback =
                        ScreenshotOcrEngine.recognizeWithZhipuVision(getApplicationContext(), imageUri, zhipuKey);
                if (aiFallback != null && aiFallback.amount > 0) {
                    res = aiFallback;
                }
            }
        }

        // 自动截屏模式：若是完全无关的非支付图则安静收起；若出现 OCR 异常则给出明确轻提示而非黑盒静默消失
        if (strictBillFilter) {
            if (res != null && res.errorDetail != null && !res.errorDetail.isEmpty()) {
                final String errHint = res.errorDetail;
                AutoEventStore.appendCaptureLog(getApplicationContext(), "OCR异常：" + errHint);
                mainHandler.post(() -> {
                    removeScanningPillImmediate();
                    Toast.makeText(
                            FloatingCaptureService.this,
                            "截屏 OCR 异常（" + errHint + "），可点设置中「测试识别最近截屏」重试",
                            Toast.LENGTH_LONG
                    ).show();
                });
                return;
            }
            if (res == null || !res.isPaymentLike) {
                int len = (res != null && res.rawText != null) ? res.rawText.length() : 0;
                AutoEventStore.appendCaptureLog(getApplicationContext(), "非账单图略过（识字=" + len + "）");
                return;
            }
        }

        final ScreenshotOcrEngine.OcrBillResult finalRes = res;
        final String type = finalRes != null ? finalRes.type : "expense";
        final double amount = finalRes != null ? finalRes.amount : 0.0;
        final String merchant = (finalRes != null && finalRes.merchant != null && !finalRes.merchant.isEmpty())
                ? finalRes.merchant : "截屏识账";
        final String categoryName = (finalRes != null && finalRes.categoryName != null && !finalRes.categoryName.isEmpty())
                ? finalRes.categoryName : ("income".equals(type) ? "其他收入" : "其他支出");
        final String purposeGuess = (finalRes != null && finalRes.purposeGuess != null) ? finalRes.purposeGuess : "";
        final String rawText = finalRes != null ? finalRes.rawText : "";
        final String channel = (finalRes != null && finalRes.channelHint != null) ? finalRes.channelHint : "screenshot_ocr";
        final String badge;
        if (amount > 0) {
            badge = finalRes != null ? finalRes.engineLabel : "离线 OCR 智能识别";
        } else if (finalRes != null && finalRes.errorDetail != null && !finalRes.errorDetail.isEmpty()) {
            badge = "OCR 失败 · 可点 AI 精识";
        } else if (rawText != null && !rawText.isEmpty()) {
            badge = "已读到 " + rawText.length() + " 字 · 未检出金额";
        } else {
            badge = "图片文字较少 · 可点 AI 精识";
        }

        AutoEventStore.appendCaptureLog(
                getApplicationContext(),
                "准备弹审核窗：" + merchant + " ¥" + amount + "（" + badge + "）"
        );

        mainHandler.post(() -> {
            removeScanningPillImmediate();
            if (Settings.canDrawOverlays(FloatingCaptureService.this)) {
                showTopReviewPopup(
                        type, amount, merchant, categoryName, purposeGuess,
                        rawText, channel, badge, imageUri, allowDelete
                );
            } else if (amount > 0) {
                AutoEventStore.enqueueVerifiedOverlay(
                        getApplicationContext(), type, amount, merchant,
                        categoryName, purposeGuess, rawText, channel
                );
                Toast.makeText(
                        FloatingCaptureService.this,
                        "已识别：" + merchant + " ¥" + amount + "（" + purposeGuess + "）",
                        Toast.LENGTH_LONG
                ).show();
            } else {
                Toast.makeText(
                        FloatingCaptureService.this,
                        "请先在「设置」中授悬浮窗权限，即可截屏自动弹出审核框",
                        Toast.LENGTH_LONG
                ).show();
            }
        });
    }

    private void removeMoreCategoryDialog() {
        if (moreCategoryDialogView != null) {
            try {
                wm.removeView(moreCategoryDialogView);
            } catch (Exception ignored) {
            }
            moreCategoryDialogView = null;
        }
    }

    private void removeReviewPopup() {
        removeScanningPillImmediate();
        removeMoreCategoryDialog();
        if (reviewPopupView != null) {
            try {
                wm.removeView(reviewPopupView);
            } catch (Exception ignored) {
            }
            reviewPopupView = null;
        }
    }

    private int getOverlayWindowType() {
        return Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
                ? WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY
                : WindowManager.LayoutParams.TYPE_PHONE;
    }

    private void showTopReviewPopup(
            final String initType,
            final double initAmount,
            final String initMerchant,
            final String initCategoryName,
            final String initPurposeGuess,
            final String rawText,
            final String channelHint,
            final String badgeText,
            final Uri screenshotUri,
            final boolean allowDeleteScreenshot
    ) {
        removeReviewPopup();

        WindowManager.LayoutParams params = new WindowManager.LayoutParams(
                WindowManager.LayoutParams.MATCH_PARENT,
                WindowManager.LayoutParams.WRAP_CONTENT,
                getOverlayWindowType(),
                WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL
                        | WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN,
                PixelFormat.TRANSLUCENT
        );
        params.gravity = Gravity.TOP | Gravity.CENTER_HORIZONTAL;
        params.y = dp(40);
        params.softInputMode = WindowManager.LayoutParams.SOFT_INPUT_ADJUST_PAN;

        LinearLayout outer = new LinearLayout(this);
        outer.setOrientation(LinearLayout.VERTICAL);
        outer.setPadding(dp(14), 0, dp(14), 0);

        LinearLayout card = new LinearLayout(this);
        card.setOrientation(LinearLayout.VERTICAL);
        card.setPadding(dp(15), dp(13), dp(15), dp(13));
        GradientDrawable cardBg = new GradientDrawable();
        cardBg.setColor(Color.parseColor("#FCFFFFFF"));
        cardBg.setCornerRadius(dp(20));
        cardBg.setStroke(dp(1), Color.parseColor("#664F46E5"));
        card.setBackground(cardBg);
        card.setElevation(dp(14));

        // 顶部标题栏
        LinearLayout header = new LinearLayout(this);
        header.setOrientation(LinearLayout.HORIZONTAL);
        header.setGravity(Gravity.CENTER_VERTICAL);

        TextView titleTv = new TextView(this);
        titleTv.setText("时光记本 · 截屏智能审核");
        titleTv.setTextColor(Color.parseColor("#0F172A"));
        titleTv.setTextSize(TypedValue.COMPLEX_UNIT_SP, 14);
        titleTv.getPaint().setFakeBoldText(true);
        header.addView(titleTv, new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f));

        final TextView badgeTv = new TextView(this);
        badgeTv.setText(badgeText);
        badgeTv.setTextColor(Color.parseColor("#4F46E5"));
        badgeTv.setTextSize(TypedValue.COMPLEX_UNIT_SP, 11);
        header.addView(badgeTv);
        card.addView(header);

        // 第一行：支出/收入切换 + 金额输入
        final String[] selectedType = new String[]{initType};
        final String[] selectedCategory = new String[]{
                (initCategoryName != null && !initCategoryName.isEmpty())
                        ? initCategoryName
                        : ("income".equals(initType) ? "其他收入" : "其他支出")
        };
        final boolean[] drawerExpanded = new boolean[]{false};

        LinearLayout row1 = new LinearLayout(this);
        row1.setOrientation(LinearLayout.HORIZONTAL);
        row1.setGravity(Gravity.CENTER_VERTICAL);
        LinearLayout.LayoutParams row1Lp = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT
        );
        row1Lp.topMargin = dp(9);

        final Button typeBtn = new Button(this);
        typeBtn.setAllCaps(false);
        typeBtn.setTextSize(TypedValue.COMPLEX_UNIT_SP, 12);
        typeBtn.setPadding(dp(11), dp(6), dp(11), dp(6));

        final Button catBtn = new Button(this);
        catBtn.setAllCaps(false);
        catBtn.setTextSize(TypedValue.COMPLEX_UNIT_SP, 11.5f);
        catBtn.setTextColor(Color.parseColor("#4F46E5"));
        catBtn.setPadding(dp(10), dp(6), dp(10), dp(6));
        catBtn.setMinHeight(0);
        catBtn.setMinimumHeight(dp(36));
        GradientDrawable catBg = new GradientDrawable();
        catBg.setColor(Color.parseColor("#144F46E5"));
        catBg.setCornerRadius(dp(12));
        catBg.setStroke(dp(1), Color.parseColor("#444F46E5"));
        catBtn.setBackground(catBg);

        // 内嵌可展开常用分类区（最多 7 个常用分类 + 第 8 个「更多 +」居中弹窗入口）
        final LinearLayout quickCatDrawer = new LinearLayout(this);
        quickCatDrawer.setOrientation(LinearLayout.VERTICAL);
        quickCatDrawer.setVisibility(View.GONE);
        quickCatDrawer.setPadding(dp(8), dp(8), dp(8), dp(6));
        GradientDrawable drawerBg = new GradientDrawable();
        drawerBg.setColor(Color.parseColor("#F4F6FB"));
        drawerBg.setCornerRadius(dp(14));
        drawerBg.setStroke(dp(1), Color.parseColor("#284F46E5"));
        quickCatDrawer.setBackground(drawerBg);

        final Runnable updateCatBtnText = () ->
                catBtn.setText("🏷 " + selectedCategory[0] + (drawerExpanded[0] ? " ▴" : " ▾"));

        final Runnable[] rebuildQuickDrawerRef = new Runnable[1];
        rebuildQuickDrawerRef[0] = () -> {
            quickCatDrawer.removeAllViews();
            List<String> allCats = AutoEventStore.getOrderedCategories(getApplicationContext(), selectedType[0]);
            // 最多展示 7 个最常用分类 + 第 8 个「更多 +」，严格保持 2 行 × 4 列不占大空间
            int maxQuick = Math.min(7, allCats.size());
            List<String> quickItems = new ArrayList<>();
            for (int i = 0; i < maxQuick; i++) {
                quickItems.add(allCats.get(i));
            }
            quickItems.add("__MORE__");

            int cols = 4;
            int rowsCount = (quickItems.size() + cols - 1) / cols;
            for (int r = 0; r < rowsCount; r++) {
                LinearLayout gridRow = new LinearLayout(this);
                gridRow.setOrientation(LinearLayout.HORIZONTAL);
                LinearLayout.LayoutParams grLp = new LinearLayout.LayoutParams(
                        LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT
                );
                if (r > 0) grLp.topMargin = dp(6);

                for (int c = 0; c < cols; c++) {
                    int idx = r * cols + c;
                    if (idx >= quickItems.size()) {
                        gridRow.addView(new View(this), new LinearLayout.LayoutParams(0, dp(1), 1f));
                        continue;
                    }
                    final String item = quickItems.get(idx);
                    final boolean isMore = "__MORE__".equals(item);
                    final boolean isActive = !isMore && item.equals(selectedCategory[0]);

                    TextView chip = new TextView(this);
                    chip.setText(isMore ? "更多 +" : item);
                    chip.setGravity(Gravity.CENTER);
                    chip.setSingleLine(true);
                    chip.setEllipsize(TextUtils.TruncateAt.END);
                    chip.setTextSize(TypedValue.COMPLEX_UNIT_SP, 11);
                    chip.setPadding(dp(4), dp(7), dp(4), dp(7));

                    GradientDrawable chipBg = new GradientDrawable();
                    chipBg.setCornerRadius(dp(10));
                    if (isMore) {
                        chip.setTextColor(Color.parseColor("#4F46E5"));
                        chip.getPaint().setFakeBoldText(true);
                        chipBg.setColor(Color.parseColor("#1A4F46E5"));
                        chipBg.setStroke(dp(1), Color.parseColor("#664F46E5"));
                    } else if (isActive) {
                        chip.setTextColor(Color.WHITE);
                        chip.getPaint().setFakeBoldText(true);
                        chipBg.setColor(Color.parseColor("#4F46E5"));
                    } else {
                        chip.setTextColor(Color.parseColor("#334155"));
                        chipBg.setColor(Color.WHITE);
                        chipBg.setStroke(dp(1), Color.parseColor("#E2E8F0"));
                    }
                    chip.setBackground(chipBg);

                    chip.setOnClickListener(v -> {
                        if (isMore) {
                            drawerExpanded[0] = false;
                            quickCatDrawer.setVisibility(View.GONE);
                            updateCatBtnText.run();
                            showMoreCategoryCenterDialog(selectedType[0], selectedCategory[0], picked -> {
                                selectedCategory[0] = picked;
                                updateCatBtnText.run();
                                rebuildQuickDrawerRef[0].run();
                            });
                        } else {
                            selectedCategory[0] = item;
                            drawerExpanded[0] = false;
                            quickCatDrawer.setVisibility(View.GONE);
                            updateCatBtnText.run();
                        }
                    });

                    LinearLayout.LayoutParams chipLp = new LinearLayout.LayoutParams(
                            0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f
                    );
                    if (c > 0) chipLp.leftMargin = dp(5);
                    gridRow.addView(chip, chipLp);
                }
                quickCatDrawer.addView(gridRow, grLp);
            }
        };

        updateCatBtnText.run();
        rebuildQuickDrawerRef[0].run();

        final Runnable styleTypeBtn = () -> {
            GradientDrawable tb = new GradientDrawable();
            tb.setCornerRadius(dp(12));
            if ("income".equals(selectedType[0])) {
                typeBtn.setText("收入 +");
                typeBtn.setTextColor(Color.parseColor("#059669"));
                tb.setColor(Color.parseColor("#22059669"));
            } else {
                typeBtn.setText("支出 -");
                typeBtn.setTextColor(Color.parseColor("#E11D48"));
                tb.setColor(Color.parseColor("#22E11D48"));
            }
            typeBtn.setBackground(tb);
        };
        styleTypeBtn.run();
        typeBtn.setOnClickListener(v -> {
            selectedType[0] = "income".equals(selectedType[0]) ? "expense" : "income";
            List<String> list = AutoEventStore.getOrderedCategories(getApplicationContext(), selectedType[0]);
            selectedCategory[0] = list.isEmpty()
                    ? ("income".equals(selectedType[0]) ? "其他收入" : "其他支出")
                    : list.get(0);
            styleTypeBtn.run();
            updateCatBtnText.run();
            rebuildQuickDrawerRef[0].run();
        });
        row1.addView(typeBtn);

        final EditText amtEt = new EditText(this);
        amtEt.setInputType(InputType.TYPE_CLASS_NUMBER | InputType.TYPE_NUMBER_FLAG_DECIMAL);
        amtEt.setHint("输入金额");
        if (initAmount > 0) amtEt.setText(String.valueOf(initAmount));
        amtEt.setTextColor(Color.parseColor("#0F172A"));
        amtEt.setTextSize(TypedValue.COMPLEX_UNIT_SP, 18);
        amtEt.getPaint().setFakeBoldText(true);
        amtEt.setPadding(dp(12), dp(6), dp(12), dp(6));
        GradientDrawable etBg = new GradientDrawable();
        etBg.setColor(Color.parseColor("#EDF1F8"));
        etBg.setCornerRadius(dp(12));
        amtEt.setBackground(etBg);
        LinearLayout.LayoutParams amtLp = new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f);
        amtLp.leftMargin = dp(8);
        row1.addView(amtEt, amtLp);
        card.addView(row1, row1Lp);

        // 第二行：商户名称 + 分类展开按钮
        LinearLayout row2 = new LinearLayout(this);
        row2.setOrientation(LinearLayout.HORIZONTAL);
        row2.setGravity(Gravity.CENTER_VERTICAL);
        LinearLayout.LayoutParams row2Lp = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT
        );
        row2Lp.topMargin = dp(8);

        final EditText merchantEt = new EditText(this);
        merchantEt.setHint("商户名称（已自动识别，可修改）");
        merchantEt.setText(initMerchant != null ? initMerchant : "");
        merchantEt.setTextColor(Color.parseColor("#1E293B"));
        merchantEt.setTextSize(TypedValue.COMPLEX_UNIT_SP, 13);
        merchantEt.setSingleLine(true);
        merchantEt.setPadding(dp(11), dp(8), dp(11), dp(8));
        GradientDrawable mBg = new GradientDrawable();
        mBg.setColor(Color.parseColor("#EDF1F8"));
        mBg.setCornerRadius(dp(12));
        merchantEt.setBackground(mBg);
        row2.addView(merchantEt, new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f));

        catBtn.setOnClickListener(v -> {
            drawerExpanded[0] = !drawerExpanded[0];
            if (drawerExpanded[0]) {
                rebuildQuickDrawerRef[0].run();
                quickCatDrawer.setVisibility(View.VISIBLE);
            } else {
                quickCatDrawer.setVisibility(View.GONE);
            }
            updateCatBtnText.run();
        });
        LinearLayout.LayoutParams catLp = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT
        );
        catLp.leftMargin = dp(6);
        row2.addView(catBtn, catLp);
        card.addView(row2, row2Lp);

        // 展开式常用分类抽屉（紧跟在分类按钮下面，点击展开/收起）
        LinearLayout.LayoutParams drawerLp = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT
        );
        drawerLp.topMargin = dp(7);
        card.addView(quickCatDrawer, drawerLp);

        // 第三行：智能猜测“大概干了什么 / 用途备注”
        final EditText purposeEt = new EditText(this);
        purposeEt.setHint("猜测用途：大概买了什么/干了什么（可修改）");
        purposeEt.setText(initPurposeGuess != null ? initPurposeGuess : "");
        purposeEt.setTextColor(Color.parseColor("#334155"));
        purposeEt.setTextSize(TypedValue.COMPLEX_UNIT_SP, 12.5f);
        purposeEt.setSingleLine(true);
        purposeEt.setPadding(dp(11), dp(7), dp(11), dp(7));
        GradientDrawable pBg = new GradientDrawable();
        pBg.setColor(Color.parseColor("#F5F3FF"));
        pBg.setCornerRadius(dp(12));
        pBg.setStroke(dp(1), Color.parseColor("#334F46E5"));
        purposeEt.setBackground(pBg);
        LinearLayout.LayoutParams pLp = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT
        );
        pLp.topMargin = dp(7);
        card.addView(purposeEt, pLp);

        // 第四行（截屏来源专属）：顺手删图勾选框 + 免费智谱 AI 视觉精识按钮
        final CheckBox[] deleteCheckHolder = new CheckBox[]{null};
        if (screenshotUri != null) {
            LinearLayout optRow = new LinearLayout(this);
            optRow.setOrientation(LinearLayout.HORIZONTAL);
            optRow.setGravity(Gravity.CENTER_VERTICAL);
            LinearLayout.LayoutParams optLp = new LinearLayout.LayoutParams(
                    LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT
            );
            optLp.topMargin = dp(7);

            if (allowDeleteScreenshot) {
                CheckBox delCb = new CheckBox(this);
                delCb.setText("入账后顺手删掉这张截图");
                delCb.setTextColor(Color.parseColor("#475569"));
                delCb.setTextSize(TypedValue.COMPLEX_UNIT_SP, 11.5f);
                delCb.setChecked(AutoEventStore.isDeleteScreenshotDefault(this));
                delCb.setOnCheckedChangeListener((btn, checked) ->
                        AutoEventStore.setDeleteScreenshotDefault(getApplicationContext(), checked));
                optRow.addView(delCb, new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f));
                deleteCheckHolder[0] = delCb;
            } else {
                optRow.addView(new View(this), new LinearLayout.LayoutParams(0, dp(1), 1f));
            }

            final Button aiBtn = new Button(this);
            aiBtn.setText("✨ AI精识");
            aiBtn.setAllCaps(false);
            aiBtn.setTextSize(TypedValue.COMPLEX_UNIT_SP, 11);
            aiBtn.setTextColor(Color.parseColor("#4F46E5"));
            aiBtn.setPadding(dp(10), dp(4), dp(10), dp(4));
            aiBtn.setMinHeight(0);
            aiBtn.setMinimumHeight(dp(30));
            GradientDrawable aiBg = new GradientDrawable();
            aiBg.setColor(Color.parseColor("#184F46E5"));
            aiBg.setCornerRadius(dp(10));
            aiBg.setStroke(dp(1), Color.parseColor("#554F46E5"));
            aiBtn.setBackground(aiBg);
            aiBtn.setOnClickListener(v -> {
                String zhipuKey = AutoEventStore.getZhipuKey(getApplicationContext());
                if (zhipuKey == null || zhipuKey.trim().isEmpty()) {
                    Toast.makeText(
                            this,
                            "请先在「曲线 → AI复盘」配置免费智谱 API Key 即可开启 AI 视觉精识",
                            Toast.LENGTH_LONG
                    ).show();
                    return;
                }
                aiBtn.setEnabled(false);
                aiBtn.setText("识图中…");
                badgeTv.setText("智谱视觉分析中…");
                executor.execute(() -> {
                    ScreenshotOcrEngine.OcrBillResult aiRes =
                            ScreenshotOcrEngine.recognizeWithZhipuVision(getApplicationContext(), screenshotUri, zhipuKey);
                    mainHandler.post(() -> {
                        aiBtn.setEnabled(true);
                        aiBtn.setText("✨ AI精识");
                        if (aiRes != null && aiRes.amount > 0) {
                            selectedType[0] = aiRes.type;
                            styleTypeBtn.run();
                            amtEt.setText(String.valueOf(aiRes.amount));
                            if (aiRes.merchant != null && !aiRes.merchant.isEmpty()) {
                                merchantEt.setText(aiRes.merchant);
                            }
                            if (aiRes.categoryName != null && !aiRes.categoryName.isEmpty()) {
                                selectedCategory[0] = aiRes.categoryName;
                                updateCatBtnText.run();
                                rebuildQuickDrawerRef[0].run();
                            }
                            if (aiRes.purposeGuess != null && !aiRes.purposeGuess.isEmpty()) {
                                purposeEt.setText(aiRes.purposeGuess);
                            }
                            badgeTv.setText("智谱 GLM-4V 精识");
                            Toast.makeText(this, "AI 已识别商户、分类与消费用途", Toast.LENGTH_SHORT).show();
                        } else {
                            badgeTv.setText("离线 OCR 智能识别");
                            Toast.makeText(this, "AI 精识未返回结果，请检查网络或直接微调", Toast.LENGTH_SHORT).show();
                        }
                    });
                });
            });
            optRow.addView(aiBtn);
            card.addView(optRow, optLp);
        }

        // 第五行：取消 / 确认入账
        LinearLayout actions = new LinearLayout(this);
        actions.setOrientation(LinearLayout.HORIZONTAL);
        LinearLayout.LayoutParams actLp = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT
        );
        actLp.topMargin = dp(9);

        Button cancelBtn = new Button(this);
        cancelBtn.setText("取消");
        cancelBtn.setAllCaps(false);
        cancelBtn.setTextColor(Color.parseColor("#475569"));
        GradientDrawable cBg = new GradientDrawable();
        cBg.setColor(Color.parseColor("#E2E8F0"));
        cBg.setCornerRadius(dp(12));
        cancelBtn.setBackground(cBg);
        cancelBtn.setOnClickListener(v -> removeReviewPopup());
        LinearLayout.LayoutParams cLp = new LinearLayout.LayoutParams(0, dp(40), 1f);
        cLp.rightMargin = dp(8);
        actions.addView(cancelBtn, cLp);

        Button okBtn = new Button(this);
        okBtn.setText("✓ 确认入账");
        okBtn.setAllCaps(false);
        okBtn.setTextColor(Color.WHITE);
        GradientDrawable oBg = new GradientDrawable(
                GradientDrawable.Orientation.LEFT_RIGHT,
                new int[]{Color.parseColor("#4F46E5"), Color.parseColor("#06B6D4")}
        );
        oBg.setCornerRadius(dp(12));
        okBtn.setBackground(oBg);
        okBtn.setOnClickListener(v -> {
            double finalAmt = ScreenshotOcrEngine.safeDouble(amtEt.getText().toString().trim());
            if (finalAmt <= 0) {
                Toast.makeText(this, "请输入有效金额", Toast.LENGTH_SHORT).show();
                return;
            }
            String finalMerchant = merchantEt.getText().toString().trim();
            if (finalMerchant.isEmpty()) finalMerchant = "截屏识账";
            String finalPurpose = purposeEt.getText().toString().trim();

            // 记录该分类使用频率 +1，下次截屏更懂你的常用分类
            AutoEventStore.recordCategoryUseAndEnsureExists(
                    getApplicationContext(),
                    selectedType[0],
                    selectedCategory[0]
            );
            AutoEventStore.enqueueVerifiedOverlay(
                    getApplicationContext(),
                    selectedType[0],
                    finalAmt,
                    finalMerchant,
                    selectedCategory[0],
                    finalPurpose,
                    rawText,
                    channelHint
            );
            boolean shouldDelete = deleteCheckHolder[0] != null && deleteCheckHolder[0].isChecked();
            removeReviewPopup();
            String msg = "已入账：" + finalMerchant + " ¥" + finalAmt
                    + (finalPurpose.isEmpty() ? "" : "（" + finalPurpose + "）");
            Toast.makeText(this, msg, Toast.LENGTH_SHORT).show();
            if (shouldDelete && screenshotUri != null) {
                deleteScreenshotCompat(screenshotUri);
            }
        });
        LinearLayout.LayoutParams oLp = new LinearLayout.LayoutParams(0, dp(40), 1.4f);
        actions.addView(okBtn, oLp);

        card.addView(actions, actLp);
        outer.addView(card);

        try {
            outer.setAlpha(0f);
            outer.setTranslationY(-dp(24));
            wm.addView(outer, params);
            reviewPopupView = outer;
            outer.animate()
                    .alpha(1f)
                    .translationY(0f)
                    .setDuration(220L)
                    .start();
            AutoEventStore.appendCaptureLog(getApplicationContext(), "审核弹窗已显示 ✓");
        } catch (Exception e) {
            AutoEventStore.appendCaptureLog(getApplicationContext(), "弹窗被拦截：" + e.getMessage());
            Toast.makeText(this, "弹出审核窗失败（请检查后台弹出界面/悬浮窗权限）：" + e.getMessage(), Toast.LENGTH_LONG).show();
        }
    }

    /**
     * 居中独立悬浮弹窗：搜索全部分类 + 新建自定义类别（点「更多 +」后弹出）
     */
    private void showMoreCategoryCenterDialog(
            final String txType,
            final String currentCategory,
            final CategorySelectedCallback callback
    ) {
        removeMoreCategoryDialog();

        WindowManager.LayoutParams params = new WindowManager.LayoutParams(
                WindowManager.LayoutParams.MATCH_PARENT,
                WindowManager.LayoutParams.MATCH_PARENT,
                getOverlayWindowType(),
                WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN,
                PixelFormat.TRANSLUCENT
        );
        params.gravity = Gravity.CENTER;
        params.softInputMode = WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE;

        FrameLayout backdrop = new FrameLayout(this);
        backdrop.setBackgroundColor(Color.parseColor("#880F172A"));
        backdrop.setOnClickListener(v -> removeMoreCategoryDialog());

        LinearLayout dialogCard = new LinearLayout(this);
        dialogCard.setOrientation(LinearLayout.VERTICAL);
        dialogCard.setPadding(dp(16), dp(14), dp(16), dp(14));
        dialogCard.setClickable(true);
        GradientDrawable dBg = new GradientDrawable();
        dBg.setColor(Color.WHITE);
        dBg.setCornerRadius(dp(22));
        dBg.setStroke(dp(1), Color.parseColor("#554F46E5"));
        dialogCard.setBackground(dBg);
        dialogCard.setElevation(dp(18));

        FrameLayout.LayoutParams cardLp = new FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.WRAP_CONTENT,
                Gravity.CENTER
        );
        cardLp.leftMargin = dp(20);
        cardLp.rightMargin = dp(20);

        // 标题栏
        LinearLayout topBar = new LinearLayout(this);
        topBar.setOrientation(LinearLayout.HORIZONTAL);
        topBar.setGravity(Gravity.CENTER_VERTICAL);

        TextView title = new TextView(this);
        title.setText("income".equals(txType) ? "全部分类 · 收入" : "全部分类 · 支出");
        title.setTextColor(Color.parseColor("#0F172A"));
        title.setTextSize(TypedValue.COMPLEX_UNIT_SP, 15);
        title.getPaint().setFakeBoldText(true);
        topBar.addView(title, new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f));

        TextView closeBtn = new TextView(this);
        closeBtn.setText("✕");
        closeBtn.setTextColor(Color.parseColor("#64748B"));
        closeBtn.setTextSize(TypedValue.COMPLEX_UNIT_SP, 16);
        closeBtn.setPadding(dp(10), dp(4), dp(6), dp(4));
        closeBtn.setOnClickListener(v -> removeMoreCategoryDialog());
        topBar.addView(closeBtn);
        dialogCard.addView(topBar);

        // 搜索框
        final EditText searchEt = new EditText(this);
        searchEt.setHint("🔍 搜索分类名称（如：交通、水电、奶茶）");
        searchEt.setSingleLine(true);
        searchEt.setTextColor(Color.parseColor("#0F172A"));
        searchEt.setTextSize(TypedValue.COMPLEX_UNIT_SP, 13);
        searchEt.setPadding(dp(12), dp(9), dp(12), dp(9));
        GradientDrawable sBg = new GradientDrawable();
        sBg.setColor(Color.parseColor("#F1F5F9"));
        sBg.setCornerRadius(dp(12));
        searchEt.setBackground(sBg);
        LinearLayout.LayoutParams sLp = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT
        );
        sLp.topMargin = dp(10);
        dialogCard.addView(searchEt, sLp);

        // 可滚动分类网格（3 列）
        ScrollView scrollView = new ScrollView(this);
        final LinearLayout listContainer = new LinearLayout(this);
        listContainer.setOrientation(LinearLayout.VERTICAL);
        scrollView.addView(listContainer);

        LinearLayout.LayoutParams svLp = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, dp(220)
        );
        svLp.topMargin = dp(10);
        dialogCard.addView(scrollView, svLp);

        final List<String> allCategories = AutoEventStore.getOrderedCategories(getApplicationContext(), txType);

        final Runnable renderFiltered = () -> {
            listContainer.removeAllViews();
            String kw = searchEt.getText().toString().trim().toLowerCase(Locale.ROOT);
            List<String> matched = new ArrayList<>();
            for (String c : allCategories) {
                if (kw.isEmpty() || c.toLowerCase(Locale.ROOT).contains(kw)) {
                    matched.add(c);
                }
            }
            if (matched.isEmpty()) {
                TextView emptyTv = new TextView(this);
                emptyTv.setText("没找到「" + kw + "」，可直接在下方一键新建 👇");
                emptyTv.setTextColor(Color.parseColor("#64748B"));
                emptyTv.setTextSize(TypedValue.COMPLEX_UNIT_SP, 12);
                emptyTv.setGravity(Gravity.CENTER);
                emptyTv.setPadding(dp(8), dp(28), dp(8), dp(28));
                listContainer.addView(emptyTv);
                return;
            }

            int cols = 3;
            int rows = (matched.size() + cols - 1) / cols;
            for (int r = 0; r < rows; r++) {
                LinearLayout row = new LinearLayout(this);
                row.setOrientation(LinearLayout.HORIZONTAL);
                LinearLayout.LayoutParams rLp = new LinearLayout.LayoutParams(
                        LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT
                );
                if (r > 0) rLp.topMargin = dp(7);

                for (int c = 0; c < cols; c++) {
                    int idx = r * cols + c;
                    if (idx >= matched.size()) {
                        row.addView(new View(this), new LinearLayout.LayoutParams(0, dp(1), 1f));
                        continue;
                    }
                    final String name = matched.get(idx);
                    final boolean active = name.equals(currentCategory);

                    TextView chip = new TextView(this);
                    chip.setText(name);
                    chip.setGravity(Gravity.CENTER);
                    chip.setSingleLine(true);
                    chip.setEllipsize(TextUtils.TruncateAt.END);
                    chip.setTextSize(TypedValue.COMPLEX_UNIT_SP, 12);
                    chip.setPadding(dp(6), dp(9), dp(6), dp(9));

                    GradientDrawable cb = new GradientDrawable();
                    cb.setCornerRadius(dp(11));
                    if (active) {
                        chip.setTextColor(Color.WHITE);
                        chip.getPaint().setFakeBoldText(true);
                        cb.setColor(Color.parseColor("#4F46E5"));
                    } else {
                        chip.setTextColor(Color.parseColor("#1E293B"));
                        cb.setColor(Color.parseColor("#F8FAFC"));
                        cb.setStroke(dp(1), Color.parseColor("#E2E8F0"));
                    }
                    chip.setBackground(cb);
                    chip.setOnClickListener(v -> {
                        removeMoreCategoryDialog();
                        callback.onSelected(name);
                    });

                    LinearLayout.LayoutParams cLp = new LinearLayout.LayoutParams(
                            0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f
                    );
                    if (c > 0) cLp.leftMargin = dp(6);
                    row.addView(chip, cLp);
                }
                listContainer.addView(row, rLp);
            }
        };

        renderFiltered.run();
        searchEt.addTextChangedListener(new TextWatcher() {
            @Override
            public void beforeTextChanged(CharSequence s, int start, int count, int after) {}

            @Override
            public void onTextChanged(CharSequence s, int start, int before, int count) {
                renderFiltered.run();
            }

            @Override
            public void afterTextChanged(Editable s) {}
        });

        // 分割线 + 新建自定义类别栏
        View divider = new View(this);
        divider.setBackgroundColor(Color.parseColor("#E2E8F0"));
        LinearLayout.LayoutParams divLp = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, dp(1)
        );
        divLp.topMargin = dp(10);
        dialogCard.addView(divider, divLp);

        TextView newHint = new TextView(this);
        newHint.setText("没找到合适分类？直接新建一个（会永久保存到账本）：");
        newHint.setTextColor(Color.parseColor("#64748B"));
        newHint.setTextSize(TypedValue.COMPLEX_UNIT_SP, 11);
        LinearLayout.LayoutParams nhLp = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT
        );
        nhLp.topMargin = dp(8);
        dialogCard.addView(newHint, nhLp);

        LinearLayout createRow = new LinearLayout(this);
        createRow.setOrientation(LinearLayout.HORIZONTAL);
        createRow.setGravity(Gravity.CENTER_VERTICAL);
        LinearLayout.LayoutParams crLp = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT
        );
        crLp.topMargin = dp(6);

        final EditText newCatEt = new EditText(this);
        newCatEt.setHint("输入新分类名（如：奶茶社交）");
        newCatEt.setSingleLine(true);
        newCatEt.setTextColor(Color.parseColor("#0F172A"));
        newCatEt.setTextSize(TypedValue.COMPLEX_UNIT_SP, 12.5f);
        newCatEt.setPadding(dp(11), dp(8), dp(11), dp(8));
        GradientDrawable nBg = new GradientDrawable();
        nBg.setColor(Color.parseColor("#F1F5F9"));
        nBg.setCornerRadius(dp(11));
        newCatEt.setBackground(nBg);
        createRow.addView(newCatEt, new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f));

        Button createBtn = new Button(this);
        createBtn.setText("+ 新建并用");
        createBtn.setAllCaps(false);
        createBtn.setTextSize(TypedValue.COMPLEX_UNIT_SP, 12);
        createBtn.setTextColor(Color.WHITE);
        createBtn.setPadding(dp(12), dp(6), dp(12), dp(6));
        createBtn.setMinHeight(0);
        createBtn.setMinimumHeight(dp(38));
        GradientDrawable cbBg = new GradientDrawable(
                GradientDrawable.Orientation.LEFT_RIGHT,
                new int[]{Color.parseColor("#4F46E5"), Color.parseColor("#06B6D4")}
        );
        cbBg.setCornerRadius(dp(11));
        createBtn.setBackground(cbBg);
        createBtn.setOnClickListener(v -> {
            String customName = newCatEt.getText().toString().trim();
            if (customName.isEmpty()) {
                // 如果搜索框有内容但新建框空着，自动帮用户拿搜索框里的词新建
                customName = searchEt.getText().toString().trim();
            }
            if (customName.isEmpty()) {
                Toast.makeText(this, "请先输入新分类名称", Toast.LENGTH_SHORT).show();
                return;
            }
            if (customName.length() > 10) {
                customName = customName.substring(0, 10);
            }
            AutoEventStore.recordCategoryUseAndEnsureExists(getApplicationContext(), txType, customName);
            removeMoreCategoryDialog();
            callback.onSelected(customName);
            Toast.makeText(this, "已新建分类「" + customName + "」", Toast.LENGTH_SHORT).show();
        });
        LinearLayout.LayoutParams cbLp = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT
        );
        cbLp.leftMargin = dp(7);
        createRow.addView(createBtn, cbLp);

        dialogCard.addView(createRow, crLp);
        backdrop.addView(dialogCard, cardLp);

        try {
            wm.addView(backdrop, params);
            moreCategoryDialogView = backdrop;
        } catch (Exception e) {
            Toast.makeText(this, "打开分类搜索窗失败：" + e.getMessage(), Toast.LENGTH_SHORT).show();
        }
    }

    private void deleteScreenshotCompat(Uri uri) {
        if (uri == null) return;
        Uri targetUri = uri;
        if ("file".equalsIgnoreCase(uri.getScheme()) && uri.getPath() != null) {
            File f = new File(uri.getPath());
            Uri mediaUri = findMediaUriByFileName(f.getName());
            if (mediaUri != null) {
                targetUri = mediaUri;
            } else {
                try {
                    if (f.exists() && f.delete()) {
                        Toast.makeText(this, "已顺手清理账单截图", Toast.LENGTH_SHORT).show();
                        return;
                    }
                } catch (Exception ignored) {
                }
            }
        }
        try {
            int deleted = getContentResolver().delete(targetUri, null, null);
            if (deleted > 0) {
                Toast.makeText(this, "已顺手清理账单截图", Toast.LENGTH_SHORT).show();
                return;
            }
        } catch (SecurityException ignored) {
        } catch (Exception ignored) {
        }
        if ("content".equalsIgnoreCase(targetUri.getScheme())) {
            try {
                Intent delIntent = new Intent(this, DeleteScreenshotActivity.class);
                delIntent.putExtra(DeleteScreenshotActivity.EXTRA_URI, targetUri.toString());
                delIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                startActivity(delIntent);
            } catch (Exception ignored) {
            }
        }
    }

    private int dp(int v) {
        return Math.round(v * getResources().getDisplayMetrics().density);
    }

    @Override
    public void onDestroy() {
        if (instance == this) instance = null;
        if (screenshotObserver != null) {
            try {
                getContentResolver().unregisterContentObserver(screenshotObserver);
            } catch (Exception ignored) {
            }
            screenshotObserver = null;
        }
        stopScreenshotFileObservers();
        if (leadingScanRunnable != null) {
            mainHandler.removeCallbacks(leadingScanRunnable);
            leadingScanRunnable = null;
        }
        if (midScanRunnable != null) {
            mainHandler.removeCallbacks(midScanRunnable);
            midScanRunnable = null;
        }
        if (trailingScanRunnable != null) {
            mainHandler.removeCallbacks(trailingScanRunnable);
            trailingScanRunnable = null;
        }
        if (lateScanRunnable != null) {
            mainHandler.removeCallbacks(lateScanRunnable);
            lateScanRunnable = null;
        }
        removeScanningPillImmediate();
        removeReviewPopup();
        executor.shutdownNow();
        super.onDestroy();
    }

    @Override
    public void onTaskRemoved(Intent rootIntent) {
        super.onTaskRemoved(rootIntent);
        // 用户从最近任务划掉主界面后，若开启了三指截屏监听，重新保活服务防止漏检
        if (AutoEventStore.isScreenshotWatchEnabled(this) && hasMediaImagesPermission(this)) {
            syncServiceState(getApplicationContext());
        }
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }
}
