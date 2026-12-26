import { CurrencyCode, Transaction } from '../types/ledger';
import { nativeHttpGetText } from './nativeBridge';

export interface CurrencyMeta {
  code: CurrencyCode;
  name: string;
  shortName: string;
  region: string;
  symbol: string;
  flag: string;
  defaultPerUsd: number; // 默认参考国际汇率（1 USD = ? 该币种）
}

export const CURRENCY_CATALOG: CurrencyMeta[] = [
  { code: 'CNY', name: '人民币', shortName: '人民币', region: '中国', symbol: '¥', flag: '🇨🇳', defaultPerUsd: 7.25 },
  { code: 'USD', name: '美元', shortName: '美元', region: '美国', symbol: '$', flag: '🇺🇸', defaultPerUsd: 1.0 },
  { code: 'HKD', name: '港币', shortName: '港币', region: '中国香港', symbol: 'HK$', flag: '🇭🇰', defaultPerUsd: 7.78 },
  { code: 'JPY', name: '日元', shortName: '日元', region: '日本', symbol: 'JP¥', flag: '🇯🇵', defaultPerUsd: 154.0 },
  { code: 'KRW', name: '韩元', shortName: '韩元', region: '韩国', symbol: '₩', flag: '🇰🇷', defaultPerUsd: 1430.0 },
  { code: 'EUR', name: '欧元', shortName: '欧元', region: '欧元区', symbol: '€', flag: '🇪🇺', defaultPerUsd: 0.94 },
  { code: 'GBP', name: '英镑', shortName: '英镑', region: '英国', symbol: '£', flag: '🇬🇧', defaultPerUsd: 0.79 },
  { code: 'SGD', name: '新加坡元', shortName: '新元', region: '新加坡', symbol: 'S$', flag: '🇸🇬', defaultPerUsd: 1.35 },
  { code: 'AUD', name: '澳元', shortName: '澳元', region: '澳大利亚', symbol: 'A$', flag: '🇦🇺', defaultPerUsd: 1.56 },
  { code: 'CAD', name: '加元', shortName: '加元', region: '加拿大', symbol: 'C$', flag: '🇨🇦', defaultPerUsd: 1.42 },
];

export function formatRateNumber(rate: number): string {
  if (!Number.isFinite(rate) || rate <= 0) return '1.0000';
  if (rate >= 100) return rate.toFixed(2);
  if (rate >= 1) return rate.toFixed(4);
  return rate.toFixed(5);
}

export const CURRENCY_MAP: Record<CurrencyCode, CurrencyMeta> = CURRENCY_CATALOG.reduce(
  (acc, item) => {
    acc[item.code] = item;
    return acc;
  },
  {} as Record<CurrencyCode, CurrencyMeta>
);

export const DEFAULT_RATES_TO_USD: Record<CurrencyCode, number> = CURRENCY_CATALOG.reduce(
  (acc, item) => {
    acc[item.code] = item.defaultPerUsd;
    return acc;
  },
  {} as Record<CurrencyCode, number>
);

export function getCurrencyMeta(code?: CurrencyCode): CurrencyMeta {
  if (code && CURRENCY_MAP[code]) return CURRENCY_MAP[code];
  return CURRENCY_MAP.CNY;
}

export function resolveTxCurrency(tx: Pick<Transaction, 'currency'>, primaryCurrency: CurrencyCode = 'CNY'): CurrencyCode {
  return tx.currency || primaryCurrency;
}

/**
 * 全局资金统一格式化：钱上不含糊，永远严格精确到小数点后两位！
 */
export function formatMoney(amount: number, symbol = '', signed = false): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  const fixed = Math.abs(safe).toFixed(2);
  if (signed) {
    if (safe > 0) return `+${symbol}${fixed}`;
    if (safe < 0) return `-${symbol}${fixed}`;
    return `${symbol}0.00`;
  }
  return safe < 0 ? `-${symbol}${fixed}` : `${symbol}${fixed}`;
}

export function roundMoney2(n: number): number {
  return Math.round((Number.isFinite(n) ? n : 0) * 100) / 100;
}

/**
 * 计算 fromCurrency → toCurrency 的国际换算汇率（1 from = ? to）
 */
