package com.neonledger.offline;

import android.content.Context;
import android.content.SharedPreferences;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.UUID;

/**
 * 纯离线原生待同步事件与配置存储：
 * 1) 通知/短信/截屏OCR/悬浮窗审核通过的交易队列；
 * 2) 局域网双向同步接收到的增量批次队列；
 * 3) 三指截屏自动识账、侧边快捷条、入账后顺手删图偏好与智谱视觉 Key 镜像。
 */
public final class AutoEventStore {
    private static final String PREF_NAME = "neon_ledger_auto_events";
    private static final String KEY_EVENTS = "pending_events_json";
    private static final String KEY_LAN_BATCHES = "pending_lan_batches_json";
    private static final String KEY_FLOAT_ENABLED = "float_enabled";
    private static final String KEY_SCREENSHOT_WATCH = "screenshot_watch_enabled";
    private static final String KEY_DELETE_SCREENSHOT_DEF = "delete_screenshot_default";
    private static final String KEY_ZHIPU_KEY = "zhipu_vision_key";
    private static final String KEY_EXPENSE_CATS = "expense_categories_json";
    private static final String KEY_INCOME_CATS = "income_categories_json";
    private static final String KEY_CAT_FREQ = "overlay_cat_freq_json";
    private static final String KEY_CAPTURE_LOGS = "capture_diag_logs_json";
    private static final int MAX_EVENTS = 300;
    private static final int MAX_DIAG_LOGS = 8;

    private static volatile Runnable onEventEnqueuedListener;

    private AutoEventStore() {}

    public static void setOnEventEnqueuedListener(Runnable listener) {
        onEventEnqueuedListener = listener;
    }

    private static void notifyEnqueued() {
        Runnable l = onEventEnqueuedListener;
        if (l != null) {
            try {
                l.run();
            } catch (Exception ignored) {
            }
        }
    }

    public static synchronized void appendCaptureLog(Context context, String message) {
        if (context == null || message == null || message.trim().isEmpty()) return;
        try {
            SharedPreferences prefs = context.getSharedPreferences(PREF_NAME, Context.MODE_PRIVATE);
            JSONArray arr = new JSONArray(prefs.getString(KEY_CAPTURE_LOGS, "[]"));
            java.text.SimpleDateFormat sdf = new java.text.SimpleDateFormat("HH:mm:ss", java.util.Locale.CHINA);
            String stamp = sdf.format(new java.util.Date());
            arr.put("[" + stamp + "] " + message.trim());
            JSONArray trimmed = arr;
            if (arr.length() > MAX_DIAG_LOGS) {
                trimmed = new JSONArray();
                for (int i = arr.length() - MAX_DIAG_LOGS; i < arr.length(); i++) {
                    trimmed.put(arr.get(i));
                }
            }
            prefs.edit().putString(KEY_CAPTURE_LOGS, trimmed.toString()).apply();
        } catch (Exception ignored) {
        }
    }

    public static synchronized JSONArray getCaptureLogs(Context context) {
        if (context == null) return new JSONArray();
        try {
            SharedPreferences prefs = context.getSharedPreferences(PREF_NAME, Context.MODE_PRIVATE);
            return new JSONArray(prefs.getString(KEY_CAPTURE_LOGS, "[]"));
        } catch (Exception ignored) {
            return new JSONArray();
        }
    }

    public static synchronized void enqueue(
            Context context,
            String source,
            String packageOrSender,
            String title,
            String content,
            long timestamp
    ) {
        if (content == null || content.trim().isEmpty()) return;
        try {
            SharedPreferences prefs = context.getSharedPreferences(PREF_NAME, Context.MODE_PRIVATE);
            String raw = prefs.getString(KEY_EVENTS, "[]");
            JSONArray arr = new JSONArray(raw);

            for (int i = Math.max(0, arr.length() - 8); i < arr.length(); i++) {
                JSONObject prev = arr.optJSONObject(i);
                if (prev != null) {
                    long prevTs = prev.optLong("timestamp", 0L);
                    String prevContent = prev.optString("content", "");
                    if (Math.abs(timestamp - prevTs) < 5000L && prevContent.equals(content)) {
                        return;
                    }
                }
            }

            JSONObject obj = new JSONObject();
            obj.put("id", "nat_" + timestamp + "_" + UUID.randomUUID().toString().substring(0, 6));
            obj.put("source", source);
            obj.put("packageOrSender", packageOrSender != null ? packageOrSender : "");
            obj.put("title", title != null ? title : "");
            obj.put("content", content.trim());
            obj.put("timestamp", timestamp > 0 ? timestamp : System.currentTimeMillis());
            arr.put(obj);

            saveTrimmed(prefs, KEY_EVENTS, arr);
            notifyEnqueued();
        } catch (Exception ignored) {
        }
    }

