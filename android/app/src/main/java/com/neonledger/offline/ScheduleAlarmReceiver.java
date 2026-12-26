package com.neonledger.offline;

import android.app.AlarmManager;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.media.AudioAttributes;
import android.media.RingtoneManager;
import android.net.Uri;
import android.os.Build;
import android.os.PowerManager;

import androidx.core.app.NotificationCompat;

import org.json.JSONObject;

import java.util.Iterator;

/**
 * 时光记本 · 未来行程系统通知 & 强闹钟提醒引擎：
 * - 支持普通横幅通知（notify）与穿透休眠强响铃震动闹钟（alarm，使用 AlarmManager.setAlarmClock）；
 * - 内置本地持久化队列，手机重启或修改系统时间后自动恢复所有未到期未来提醒。
 */
public class ScheduleAlarmReceiver extends BroadcastReceiver {

    private static final String PREF_NAME = "neon_schedule_reminders_v1";
    private static final String KEY_MAP_JSON = "reminders_map";

    public static final String CHANNEL_NOTIFY = "timebook_schedule_notify_v1";
    public static final String CHANNEL_ALARM = "timebook_schedule_alarm_v1";

    public static final String ACTION_TRIGGER = "com.neonledger.offline.ACTION_SCHEDULE_REMINDER";
    public static final String EXTRA_ID = "rem_id";
    public static final String EXTRA_TITLE = "rem_title";
    public static final String EXTRA_BODY = "rem_body";
    public static final String EXTRA_IS_ALARM = "rem_is_alarm";

    @Override
    public void onReceive(Context context, Intent intent) {
        if (context == null || intent == null) return;
        String action = intent.getAction();
        if (Intent.ACTION_BOOT_COMPLETED.equals(action)
                || Intent.ACTION_TIME_CHANGED.equals(action)
                || Intent.ACTION_TIMEZONE_CHANGED.equals(action)) {
            rescheduleAllPending(context.getApplicationContext());
            // 手机重启或系统校时后顺手恢复三指截屏监听服务，避免重启后后台无反应
            if (Intent.ACTION_BOOT_COMPLETED.equals(action)) {
                FloatingCaptureService.syncServiceState(context.getApplicationContext());
            }
            return;
        }

        String id = intent.getStringExtra(EXTRA_ID);
        String title = intent.getStringExtra(EXTRA_TITLE);
        String body = intent.getStringExtra(EXTRA_BODY);
        boolean isAlarm = intent.getBooleanExtra(EXTRA_IS_ALARM, false);

        if (title == null || title.trim().isEmpty()) {
            title = "时光记本 · 行程提醒";
        }
        if (body == null) {
            body = "";
        }

        showNotification(context.getApplicationContext(), id != null ? id : String.valueOf(System.currentTimeMillis()), title, body, isAlarm);
        if (id != null && !id.isEmpty()) {
            removeStoredReminder(context.getApplicationContext(), id);
        }
    }

    public static void ensureChannels(Context ctx) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;

        if (nm.getNotificationChannel(CHANNEL_NOTIFY) == null) {
            NotificationChannel ch = new NotificationChannel(
                    CHANNEL_NOTIFY,
                    "行程通知提醒",
                    NotificationManager.IMPORTANCE_HIGH
            );
            ch.setDescription("未来行程到达提醒时间时弹出通知横幅");
            ch.enableVibration(true);
            ch.setVibrationPattern(new long[]{0, 260, 140, 260});
            nm.createNotificationChannel(ch);
        }

