package com.neonledger.offline;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.provider.Telephony;
import android.telephony.SmsMessage;

import java.util.regex.Pattern;

/**
 * Android 实时银行动账短信接收器（纯离线）：
 * 仅筛选包含动账关键词与金额数字的短信，自动过滤验证码和营销短信。
 */
public class LedgerSmsReceiver extends BroadcastReceiver {

    private static final Pattern FINANCE_KEYWORD = Pattern.compile(
            "消费|支出|扣款|支付|转出|转入|收入|入账|到账|退款|刷卡|工资|代发|银联|财付通|支付宝|银行|充值|缴费|交费"
    );
    private static final Pattern AMOUNT_NUMBER = Pattern.compile("\\d+(?:,\\d{3})*(?:\\.\\d{1,2})?");
    private static final Pattern NOISE_KEYWORD = Pattern.compile("验证码|动态码|校验码|请勿泄露");

    @Override
    public void onReceive(Context context, Intent intent) {
        if (intent == null || !Telephony.Sms.Intents.SMS_RECEIVED_ACTION.equals(intent.getAction())) {
            return;
        }

        SmsMessage[] messages = Telephony.Sms.Intents.getMessagesFromIntent(intent);
        if (messages == null || messages.length == 0) return;

        String sender = "";
        long timestamp = System.currentTimeMillis();
        StringBuilder fullBody = new StringBuilder();

        for (SmsMessage msg : messages) {
            if (msg == null) continue;
            if (sender.isEmpty() && msg.getDisplayOriginatingAddress() != null) {
                sender = msg.getDisplayOriginatingAddress();
            }
            if (msg.getTimestampMillis() > 0) {
                timestamp = msg.getTimestampMillis();
            }
            if (msg.getDisplayMessageBody() != null) {
                fullBody.append(msg.getDisplayMessageBody());
            }
        }

        String content = fullBody.toString().trim();
        if (content.isEmpty()) return;
        if (NOISE_KEYWORD.matcher(content).find()) return;

        if (FINANCE_KEYWORD.matcher(content).find() && AMOUNT_NUMBER.matcher(content).find()) {
            AutoEventStore.enqueue(
                    context.getApplicationContext(),
                    "sms",
                    sender,
                    "",
                    content,
                    timestamp
            );
        }
    }
}