    /**
     * 存入用户在顶部悬浮审核窗中已亲自核对确认的交易（三指截屏 OCR / 智谱精识 / 悬浮快记）
     */
    public static synchronized void enqueueVerifiedOverlay(
            Context context,
            String type,
            double amount,
            String merchant,
            String categoryName,
            String purposeNote,
            String rawText,
            String packageName
    ) {
        if (amount <= 0) return;
        try {
            long ts = System.currentTimeMillis();
            SharedPreferences prefs = context.getSharedPreferences(PREF_NAME, Context.MODE_PRIVATE);
            JSONArray arr = new JSONArray(prefs.getString(KEY_EVENTS, "[]"));
            JSONObject obj = new JSONObject();
            obj.put("id", "ovl_" + ts + "_" + UUID.randomUUID().toString().substring(0, 6));
            obj.put("source", "overlay_verified");
            obj.put("packageOrSender", packageName != null ? packageName : "");
            obj.put("title", "截屏审核入账");
            obj.put("content", rawText != null ? rawText : "");
            obj.put("timestamp", ts);
            obj.put("verifiedType", "income".equals(type) ? "income" : "expense");
            obj.put("verifiedAmount", amount);
            obj.put("verifiedMerchant", merchant != null ? merchant.trim() : "截屏识账");
            if (categoryName != null && !categoryName.trim().isEmpty()) {
                obj.put("verifiedCategoryName", categoryName.trim());
            }
            if (purposeNote != null && !purposeNote.trim().isEmpty()) {
                obj.put("verifiedNote", purposeNote.trim());
            }
            arr.put(obj);
            saveTrimmed(prefs, KEY_EVENTS, arr);
            notifyEnqueued();
        } catch (Exception ignored) {
        }
    }

    public static synchronized JSONArray consumeAll(Context context) {
        try {
            SharedPreferences prefs = context.getSharedPreferences(PREF_NAME, Context.MODE_PRIVATE);
            String raw = prefs.getString(KEY_EVENTS, "[]");
            JSONArray arr = new JSONArray(raw);
            if (arr.length() > 0) {
                prefs.edit().putString(KEY_EVENTS, "[]").apply();
            }
            return arr;
        } catch (Exception e) {
            return new JSONArray();
        }
    }

    public static synchronized void enqueueLanSyncBatch(Context context, String groupId, String payloadJson) {
        try {
            SharedPreferences prefs = context.getSharedPreferences(PREF_NAME, Context.MODE_PRIVATE);
            JSONArray arr = new JSONArray(prefs.getString(KEY_LAN_BATCHES, "[]"));
            JSONObject obj = new JSONObject();
            obj.put("groupId", groupId);
            obj.put("payloadJson", payloadJson);
            arr.put(obj);
            prefs.edit().putString(KEY_LAN_BATCHES, arr.toString()).apply();
        } catch (Exception ignored) {
        }
    }

    public static synchronized JSONArray consumeLanSyncBatches(Context context) {
        try {
            SharedPreferences prefs = context.getSharedPreferences(PREF_NAME, Context.MODE_PRIVATE);
            JSONArray arr = new JSONArray(prefs.getString(KEY_LAN_BATCHES, "[]"));
            if (arr.length() > 0) {
                prefs.edit().putString(KEY_LAN_BATCHES, "[]").apply();
            }
            return arr;
        } catch (Exception e) {
            return new JSONArray();
        }
    }

    public static void saveCaptureConfig(
            Context context,
            boolean floatingEnabled,
            boolean screenshotWatchEnabled,
            boolean deleteScreenshotDefault,
            String zhipuKey,
            String expenseCategoriesJson,
            String incomeCategoriesJson
    ) {
        SharedPreferences prefs = context.getSharedPreferences(PREF_NAME, Context.MODE_PRIVATE);
        SharedPreferences.Editor ed = prefs.edit()
                .putBoolean(KEY_FLOAT_ENABLED, floatingEnabled)
                .putBoolean(KEY_SCREENSHOT_WATCH, screenshotWatchEnabled)
                .putBoolean(KEY_DELETE_SCREENSHOT_DEF, deleteScreenshotDefault);
        if (zhipuKey != null) {
            ed.putString(KEY_ZHIPU_KEY, zhipuKey.trim());
        }
        if (expenseCategoriesJson != null && !expenseCategoriesJson.trim().isEmpty()) {
            ed.putString(KEY_EXPENSE_CATS, expenseCategoriesJson.trim());
        }
        if (incomeCategoriesJson != null && !incomeCategoriesJson.trim().isEmpty()) {
            ed.putString(KEY_INCOME_CATS, incomeCategoriesJson.trim());
        }
        ed.apply();
    }

