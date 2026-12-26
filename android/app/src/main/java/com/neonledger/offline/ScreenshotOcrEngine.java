package com.neonledger.offline;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Rect;
import android.net.Uri;
import android.util.Base64;

import com.google.android.gms.tasks.Tasks;
import com.google.mlkit.vision.common.InputImage;
import com.google.mlkit.vision.text.Text;
import com.google.mlkit.vision.text.TextRecognition;
import com.google.mlkit.vision.text.TextRecognizer;
import com.google.mlkit.vision.text.chinese.ChineseTextRecognizerOptions;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Calendar;
import java.util.Collections;
import java.util.List;
import java.util.concurrent.TimeUnit;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;

/**
 * 双引擎截图识账核心（v3.7 视觉行坐标对齐 + 精准商户提纯 + 智能用途猜测版）：
 * 1) 按 ML Kit boundingBox (Y/X) 将支付宝/微信账单左右两列文本重组为真实视觉行，彻底解决“收款方全称/商品说明/账单分类”错位；
 * 2) 自动清洗集团/运营分公司等工商壳子后缀，识别并过滤广告横幅（如“兑换好礼/贴纸”）；
 * 3) 结合商户 + 商品说明 + 账单分类线索 + 时间段，精准猜测消费用途（如“坐地铁通勤 · 潞城站→五一路站”）。
 */
public final class ScreenshotOcrEngine {

    public static class OcrBillResult {
        public boolean isPaymentLike;
        public String type = "expense";
        public double amount = 0.0;
        public String merchant = "";
        public String categoryName = "其他支出";
        public String purposeGuess = "";
        public String channelHint = "";
        public String rawText = "";
        public String engineLabel = "离线 OCR 智能识别";
        public String errorDetail = "";
    }

    private static class OcrSegment {
        String text;
        int left;
        int top;
        int bottom;
        int centerY;
        int height;
    }

    private static class VisualLine {
        String text;
        int maxHeight;
    }

    private static volatile TextRecognizer chineseRecognizer;

    // 强交易/账单复合词（彻底移除会出现在手机桌面图标名或天气/文件夹里的孤立泛词，如“消费/微信/支付宝/美团/京东/抖音/红包”）
    private static final Pattern PAYMENT_CONTEXT_HINT = Pattern.compile(
            "支付成功|付款成功|向你付款|已付款|已支付|收款成功|微信支付|微信红包|微信转账|支付宝账单|支付宝转账|云闪付|抖音支付|美团支付|京东支付|" +
            "账单详情|账单管理|账单分类|全部账单|账单服务|交易单号|商户单号|订单号|订单编号|当前状态|支付时间|交易时间|成交时间|下单时间|创建时间|" +
            "收款方|收款方全称|商户全称|付款方式|支付方式|扣款方式|交易对象|对方账户|交易成功|往来记录|流水证明|对此订单有疑问|" +
            "商品说明|实付款|实付金额|实付|订单金额|商品总额|消费金额|应付金额|需付|总计|合计|共支付|已付|出账|入账|买单成功|" +
            "零钱通|零钱明细|花呗|借呗|余额宝|白条|月付|储蓄卡|信用卡|充值成功|已存入零钱|收到转账|转账成功|扫一扫付款|" +
            "退款成功|退款到账|美团订单|外卖订单|缴费成功|计入收支|乘车码|乘车时间|停车费|加油站|话费充值|电费|水费|燃气费|" +
            "拼多多订单|淘宝订单|天猫订单|饿了么订单|滴滴出行|高德打车|铁路12306|财付通"
    );

    // 桌面天气插件 / 桌面系统界面特征：出现这些词且没有强账单结构词时，100% 一票否决忽略！
    private static final Pattern WEATHER_WIDGET_HINT = Pattern.compile(
            "空气优|空气良|空气质量|多云|晴转|阴转|小雨|中雨|大雨|阵雨|雷阵雨|小雪|紫外线|℃|°C|温度|湿度"
    );

    private static final Pattern STRONG_BILL_ANCHOR = Pattern.compile(
            "支付成功|付款成功|交易成功|账单详情|账单管理|账单分类|交易单号|商户单号|订单编号|订单号|实付款|实付金额|应付金额|商品说明|收款方|付款方式|支付方式|当前状态|计入收支|财付通|微信红包|微信支付|退款成功|退款到账"
    );

    private static final Pattern LAUNCHER_ICON_HINT = Pattern.compile(
            "使用技巧|智慧生活|闹钟时钟|原子笔记|免费电子书|Play\\s*商店|应用商店|未成年人模式|相册|主题|扫描|设置|天气|搜索|vivo\\s*官网|浏览器"
    );

    private static final Pattern INCOME_HINT = Pattern.compile(
            "收款成功|已存入零钱|收到转账|向你付款|退款成功|退款到账|收入|\\+\\s*[¥￥]?\\s*\\d+(?:\\.\\d{1,2})?"
    );

    private static final Pattern MONEY_SIGNED_OR_SYMBOL = Pattern.compile(
            "(?:[¥￥]|RMB|CNY|(?:^|\\s)[-+])\\s*(\\d+(?:,\\d{3})*(?:\\.\\d{1,2})?)"
    );
    private static final Pattern MONEY_DECIMAL_LINE = Pattern.compile(
            "^\\s*[-+¥￥]?\\s*(\\d+(?:,\\d{3})*\\.\\d{1,2})\\s*元?\\s*$"
    );
    private static final Pattern MONEY_SIGNED_INT_LINE = Pattern.compile(
            "^\\s*(?:[-+]|[¥￥])\\s*(\\d+(?:,\\d{3})*)\\s*元?\\s*$"
    );
    private static final Pattern MONEY_YUAN = Pattern.compile(
            "(?:实付金额|实付款|实付|订单金额|商品总额|消费金额|应付金额|需付|总计|合计|共支付|付款金额|充值金额|支出|收入|收款|消费|充值|金额|付款|支付(?!时间|方式|成功|安全|宝))[^\\d\\n]{0,6}(\\d+(?:,\\d{3})*(?:\\.\\d{1,2})?)(?!\\s*[年月日时分秒:\\-/])\\s*元?"
    );
    private static final Pattern MONEY_GENERIC_YUAN = Pattern.compile(
            "(\\d+(?:,\\d{3})*(?:\\.\\d{1,2})?)\\s*元"
    );

    private static final Pattern NOISE_LINE = Pattern.compile(
            "^(?:支付成功|付款成功|账单详情|账单管理|账单分类|全部账单|完成|返回|关闭|微信支付|支付宝|安全保障|支付安全|客服|对此订单有疑问|常见问题|查看账单|查看扣款顺序|联系商户|立即评价|去评价|开发票|申请开票|收款方备注|支付方式|付款方式|当前状态|支付时间|乘车时间|交易单号|商户单号|订单编号|商品|商户全称|商户名称|收款方全称|商品说明|创建时间|积分|优惠|立减|满减|零钱|花呗|余额宝|储蓄卡|信用卡|分享|删除|截屏|中国移动|中国联通|中国电信|实付款|应付金额|订单详情|付款给|收款方|更多|标签|请选择|为您推荐|计入收支|备注|添加|\\d{1,2}:\\d{2}.*)$"
    );