        if (nm.getNotificationChannel(CHANNEL_ALARM) == null) {
            NotificationChannel ch = new NotificationChannel(
                    CHANNEL_ALARM,
                    "行程闹钟强提醒",
                    NotificationManager.IMPORTANCE_HIGH
            );
            ch.setDescription("重要未来行程响起系统闹钟铃声与强震动");
            Uri alarmSound = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM);
            if (alarmSound == null) {
                alarmSound = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION);
            }
            AudioAttributes attrs = new AudioAttributes.Builder()
                    .setUsage(AudioAttributes.USAGE_ALARM)
                    .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                    .build();
            ch.setSound(alarmSound, attrs);
            ch.enableVibration(true);
            ch.setVibrationPattern(new long[]{0, 650, 280, 650, 280, 900});
            ch.setBypassDnd(true);
            nm.createNotificationChannel(ch);
        }
    }

    public static boolean scheduleReminder(
            Context ctx,
            String id,
            String title,
            String body,
            long triggerAtMs,
            boolean isAlarm
    ) {
        if (ctx == null || id == null || id.trim().isEmpty()) return false;
        long now = System.currentTimeMillis();
        if (triggerAtMs <= now + 1000L) {
            cancelReminder(ctx, id);
            return false;
        }

        ensureChannels(ctx);
        saveStoredReminder(ctx, id, title, body, triggerAtMs, isAlarm);
        return applyAlarmManager(ctx, id, title, body, triggerAtMs, isAlarm);
    }

    public static void cancelReminder(Context ctx, String id) {
        if (ctx == null || id == null || id.trim().isEmpty()) return;
        removeStoredReminder(ctx, id);
        AlarmManager am = (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return;
        PendingIntent pi = buildTriggerPendingIntent(ctx, id, "", "", false, PendingIntent.FLAG_NO_CREATE);
        if (pi != null) {
            am.cancel(pi);
            pi.cancel();
        }
    }

    public static void rescheduleAllPending(Context ctx) {
        long now = System.currentTimeMillis();
        JSONObject map = loadMap(ctx);
        boolean dirty = false;
        Iterator<String> keys = map.keys();
        while (keys.hasNext()) {
            String id = keys.next();
            JSONObject item = map.optJSONObject(id);
            if (item == null) continue;
            long triggerAt = item.optLong("triggerAtMs", 0L);
            if (triggerAt <= now + 1500L) {
                keys.remove();
                dirty = true;
                continue;
            }
            applyAlarmManager(
                    ctx,
                    id,
                    item.optString("title", "行程提醒"),
                    item.optString("body", ""),
                    triggerAt,
                    item.optBoolean("isAlarm", false)
            );
        }
        if (dirty) {
            saveMap(ctx, map);
        }
    }

    private static boolean applyAlarmManager(
            Context ctx,
            String id,
            String title,
            String body,
            long triggerAtMs,
            boolean isAlarm
    ) {
        AlarmManager am = (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return false;

        PendingIntent triggerPi = buildTriggerPendingIntent(
                ctx,
                id,
                title,
                body,
                isAlarm,
                PendingIntent.FLAG_UPDATE_CURRENT
        );
        if (triggerPi == null) return false;

        try {
            if (isAlarm && Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
                Intent openIntent = new Intent(ctx, MainActivity.class);
                openIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
                PendingIntent showPi = PendingIntent.getActivity(
                        ctx,
                        stableReqCode(id) + 17,
                        openIntent,
                        PendingIntent.FLAG_UPDATE_CURRENT | immutableFlag()
                );
                AlarmManager.AlarmClockInfo info = new AlarmManager.AlarmClockInfo(triggerAtMs, showPi);
                am.setAlarmClock(info, triggerPi);
                return true;
            }

            boolean canExact = true;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                canExact = am.canScheduleExactAlarms();
            }
            if (canExact && Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAtMs, triggerPi);
            } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAtMs, triggerPi);
            } else {
                am.set(AlarmManager.RTC_WAKEUP, triggerAtMs, triggerPi);
            }
            return true;
        } catch (SecurityException se) {
            try {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                    am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAtMs, triggerPi);
                } else {
                    am.set(AlarmManager.RTC_WAKEUP, triggerAtMs, triggerPi);
                }
                return true;
            } catch (Exception ignored) {
                return false;
            }
        } catch (Exception e) {
            return false;
        }
    }

    private static void showNotification(Context ctx, String id, String title, String body, boolean isAlarm) {
        ensureChannels(ctx);
        NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;

        Intent openIntent = new Intent(ctx, MainActivity.class);
        openIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent contentPi = PendingIntent.getActivity(
                ctx,
                stableReqCode(id) + 31,
                openIntent,
                PendingIntent.FLAG_UPDATE_CURRENT | immutableFlag()
        );

        String channelId = isAlarm ? CHANNEL_ALARM : CHANNEL_NOTIFY;
        NotificationCompat.Builder builder = new NotificationCompat.Builder(ctx, channelId)
                .setSmallIcon(R.mipmap.ic_launcher)
                .setContentTitle((isAlarm ? "⏰ 闹钟提醒 · " : "🗓️ 行程提醒 · ") + title)
                .setContentText(body.isEmpty() ? "点击打开时光记本查看行程详情" : body)
                .setStyle(new NotificationCompat.BigTextStyle().bigText(
                        body.isEmpty() ? "点击打开时光记本查看行程详情" : body
                ))
                .setPriority(NotificationCompat.PRIORITY_MAX)
                .setCategory(isAlarm ? NotificationCompat.CATEGORY_ALARM : NotificationCompat.CATEGORY_REMINDER)
                .setAutoCancel(true)
                .setContentIntent(contentPi);

        if (isAlarm) {
            Uri alarmSound = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM);
            if (alarmSound != null) builder.setSound(alarmSound);
            builder.setVibrate(new long[]{0, 650, 280, 650, 280, 900});
            builder.setDefaults(NotificationCompat.DEFAULT_LIGHTS);
        } else {
            builder.setDefaults(NotificationCompat.DEFAULT_ALL);
        }

        PowerManager.WakeLock wl = null;
        if (isAlarm) {
            try {
                PowerManager pm = (PowerManager) ctx.getSystemService(Context.POWER_SERVICE);
                if (pm != null) {
                    wl = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "TimeBook:ScheduleAlarm");
                    wl.setReferenceCounted(false);
                    wl.acquire(3500L);
                }
            } catch (Exception ignored) {
            }
        }

        try {
            nm.notify(stableReqCode(id), builder.build());
        } catch (SecurityException ignored) {
        } finally {
            if (wl != null && wl.isHeld()) {
                try { wl.release(); } catch (Exception ignored) {}
            }
        }
    }

    private static PendingIntent buildTriggerPendingIntent(
            Context ctx,
            String id,
            String title,
            String body,
            boolean isAlarm,
            int baseFlags
    ) {
        Intent intent = new Intent(ctx, ScheduleAlarmReceiver.class);
        intent.setAction(ACTION_TRIGGER);
        intent.putExtra(EXTRA_ID, id);
        intent.putExtra(EXTRA_TITLE, title);
        intent.putExtra(EXTRA_BODY, body);
        intent.putExtra(EXTRA_IS_ALARM, isAlarm);
        return PendingIntent.getBroadcast(
                ctx,
                stableReqCode(id),
                intent,
                baseFlags | immutableFlag()
        );
    }

    private static int stableReqCode(String id) {
        return 42000 + (Math.abs(id.hashCode()) % 50000);
    }

    private static int immutableFlag() {
        return Build.VERSION.SDK_INT >= Build.VERSION_CODES.M ? PendingIntent.FLAG_IMMUTABLE : 0;
    }

    private static JSONObject loadMap(Context ctx) {
        try {
            SharedPreferences sp = ctx.getSharedPreferences(PREF_NAME, Context.MODE_PRIVATE);
            String raw = sp.getString(KEY_MAP_JSON, "{}");
            return new JSONObject(raw != null ? raw : "{}");
        } catch (Exception e) {
            return new JSONObject();
        }
    }

    private static void saveMap(Context ctx, JSONObject map) {
        SharedPreferences sp = ctx.getSharedPreferences(PREF_NAME, Context.MODE_PRIVATE);
        sp.edit().putString(KEY_MAP_JSON, map.toString()).apply();
    }

    private static void saveStoredReminder(
            Context ctx,
            String id,
            String title,
            String body,
            long triggerAtMs,
            boolean isAlarm
    ) {
        try {
            JSONObject map = loadMap(ctx);
            JSONObject obj = new JSONObject();
            obj.put("title", title);
            obj.put("body", body);
            obj.put("triggerAtMs", triggerAtMs);
            obj.put("isAlarm", isAlarm);
            map.put(id, obj);
            saveMap(ctx, map);
        } catch (Exception ignored) {
        }
    }

    private static void removeStoredReminder(Context ctx, String id) {
        JSONObject map = loadMap(ctx);
        if (map.has(id)) {
            map.remove(id);
            saveMap(ctx, map);
        }
    }
}