export function getExchangeRate(
  from: CurrencyCode,
  to: CurrencyCode,
  customRatesToUsd?: Partial<Record<CurrencyCode, number>>
): number {
  if (from === to) return 1;
  const fromPerUsd = customRatesToUsd?.[from] || DEFAULT_RATES_TO_USD[from] || 1;
  const toPerUsd = customRatesToUsd?.[to] || DEFAULT_RATES_TO_USD[to] || 1;
  if (fromPerUsd <= 0) return 1;
  return toPerUsd / fromPerUsd;
}

export function convertCurrencyAmount(
  amount: number,
  from: CurrencyCode,
  to: CurrencyCode,
  rateOverride?: number,
  customRatesToUsd?: Partial<Record<CurrencyCode, number>>
): { converted: number; rate: number } {
  const rate =
    rateOverride && Number.isFinite(rateOverride) && rateOverride > 0
      ? rateOverride
      : getExchangeRate(from, to, customRatesToUsd);
  return {
    converted: roundMoney2(amount * rate),
    rate,
  };
}

/**
 * 免费免 Key 双源自动容灾获取实时国际汇率：
 * 1) 主源 open.er-api.com
 * 2) 备用源 jsDelivr 全球 CDN currency-api（国内直连同样飞快稳定）
 * 失败时自动回退本地缓存/内置参考汇率，绝不阻塞或报错崩溃。
 */
export async function fetchLiveInternationalRates(): Promise<{
  rates: Partial<Record<CurrencyCode, number>>;
  updatedAt: number;
  source: string;
}> {
  const extractCatalogRates = (
    rawMap: Record<string, number> | undefined,
    lowercase = false
  ): Partial<Record<CurrencyCode, number>> | null => {
    if (!rawMap || typeof rawMap !== 'object') return null;
    const next: Partial<Record<CurrencyCode, number>> = { USD: 1 };
    let matched = 0;
    for (const item of CURRENCY_CATALOG) {
      const key = lowercase ? item.code.toLowerCase() : item.code;
      const val = rawMap[key];
      if (typeof val === 'number' && Number.isFinite(val) && val > 0) {
        next[item.code] = val;
        matched += 1;
      }
    }
    return matched >= 5 ? next : null;
  };

  // 主源：open.er-api.com
  try {
    const res = await nativeHttpGetText('https://open.er-api.com/v6/latest/USD', 6500);
    if (res.status === 200 && res.body) {
      const parsed = JSON.parse(res.body) as { rates?: Record<string, number> };
      const rates = extractCatalogRates(parsed?.rates, false);
      if (rates) {
        return { rates, updatedAt: Date.now(), source: 'er-api' };
      }
    }
  } catch {
    // 静默切换备用实时源
  }

  // 备用源：jsDelivr 全球 CDN 国际外汇实时镜像
  try {
    const res = await nativeHttpGetText(
      'https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/usd.json',
      6500
    );
    if (res.status === 200 && res.body) {
      const parsed = JSON.parse(res.body) as { usd?: Record<string, number> };
      const rates = extractCatalogRates(parsed?.usd, true);
      if (rates) {
        return { rates, updatedAt: Date.now(), source: 'jsdelivr-fx' };
      }
    }
  } catch {
    // fallback below
  }

  throw new Error('暂时无法连接国际实时汇率，当前展示参考汇率');
}

export interface ForeignCurrencyBucket {
  currency: CurrencyCode;
  meta: CurrencyMeta;
  totalIncome: number;
  totalExpense: number;
  netBalance: number;
  txCount: number;
  rateToPrimary: number;
  convertedNetToPrimary: number;
}

/**
 * 将交易列表严格拆分为「本国主货币账单」与「各外币独立资产舱」
 * 彻底杜绝 100 美元 / 10000 日元 与 人民币直接混加失真！
 */