    private static final Pattern COMPANY_SUFFIX = Pattern.compile(
            "(?:[（(][^）)]{1,12}[）)])?(?:餐饮管理|商业管理|信息技术|数字服务技术|电子商务|网络科技|科技发展|贸易|商贸|投资|企业管理|供应链|物流|食品|百货|超市|运营)?(?:集团)?(?:股份)?(?:有限|责任)?公司(?:运营分公司|分公司|营业部|分店|门店)?$"
    );

    private ScreenshotOcrEngine() {}

    private static synchronized TextRecognizer getRecognizer() {
        if (chineseRecognizer == null) {
            chineseRecognizer = TextRecognition.getClient(
                    new ChineseTextRecognizerOptions.Builder().build()
            );
        }
        return chineseRecognizer;
    }

    /**
     * 后台提前预热 ML Kit 中文 OCR 模型，彻底消除首次三指截屏 800~1500ms 的冷启动延迟
     * 注意：ML Kit InputImage.fromBitmap 强制要求 ARGB_8888 格式！
     */
    public static void warmUp() {
        Bitmap tiny = null;
        try {
            tiny = Bitmap.createBitmap(64, 64, Bitmap.Config.ARGB_8888);
            InputImage image = InputImage.fromBitmap(tiny, 0);
            Tasks.await(getRecognizer().process(image), 8, TimeUnit.SECONDS);
        } catch (Exception ignored) {
        } finally {
            if (tiny != null && !tiny.isRecycled()) {
                tiny.recycle();
            }
        }
    }

    public static Bitmap loadScaledBitmapFromFile(File file, int maxSidePx) {
        if (file == null || !file.exists() || !file.canRead() || file.length() < 2048) {
            return null;
        }
        try {
            String path = file.getAbsolutePath();
            BitmapFactory.Options opts = new BitmapFactory.Options();
            opts.inJustDecodeBounds = true;
            BitmapFactory.decodeFile(path, opts);

            int w = opts.outWidth;
            int h = opts.outHeight;
            if (w <= 0 || h <= 0) return null;

            int inSample = 1;
            int maxDim = Math.max(w, h);
            while (maxDim / inSample > maxSidePx) {
                inSample *= 2;
            }

            BitmapFactory.Options decodeOpts = new BitmapFactory.Options();
            decodeOpts.inSampleSize = inSample;
            decodeOpts.inPreferredConfig = Bitmap.Config.ARGB_8888;
            return BitmapFactory.decodeFile(path, decodeOpts);
        } catch (Exception e) {
            return null;
        }
    }

    public static Bitmap loadScaledBitmap(Context ctx, Uri uri, int maxSidePx) {
        if (uri == null) return null;
        if ("file".equalsIgnoreCase(uri.getScheme()) && uri.getPath() != null) {
            return loadScaledBitmapFromFile(new File(uri.getPath()), maxSidePx);
        }
        try {
            BitmapFactory.Options opts = new BitmapFactory.Options();
            opts.inJustDecodeBounds = true;
            try (InputStream is = ctx.getContentResolver().openInputStream(uri)) {
                if (is == null) return null;
                BitmapFactory.decodeStream(is, null, opts);
            }

            int w = opts.outWidth;
            int h = opts.outHeight;
            if (w <= 0 || h <= 0) return null;

            int inSample = 1;
            int maxDim = Math.max(w, h);
            while (maxDim / inSample > maxSidePx) {
                inSample *= 2;
            }

            BitmapFactory.Options decodeOpts = new BitmapFactory.Options();
            decodeOpts.inSampleSize = inSample;
            decodeOpts.inPreferredConfig = Bitmap.Config.ARGB_8888;
            try (InputStream is2 = ctx.getContentResolver().openInputStream(uri)) {
                if (is2 == null) return null;
                return BitmapFactory.decodeStream(is2, null, decodeOpts);
            }
        } catch (Exception e) {
            return null;
        }
    }

    /**
     * 按视觉坐标 (Y 聚合 + X 从左到右) 重建行并保留每行最大字号高度，
     * 既解决左右两列错位，又让大号主金额（如微信 -4.00）在权重上绝对优先！
     */
    private static List<VisualLine> buildVisualLinesWithHeight(Text visionText) {
        List<OcrSegment> segs = new ArrayList<>();
        for (Text.TextBlock block : visionText.getTextBlocks()) {
            for (Text.Line line : block.getLines()) {
                String t = line.getText();
                if (t == null || t.trim().isEmpty()) continue;
                OcrSegment s = new OcrSegment();
                s.text = t.trim();
                Rect box = line.getBoundingBox();
                if (box != null) {
                    s.left = box.left;
                    s.top = box.top;
                    s.bottom = box.bottom;
                    s.centerY = (box.top + box.bottom) / 2;
                    s.height = Math.max(12, box.height());
                }
                segs.add(s);
            }
        }

        Collections.sort(segs, (a, b) -> {
            int dy = Integer.compare(a.centerY, b.centerY);
            if (dy != 0) return dy;
            return Integer.compare(a.left, b.left);
        });

        List<List<OcrSegment>> rows = new ArrayList<>();
        for (OcrSegment seg : segs) {
            boolean placed = false;
            for (int i = rows.size() - 1; i >= Math.max(0, rows.size() - 4); i--) {
                List<OcrSegment> row = rows.get(i);
                OcrSegment anchor = row.get(0);
                int maxH = Math.max(anchor.height, seg.height);
                int centerTol = Math.max(18, (int) (maxH * 0.72));
                int bottomTol = Math.max(14, (int) (maxH * 0.36));
                boolean sameCenter = Math.abs(anchor.centerY - seg.centerY) <= centerTol;
                boolean sameBaseline = Math.abs(anchor.bottom - seg.bottom) <= bottomTol
                        && seg.top <= anchor.bottom + 8 && anchor.top <= seg.bottom + 8;
                if (sameCenter || sameBaseline) {
                    row.add(seg);
                    placed = true;
                    break;
                }
            }
            if (!placed) {
                List<OcrSegment> newRow = new ArrayList<>();
                newRow.add(seg);
                rows.add(newRow);
            }
        }

        List<VisualLine> merged = new ArrayList<>();
        for (List<OcrSegment> row : rows) {
            Collections.sort(row, (a, b) -> Integer.compare(a.left, b.left));
            StringBuilder sb = new StringBuilder();
            int maxH = 0;
            for (int i = 0; i < row.size(); i++) {
                if (i > 0) sb.append(' ');
                sb.append(row.get(i).text);
                if (row.get(i).height > maxH) maxH = row.get(i).height;
            }
            VisualLine vl = new VisualLine();
            vl.text = normalizeOcrLine(sb.toString().trim());
            vl.maxHeight = maxH;
            merged.add(vl);
        }
        return merged;
    }

