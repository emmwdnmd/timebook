package com.neonledger.offline;

import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;

import androidx.core.view.WindowCompat;

import com.getcapacitor.BridgeActivity;

import java.io.File;

public class MainActivity extends BridgeActivity {

    private static final String PREF_CACHE_GUARD = "timebook_webview_cache_guard";
    private static final String KEY_LAST_VERSION_CODE = "last_version_code";

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        // 在 WebView 初始化前清理旧版误注册的 Service Worker 与静态缓存（绝不动 IndexedDB/LocalStorage 用户数据）
        purgeStaleServiceWorkerOnUpgrade();
        registerPlugin(AutoLedgerPlugin.class);
        super.onCreate(savedInstanceState);
        WindowCompat.setDecorFitsSystemWindows(getWindow(), false);
        getWindow().setStatusBarColor(Color.TRANSPARENT);
        getWindow().setNavigationBarColor(Color.TRANSPARENT);
        handleIncomingShareIntent(getIntent());
    }

    private void purgeStaleServiceWorkerOnUpgrade() {
        try {
            SharedPreferences prefs = getSharedPreferences(PREF_CACHE_GUARD, MODE_PRIVATE);
            android.content.pm.PackageInfo pi = getPackageManager()
                    .getPackageInfo(getPackageName(), 0);
            long curVer = Build.VERSION.SDK_INT >= Build.VERSION_CODES.P
                    ? pi.getLongVersionCode()
                    : pi.versionCode;
            long prevVer = prefs.getLong(KEY_LAST_VERSION_CODE, -1L);
            File swDir = new File(getApplicationInfo().dataDir, "app_webview/Default/Service Worker");
            if (prevVer != curVer || swDir.exists()) {
                deleteRecursively(swDir);
                deleteRecursively(new File(getApplicationInfo().dataDir, "app_webview/Default/Code Cache"));
                deleteRecursively(new File(getApplicationInfo().dataDir, "app_webview/Default/Cache"));
                prefs.edit().putLong(KEY_LAST_VERSION_CODE, curVer).apply();
            }
        } catch (Throwable ignored) {
            // 清理失败不影响正常启动
        }
    }

    private void deleteRecursively(File target) {
        if (target == null || !target.exists()) return;
        if (target.isDirectory()) {
            File[] children = target.listFiles();
            if (children != null) {
                for (File child : children) {
                    deleteRecursively(child);
                }
            }
        }
        //noinspection ResultOfMethodCallIgnored
        target.delete();
    }

    @Override
    public void onResume() {
        super.onResume();
        // 切回前台时无感保活三指截屏监听服务，防止系统后台省电回收后漏检
        FloatingCaptureService.syncServiceState(getApplicationContext());
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        handleIncomingShareIntent(intent);
    }

    private void handleIncomingShareIntent(Intent intent) {
        if (intent == null) return;
        String action = intent.getAction();
        String type = intent.getType();
        if (Intent.ACTION_SEND.equals(action) && type != null && type.startsWith("image/")) {
            Uri imageUri;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                imageUri = intent.getParcelableExtra(Intent.EXTRA_STREAM, Uri.class);
            } else {
                //noinspection deprecation
                imageUri = intent.getParcelableExtra(Intent.EXTRA_STREAM);
            }
            if (imageUri != null) {
                // 防止旋转/恢复页面时重复处理同一个分享 Intent
                intent.setAction(Intent.ACTION_MAIN);
                FloatingCaptureService.processSharedImage(getApplicationContext(), imageUri);
            }
        }
    }
}