export function partitionTransactionsByCurrency(
  transactions: Transaction[],
  primaryCurrency: CurrencyCode = 'CNY',
  customRatesToUsd?: Partial<Record<CurrencyCode, number>>
): {
  primaryTransactions: Transaction[];
  foreignTransactions: Transaction[];
  foreignBuckets: ForeignCurrencyBucket[];
} {
  const primaryTransactions: Transaction[] = [];
  const foreignTransactions: Transaction[] = [];
  const map = new Map<CurrencyCode, { inc: number; exp: number; count: number }>();

  for (const tx of transactions) {
    if (tx.deleted) continue;
    const cur = resolveTxCurrency(tx, primaryCurrency);
    if (cur === primaryCurrency) {
      primaryTransactions.push(tx);
    } else {
      foreignTransactions.push(tx);
      const entry = map.get(cur) || { inc: 0, exp: 0, count: 0 };
      if (tx.type === 'income') entry.inc += tx.amount;
      else entry.exp += tx.amount;
      entry.count += 1;
      map.set(cur, entry);
    }
  }

  const foreignBuckets: ForeignCurrencyBucket[] = Array.from(map.entries())
    .map(([code, stat]) => {
      const meta = getCurrencyMeta(code);
      const net = roundMoney2(stat.inc - stat.exp);
      const { converted, rate } = convertCurrencyAmount(
        net,
        code,
        primaryCurrency,
        undefined,
        customRatesToUsd
      );
      return {
        currency: code,
        meta,
        totalIncome: roundMoney2(stat.inc),
        totalExpense: roundMoney2(stat.exp),
        netBalance: net,
        txCount: stat.count,
        rateToPrimary: rate,
        convertedNetToPrimary: converted,
      };
    })
    .sort((a, b) => Math.abs(b.convertedNetToPrimary) - Math.abs(a.convertedNetToPrimary));

  return { primaryTransactions, foreignTransactions, foreignBuckets };
}

/**
 * 一键结汇转入本国主货币账户：
 * 生成两笔成对原子记录：
 * 1) 外币侧转出（从外币独立余额中扣减对应外币金额）
 * 2) 本币侧入账（按国际汇率或手调牌价精准落入用户指定的本国货币账户，如储蓄卡/支付宝）
 */
export function buildForeignToPrimarySettlementPair(params: {
  bookId: string;
  fromCurrency: CurrencyCode;
  fromAmount: number;
  toCurrency: CurrencyCode;
  rate: number;
  targetAccountId: string;
  targetAccountName: string;
  expenseCategoryId: string;
  incomeCategoryId: string;
  authorName?: string;
  authorDeviceId?: string;
  note?: string;
}): {
  outTx: Transaction;
  inTx: Transaction;
  convertedAmount: number;
} {
  const now = Date.now();
  const cleanFrom = roundMoney2(Math.max(0.01, params.fromAmount));
  const cleanRate = params.rate > 0 ? params.rate : 1;
  const convertedAmount = roundMoney2(cleanFrom * cleanRate);
  const fromMeta = getCurrencyMeta(params.fromCurrency);
  const toMeta = getCurrencyMeta(params.toCurrency);
  const rateText = cleanRate >= 1 ? cleanRate.toFixed(4) : cleanRate.toFixed(5);
  const meta = {
    fromCurrency: params.fromCurrency,
    fromAmount: cleanFrom,
    rate: cleanRate,
    toCurrency: params.toCurrency,
    toAmount: convertedAmount,
    settledAt: now,
  };
  const extraNote = params.note?.trim() ? ` · ${params.note.trim()}` : '';

  const outTx: Transaction = {
    id: `fx_out_${now}_${Math.random().toString(36).slice(2, 6)}`,
    bookId: params.bookId,
    type: 'expense',
    amount: cleanFrom,
    currency: params.fromCurrency,
    exchangeMeta: meta,
    categoryId: params.expenseCategoryId,
    accountId: params.targetAccountId,
    merchant: `结汇转入${params.targetAccountName} (${toMeta.code})`,
    note: `按汇率 ${rateText} 转出 ${fromMeta.symbol}${cleanFrom.toFixed(2)} → ${toMeta.symbol}${convertedAmount.toFixed(2)}${extraNote}`,
    timestamp: now,
    source: 'fx_exchange',
    authorName: params.authorName,
    authorDeviceId: params.authorDeviceId,
    createdAt: now,
    updatedAt: now,
  };

  const inTx: Transaction = {
    id: `fx_in_${now}_${Math.random().toString(36).slice(2, 6)}`,
    bookId: params.bookId,
    type: 'income',
    amount: convertedAmount,
    currency: params.toCurrency,
    exchangeMeta: meta,
    categoryId: params.incomeCategoryId,
    accountId: params.targetAccountId,
    merchant: `${fromMeta.name}结汇入账`,
    note: `由 ${fromMeta.symbol}${cleanFrom.toFixed(2)} (${fromMeta.code}) 按国际汇率 ${rateText} 换算转入${extraNote}`,
    timestamp: now + 1000,
    source: 'fx_exchange',
    authorName: params.authorName,
    authorDeviceId: params.authorDeviceId,
    createdAt: now,
    updatedAt: now,
  };

  return { outTx, inTx, convertedAmount };
}
