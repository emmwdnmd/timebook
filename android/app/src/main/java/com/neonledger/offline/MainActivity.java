package com.neonledger.offline;

import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;

import androidx.core.view.WindowCompat;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(AutoLedgerPlugin.class);
        super.onCreate(savedInstanceState);
        WindowCompat.setDecorFitsSystemWindows(getWindow(), false);
        getWindow().setStatusBarColor(Color.TRANSPARENT);
        getWindow().setNavigationBarColor(Color.TRANSPARENT);
        handleIncomingShareIntent(getIntent());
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