    /**
     * 规范化 OCR 行文本：修复全角符号、微信大粗负号被误识成汉字“一”（如 "一4.00" -> "-4.00"）、以及数字间误插空格
     */
    private static String normalizeOcrLine(String line) {
        if (line == null || line.isEmpty()) return "";
        String s = line
                .replace('－', '-')
                .replace('—', '-')
                .replace('–', '-')
                .replace('﹣', '-')
                .replace('＋', '+')
                .replace('￥', '¥');
        // 修复微信大号黑色粗负号被 ML Kit 中文模型识成汉字 "一" 或 "="（如 "一4.00" -> "-4.00"）
        s = s.replaceAll("^\\s*[一=]\\s*([¥]?\\s*\\d+(?:,\\d{3})*(?:\\.\\d{1,2})?)\\s*元?\\s*$", "-$1");
        // 修复 "¥ 28 . 50" / "- 12 . 00" 这类因大字拆分产生的空格
        s = s.replaceAll("(\\d)\\s*[.。]\\s*(\\d{1,2})\\b", "$1.$2");
        s = s.replaceAll("([¥+\\-])\\s+(\\d)", "$1$2");
        return s;
    }

    /**
     * 引擎 1：纯离线中文 OCR + 坐标行对齐 + 商户清洗 + 智能用途/分类猜测
     * 支持直接传入已解码的 Bitmap（或传 null 自动加载），返回 null 表示图片尚未落盘可读，可供上层重试。
     */
    public static OcrBillResult recognizeOffline(Context ctx, Uri uri, boolean strictBillFilter) {
        return recognizeOfflineWithBitmap(ctx, uri, null, strictBillFilter);
    }

    public static OcrBillResult recognizeOfflineWithBitmap(
            Context ctx,
            Uri uri,
            Bitmap preloadedBmp,
            boolean strictBillFilter
    ) {
        Bitmap bmp = preloadedBmp;
        Bitmap argbCopy = null;
        boolean shouldRecycle = (preloadedBmp == null);
        try {
            if (bmp == null) {
                // 1600px + ARGB_8888：确保 2400~3200px 竖屏精准命中 inSampleSize=2（540~720px 宽），文字锐利且不触发 inSampleSize=4 马赛克
                bmp = loadScaledBitmap(ctx, uri, 1600);
            }
            if (bmp == null) return null;
            if (bmp.getConfig() != Bitmap.Config.ARGB_8888) {
                argbCopy = bmp.copy(Bitmap.Config.ARGB_8888, false);
                if (argbCopy != null) bmp = argbCopy;
            }

            OcrBillResult result = new OcrBillResult();
            InputImage image = InputImage.fromBitmap(bmp, 0);
            Text visionText = Tasks.await(getRecognizer().process(image), 8, TimeUnit.SECONDS);
            if (visionText == null) return result;

            List<VisualLine> visualLines = buildVisualLinesWithHeight(visionText);
            List<String> lines = new ArrayList<>(visualLines.size());
            StringBuilder full = new StringBuilder();
            for (VisualLine vl : visualLines) {
                lines.add(vl.text);
                full.append(vl.text).append('\n');
            }

            String rawText = full.toString().trim();
            result.rawText = rawText;
            if (rawText.isEmpty()) return result;

            // 防套娃自拍：如果截到的是时光记本自己的审核悬浮窗，直接跳过不二次弹窗
            if (strictBillFilter && (rawText.contains("时光记本 · 截屏智能审核")
                    || rawText.contains("截屏智能审核")
                    || rawText.contains("入账后顺手删掉这张截图"))) {
                result.isPaymentLike = false;
                return result;
            }

            boolean hasStrongBillAnchor = STRONG_BILL_ANCHOR.matcher(rawText).find();

            // 桌面 / 天气插件一票否决：手机桌面（含零下气温 -3℃、空气优、多个系统图标名）绝对不响应！
            if (strictBillFilter && !hasStrongBillAnchor) {
                if (WEATHER_WIDGET_HINT.matcher(rawText).find()) {
                    result.isPaymentLike = false;
                    return result;
                }
                Matcher iconMatcher = LAUNCHER_ICON_HINT.matcher(rawText);
                int launcherHits = 0;
                while (iconMatcher.find()) {
                    launcherHits++;
                    if (launcherHits >= 2) {
                        result.isPaymentLike = false;
                        return result;
                    }
                }
            }

            boolean hasPaymentContext = PAYMENT_CONTEXT_HINT.matcher(rawText).find();
            result.channelHint = detectChannel(rawText);

            String cleaned = stripMarketingAndBalance(rawText);
            double amount = extractBestAmount(visualLines, cleaned);

            // 严格且精准：自动截屏必须同时满足「有明确交易金额 > 0」且「有明确货币/小数金额或真实支付上下文」，杜绝桌面零下温度 -3 或图标误触发！
            boolean hasCurrencySymbolMoney = amount > 0 && (
                    Pattern.compile("(?:[¥￥]|RMB|CNY)\\s*\\d+(?:,\\d{3})*(?:\\.\\d{1,2})?").matcher(cleaned).find()
                            || MONEY_YUAN.matcher(cleaned).find()
                            || MONEY_GENERIC_YUAN.matcher(cleaned).find()
            );
            boolean isPureOtpNoise = Pattern.compile("验证码|动态码|校验码").matcher(rawText).find() && !hasStrongBillAnchor;
            boolean looksBill = !isPureOtpNoise && (
                    (hasPaymentContext && amount > 0)
                            || (hasStrongBillAnchor)
                            || (hasCurrencySymbolMoney && Pattern.compile("支付|付款|收款|实付|订单|账单|合计|总计|退款|消费|元").matcher(rawText).find())
            );

            if (strictBillFilter && !looksBill) {
                result.isPaymentLike = false;
                return result;
            }

            result.isPaymentLike = looksBill || amount > 0;
            result.amount = amount;
            result.type = detectType(lines, cleaned);
            result.merchant = extractMerchant(lines, cleaned, result.channelHint);
            String productDetail = extractProductDetail(lines);
            String explicitBillCategory = extractExplicitBillCategory(lines);
            inferCategoryAndPurpose(result, productDetail, explicitBillCategory, cleaned);
            result.engineLabel = "离线 OCR 智能识别";
            return result;
        } catch (Exception e) {
            OcrBillResult err = new OcrBillResult();
            err.errorDetail = e.getClass().getSimpleName() + ": " + (e.getMessage() != null ? e.getMessage() : "");
            return err;
        } finally {
            if (argbCopy != null && !argbCopy.isRecycled()) {
                argbCopy.recycle();
            }
            if (shouldRecycle && bmp != null && bmp != argbCopy && !bmp.isRecycled()) {
                bmp.recycle();
            }
        }
    }

    /**
     * 清洗智谱 API Key（自动提取 id.secret 格式，去除空格/换行/Bearer 前缀）
     */
    private static String sanitizeZhipuKey(String raw) {
        if (raw == null) return "";
        String t = raw.replaceAll("[\\r\\n\\t]", "")
                .replaceFirst("(?i)^Bearer\\s+", "")
                .replace('。', '.')
                .trim();
        Matcher m = Pattern.compile("([a-fA-F0-9]{20,64})\\.([A-Za-z0-9_-]{8,64})").matcher(t);
        if (m.find()) {
            return m.group(1) + "." + m.group(2);
        }
        return t.replaceAll("\\s+", "");
    }

