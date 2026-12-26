import {
  CurrencyCode,
  RecurringFrequency,
  RecurringRule,
  Transaction,
} from '../types/ledger';
import { formatDateKey } from './reviewEngine';
import { roundMoney2 } from './currencyEngine';

export interface RecurringTemplate {
  name: string;
  type: 'expense' | 'income';
  amount: number;
  categoryId: string;
  accountId: string;
  merchant: string;
  frequency: RecurringFrequency;
  dayOfMonth?: number;
  dayOfWeek?: number;
  note?: string;
}

export const RECURRING_QUICK_TEMPLATES: RecurringTemplate[] = [
  {
    name: '每月房租/房贷',
    type: 'expense',
    amount: 2200,
    categoryId: 'exp_housing',
    accountId: 'acc_bank',
    merchant: '固定房租/房贷',
    frequency: 'monthly',
    dayOfMonth: 1,
    note: '每月固定住房支出',
  },
  {
    name: '每月发工资',
    type: 'income',
    amount: 8500,
    categoryId: 'inc_salary',
    accountId: 'acc_bank',
    merchant: '公司薪资代发',
    frequency: 'monthly',
    dayOfMonth: 15,
    note: '每月固定薪资入账',
  },
  {
    name: '月度话费宽带',
    type: 'expense',
    amount: 59,
    categoryId: 'exp_digital',
    accountId: 'acc_alipay',
    merchant: '运营商月租',
    frequency: 'monthly',
    dayOfMonth: 1,
    note: '每月固定通讯费',
  },
  {
    name: '会员订阅扣费',
    type: 'expense',
    amount: 25,
    categoryId: 'exp_fun',
    accountId: 'acc_wechat',
    merchant: '云盘/音乐/视频会员',
    frequency: 'monthly',
    dayOfMonth: 10,
    note: '每月自动续费',
  },
  {
    name: '每周定投攒钱',
    type: 'expense',
    amount: 200,
    categoryId: 'exp_other',
    accountId: 'acc_bank',
    merchant: '每周固定定投',
    frequency: 'weekly',
    dayOfWeek: 1,
    note: '每周一固定划转',
  },
];

const WEEK_LABELS = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];

export function describeRecurringCycle(rule: RecurringRule): string {
  if (rule.frequency === 'daily') return '每天自动记';
  if (rule.frequency === 'weekly') {
    return `每${WEEK_LABELS[rule.dayOfWeek ?? 1] || '周一'}自动记`;
  }
  if (rule.frequency === 'yearly') {
    return `每年 ${rule.monthOfYear ?? 1}月${rule.dayOfMonth ?? 1}日 自动记`;
  }
  return `每月 ${rule.dayOfMonth ?? 1} 号自动记`;
}

function parseDateKeyLocal(dateKey: string): Date {
  const [y, m, d] = dateKey.split('-').map((n) => Number.parseInt(n, 10));
  return new Date(y || 2026, (m || 1) - 1, d || 1, 9, 0, 0, 0);
}

function daysInMonth(year: number, month1To12: number): number {
  return new Date(year, month1To12, 0).getDate();
}

export function matchesRuleOnDate(rule: RecurringRule, dt: Date): boolean {
  const y = dt.getFullYear();
  const m = dt.getMonth() + 1;
  const d = dt.getDate();
  const dow = dt.getDay();

  if (rule.frequency === 'daily') return true;
  if (rule.frequency === 'weekly') {
    return dow === (rule.dayOfWeek ?? 1);
  }
  if (rule.frequency === 'monthly') {
    const targetDay = Math.min(Math.max(1, rule.dayOfMonth ?? 1), daysInMonth(y, m));
    return d === targetDay;
  }
  if (rule.frequency === 'yearly') {
    const targetMonth = Math.min(12, Math.max(1, rule.monthOfYear ?? 1));
    if (m !== targetMonth) return false;
    const targetDay = Math.min(Math.max(1, rule.dayOfMonth ?? 1), daysInMonth(y, m));
    return d === targetDay;
  }
  return false;
}

export interface DailyRecurringDisplayItem {
  id: string;
  name: string;
  type: 'expense' | 'income';
  amount: number;
  currency?: CurrencyCode;
  categoryId: string;
  accountId: string;
  cycleLabel: string;
  posted: boolean;
  rule?: RecurringRule;
  transaction?: Transaction;
}

/**
 * 查询指定日期（默认今日）命中的所有定时账单：
 * - 包括当天已启用的命中周期的定期规则（标记「已自动入账」或「待入账」）
 * - 以及当天手动触发或已入账的定期账单流水
 * 当日没有任何定时账单时返回空数组，供流水页上方严格条件隐藏！
 */
