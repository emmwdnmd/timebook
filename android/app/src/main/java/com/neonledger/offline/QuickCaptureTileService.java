package com.neonledger.offline;

import android.os.Handler;
import android.os.Looper;
import android.service.quicksettings.Tile;
import android.service.quicksettings.TileService;

/**
 * Android 下拉控制中心快捷磁贴：「霓虹一拍记账」
 * 不想放侧边悬浮条时，随时在微信/支付宝页面下拉状态栏点一下磁贴即可识别并弹审核浮窗！
 */
public class QuickCaptureTileService extends TileService {

    @Override
    public void onStartListening() {
        super.onStartListening();
        Tile tile = getQsTile();
        if (tile != null) {
            tile.setState(Tile.STATE_ACTIVE);
            tile.updateTile();
        }
    }

    @Override
    public void onClick() {
        super.onClick();
        // 延迟 450ms 待系统通知栏自然收起后触发当前微信/支付宝页识别
        new Handler(Looper.getMainLooper()).postDelayed(() -> {
            FloatingCaptureService.triggerCaptureNow(getApplicationContext());
        }, 450L);
    }
}