    /**
     * 按智谱官方规范生成 HS256 JWT（Header 含 sign_type=SIGN），作为直传 Key 鉴权失败时的自动兜底
     */
    private static String buildZhipuJwt(String cleanKey) {
        try {
            int dot = cleanKey.indexOf('.');
            if (dot <= 0 || dot >= cleanKey.length() - 1) return null;
            String id = cleanKey.substring(0, dot);
            String secret = cleanKey.substring(dot + 1);
            long now = System.currentTimeMillis();
            JSONObject header = new JSONObject();
            header.put("alg", "HS256");
            header.put("sign_type", "SIGN");
            JSONObject payload = new JSONObject();
            payload.put("api_key", id);
            payload.put("exp", now + 3600_000L);
            payload.put("timestamp", now);

            int flags = Base64.URL_SAFE | Base64.NO_PADDING | Base64.NO_WRAP;
            String h64 = Base64.encodeToString(header.toString().getBytes(StandardCharsets.UTF_8), flags);
            String p64 = Base64.encodeToString(payload.toString().getBytes(StandardCharsets.UTF_8), flags);
            String input = h64 + "." + p64;

            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
            byte[] sig = mac.doFinal(input.getBytes(StandardCharsets.UTF_8));
            return input + "." + Base64.encodeToString(sig, flags);
        } catch (Exception e) {
            return null;
        }
    }

    /**
     * 引擎 2：免费智谱 GLM-4V-Flash 视觉大模型精识（完整适配 id.secret 格式 + HS256 JWT 自动兜底）
     */
    public static OcrBillResult recognizeWithZhipuVision(Context ctx, Uri uri, String apiKey) {
        String cleanKey = sanitizeZhipuKey(apiKey);
        if (cleanKey.isEmpty() || uri == null) return null;
        Bitmap bmp = null;
        try {
            bmp = loadScaledBitmap(ctx, uri, 1080);
            if (bmp == null) return null;

            ByteArrayOutputStream baos = new ByteArrayOutputStream();
            bmp.compress(Bitmap.CompressFormat.JPEG, 78, baos);
            String base64Jpeg = Base64.encodeToString(baos.toByteArray(), Base64.NO_WRAP);

            JSONObject imgObj = new JSONObject();
            imgObj.put("url", "data:image/jpeg;base64," + base64Jpeg);
            JSONObject partImg = new JSONObject();
            partImg.put("type", "image_url");
            partImg.put("image_url", imgObj);

            JSONObject partTxt = new JSONObject();
            partTxt.put("type", "text");
            partTxt.put("text",
                    "请精准识别这张手机消费/账单截图中的：1) 实际交易金额(忽略广告立减/余额/兑换好礼)；2) 收支方向(expense或income)；" +
                    "3) 简洁商户名称(去掉有限公司/运营分公司等冗长后缀)；4) 最匹配的分类(从以下选一个：餐饮美食、咖啡饮品、水电燃气、房租物业、交通出行、日用购物、服饰美妆、数码通讯、休闲娱乐、运动健身、医疗健康、学习成长、人情社交、宠物萌宠、旅行度假、门店进货/成本、股票/投资投入、其他支出、工资薪水、门店收入、股票收益、基金/理财、退款返现、红包转账、其他收入)；" +
                    "5) 用一句简短自然的话猜测这笔消费大概在干什么(6~18字，如“坐地铁从潞城站到五一路站”“买了一杯生椰拿铁”“点午饭外卖”)。" +
                    "只返回一行纯JSON，例如：{\"type\":\"expense\",\"amount\":2.0,\"merchant\":\"常州地铁\",\"category\":\"交通出行\",\"purpose\":\"坐地铁通勤（潞城站→五一路站）\"}，不要输出多余字符。");

            JSONArray contentArr = new JSONArray();
            contentArr.put(partImg);
            contentArr.put(partTxt);

            JSONObject msg = new JSONObject();
            msg.put("role", "user");
            msg.put("content", contentArr);

            JSONArray msgs = new JSONArray();
            msgs.put(msg);

            JSONObject body = new JSONObject();
            body.put("model", "glm-4v-flash");
            body.put("messages", msgs);
            byte[] payloadBytes = body.toString().getBytes(StandardCharsets.UTF_8);

            // 先用直传 id.secret；若遇 401/403 自动切换官方 HS256 JWT 重试！
            String respText = postZhipuOnce(cleanKey, payloadBytes);
            if (respText == null) {
                String jwt = buildZhipuJwt(cleanKey);
                if (jwt != null) {
                    respText = postZhipuOnce(jwt, payloadBytes);
                }
            }
            if (respText == null) return null;

            JSONObject json = new JSONObject(respText);
            String reply = json.getJSONArray("choices")
                    .getJSONObject(0)
                    .getJSONObject("message")
                    .getString("content");
            int s = reply.indexOf('{');
            int e = reply.lastIndexOf('}');
            if (s >= 0 && e > s) {
                JSONObject parsed = new JSONObject(reply.substring(s, e + 1));
                OcrBillResult out = new OcrBillResult();
                out.isPaymentLike = true;
                out.type = "income".equals(parsed.optString("type")) ? "income" : "expense";
                out.amount = safeDouble(String.valueOf(parsed.optDouble("amount", 0)));
                out.merchant = parsed.optString("merchant", "智谱视觉识别");
                out.categoryName = parsed.optString(
                        "category",
                        "income".equals(out.type) ? "其他收入" : "其他支出"
                );
                out.purposeGuess = parsed.optString("purpose", "");
                out.engineLabel = "智谱 GLM-4V 精识";
                return out;
            }
        } catch (Exception ignored) {
        } finally {
            if (bmp != null && !bmp.isRecycled()) bmp.recycle();
        }
        return null;
    }

    private static String postZhipuOnce(String bearerToken, byte[] payloadBytes) {
        HttpURLConnection conn = null;
        try {
            URL url = new URL("https://open.bigmodel.cn/api/paas/v4/chat/completions");
            conn = (HttpURLConnection) url.openConnection();
            conn.setRequestMethod("POST");
            conn.setConnectTimeout(15000);
            conn.setReadTimeout(28000);
            conn.setDoOutput(true);
            conn.setRequestProperty("Content-Type", "application/json; charset=utf-8");
            conn.setRequestProperty("Authorization", "Bearer " + bearerToken);
            try (OutputStream os = conn.getOutputStream()) {
                os.write(payloadBytes);
            }
            if (conn.getResponseCode() != 200) return null;
            StringBuilder sb = new StringBuilder();
            try (BufferedReader br = new BufferedReader(
                    new InputStreamReader(conn.getInputStream(), StandardCharsets.UTF_8))) {
                String line;
                while ((line = br.readLine()) != null) sb.append(line);
            }
            return sb.toString();
        } catch (Exception e) {
            return null;
        } finally {
            if (conn != null) conn.disconnect();
        }
    }