    public static java.util.List<String> getOrderedCategories(Context context, String type) {
        String[] defaults = "income".equals(type)
                ? new String[]{"工资薪水", "门店收入", "红包转账", "退款返现", "股票收益", "基金/理财", "奖金绩效", "副业兼职", "房租/分红", "报销入账", "其他收入"}
                : new String[]{"餐饮美食", "咖啡饮品", "交通出行", "日用购物", "水电燃气", "数码通讯", "服饰美妆", "休闲娱乐", "医疗健康", "房租物业", "运动健身", "学习成长", "人情社交", "宠物萌宠", "旅行度假", "门店进货/成本", "股票/投资投入", "其他支出"};

        SharedPreferences prefs = context.getSharedPreferences(PREF_NAME, Context.MODE_PRIVATE);
        String key = "income".equals(type) ? KEY_INCOME_CATS : KEY_EXPENSE_CATS;
        java.util.LinkedHashSet<String> set = new java.util.LinkedHashSet<>();
        try {
            String raw = prefs.getString(key, "");
            if (raw != null && raw.startsWith("[")) {
                JSONArray arr = new JSONArray(raw);
                for (int i = 0; i < arr.length(); i++) {
                    String s = arr.optString(i, "").trim();
                    if (!s.isEmpty()) set.add(s);
                }
            }
        } catch (Exception ignored) {
        }
        for (String d : defaults) {
            set.add(d);
        }

        // 结合用户在悬浮弹窗内记录的近期使用次数，让越常用的越排在前面
        final java.util.Map<String, Integer> localFreq = new java.util.HashMap<>();
        try {
            JSONObject freqObj = new JSONObject(prefs.getString(KEY_CAT_FREQ, "{}"));
            String prefix = ("income".equals(type) ? "in:" : "ex:");
            java.util.Iterator<String> it = freqObj.keys();
            while (it.hasNext()) {
                String k = it.next();
                if (k.startsWith(prefix)) {
                    localFreq.put(k.substring(prefix.length()), freqObj.optInt(k, 0));
                }
            }
        } catch (Exception ignored) {
        }

        java.util.List<String> ordered = new java.util.ArrayList<>(set);
        if (!localFreq.isEmpty()) {
            final java.util.Map<String, Integer> baseIndex = new java.util.HashMap<>();
            for (int i = 0; i < ordered.size(); i++) baseIndex.put(ordered.get(i), i);
            java.util.Collections.sort(ordered, (a, b) -> {
                int fa = localFreq.containsKey(a) ? localFreq.get(a) : 0;
                int fb = localFreq.containsKey(b) ? localFreq.get(b) : 0;
                if (fa != fb) return Integer.compare(fb, fa);
                return Integer.compare(
                        baseIndex.containsKey(a) ? baseIndex.get(a) : 999,
                        baseIndex.containsKey(b) ? baseIndex.get(b) : 999
                );
            });
        }
        return ordered;
    }

    public static synchronized void recordCategoryUseAndEnsureExists(Context context, String type, String catName) {
        if (catName == null || catName.trim().isEmpty()) return;
        String clean = catName.trim();
        SharedPreferences prefs = context.getSharedPreferences(PREF_NAME, Context.MODE_PRIVATE);
        try {
            // 1. 记录使用频次 +1
            JSONObject freqObj = new JSONObject(prefs.getString(KEY_CAT_FREQ, "{}"));
            String fk = ("income".equals(type) ? "in:" : "ex:") + clean;
            freqObj.put(fk, freqObj.optInt(fk, 0) + 1);

            // 2. 确保新分类立即存在于原生分类列表中（下次截屏立刻可用）
            String listKey = "income".equals(type) ? KEY_INCOME_CATS : KEY_EXPENSE_CATS;
            java.util.List<String> existing = getOrderedCategories(context, type);
            JSONArray nextArr = new JSONArray();
            if (!existing.contains(clean)) {
                nextArr.put(clean);
            }
            for (String item : existing) {
                nextArr.put(item);
            }
            prefs.edit()
                    .putString(KEY_CAT_FREQ, freqObj.toString())
                    .putString(listKey, nextArr.toString())
                    .apply();
        } catch (Exception ignored) {
        }
    }

    public static boolean isFloatingEnabled(Context context) {
        return context.getSharedPreferences(PREF_NAME, Context.MODE_PRIVATE)
                .getBoolean(KEY_FLOAT_ENABLED, false);
    }

    public static boolean isScreenshotWatchEnabled(Context context) {
        return context.getSharedPreferences(PREF_NAME, Context.MODE_PRIVATE)
                .getBoolean(KEY_SCREENSHOT_WATCH, false);
    }

    public static boolean isDeleteScreenshotDefault(Context context) {
        return context.getSharedPreferences(PREF_NAME, Context.MODE_PRIVATE)
                .getBoolean(KEY_DELETE_SCREENSHOT_DEF, false);
    }

    public static void setDeleteScreenshotDefault(Context context, boolean value) {
        context.getSharedPreferences(PREF_NAME, Context.MODE_PRIVATE)
                .edit()
                .putBoolean(KEY_DELETE_SCREENSHOT_DEF, value)
                .apply();
    }

    public static String getZhipuKey(Context context) {
        return context.getSharedPreferences(PREF_NAME, Context.MODE_PRIVATE)
                .getString(KEY_ZHIPU_KEY, "");
    }

    private static void saveTrimmed(SharedPreferences prefs, String key, JSONArray arr) throws Exception {
        JSONArray trimmed = arr;
        if (arr.length() > MAX_EVENTS) {
            trimmed = new JSONArray();
            for (int i = arr.length() - MAX_EVENTS; i < arr.length(); i++) {
                trimmed.put(arr.get(i));
            }
        }
        prefs.edit().putString(key, trimmed.toString()).apply();
    }
}
