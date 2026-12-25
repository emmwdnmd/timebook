package com.neonledger.offline;

import android.app.Notification;
import android.os.Bundle;
import android.service.notification.NotificationListenerService;
import android.service.notification.StatusBarNotification;

import java.util.regex.Pattern;

/**
 * Android 系统通知栏实时监听服务：
 * 纯离线拦截微信、支付宝、云闪付及银行 APP 的动账通知。
 */
public class LedgerNotificationService extends NotificationListenerService {

    private static final Pattern FINANCE_KEYWORD = Pattern.compile(
            "支付|付款|消费|扣款|支出|收入|收款|入账|到账|转入|转出|退款|花呗|零钱|刷卡|工资|代发"
    );

    private static final Pattern AMOUNT_NUMBER = Pattern.compile("\\d+(?:,\\d{3})*(?:\\.\\d{1,2})?");

    private static final Pattern NOISE_KEYWORD = Pattern.compile(
            "验证码|动态码|校验码|正在运行|下载完成|电量"
    );

    @Override
    public void onNotificationPosted(StatusBarNotification sbn) {
        if (sbn == null) return;
        String pkg = sbn.getPackageName();
        if (pkg == null || pkg.equals(getPackageName())) return;

        Notification notification = sbn.getNotification();
        if (notification == null || notification.extras == null) return;

        Bundle extras = notification.extras;
        CharSequence titleCs = extras.getCharSequence(Notification.EXTRA_TITLE);
        CharSequence textCs = extras.getCharSequence(Notification.EXTRA_TEXT);
        CharSequence bigTextCs = extras.getCharSequence(Notification.EXTRA_BIG_TEXT);

        String title = titleCs != null ? titleCs.toString().trim() : "";
        String body = bigTextCs != null && bigTextCs.length() > 0
                ? bigTextCs.toString().trim()
                : (textCs != null ? textCs.toString().trim() : "");

        String combined = (title + " " + body).trim();
        if (combined.isEmpty()) return;
        if (NOISE_KEYWORD.matcher(combined).find()) return;

        boolean looksFinancial = FINANCE_KEYWORD.matcher(combined).find()
                && AMOUNT_NUMBER.matcher(combined).find();

        if (!looksFinancial) return;

        AutoEventStore.enqueue(
                getApplicationContext(),
                "notification",
                pkg,
                title,
                body.isEmpty() ? title : body,
                sbn.getPostTime() > 0 ? sbn.getPostTime() : System.currentTimeMillis()
        );
    }
}