    /**
     * 本地离线智能意图推理：结合商户 + 商品说明 + 账单页自带分类 + 时间段猜测「大概干了什么」
     */
    public static void inferCategoryAndPurpose(
            OcrBillResult res,
            String productDetail,
            String explicitBillCategory,
            String fullCleaned
    ) {
        // 清理 8 位以上长串交易单号/订单号，杜绝微信单号 "100003980..." 误命中电信 "10000" 导致错归为话费！
        String hay = (((res.merchant != null ? res.merchant : "") + " " +
                (productDetail != null ? productDetail : "") + " " +
                (explicitBillCategory != null ? explicitBillCategory : "") + " " +
                (fullCleaned != null ? fullCleaned : ""))
                .replaceAll("\\d{8,}", " "))
                .toLowerCase();

        String cleanDetail = simplifyProductDetail(productDetail);
        String detailSuffix = (!cleanDetail.isEmpty() && !cleanDetail.equals(res.merchant))
                ? " · " + trimShort(cleanDetail, 18)
                : "";

        if ("income".equals(res.type)) {
            if (matchesAny(hay, "工资", "薪水", "薪资", "代发", "薪酬")) {
                res.categoryName = "工资薪水";
                res.purposeGuess = "收到工资/薪水入账";
                return;
            }
            if (matchesAny(hay, "退款", "退货", "售后", "原路退回", "返现")) {
                res.categoryName = "退款返现";
                res.purposeGuess = "订单退款/返现到账" + detailSuffix;
                return;
            }
            if (matchesAny(hay, "收款码", "门店", "营业", "收银", "顾客")) {
                res.categoryName = "门店收入";
                res.purposeGuess = "门店营业收款";
                return;
            }
            if (matchesAny(hay, "股票", "证券", "银证", "分红", "基金", "理财", "收益", "利息")) {
                res.categoryName = matchesAny(hay, "股票", "证券") ? "股票收益" : "基金/理财";
                res.purposeGuess = "投资理财收益到账";
                return;
            }
            if (matchesAny(hay, "红包", "转账", "微信转账", "向你付款", "收到转账", "现金奖励")) {
                res.categoryName = "红包转账";
                res.purposeGuess = hay.contains("现金奖励")
                        ? "收到现金红包奖励" + detailSuffix
                        : "收到别人发的红包/转账" + detailSuffix;
                return;
            }
            res.categoryName = "其他收入";
            res.purposeGuess = "收到一笔入账" + detailSuffix;
            return;
        }

        // 0. 微信红包 / 朋友转账（高优先级，防止落入其他杂项）
        if (matchesAny(hay, "微信红包", "发红包", "红包-发给", "转账给", "微信转账", "支付宝转账", "礼金", "随礼")) {
            res.categoryName = "人情社交";
            String target = "";
            if (res.merchant != null) {
                Matcher mp = Pattern.compile("(?:发给|转账给|给)([^\\s\\-]{1,12})").matcher(res.merchant);
                if (mp.find() && mp.group(1) != null) target = mp.group(1).trim();
            }
            if (!target.isEmpty()) {
                res.purposeGuess = hay.contains("红包")
                        ? "给" + target + "发微信红包"
                        : "给" + target + "转账";
            } else {
                res.purposeGuess = hay.contains("红包") ? "给朋友发微信红包" : "给朋友转账";
            }
            return;
        }

        // 1. 交通出行（优先匹配地铁/公交/打车/停车/加油，含支付宝账单自带“交通出行/市内交通”）
        if (matchesAny(hay, "地铁", "公交", "乘车码", "乘车时间", "交通出行", "市内交通", "交通卡", "羊城通", "一卡通",
                "滴滴", "高德打车", "花小猪", "曹操出行", "t3出行", "如祺", "网约车", "出租车", "打车",
                "哈啰", "青桔", "美团单车", "共享单车", "12306", "铁路", "高铁", "火车票", "航空", "机票",
                "中石化", "中石油", "加油站", "加油", "充电桩", "特来电", "星星充电", "快充", "高速", "etc", "停车", "泊车")) {
            res.categoryName = "交通出行";
            if (hay.contains("地铁")) {
                String route = extractSubwayRoute(productDetail);
                res.purposeGuess = route.isEmpty() ? "坐地铁通勤出行" : "坐地铁通勤（" + route + "）";
            } else if (matchesAny(hay, "公交", "乘车码", "单车")) {
                res.purposeGuess = "坐公交/骑单车通勤" + detailSuffix;
            } else if (matchesAny(hay, "滴滴", "打车", "出行", "出租车", "花小猪", "网约车")) {
                res.purposeGuess = "打车出行" + detailSuffix;
            } else if (matchesAny(hay, "停车", "泊车")) {
                res.purposeGuess = "交停车费";
            } else if (matchesAny(hay, "加油", "石化", "石油", "充电桩", "快充")) {
                res.purposeGuess = "给爱车加油/充电";
            } else if (matchesAny(hay, "12306", "高铁", "火车", "机票", "航空")) {
                res.purposeGuess = "买高铁/机票出行";
            } else {
                res.purposeGuess = "交通出行开销" + detailSuffix;
            }
            return;
        }

        // 2. 咖啡奶茶饮品
        if (matchesAny(hay, "瑞幸", "星巴克", "霸王茶姬", "喜茶", "蜜雪", "库迪", "古茗", "茶百道",
                "沪上阿姨", "奈雪", "一点点", "一点點", "coco", "茶颜", "咖啡", "奶茶", "拿铁", "美式", "果茶", "柠檬茶", "饮品", "冰淇淋")) {
            res.categoryName = "咖啡饮品";
            res.purposeGuess = "买咖啡/奶茶解馋" + detailSuffix;
            return;
        }

        // 3. 餐饮美食
        if (matchesAny(hay, "美团外卖", "饿了么", "外卖", "餐饮美食", "肯德基", "麦当劳", "汉堡", "塔斯汀", "华莱士",
                "必胜客", "海底捞", "老乡鸡", "沙县", "兰州拉面", "面馆", "拉面", "米粉", "米线", "螺蛳粉",
                "麻辣烫", "烧烤", "火锅", "串串", "烤肉", "炸鸡", "烤鸭", "卤味", "鸭脖", "绝味", "周黑鸭",
                "包子", "早餐", "豆浆", "油条", "煎饼", "粥", "盖饭", "木桶饭", "快餐", "盒饭", "食堂",
                "餐厅", "饭店", "酒楼", "小厨", "私房菜", "川菜", "湘菜", "粤菜", "日料", "寿司", "烤鱼",
                "烘焙", "面包", "蛋糕", "好利来", "鲍师傅", "甜品", "小吃", "餐饮", "美食", "点餐", "堂食")) {
            res.categoryName = "餐饮美食";
            String meal = guessMealByHour();
            if (matchesAny(hay, "外卖", "美团外卖", "饿了么")) {
                res.purposeGuess = meal + "（点外卖）" + detailSuffix;
            } else if (matchesAny(hay, "面包", "蛋糕", "烘焙", "甜品", "鸭脖")) {
                res.purposeGuess = "买点面包甜品/小吃" + detailSuffix;
            } else {
                res.purposeGuess = meal + detailSuffix;
            }
            return;
        }

        // 4. 话费/流量/宽带/数码（运营商短号严格用数字边界匹配，彻底杜绝单号前缀 10000 误杀！）
        if (matchesAny(hay, "中国移动", "中国联通", "中国电信", "话费", "流量", "宽带", "充值提醒", "手机充值", "数码通讯")
                || Pattern.compile("(?<!\\d)(?:10086|10010|10000)(?!\\d)").matcher(hay).find()) {
            res.categoryName = "数码通讯";
            res.purposeGuess = "充手机话费/流量" + detailSuffix;
            return;
        }

        // 5. 水电燃气
        if (matchesAny(hay, "国家电网", "南方电网", "电网", "电费", "水费", "自来水", "水务", "燃气", "天然气", "煤气", "暖气", "供暖", "生活缴费")) {
            res.categoryName = "水电燃气";
            if (hay.contains("电")) res.purposeGuess = "缴电费";
            else if (hay.contains("水")) res.purposeGuess = "缴水费";
            else if (matchesAny(hay, "燃气", "煤气", "天然气")) res.purposeGuess = "缴燃气费";
            else res.purposeGuess = "缴水电煤生活费";
            return;
        }

        // 6. 医疗健康
        if (matchesAny(hay, "医院", "门诊", "挂号", "卫生院", "诊所", "药房", "药店", "大药房", "益丰", "老百姓", "国大药房", "体检", "牙科", "口腔", "医药", "医保", "医疗健康")) {
            res.categoryName = "医疗健康";
            res.purposeGuess = matchesAny(hay, "药房", "药店", "医药") ? "去药店买药" : "看病挂号/医疗保健";
            return;
        }

        // 7. 服饰美妆/理发
        if (matchesAny(hay, "优衣库", "zara", "耐克", "nike", "阿迪", "安踏", "李宁", "得物", "波司登", "海澜之家",
                "服饰", "服装", "美妆", "护肤", "丝芙兰", "屈臣氏", "理发", "美发", "造型", "美甲", "美容", "洗剪吹")) {
            res.categoryName = "服饰美妆";
            res.purposeGuess = matchesAny(hay, "理发", "美发", "造型", "美甲", "洗剪吹")
                    ? "理发/形象护理"
                    : "买衣服鞋帽/护肤品" + detailSuffix;
            return;
        }

        // 8. 休闲娱乐
        if (matchesAny(hay, "电影", "影城", "影院", "猫眼", "淘票票", "ktv", "网吧", "电竞", "台球", "剧本杀", "密室",
                "steam", "腾讯游戏", "网易游戏", "米哈游", "原神", "王者", "点券", "充值游戏",
                "腾讯视频", "爱奇艺", "优酷", "哔哩哔哩", "b站", "bilibili", "网易云", "qq音乐", "酷狗", "百度网盘", "会员", "vip", "文教娱乐")) {
            res.categoryName = "休闲娱乐";
            if (matchesAny(hay, "电影", "影城", "影院", "猫眼", "淘票票")) res.purposeGuess = "看电影放松";
            else if (matchesAny(hay, "会员", "vip", "视频", "音乐", "网盘", "b站")) res.purposeGuess = "续费影音/软件会员";
            else if (matchesAny(hay, "游戏", "steam", "点券", "王者", "原神")) res.purposeGuess = "游戏娱乐消费";
            else res.purposeGuess = "休闲娱乐消费" + detailSuffix;
            return;
        }

        // 9. 运动健身
        if (matchesAny(hay, "健身", "乐刻", "keep", "游泳", "羽毛球", "篮球", "乒乓球", "瑜伽", "体育馆", "球馆", "运动健身")) {
            res.categoryName = "运动健身";
            res.purposeGuess = "运动健身/打球锻炼";
            return;
        }

        // 10. 房租物业
        if (matchesAny(hay, "房租", "租金", "物业", "小区", "自如", "链家", "贝壳", "房东", "住房物业")) {
            res.categoryName = "房租物业";
            res.purposeGuess = hay.contains("物业") ? "交小区物业费" : "交房租";
            return;
        }

        // 11. 旅行酒店
        if (matchesAny(hay, "酒店", "宾馆", "民宿", "亚朵", "全季", "汉庭", "如家", "华住", "景区", "门票", "乐园", "迪士尼", "环球影城")) {
            res.categoryName = "旅行度假";
            res.purposeGuess = matchesAny(hay, "酒店", "宾馆", "民宿", "全季", "亚朵", "汉庭")
                    ? "订酒店住宿"
                    : "旅行游玩/买门票";
            return;
        }

        // 12. 宠物
        if (matchesAny(hay, "宠物", "猫粮", "狗粮", "猫砂", "宠医", "动物医院")) {
            res.categoryName = "宠物萌宠";
            res.purposeGuess = "给毛孩子买口粮/用品";
            return;
        }

        // 13. 学习成长
        if (matchesAny(hay, "书店", "图书", "当当", "得到", "课程", "培训", "学费", "考试", "报名费", "文具", "打印", "复印")) {
            res.categoryName = "学习成长";
            res.purposeGuess = "买书学习/资料打印";
            return;
        }

        // 14. 快递/超市/便利店/水果/电商日用购物
        if (matchesAny(hay, "淘宝", "天猫", "京东", "拼多多", "抖音电商", "唯品会", "闲鱼", "小红书",
                "盒马", "山姆", "永辉", "大润发", "沃尔玛", "物美", "胖东来", "华润万家", "超市", "百货", "日用百货",
                "便利店", "全家", "罗森", "7-11", "711", "美宜佳", "十足", "好特卖", "名创优品",
                "水果", "百果园", "鲜丰", "生鲜", "菜市场", "买菜", "叮咚", "朴朴", "小象超市",
                "顺丰", "菜鸟", "中通", "圆通", "韵达", "申通", "极兔", "邮政", "快递")) {
            res.categoryName = "日用购物";
            if (matchesAny(hay, "顺丰", "菜鸟", "快递", "中通", "圆通", "韵达", "邮政")) {
                res.purposeGuess = "寄快递/付运费";
            } else if (matchesAny(hay, "水果", "生鲜", "买菜", "菜市场", "叮咚", "朴朴", "盒马")) {
                res.purposeGuess = "买菜/买水果生鲜" + detailSuffix;
            } else if (matchesAny(hay, "便利店", "全家", "罗森", "7-11", "711", "美宜佳")) {
                res.purposeGuess = "便利店买零食日用品";
            } else if (matchesAny(hay, "超市", "山姆", "永辉", "大润发", "沃尔玛", "胖东来")) {
                res.purposeGuess = "逛超市日常采购";
            } else {
                res.purposeGuess = "网购日用消费" + detailSuffix;
            }
            return;
        }

        // 15. 人情社交（严格避免把支付宝广告“兑换好礼”误判为人情社交）
        if (matchesAny(hay, "转账给", "发红包", "微信红包", "礼金", "随礼", "鲜花", "花店")) {
            res.categoryName = "人情社交";
            res.purposeGuess = matchesAny(hay, "鲜花", "花店") ? "买花/送礼物" : "给朋友转账/发红包";
            return;
        }

        // 16. 投资与门店经营
        if (matchesAny(hay, "证券", "股票", "基金", "理财通", "余利宝")) {
            res.categoryName = "股票/投资投入";
            res.purposeGuess = "股票/基金投资投入";
            return;
        }
        if (matchesAny(hay, "进货", "批发", "货款", "耗材")) {
            res.categoryName = "门店进货/成本";
            res.purposeGuess = "门店进货/经营成本";
            return;
        }

        // 17. 兜底推断
        res.categoryName = "其他支出";
        if (!cleanDetail.isEmpty()) {
            res.purposeGuess = "消费：" + trimShort(cleanDetail, 18);
        } else if (res.merchant != null && !res.merchant.isEmpty()
                && !res.merchant.equals("微信消费") && !res.merchant.equals("支付宝消费") && !res.merchant.equals("截屏识账")) {
            res.purposeGuess = "在「" + trimShort(res.merchant, 10) + "」消费";
        } else if (res.amount > 0 && res.amount <= 45) {
            res.purposeGuess = "日常小额消费（" + guessMealByHour() + "/日用）";
        } else {
            res.purposeGuess = "日常消费支出";
        }
    }

