import {
  Account,
  Category,
  CurrencyCode,
  MerchantMapping,
  ParseRule,
  RawCapturedEvent,
  Transaction,
  TransactionSource,
  TransactionType,
} from '../types/ledger';

export interface ParsedCandidate {
  type: TransactionType;
  amount: number;
  currency?: CurrencyCode;
  merchant: string;
  categoryId: string;
  accountId: string;
  timestamp: number;
  source: TransactionSource;
  rawText: string;
  smsSender?: string;
  smsThreadId?: string;
  matchedRuleName: string;
  note?: string;
}

const INCOME_HINT_RE =
  /收入|入账|到账|转入|收款|工资|代发|退款|返现|收益|分红|已存入零钱|向你付款|收到转账|红包/;
const EXPENSE_HINT_RE =
  /支出|消费|付款|扣款|支付|转出|刷卡|花呗|借呗|快捷支付|网上支付/;
const IGNORE_NOISE_RE =
  /验证码|动态码|校验码|营销|优惠券|还款提醒|账单已出|额度调整|登录提醒|密码|余额不足提醒/;

/**
 * 剥离短信/通知末尾常见营销促销噪声（如“至高加享88元”、“最高立减50元”、“立即点击充值 http...”），
 * 防止兜底规则误抓取广告里的促销金额！
 */
export function stripMarketingNoise(text: string): string {
  return text
    .replace(/https?:\/\/\S+/gi, '')
    .replace(/(?:至高|最高)(?:加享|立减|可领|返现|送|优惠|享|赠)[^，。！!；;\n]{0,14}\d+(?:\.\d{1,2})?\s*元?/g, '')
    .replace(/满\s*\d+(?:\.\d{1,2})?\s*元?\s*减\s*\d+(?:\.\d{1,2})?\s*元?/g, '')
    .replace(/(?:当前)?(?:话费|账户|卡内|可用)?余额(?:为)?[：:\s]*(?:人民币|RMB|￥|¥)?\s*\d+(?:,\d{3})*(?:\.\d{1,2})?\s*元?/g, '')
    .replace(/充值首选[^。！!\n]*/g, '')
    .replace(/友情提醒[：:][^。！!\n]*/g, '')
    .trim();
}

function parseMoney(raw: string): number {
  const cleaned = raw.replace(/,/g, '').trim();
  const num = Number.parseFloat(cleaned);
  if (!Number.isFinite(num) || num <= 0 || num > 10_000_000) return 0;
  return Math.round(num * 100) / 100;
}

/**
 * 从原始动账文案中离线提取商户/对方名称
 */
export function extractMerchantName(rawText: string, senderOrApp: string): string {
  // 优先识别三大运营商话费充值
  if (/中国移动|10086/.test(senderOrApp + rawText)) return '中国移动话费充值';
  if (/中国联通|10010/.test(senderOrApp + rawText)) return '中国联通话费充值';
  if (/中国电信|10000/.test(senderOrApp + rawText)) return '中国电信话费充值';

  const patterns: RegExp[] = [
    /(?:向|给|在|于)\s*([^\s，。,:：;；()（）¥￥\d]{2,22}?)\s*(?:付款|支付|消费|刷卡|转账|扣款)/,
    /(?:商户|收款方|交易对方|对方账户)[：:\s]*([^\s，。,:：;；]{2,24})/,
    /【([^】]{2,14})】/,
  ];

  for (const re of patterns) {
    const m = rawText.match(re);
    if (m && m[1]) {
      const candidate = m[1].trim();
      if (candidate.length >= 2 && !/^(人民币|微信支付|支付宝|银行卡|充值提醒|温馨提示)$/.test(candidate)) {
        return candidate;
      }
    }
  }

  if (/tencent\.mm|微信/i.test(senderOrApp)) return '微信交易';
  if (/Alipay|支付宝/i.test(senderOrApp)) return '支付宝交易';
  if (/unionpay|云闪付/i.test(senderOrApp)) return '云闪付消费';
  if (/95555|招行|招商/.test(senderOrApp + rawText)) return '招商银行动账';
  if (/95588|工行|工商/.test(senderOrApp + rawText)) return '工商银行动账';
  if (/95533|建行|建设/.test(senderOrApp + rawText)) return '建设银行动账';
  if (/95599|农行|农业/.test(senderOrApp + rawText)) return '农业银行动账';
  if (/95566|中行|中国银行/.test(senderOrApp + rawText)) return '中国银行动账';
  return '自动捕获交易';
}

