import { AppSettings, Category, Transaction } from '../types/ledger';

export function formatDateKey(ts: number): string {
  const d = new Date(ts);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function getMonthKey(ts: number): string {
  const d = new Date(ts);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export interface DailyReviewReport {
  dateKey: string;
  expenseTotal: number;
  incomeTotal: number;
  netTotal: number;
  txCount: number;
  avg7DayExpense: number;
  vsAvgPercent: number; // 正数表示高于近7日均值，负数表示低于均值
  budgetRatio: number; // 今日支出占每日预算比例
  topCategory: { name: string; amount: number; color: string; ratio: number } | null;
  largestExpense: Transaction | null;
  peakPeriod: string;
  statusBadge: {
    label: string;
    tone: 'income' | 'primary' | 'warn' | 'expense';
  };
  insights: string[];
  dayTransactions: Transaction[];
}

export function buildDailyReviewReport(
  dateKey: string,
  allTransactions: Transaction[],
  categories: Category[],
  settings: AppSettings
): DailyReviewReport {
  const dayTransactions = allTransactions
    .filter((tx) => formatDateKey(tx.timestamp) === dateKey)
    .sort((a, b) => b.timestamp - a.timestamp);

  const expenses = dayTransactions.filter((t) => t.type === 'expense');
  const incomes = dayTransactions.filter((t) => t.type === 'income');

  const expenseTotal = expenses.reduce((s, t) => s + t.amount, 0);
  const incomeTotal = incomes.reduce((s, t) => s + t.amount, 0);
  const netTotal = incomeTotal - expenseTotal;

  // 计算该日期前 7 天的日均支出
  const targetDate = new Date(`${dateKey}T23:59:59`).getTime();
  const start7d = targetDate - 7 * 86400_000;
  const prev7dExpenses = allTransactions.filter(
    (t) =>
      t.type === 'expense' &&
      t.timestamp >= start7d &&
      t.timestamp < targetDate &&
      formatDateKey(t.timestamp) !== dateKey
  );
  const avg7DayExpense = prev7dExpenses.reduce((s, t) => s + t.amount, 0) / 7;
  const vsAvgPercent =
    avg7DayExpense > 0 ? Math.round(((expenseTotal - avg7DayExpense) / avg7DayExpense) * 100) : 0;

  const budgetRatio =
    settings.dailyBudget > 0 ? Math.round((expenseTotal / settings.dailyBudget) * 100) : 0;

  // 最高消费分类
  const catSums = new Map<string, number>();
  expenses.forEach((t) => catSums.set(t.categoryId, (catSums.get(t.categoryId) || 0) + t.amount));
  let topCategory: DailyReviewReport['topCategory'] = null;
  if (catSums.size > 0 && expenseTotal > 0) {
    const [topId, topAmt] = [...catSums.entries()].sort((a, b) => b[1] - a[1])[0];
    const cat = categories.find((c) => c.id === topId);
    topCategory = {
      name: cat?.name || '其他支出',
      amount: topAmt,
      color: cat?.color || '#00F0FF',
      ratio: Math.round((topAmt / expenseTotal) * 100),
    };
  }

  const largestExpense =
    expenses.length > 0 ? [...expenses].sort((a, b) => b.amount - a.amount)[0] : null;

  // 高频消费时段
  const periods = { 上午: 0, 中午: 0, 下午: 0, 夜间: 0 };
  expenses.forEach((t) => {
    const h = new Date(t.timestamp).getHours();
    if (h >= 5 && h < 11) periods['上午']++;
    else if (h >= 11 && h < 14) periods['中午']++;
    else if (h >= 14 && h < 19) periods['下午']++;
    else periods['夜间']++;
  });
  const peakEntry = Object.entries(periods).sort((a, b) => b[1] - a[1])[0];
  const peakPeriod = peakEntry && peakEntry[1] > 0 ? `${peakEntry[0]}时段 (${peakEntry[1]}笔)` : '暂无消费';

  // 离线状态徽章与智能复盘结论
  let statusBadge: DailyReviewReport['statusBadge'];
  const insights: string[] = [];

  if (expenseTotal === 0 && incomeTotal === 0) {
    statusBadge = { label: '零消费极简日', tone: 'income' };
    insights.push('今日无任何支出记录，属于极佳的“无消费储蓄日”。');
  } else if (expenseTotal === 0 && incomeTotal > 0) {
    statusBadge = { label: '纯进账高光日', tone: 'income' };
    insights.push(`今日纯入账 ${settings.currencySymbol}${incomeTotal.toFixed(2)}，实现零支出正增长。`);
  } else if (settings.dailyBudget > 0 && expenseTotal > settings.dailyBudget * 1.35) {
    statusBadge = { label: '超预算预警', tone: 'expense' };
    insights.push(
      `今日支出已达每日预算（${settings.currencySymbol}${settings.dailyBudget}）的 ${budgetRatio}%，建议未来两天适当收缩非刚需开销。`
    );
  } else if (settings.dailyBudget > 0 && expenseTotal <= settings.dailyBudget * 0.75) {
    statusBadge = { label: '克制节流日', tone: 'income' };
    insights.push(
      `消费节奏控制极佳，较日预算节余 ${settings.currencySymbol}${(
        settings.dailyBudget - expenseTotal
      ).toFixed(2)}。`
    );
  } else {
    statusBadge = { label: '平稳消费日', tone: 'primary' };
    insights.push('今日整体花销处于日预算合理区间，收支节奏平稳。');
  }

  if (avg7DayExpense > 0 && expenseTotal > 0) {
    if (vsAvgPercent > 20) {
      insights.push(
        `较近 7 天日均消费（${settings.currencySymbol}${avg7DayExpense.toFixed(1)}）高出 ${vsAvgPercent}%。`
      );
    } else if (vsAvgPercent < -15) {
      insights.push(
        `比近 7 天日均消费低 ${Math.abs(vsAvgPercent)}%，保持这种趋势本月结余会很可观。`
      );
    }
  }

  if (topCategory) {
    insights.push(
      `主力去向为「${topCategory.name}」，占比 ${topCategory.ratio}%（${settings.currencySymbol}${topCategory.amount.toFixed(2)}）。`
    );
  }

  if (largestExpense && expenses.length >= 2 && largestExpense.amount / expenseTotal >= 0.6) {
    insights.push(
      `最大单笔为「${largestExpense.merchant || '未命名'}」（${settings.currencySymbol}${largestExpense.amount.toFixed(2)}），占全天支出大头。`
    );
  }

  if (periods['夜间'] >= 2) {
    insights.push('夜间消费频次较高，可以复盘下是否存在情绪/夜宵冲动消费。');
  }

  return {
    dateKey,
    expenseTotal,
    incomeTotal,
    netTotal,
    txCount: dayTransactions.length,
    avg7DayExpense,
    vsAvgPercent,
    budgetRatio,
    topCategory,
    largestExpense,
    peakPeriod,
    statusBadge,
    insights,
    dayTransactions,
  };
}

export interface CurvePoint {
  key: string;
  label: string;
  fullLabel: string;
  expense: number;
  income: number;
  net: number; // 当日总盈亏 = 收入 - 支出
  cumulativeNet: number; // 截至当日的周期累计结余
  count: number;
}

export type CurveRange = '7d' | '30d' | '6m' | '1y' | 'custom';

export function buildTrendCurveDataForDates(
  transactions: Transaction[],
  startKey: string,
  endKey: string
): CurvePoint[] {
  const parseLocal = (k: string) => {
    const [y, m, d] = k.split('-').map((n) => Number.parseInt(n, 10));
    return new Date(y || 2026, (m || 1) - 1, d || 1);
  };
  let sDate = parseLocal(startKey);
  let eDate = parseLocal(endKey);
  if (sDate.getTime() > eDate.getTime()) {
    const tmp = sDate;
    sDate = eDate;
    eDate = tmp;
  }

  const diffDays = Math.min(
    366,
    Math.max(1, Math.round((eDate.getTime() - sDate.getTime()) / 86400_000) + 1)
  );
  const points: CurvePoint[] = [];
  const map = new Map<string, { expense: number; income: number; count: number }>();

  for (let i = 0; i < diffDays; i++) {
    const d = new Date(sDate.getFullYear(), sDate.getMonth(), sDate.getDate() + i);
    const key = formatDateKey(d.getTime());
    map.set(key, { expense: 0, income: 0, count: 0 });
    points.push({
      key,
      label: diffDays > 60 ? `${d.getMonth() + 1}月` : `${d.getMonth() + 1}/${d.getDate()}`,
      fullLabel: key,
      expense: 0,
      income: 0,
      net: 0,
      cumulativeNet: 0,
      count: 0,
    });
  }

  transactions.forEach((tx) => {
    const k = formatDateKey(tx.timestamp);
    const bucket = map.get(k);
    if (!bucket) return;
    if (tx.type === 'expense') bucket.expense += tx.amount;
    else bucket.income += tx.amount;
    bucket.count += 1;
  });

  let runningNet = 0;
  return points.map((p) => {
    const b = map.get(p.key)!;
    const exp = Math.round(b.expense * 100) / 100;
    const inc = Math.round(b.income * 100) / 100;
    const net = Math.round((inc - exp) * 100) / 100;
    runningNet = Math.round((runningNet + net) * 100) / 100;
    return {
      ...p,
      expense: exp,
      income: inc,
      net,
      cumulativeNet: runningNet,
      count: b.count,
    };
  });
}

export interface MerchantRankItem {
  merchant: string;
  count: number;
  totalAmount: number;
  avgAmount: number;
  ratio: number; // 占总支出比例 0~100
  categoryId: string;
}

export interface PeriodStatsInsights {
  daysCount: number;
  avgDailyExpense: number;
  savingsRate: number | null; // 储蓄率（无收入时为 null）
  prevExpenseTotal: number;
  prevIncomeTotal: number;
  expenseMomPercent: number | null; // 较上一等长周期支出变化 %
  incomeMomPercent: number | null;
  overBudgetDays: number;
  topExpenses: Transaction[];
  topMerchants: MerchantRankItem[];
}

export function buildPeriodStatsInsights(
  allTransactions: Transaction[],
  scopedTransactions: Transaction[],
  startKey: string,
  endKey: string,
  dailyBudget: number
): PeriodStatsInsights {
  const parseLocal = (k: string) => {
    const [y, m, d] = k.split('-').map((n) => Number.parseInt(n, 10));
    return new Date(y || 2026, (m || 1) - 1, d || 1);
  };
  let sDate = parseLocal(startKey);
  let eDate = parseLocal(endKey);
  if (sDate.getTime() > eDate.getTime()) {
    const tmp = sDate;
    sDate = eDate;
    eDate = tmp;
  }
  const daysCount = Math.max(
    1,
    Math.round((eDate.getTime() - sDate.getTime()) / 86400_000) + 1
  );

  // 上一个等长周期（同环比）
  const prevEnd = new Date(sDate.getFullYear(), sDate.getMonth(), sDate.getDate() - 1);
  const prevStart = new Date(prevEnd.getFullYear(), prevEnd.getMonth(), prevEnd.getDate() - (daysCount - 1));
  const prevStartKey = formatDateKey(prevStart.getTime());
  const prevEndKey = formatDateKey(prevEnd.getTime());

  let prevExpenseTotal = 0;
  let prevIncomeTotal = 0;
  allTransactions.forEach((tx) => {
    const k = formatDateKey(tx.timestamp);
    if (k >= prevStartKey && k <= prevEndKey) {
      if (tx.type === 'expense') prevExpenseTotal += tx.amount;
      else prevIncomeTotal += tx.amount;
    }
  });

  const expTxs = scopedTransactions.filter((t) => t.type === 'expense');
  const incTxs = scopedTransactions.filter((t) => t.type === 'income');
  const curExpenseTotal = expTxs.reduce((s, t) => s + t.amount, 0);
  const curIncomeTotal = incTxs.reduce((s, t) => s + t.amount, 0);

  const avgDailyExpense = Math.round((curExpenseTotal / daysCount) * 100) / 100;
  const savingsRate =
    curIncomeTotal > 0
      ? Math.round(((curIncomeTotal - curExpenseTotal) / curIncomeTotal) * 100)
      : null;

  const expenseMomPercent =
    prevExpenseTotal > 0
      ? Math.round(((curExpenseTotal - prevExpenseTotal) / prevExpenseTotal) * 100)
      : null;
  const incomeMomPercent =
    prevIncomeTotal > 0
      ? Math.round(((curIncomeTotal - prevIncomeTotal) / prevIncomeTotal) * 100)
      : null;

  // 超预算天数统计
  let overBudgetDays = 0;
  if (dailyBudget > 0) {
    const dayExp = new Map<string, number>();
    expTxs.forEach((t) => {
      const k = formatDateKey(t.timestamp);
      dayExp.set(k, (dayExp.get(k) || 0) + t.amount);
    });
    dayExp.forEach((v) => {
      if (v > dailyBudget) overBudgetDays += 1;
    });
  }

  // 大额支出 Top 5
  const topExpenses = [...expTxs].sort((a, b) => b.amount - a.amount).slice(0, 5);

  // 高频商户 Top 5（按消费笔数优先，笔数相同按累计金额排序）
  const merchantMap = new Map<
    string,
    { count: number; totalAmount: number; categoryId: string }
  >();
  expTxs.forEach((t) => {
    const name = (t.merchant || '未命名消费').trim();
    const cur = merchantMap.get(name) || {
      count: 0,
      totalAmount: 0,
      categoryId: t.categoryId,
    };
    cur.count += 1;
    cur.totalAmount += t.amount;
    merchantMap.set(name, cur);
  });

  const topMerchants: MerchantRankItem[] = [...merchantMap.entries()]
    .sort((a, b) => {
      if (b[1].count !== a[1].count) return b[1].count - a[1].count;
      return b[1].totalAmount - a[1].totalAmount;
    })
    .slice(0, 5)
    .map(([merchant, info]) => ({
      merchant,
      count: info.count,
      totalAmount: Math.round(info.totalAmount * 100) / 100,
      avgAmount: Math.round((info.totalAmount / info.count) * 100) / 100,
      ratio: curExpenseTotal > 0 ? Math.round((info.totalAmount / curExpenseTotal) * 100) : 0,
      categoryId: info.categoryId,
    }));

  return {
    daysCount,
    avgDailyExpense,
    savingsRate,
    prevExpenseTotal: Math.round(prevExpenseTotal * 100) / 100,
    prevIncomeTotal: Math.round(prevIncomeTotal * 100) / 100,
    expenseMomPercent,
    incomeMomPercent,
    overBudgetDays,
    topExpenses,
    topMerchants,
  };
}

export function buildTrendCurveData(
  transactions: Transaction[],
  range: Exclude<CurveRange, 'custom'>
): CurvePoint[] {
  const now = new Date();
  const daysMap: Record<Exclude<CurveRange, 'custom'>, number> = {
    '7d': 7,
    '30d': 30,
    '6m': 180,
    '1y': 365,
  };
  const days = daysMap[range];
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - (days - 1));
  return buildTrendCurveDataForDates(
    transactions,
    formatDateKey(start.getTime()),
    formatDateKey(now.getTime())
  );
}