    private static String extractSubwayRoute(String detail) {
        if (detail == null || detail.isEmpty()) return "";
        Matcher m = Pattern.compile("([\\u4e00-\\u9fa5A-Za-z0-9]{2,10}站).*?([\\u4e00-\\u9fa5A-Za-z0-9]{2,10}站)").matcher(detail);
        if (m.find()) {
            String from = m.group(1);
            String to = m.group(2);
            if (from != null && to != null && !from.equals(to)) {
                return from + "→" + to;
            }
            if (from != null) return from;
        }
        Matcher m1 = Pattern.compile("([\\u4e00-\\u9fa5A-Za-z0-9]{2,10}站)").matcher(detail);
        if (m1.find() && m1.group(1) != null) return m1.group(1);
        return "";
    }

    private static String simplifyProductDetail(String detail) {
        if (detail == null) return "";
        String s = detail
                .replaceAll("202\\d[\\-/年]\\d{1,2}[\\-/月]\\d{1,2}[日]?\\s*\\d{1,2}:\\d{2}(?::\\d{2})?", "")
                .replaceAll("-{2,}", "-")
                .replaceAll("^-|-$", "")
                .trim();
        return s;
    }

    private static String guessMealByHour() {
        int hour = Calendar.getInstance().get(Calendar.HOUR_OF_DAY);
        if (hour >= 5 && hour < 10) return "吃早餐";
        if (hour >= 10 && hour < 15) return "吃午饭";
        if (hour >= 15 && hour < 17) return "吃下午茶";
        if (hour >= 17 && hour < 21) return "吃晚饭";
        return "吃夜宵";
    }