/**
 * 根据商户关键词词典离线匹配最佳分类
 */
export function matchCategoryOffline(
  text: string,
  type: TransactionType,
  mappings: MerchantMapping[],
  categories: Category[],
  preferredCategoryId?: string
): string {
  if (preferredCategoryId && categories.some((c) => c.id === preferredCategoryId)) {
    return preferredCategoryId;
  }

  const lower = text.toLowerCase();
  // 优先匹配用户自学习词典（排在后面的条目优先级更高）
  for (let i = mappings.length - 1; i >= 0; i--) {
    const map = mappings[i];
    if (map.type === type && map.keyword && lower.includes(map.keyword.toLowerCase())) {
      if (categories.some((c) => c.id === map.categoryId)) {
        return map.categoryId;
      }
    }
  }

  const fallbackId = type === 'expense' ? 'exp_other' : 'inc_other';
  if (categories.some((c) => c.id === fallbackId)) return fallbackId;
  return categories.find((c) => c.type === type)?.id || categories[0]?.id || 'exp_other';
}

/**
 * 离线推断交易账户
 */
export function matchAccountOffline(
  text: string,
  senderOrApp: string,
  accounts: Account[],
  defaultAccountName?: string
): string {
  const combined = `${senderOrApp} ${text}`;
  const findByKeyword = (kw: string) =>
    accounts.find((a) => a.name.toLowerCase().includes(kw.toLowerCase()))?.id;

  if (/信用卡|花呗|白条|贷记卡/.test(combined)) {
    const id = findByKeyword('信用') || findByKeyword('花呗');
    if (id) return id;
  }
  if (/tencent\.mm|微信|零钱/.test(combined)) {
    const id = findByKeyword('微信');
    if (id) return id;
  }
  if (/Alipay|支付宝|余额宝/.test(combined)) {
    const id = findByKeyword('支付宝');
    if (id) return id;
  }
  if (defaultAccountName) {
    const id = findByKeyword(defaultAccountName);
    if (id) return id;
  }
  if (/银行|储蓄卡|借记卡|955\d{2}|云闪付/.test(combined)) {
    const id = findByKeyword('储蓄卡') || findByKeyword('银行');
    if (id) return id;
  }
  return accounts[0]?.id || 'acc_wechat';
}

/**
 * 核心离线文本解析：把通知栏/短信/无障碍捕获文本转为标准交易候选对象
 */
export function parseRawEventOffline(
  event: RawCapturedEvent,
  rules: ParseRule[],
  mappings: MerchantMapping[],
  categories: Category[],
  accounts: Account[]
): ParsedCandidate | null {
  // 截屏/悬浮审核弹窗已由用户人工核对金额、商户名、猜测分类与用途，直接高质量入库！
  if (
    event.source === 'overlay_verified' &&
    typeof event.verifiedAmount === 'number' &&
    event.verifiedAmount > 0
  ) {
    const txType: TransactionType = event.verifiedType === 'income' ? 'income' : 'expense';
    const merchant = (event.verifiedMerchant || '截屏识账').trim();
    const explicitCat = event.verifiedCategoryName
      ? categories.find(
          (c) => c.type === txType && c.name === event.verifiedCategoryName?.trim()
        )
      : undefined;
    const categoryId = explicitCat
      ? explicitCat.id
      : matchCategoryOffline(
          `${merchant} ${event.verifiedNote || ''} ${event.content || ''}`,
          txType,
          mappings,
          categories
        );
    const accountId = matchAccountOffline(
      event.content || '',
      event.packageOrSender || '',
      accounts
    );
    return {
      type: txType,
      amount: Math.round(event.verifiedAmount * 100) / 100,
      merchant,
      categoryId,
      accountId,
      timestamp: event.timestamp || Date.now(),
      source: 'overlay_verified',
      rawText: event.content || `截屏审核：${merchant}`,
      matchedRuleName: '截屏智能识别',
      note: event.verifiedNote?.trim() || undefined,
    };
  }

  const fullText = `${event.title ? `${event.title} ` : ''}${event.content}`.trim();
  if (!fullText || IGNORE_NOISE_RE.test(fullText)) return null;

  // 清洗掉末尾广告/余额数字，专门用于精准金额匹配，避免把“至高加享88元”或“余额49.95元”当成交易额
  const cleanedForMatch = stripMarketingNoise(fullText);

  for (const rule of rules) {
    if (!rule.enabled) continue;
    if (rule.sourceFilter !== 'any' && rule.sourceFilter !== event.source) continue;

    try {
      const senderRe = new RegExp(rule.appOrSenderPattern, 'i');
      if (!senderRe.test(event.packageOrSender) && !senderRe.test(fullText)) {
        continue;
      }

      const contentRe = new RegExp(rule.contentPattern, 'i');
      const match = cleanedForMatch.match(contentRe);
      if (!match || !match[1]) continue;

      const amount = parseMoney(match[1]);
      if (amount <= 0) continue;

      let txType: TransactionType;
      if (rule.type === 'auto') {
        txType =
          INCOME_HINT_RE.test(cleanedForMatch) && !EXPENSE_HINT_RE.test(cleanedForMatch)
            ? 'income'
            : 'expense';
      } else {
        txType = rule.type;
      }

      const merchant = extractMerchantName(fullText, event.packageOrSender);
      const categoryId = matchCategoryOffline(
        `${merchant} ${cleanedForMatch}`,
        txType,
        mappings,
        categories,
        rule.defaultCategoryId
      );
      const accountId = matchAccountOffline(
        fullText,
        event.packageOrSender,
        accounts,
        rule.defaultAccountName
      );

      return {
        type: txType,
        amount,
        merchant,
        categoryId,
        accountId,
        timestamp: event.timestamp || Date.now(),
        source: event.source,
        rawText: fullText,
        smsSender: event.source === 'sms' ? event.packageOrSender?.trim() || undefined : undefined,
        smsThreadId: event.source === 'sms' ? event.threadId?.trim() || undefined : undefined,
        matchedRuleName: rule.name,
      };
    } catch {
      // 用户自定义正则出错时安全跳过，不影响其它规则
      continue;
    }
  }

  return null;
}