export function getRecurringItemsForDate(params: {
  rules: RecurringRule[];
  transactions: Transaction[];
  bookId: string;
  dateKey: string;
}): DailyRecurringDisplayItem[] {
  const { rules, transactions, bookId, dateKey } = params;
  const dt = parseDateKeyLocal(dateKey);
  const result: DailyRecurringDisplayItem[] = [];
  const usedTxIds = new Set<string>();

  const dayRecurringTxs = transactions.filter(
    (t) =>
      !t.deleted &&
      (t.bookId || bookId) === bookId &&
      t.source === 'recurring' &&
      formatDateKey(t.timestamp) === dateKey
  );

  for (const rule of rules) {
    if (!rule.enabled || rule.bookId !== bookId) continue;
    if (rule.startDateKey > dateKey) continue;
    if (!matchesRuleOnDate(rule, dt)) continue;

    const expectedDedupKey = `rec_${rule.id}_${dateKey}`;
    const matchedTx =
      dayRecurringTxs.find((t) => t.dedupKey === expectedDedupKey) ||
      dayRecurringTxs.find(
        (t) =>
          !usedTxIds.has(t.id) &&
          t.merchant === (rule.merchant || rule.name) &&
          Math.abs(t.amount - rule.amount) < 0.005
      );
    if (matchedTx) usedTxIds.add(matchedTx.id);

    result.push({
      id: `rule_${rule.id}_${dateKey}`,
      name: rule.name,
      type: rule.type,
      amount: roundMoney2(rule.amount),
      currency: rule.currency,
      categoryId: rule.categoryId,
      accountId: rule.accountId,
      cycleLabel: describeRecurringCycle(rule),
      posted: Boolean(matchedTx) || rule.lastGeneratedDateKey === dateKey,
      rule,
      transaction: matchedTx,
    });
  }

  // 补充当天通过「立即记一笔」手动触发的定期账单流水
  for (const tx of dayRecurringTxs) {
    if (usedTxIds.has(tx.id)) continue;
    result.push({
      id: `tx_${tx.id}`,
      name: tx.merchant || '定时账单',
      type: tx.type,
      amount: roundMoney2(tx.amount),
      currency: tx.currency,
      categoryId: tx.categoryId,
      accountId: tx.accountId,
      cycleLabel: '今日定时执行',
      posted: true,
      transaction: tx,
    });
  }

  return result;
}

/**
 * 计算下一次到期日期 YYYY-MM-DD（用于界面展示“下次执行：2026-01-01”）
 */
export function getNextDueDateKey(rule: RecurringRule, nowMs = Date.now()): string {
  const todayKey = formatDateKey(nowMs);
  const start = rule.startDateKey > todayKey ? parseDateKeyLocal(rule.startDateKey) : parseDateKeyLocal(todayKey);
  // 若今日已执行过，则从明天开始推算下一次
  if (rule.lastGeneratedDateKey && formatDateKey(start.getTime()) <= rule.lastGeneratedDateKey) {
    start.setDate(start.getDate() + 1);
  }
  for (let i = 0; i < 370; i++) {
    const probe = new Date(start.getTime());
    probe.setDate(start.getDate() + i);
    if (matchesRuleOnDate(rule, probe)) {
      return formatDateKey(probe.getTime());
    }
  }
  return todayKey;
}

/**
 * 纯离线幂等补账引擎：
 * 检查所有已启用的定期账单，将到期但尚未记账的周期（最多回溯近 31 天）自动生成精确两位小数流水。
 */
export function materializeDueRecurringTransactions(params: {
  rules: RecurringRule[];
  existingTransactions: Transaction[];
  primaryCurrency: CurrencyCode;
  authorName?: string;
  authorDeviceId?: string;
  nowMs?: number;
}): {
  updatedRules: RecurringRule[];
  newTransactions: Transaction[];
} {
  const nowMs = params.nowMs ?? Date.now();
  const todayKey = formatDateKey(nowMs);
  const existingDedupKeys = new Set(
    params.existingTransactions.map((t) => t.dedupKey).filter(Boolean) as string[]
  );

  const newTransactions: Transaction[] = [];
  const updatedRules: RecurringRule[] = params.rules.map((rule) => {
    if (!rule.enabled || rule.amount <= 0) return rule;
    if (rule.startDateKey > todayKey) return rule;

    // 确定扫描起点：从上次生成后一天或开始日期起算，但最多回溯 31 天避免误爆几年旧数据
    const earliest = new Date(nowMs);
    earliest.setHours(9, 0, 0, 0);
    earliest.setDate(earliest.getDate() - 31);
    const earliestKey = formatDateKey(earliest.getTime());

    let cursorKey = rule.startDateKey > earliestKey ? rule.startDateKey : earliestKey;
    if (rule.lastGeneratedDateKey && rule.lastGeneratedDateKey >= cursorKey) {
      const nextDay = parseDateKeyLocal(rule.lastGeneratedDateKey);
      nextDay.setDate(nextDay.getDate() + 1);
      cursorKey = formatDateKey(nextDay.getTime());
    }

    if (cursorKey > todayKey) return rule;

    let latestGenKey = rule.lastGeneratedDateKey;
    const cursor = parseDateKeyLocal(cursorKey);
    const end = parseDateKeyLocal(todayKey);

    while (cursor.getTime() <= end.getTime()) {
      const dk = formatDateKey(cursor.getTime());
      if (matchesRuleOnDate(rule, cursor)) {
        const dedupKey = `rec_${rule.id}_${dk}`;
        if (!existingDedupKeys.has(dedupKey)) {
          existingDedupKeys.add(dedupKey);
          const ts = cursor.getTime();
          newTransactions.push({
            id: `rec_tx_${rule.id}_${dk}_${Math.random().toString(36).slice(2, 5)}`,
            bookId: rule.bookId,
            type: rule.type,
            amount: roundMoney2(rule.amount),
            currency: rule.currency || params.primaryCurrency,
            categoryId: rule.categoryId,
            accountId: rule.accountId,
            merchant: rule.merchant || rule.name,
            note: rule.note ? `[定期] ${rule.note}` : `[定期] ${rule.name}`,
            timestamp: ts,
            source: 'recurring',
            dedupKey,
            authorName: params.authorName,
            authorDeviceId: params.authorDeviceId,
            createdAt: nowMs,
            updatedAt: nowMs,
          });
        }
        latestGenKey = dk;
      }
      cursor.setDate(cursor.getDate() + 1);
    }

    if (latestGenKey !== rule.lastGeneratedDateKey) {
      return { ...rule, lastGeneratedDateKey: latestGenKey, updatedAt: nowMs };
    }
    return rule;
  });

  return { updatedRules, newTransactions };
}