    private static boolean matchesAny(String text, String... keywords) {
        for (String kw : keywords) {
            if (text.contains(kw)) return true;
        }
        return false;
    }

    private static String trimShort(String s, int maxLen) {
        if (s == null) return "";
        String t = s.trim();
        return t.length() <= maxLen ? t : t.substring(0, maxLen) + "…";
    }

    private static String stripMarketingAndBalance(String text) {
        return text
                // 彻底剔除时间行、单号行、气温/天气串、完整日期时间与 8 位以上单号串
                .replaceAll("(?m)^.*(?:支付时间|交易时间|创建时间|下单时间|成交时间|乘车时间|转账时间|交易单号|商户单号|订单编号|订单号|流水号).*$", "")
                .replaceAll("[-+]?\\d+\\s*[~～]\\s*[-+]?\\d+\\s*[℃°]C?", "")
                .replaceAll("[-+]?\\d+\\s*[℃°]C?", "")
                .replaceAll("20\\d{2}年\\d{1,2}月\\d{1,2}日(?:\\s*\\d{1,2}:\\d{2}(?::\\d{2})?)?", "")
                .replaceAll("20\\d{2}[\\-/]\\d{1,2}[\\-/]\\d{1,2}(?:\\s*\\d{1,2}:\\d{2}(?::\\d{2})?)?", "")
                .replaceAll("\\b\\d{1,2}:\\d{2}(?::\\d{2})?\\b", "")
                .replaceAll("\\d{8,}", "")
                .replaceAll("已解锁[^\\n]{0,30}(?:贴纸|好礼|积分|勋章)[^\\n]*", "")
                .replaceAll("去兑换好礼|为您推荐[^\\n]*", "")
                .replaceAll("(?:至高|最高|立减|满\\d+减|可领|返现|加享|优惠|补贴|省了)[^\\n，。]{0,16}\\d+(?:\\.\\d{1,2})?元?", "")
                .replaceAll("(?:当前)?(?:话费|账户|可用|卡内)?余额[^\\d\\n]{0,8}\\d+(?:,\\d{3})*(?:\\.\\d{1,2})?元?", "")
                .replaceAll("原价[^\\d\\n]{0,6}\\d+(?:\\.\\d{1,2})?元?", "");
    }

    private static double extractBestAmount(List<VisualLine> visualLines, String cleaned) {
        // 第 1 优先级：独立大号金额行（如 -4.00 / +88.00 / ¥18.25 / 19.90），多候选时优先选视觉字号最大（maxHeight 最高）的一行！
        double bestLineAmt = 0;
        int bestLineHeight = -1;
        for (VisualLine vl : visualLines) {
            String line = vl.text.trim();
            if (line.isEmpty() || line.contains("余额") || line.contains("优惠") || line.contains("立减")
                    || line.contains("满") || line.contains("时间") || line.contains("单号")
                    || line.contains("KB/s") || line.contains("5G") || line.contains("4G")) {
                continue;
            }
            // 排除纯日期/年份行
            if (line.matches(".*20\\d{2}\\s*[年\\-/].*")) continue;

            double cand = 0;
            Matcher md = MONEY_DECIMAL_LINE.matcher(line);
            if (md.matches()) {
                cand = safeDouble(md.group(1));
            } else {
                Matcher mi = MONEY_SIGNED_INT_LINE.matcher(line);
                if (mi.matches()) {
                    cand = safeDouble(mi.group(1));
                }
            }
            if (cand > 0 && vl.maxHeight > bestLineHeight) {
                bestLineAmt = cand;
                bestLineHeight = vl.maxHeight;
            }
        }
        if (bestLineAmt > 0) return bestLineAmt;

        Matcher m1 = MONEY_SIGNED_OR_SYMBOL.matcher(cleaned);
        while (m1.find()) {
            double v = safeDouble(m1.group(1));
            if (v > 0) return v;
        }
        Matcher m2 = MONEY_YUAN.matcher(cleaned);
        while (m2.find()) {
            double v = safeDouble(m2.group(1));
            if (v > 0) return v;
        }
        Matcher m3 = MONEY_GENERIC_YUAN.matcher(cleaned);
        while (m3.find()) {
            double v = safeDouble(m3.group(1));
            if (v > 0) return v;
        }
        return 0;
    }