/**
 * 多源滑动时间窗去重合并引擎：
 * 解决“微信支付 + 招行短信 + 招行推送”同一笔消费被重复记多次的问题。
 * 优先级：accessibility / notification 的商户信息 > sms，但保留银行卡扣款信息。
 */
export function mergeTransactionsWithDedup(
  existing: Transaction[],
  incomingCandidates: ParsedCandidate[],
  dedupWindowSeconds: number,
  targetBookId?: string
): {
  merged: Transaction[];
  addedCount: number;
  dedupedCount: number;
} {
  const windowMs = Math.max(10, dedupWindowSeconds) * 1000;
  const list = [...existing];
  let addedCount = 0;
  let dedupedCount = 0;

  for (const cand of incomingCandidates) {
    const dupIndex = list.findIndex((tx) => {
      // 跳过已软删除的幽灵流水，且多人账本模式下仅在当前账本内去重，避免跨账本串台
      if (tx.deleted) return false;
      if (targetBookId && (tx.bookId || 'book_personal') !== targetBookId) return false;
      const sameType = tx.type === cand.type;
      const sameAmount = Math.abs(tx.amount - cand.amount) < 0.005;
      const withinTime = Math.abs(tx.timestamp - cand.timestamp) <= windowMs;
      return sameType && sameAmount && withinTime;
    });

    if (dupIndex >= 0) {
      dedupedCount++;
      const current = list[dupIndex];
      // 若新来源商户名更具体（非泛称/纯银行名），则自动补全商户名与分类
      const isCurrentGeneric = /交易|动账|自动捕获|银行$/.test(current.merchant);
      const isNewSpecific = !/交易|动账|自动捕获|银行$/.test(cand.merchant);
      if (isCurrentGeneric && isNewSpecific) {
        list[dupIndex] = {
          ...current,
          merchant: cand.merchant,
          categoryId:
            current.categoryId.endsWith('_other') ? cand.categoryId : current.categoryId,
          smsSender: current.smsSender || cand.smsSender,
          smsThreadId: current.smsThreadId || cand.smsThreadId,
          updatedAt: Date.now(),
        };
      } else if ((!current.smsSender && cand.smsSender) || (!current.smsThreadId && cand.smsThreadId)) {
        list[dupIndex] = {
          ...current,
          smsSender: current.smsSender || cand.smsSender,
          smsThreadId: current.smsThreadId || cand.smsThreadId,
          updatedAt: Date.now(),
        };
      }
      continue;
    }

    const now = Date.now();
    list.push({
      id: `tx_${cand.timestamp}_${Math.random().toString(36).slice(2, 8)}`,
      type: cand.type,
      amount: cand.amount,
      currency: cand.currency,
      categoryId: cand.categoryId,
      accountId: cand.accountId,
      merchant: cand.merchant,
      note: cand.note || `自动识别 · ${cand.matchedRuleName}`,
      timestamp: cand.timestamp,
      source: cand.source,
      rawText: cand.rawText,
      smsSender: cand.smsSender,
      smsThreadId: cand.smsThreadId,
      createdAt: now,
      updatedAt: now,
    });
    addedCount++;
  }

  list.sort((a, b) => b.timestamp - a.timestamp);
  return { merged: list, addedCount, dedupedCount };
}

