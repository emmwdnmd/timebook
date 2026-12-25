package com.neonledger.offline;

import android.app.Activity;
import android.app.PendingIntent;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.MediaStore;
import android.widget.Toast;

import java.util.Collections;

/**
 * 透明轻量辅助 Activity：
 * Android 11+ (API 30+) 删除系统截屏属于跨应用媒体删除，需通过 MediaStore.createDeleteRequest
 * 拉起系统原生的“允许删除这张截图”一步确认框。由悬浮审核弹窗按需拉起，完成后立刻自动关闭。
 */
public class DeleteScreenshotActivity extends Activity {

    public static final String EXTRA_URI = "screenshot_uri";
    private static final int REQ_DELETE = 9051;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        String uriStr = getIntent() != null ? getIntent().getStringExtra(EXTRA_URI) : null;
        if (uriStr == null || uriStr.trim().isEmpty()) {
            finish();
            return;
        }

        Uri uri = Uri.parse(uriStr);
        try {
            // 先尝试直接删除（Android 10 及以下或应用自有文件）
            int deleted = getContentResolver().delete(uri, null, null);
            if (deleted > 0) {
                Toast.makeText(this, "已顺手清理账单截图", Toast.LENGTH_SHORT).show();
                finish();
                return;
            }
        } catch (SecurityException ignored) {
            // Android 11+ 对系统截屏会抛 RecoverableSecurityException，走下面的原生 createDeleteRequest
        } catch (Exception ignored) {
        }

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            try {
                PendingIntent pi = MediaStore.createDeleteRequest(
                        getContentResolver(),
                        Collections.singletonList(uri)
                );
                startIntentSenderForResult(
                        pi.getIntentSender(),
                        REQ_DELETE,
                        null,
                        0,
                        0,
                        0
                );
                return;
            } catch (Exception e) {
                Toast.makeText(this, "无法删图：" + e.getMessage(), Toast.LENGTH_SHORT).show();
            }
        }
        finish();
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode == REQ_DELETE && resultCode == RESULT_OK) {
            Toast.makeText(this, "已顺手删掉账单截图", Toast.LENGTH_SHORT).show();
        }
        finish();
    }
}