    private static String detectType(List<String> lines, String cleaned) {
        for (String line : lines) {
            if (line.matches("^\\s*\\+\\s*[¥￥]?\\s*\\d+(?:,\\d{3})*(?:\\.\\d{1,2})?\\s*元?\\s*$")) {
                return "income";
            }
            if (line.matches("^\\s*-\\s*[¥￥]?\\s*\\d+(?:,\\d{3})*(?:\\.\\d{1,2})?\\s*元?\\s*$")) {
                return "expense";
            }
        }
        return INCOME_HINT.matcher(cleaned).find() ? "income" : "expense";
    }

    private static String detectChannel(String rawText) {
        if (rawText.contains("微信") || rawText.contains("零钱")) return "com.tencent.mm";
        if (rawText.contains("支付宝") || rawText.contains("花呗") || rawText.contains("余额宝") || rawText.contains("账单管理")) {
            return "com.eg.android.AlipayGphone";
        }
        if (rawText.contains("云闪付")) return "com.unionpay";
        if (rawText.contains("美团")) return "com.sankuai.meituan";
        return "screenshot_ocr";
    }

    /**
     * 提取支付宝/微信账单页自带的「账单分类」行（如 `账单分类 交通出行`）
     */
    private static String extractExplicitBillCategory(List<String> lines) {
        for (int i = 0; i < lines.size(); i++) {
            String l = lines.get(i).trim();
            Matcher m = Pattern.compile("^账单分类[：:\\s]+([^\\s>]{2,12}).*$").matcher(l);
            if (m.matches() && m.group(1) != null) {
                return m.group(1).trim();
            }
        }
        return "";
    }

    /**
     * 提取商品说明（支持多行续行，如地铁进出站明细跨两行）
     */
    private static String extractProductDetail(List<String> lines) {
        for (int i = 0; i < lines.size(); i++) {
            String l = lines.get(i).trim();
            Matcher inline = Pattern.compile("^(?:商品说明|商品名称|商品|消费说明|订单内容)[：:\\s]+(.{2,60})$").matcher(l);
            if (inline.matches() && inline.group(1) != null) {
                StringBuilder val = new StringBuilder(inline.group(1).trim());
                // 如果下一行没有字段标签且看起来是续行（例如“一路站-2026-...”）则拼上
                if (i + 1 < lines.size()) {
                    String next = lines.get(i + 1).trim();
                    if (!next.matches("^(?:乘车时间|支付时间|创建时间|收款方|收款方全称|商户|账单|交易单号|付款方式|更多).*")
                            && next.length() <= 36) {
                        val.append(next);
                    }
                }
                return val.toString().trim();
            }
            if (l.matches("^(?:商品说明|商品名称|商品)[：:]?$") && i + 1 < lines.size()) {
                return lines.get(i + 1).trim();
            }
        }
        return "";
    }

    private static String extractMerchant(List<String> lines, String cleaned, String channelHint) {
        // 1. 明确标签字段（经过坐标行重组后，支付宝/微信左右两列精准对齐！）
        for (int i = 0; i < lines.size(); i++) {
            String l = lines.get(i).trim();
            Matcher inline = Pattern.compile("^(?:收款方全称|商户全称|收款方|商户名称|收款商户|交易对象|付款给)[：:\\s]+(.{2,36})$").matcher(l);
            if (inline.matches() && inline.group(1) != null) {
                String cand = cleanMerchantName(inline.group(1));
                if (!cand.isEmpty()) return cand;
            }
            if (l.matches("^(?:收款方全称|商户全称|收款方|商户名称|收款商户|交易对象|付款给)[：:]?$") && i + 1 < lines.size()) {
                String cand = cleanMerchantName(lines.get(i + 1));
                if (!cand.isEmpty()) return cand;
            }
        }

        // 2. 支付成功页：「支付成功」后面紧跟商户名
        for (int i = 0; i < lines.size(); i++) {
            String l = lines.get(i).trim();
            if (l.equals("支付成功") || l.equals("付款成功") || l.equals("转账成功")) {
                for (int j = i + 1; j < Math.min(lines.size(), i + 4); j++) {
                    String cand = cleanMerchantName(lines.get(j));
                    if (!cand.isEmpty()) return cand;
                }
            }
        }

        // 3. 句式内嵌
        Matcher toward = Pattern.compile("(?:向|给|在)\\s*([^\\s，。,:：¥￥\\d]{2,18})\\s*(?:付款|消费|支付)").matcher(cleaned);
        if (toward.find() && toward.group(1) != null) {
            String cand = cleanMerchantName(toward.group(1));
            if (!cand.isEmpty()) return cand;
        }

        // 4. 顶部靠前的一行有效文字
        for (int i = 0; i < Math.min(lines.size(), 9); i++) {
            String cand = cleanMerchantName(lines.get(i));
            if (cand.length() >= 2 && cand.length() <= 18) {
                return cand;
            }
        }

        if ("com.tencent.mm".equals(channelHint)) return "微信消费";
        if ("com.eg.android.AlipayGphone".equals(channelHint)) return "支付宝消费";
        if ("com.sankuai.meituan".equals(channelHint)) return "美团消费";
        return "截屏识账";
    }

    private static String cleanMerchantName(String raw) {
        String s = sanitizeMerchant(raw);
        if (s.isEmpty()) return "";
        String stripped = COMPANY_SUFFIX.matcher(s).replaceAll("").trim();
        stripped = stripped.replaceAll("^(?:付款给|向|收款方全称|收款方)[:：\\s]*", "").trim();
        return stripped.length() >= 2 ? stripped : s;
    }

    private static String sanitizeMerchant(String raw) {
        if (raw == null) return "";
        String s = raw.trim().replaceAll("^[<‹く《〈\\-*•·>]+", "").trim();
        if (s.length() < 2 || s.length() > 38) return "";
        if (NOISE_LINE.matcher(s).matches()) return "";
        if (s.startsWith("账单详") || s.startsWith("订单详") || s.equals("账单管理")) return "";
        if (s.matches("^[\\d.,¥￥元+\\s/:：\\-]+$")) return "";
        if (s.contains("KB/s") || s.contains("5G") || s.contains("4G") || s.contains("WiFi")) return "";
        if (s.startsWith("http") || s.contains("单号") || s.contains("贴纸") || s.contains("兑换好礼") || s.contains("为您推荐")) {
            return "";
        }
        if (s.matches("^202\\d[\\-/年].*")) return "";
        return s;
    }

    public static double safeDouble(String raw) {
        if (raw == null) return 0;
        try {
            double v = Double.parseDouble(raw.replace(",", "").trim());
            return (v > 0 && v < 10_000_000) ? Math.round(v * 100.0) / 100.0 : 0;
        } catch (Exception e) {
            return 0;
        }
    }
}