/**
 * 解析 CSV 行（兼容带引号逗号）
 */
function parseCsvLine(line: string): string[] {
  const result: string[] = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      inQuotes = !inQuotes;
    } else if (ch === ',' && !inQuotes) {
      result.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  result.push(cur.trim());
  return result;
}

/**
 * 离线解析微信账单 CSV 与支付宝账单 CSV（自动处理 UTF-8 / GB18030）
 */
export async function parseBillCsvFile(
  file: File,
  mappings: MerchantMapping[],
  categories: Category[],
  accounts: Account[]
): Promise<ParsedCandidate[]> {
  const buffer = await file.arrayBuffer();
  let text = new TextDecoder('utf-8').decode(buffer);
  // 支付宝账单常为 GBK/GB18030 编码，检测乱码自动切换解码
  if (!text.includes('交易') && !text.includes('金额')) {
    try {
      text = new TextDecoder('gb18030').decode(buffer);
    } catch {
      // keep utf-8
    }
  }

  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const headerIdx = lines.findIndex(
    (l) =>
      (l.includes('交易时间') && l.includes('收/支')) ||
      (l.includes('交易时间') && l.includes('金额'))
  );
  if (headerIdx < 0) {
    throw new Error('未识别到微信或支付宝标准 CSV 表头（需包含“交易时间”与“金额”）');
  }

  const headers = parseCsvLine(lines[headerIdx]);
  const col = (keywords: string[]) =>
    headers.findIndex((h) => keywords.some((k) => h.includes(k)));

  const idxTime = col(['交易时间']);
  const idxDir = col(['收/支']);
  const idxAmount = col(['金额']);
  const idxMerchant = col(['交易对方']);
  const idxProduct = col(['商品']);
  const idxPayMethod = col(['支付方式', '收/付款方式']);
  const idxStatus = col(['当前状态', '交易状态']);

  const isWechat = text.includes('微信支付账单');
  const defaultAccountName = isWechat ? '微信支付' : '支付宝';
  const results: ParsedCandidate[] = [];

  for (let i = headerIdx + 1; i < lines.length; i++) {
    const cols = parseCsvLine(lines[i]);
    if (cols.length < 4) continue;

    const status = idxStatus >= 0 ? cols[idxStatus] || '' : '';
    if (/关闭|失败|未支付/.test(status)) continue;

    const dirRaw = idxDir >= 0 ? cols[idxDir] || '' : '';
    let type: TransactionType | null = null;
    if (dirRaw.includes('支出')) type = 'expense';
    else if (dirRaw.includes('收入')) type = 'income';
    else continue; // 跳过“不计收支”的内部互转

    const amountStr = (idxAmount >= 0 ? cols[idxAmount] : '').replace(/[¥￥,元\s]/g, '');
    const amount = parseMoney(amountStr);
    if (amount <= 0) continue;

    const timeStr = idxTime >= 0 ? cols[idxTime] : '';
    const ts = Date.parse(timeStr.replace(/-/g, '/')) || Date.now();
    const merchant =
      (idxMerchant >= 0 ? cols[idxMerchant] : '') ||
      (idxProduct >= 0 ? cols[idxProduct] : '') ||
      defaultAccountName;
    const product = idxProduct >= 0 ? cols[idxProduct] : '';
    const payMethod = idxPayMethod >= 0 ? cols[idxPayMethod] : defaultAccountName;

    const categoryId = matchCategoryOffline(
      `${merchant} ${product}`,
      type,
      mappings,
      categories
    );
    const accountId = matchAccountOffline(
      `${payMethod} ${defaultAccountName}`,
      defaultAccountName,
      accounts,
      defaultAccountName
    );

    results.push({
      type,
      amount,
      merchant: merchant.slice(0, 28),
      categoryId,
      accountId,
      timestamp: ts,
      source: 'csv_import',
      rawText: `${timeStr} | ${merchant} | ${product} | ${payMethod}`,
      matchedRuleName: isWechat ? '微信账单导入' : '支付宝账单导入',
    });
  }

  return results;
}
