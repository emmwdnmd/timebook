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
  count: number;
}

export type CurveRange = '7d' | '30d' | '6m' | '1y';

export function buildTrendCurveData(
  transactions: Transaction[],
  range: CurveRange
): CurvePoint[] {
  const now = new Date();
  const daysMap: Record<CurveRange, number> = {
    '7d': 7,
    '30d': 30,
    '6m': 180,
    '1y': 365,
  };
  const days = daysMap[range];
  const points: CurvePoint[] = [];
  const map = new Map<string, { expense: number; income: number; count: number }>();

  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
    const key = formatDateKey(d.getTime());
    map.set(key, { expense: 0, income: 0, count: 0 });
    points.push({
      key,
      label:
        days > 60
          ? `${d.getMonth() + 1}月${d.getDate() === 1 ? '' : ''}`
          : `${d.getMonth() + 1}/${d.getDate()}`,
      fullLabel: key,
      expense: 0,
      income: 0,
      net: 0,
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

  return points.map((p) => {
    const b = map.get(p.key)!;
    const exp = Math.round(b.expense * 100) / 100;
    const inc = Math.round(b.income * 100) / 100;
    return {
      ...p,
      expense: exp,
      income: inc,
      net: Math.round((inc - exp) * 100) / 100,
      count: b.count,
    };
  });
}
