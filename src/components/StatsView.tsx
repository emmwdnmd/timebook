import React, { useEffect, useMemo, useState } from 'react';
import {
  Award,
  CalendarRange,
  Check,
  Flame,
  Filter,
  Store,
  TrendingDown,
  TrendingUp,
  X,
} from 'lucide-react';
import {
  Account,
  AppSettings,
  Category,
  DailyReviewNote,
  SavedAiReview,
  ScheduleItem,
  Transaction,
  TransactionType,
} from '../types/ledger';
import {
  buildPeriodStatsInsights,
  buildTrendCurveData,
  buildTrendCurveDataForDates,
  CurveRange,
  formatDateKey,
} from '../services/reviewEngine';
import { NeonCurveChart } from './NeonCurveChart';
import { CategoryDonut, DonutSlice } from './CategoryDonut';
import { IconBadge } from './IconBadge';
import { DatePickerModal } from './DatePickerModal';
import { hapticLight } from '../services/haptics';

interface StatsViewProps {
  isActive?: boolean;
  transactions: Transaction[];
  categories: Category[];
  accounts: Account[];
  dailyNotes?: Record<string, DailyReviewNote>;
  schedules?: ScheduleItem[];
  aiReviews: Record<string, SavedAiReview>;
  settings: AppSettings;
  onEditTransaction?: (tx: Transaction) => void;
}

type AccountFilterMode = 'all' | 'expense' | 'income';

export const StatsView: React.FC<StatsViewProps> = ({
  isActive = true,
  transactions,
  categories,
  accounts,
  dailyNotes,
  schedules,
  aiReviews,
  settings,
  onEditTransaction,
}) => {
  const todayKey = formatDateKey(Date.now());
  const defaultCustomStart = useMemo(() => {
    const d = new Date();
    d.setDate(d.getDate() - 13);
    return formatDateKey(d.getTime());
  }, []);

  const [range, setRange] = useState<CurveRange>('7d');
  const [customStart, setCustomStart] = useState<string>(defaultCustomStart);
  const [customEnd, setCustomEnd] = useState<string>(todayKey);
  const [rangePickerOpen, setRangePickerOpen] = useState(false);

  // 黄金三件套 #1：每日波动 ↔ 累计结余成长曲线
  const [chartMode, setChartMode] = useState<'daily' | 'cumulative'>('daily');
  const [showExpense, setShowExpense] = useState(true);
  const [showIncome, setShowIncome] = useState(true);
  const [showNet, setShowNet] = useState(true);

  // 黄金三件套 #2：大额 Top 5 ↔ 高频商户 Top 5
  const [rankTab, setRankTab] = useState<'topExpense' | 'topMerchant'>('topExpense');

  const [pieType, setPieType] = useState<TransactionType>('expense');
  const [selectedSliceId, setSelectedSliceId] = useState<string | null>(null);

  // 各账户收支概况筛选状态
  const [accFilterOpen, setAccFilterOpen] = useState(false);
  const [accFlowFilter, setAccFlowFilter] = useState<AccountFilterMode>('all');
  const [selectedAccountIds, setSelectedAccountIds] = useState<string[]>([]);

  // 跨 Tab 返回自动复位所有展开面板
  useEffect(() => {
    if (!isActive) {
      setAccFilterOpen(false);
      setRangePickerOpen(false);
      setSelectedSliceId(null);
    }
  }, [isActive]);

  useEffect(() => {
    setSelectedSliceId(null);
  }, [pieType, range, customStart, customEnd]);

  const { startKey, endKey, curveData } = useMemo(() => {
    if (range === 'custom') {
      const s = customStart <= customEnd ? customStart : customEnd;
      const e = customStart <= customEnd ? customEnd : customStart;
      return {
        startKey: s,
        endKey: e,
        curveData: buildTrendCurveDataForDates(transactions, s, e),
      };
    }
    const pts = buildTrendCurveData(transactions, range);
    return {
      startKey: pts[0]?.fullLabel || todayKey,
      endKey: pts[pts.length - 1]?.fullLabel || todayKey,
      curveData: pts,
    };
  }, [transactions, range, customStart, customEnd, todayKey]);

  const scopedTxs = useMemo(() => {
    return transactions.filter((t) => {
      const k = formatDateKey(t.timestamp);
      return k >= startKey && k <= endKey;
    });
  }, [transactions, startKey, endKey]);

  const totals = useMemo(() => {
    let expense = 0;
    let income = 0;
    scopedTxs.forEach((t) => {
      if (t.type === 'expense') expense += t.amount;
      else income += t.amount;
    });
    return { expense, income, net: income - expense };
  }, [scopedTxs]);

  // 黄金三件套 #3：同环比对比 + 日均支出 + 储蓄率 + 排行榜数据
  const insights = useMemo(
    () =>
      buildPeriodStatsInsights(
        transactions,
        scopedTxs,
        startKey,
        endKey,
        settings.dailyBudget
      ),
    [transactions, scopedTxs, startKey, endKey, settings.dailyBudget]
  );

  const categoryBreakdown = useMemo(() => {
    const sums = new Map<string, number>();
    let total = 0;
    scopedTxs
      .filter((t) => t.type === pieType)
      .forEach((t) => {
        sums.set(t.categoryId, (sums.get(t.categoryId) || 0) + t.amount);
        total += t.amount;
      });

    const slices: DonutSlice[] = [...sums.entries()]
      .sort((a, b) => b[1] - a[1])
      .map(([catId, amount]) => {
        const cat = categories.find((c) => c.id === catId);
        return {
          id: catId,
          name: cat?.name || '其他',
          amount,
          color: cat?.color || '#00F0FF',
          percent: total > 0 ? Math.round((amount / total) * 1000) / 10 : 0,
        };
      });

    return { total, slices };
  }, [scopedTxs, pieType, categories]);

  const allAccountRows = useMemo(() => {
    return accounts
      .map((acc) => {
        let exp = 0;
        let inc = 0;
        let count = 0;
        scopedTxs
          .filter((t) => t.accountId === acc.id)
          .forEach((t) => {
            count++;
            if (t.type === 'expense') exp += t.amount;
            else inc += t.amount;
          });
        return { acc, exp, inc, count };
      })
      .filter((row) => row.count > 0);
  }, [scopedTxs, accounts]);

  const visibleAccountRows = useMemo(() => {
    return allAccountRows.filter((row) => {
      if (selectedAccountIds.length > 0 && !selectedAccountIds.includes(row.acc.id)) {
        return false;
      }
      if (accFlowFilter === 'expense' && row.exp <= 0) return false;
      if (accFlowFilter === 'income' && row.inc <= 0) return false;
      return true;
    });
  }, [allAccountRows, selectedAccountIds, accFlowFilter]);

  const toggleAccountFilterId = (accId: string) => {
    hapticLight();
    setSelectedAccountIds((prev) =>
      prev.includes(accId) ? prev.filter((id) => id !== accId) : [...prev, accId]
    );
  };

  const hasCustomAccFilter = accFlowFilter !== 'all' || selectedAccountIds.length > 0;
  const rangeIdx =
    range === '7d' ? 0 : range === '30d' ? 1 : range === '6m' ? 2 : range === '1y' ? 3 : 4;

  return (
    <div className="space-y-3.5 motion-panel">
      {/* 顶栏：专注财务曲线洞察（AI复盘已迁回日历页） */}
      <div className="flex items-center justify-between pt-1 gap-2">
        <div>
          <h1 className="text-xl font-bold tracking-tight" style={{ color: 'var(--text-primary)' }}>
            消费曲线
          </h1>
          <p className="text-[11px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
            收支波动 · 累计结余 · 大额与常去商户排行
          </p>
        </div>

        {insights.savingsRate !== null && (
          <div
            className="px-3 py-1.5 rounded-2xl text-right shrink-0"
            style={{
              background:
                insights.savingsRate >= 20
                  ? 'color-mix(in srgb, var(--neon-income) 13%, var(--bg-card))'
                  : 'var(--bg-card)',
              border: '1px solid var(--border-subtle)',
            }}
          >
            <div className="text-[9.5px] leading-none" style={{ color: 'var(--text-muted)' }}>
              周期储蓄率
            </div>
            <div
              className="text-sm font-extrabold tabular-nums mt-0.5 leading-none"
              style={{
                color:
                  insights.savingsRate >= 0 ? 'var(--neon-income)' : 'var(--neon-expense)',
              }}
            >
              {insights.savingsRate}%
            </div>
          </div>
        )}
      </div>

      {/* 周期切换条：7天 / 30天 / 半年 / 1年 / 自定义 */}
      <div className="space-y-2">
        <div
          className="relative grid grid-cols-5 p-1 rounded-2xl text-[11px]"
          style={{
            background: 'var(--bg-card)',
            border: '1px solid var(--border-subtle)',
          }}
        >
          <div
            className="seg-indicator absolute top-1 bottom-1 left-1 rounded-xl pointer-events-none"
            style={{
              width: 'calc((100% - 8px) / 5)',
              transform: `translateX(${rangeIdx * 100}%)`,
              background: 'var(--neon-primary)',
            }}
          />
          {(
            [
              { id: '7d', label: '7天' },
              { id: '30d', label: '30天' },
              { id: '6m', label: '半年' },
              { id: '1y', label: '1年' },
            ] as const
          ).map((r) => {
            const active = range === r.id;
            return (
              <button
                key={r.id}
                type="button"
                onClick={() => {
                  hapticLight();
                  setRange(r.id);
                }}
                className="relative z-10 py-1.5 rounded-xl transition-colors cursor-pointer font-semibold whitespace-nowrap"
                style={{
                  color: active ? 'var(--on-neon-primary)' : 'var(--text-secondary)',
                }}
              >
                {r.label}
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => {
              hapticLight();
              setRangePickerOpen(true);
            }}
            className="relative z-10 py-1.5 rounded-xl transition-colors cursor-pointer font-semibold flex items-center justify-center gap-0.5 whitespace-nowrap"
            style={{
              color: range === 'custom' ? 'var(--on-neon-primary)' : 'var(--text-secondary)',
            }}
          >
            <CalendarRange size={12} />
            自定义
          </button>
        </div>

        {range === 'custom' && (
          <div className="flex items-center justify-between px-1 motion-expand">
            <button
              type="button"
              onClick={() => setRangePickerOpen(true)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold tabular-nums cursor-pointer"
              style={{
                background: 'var(--bg-card)',
                color: 'var(--neon-primary)',
                border: '1px solid var(--border-strong)',
              }}
            >
              <CalendarRange size={12} />
              {startKey} 至 {endKey}（点此改日期）
            </button>
            <span className="text-[10.5px]" style={{ color: 'var(--text-muted)' }}>
              共 {curveData.length} 天
            </span>
          </div>
        )}
      </div>

      {/* 周期收支三栏 + 同环比与日均洞察条 */}
      <div
        key={`totals_${range}_${startKey}_${endKey}`}
        className="space-y-2 motion-pop"
      >
        <div className="grid grid-cols-3 gap-2">
          <div className="neon-card p-3">
            <div className="text-[10.5px]" style={{ color: 'var(--text-muted)' }}>
              周期支出
            </div>
            <div
              className="text-[15px] font-bold tabular-nums mt-0.5 truncate"
              style={{ color: 'var(--neon-expense)' }}
            >
              {settings.currencySymbol}
              {totals.expense.toFixed(1)}
            </div>
          </div>
          <div className="neon-card p-3">
            <div className="text-[10.5px]" style={{ color: 'var(--text-muted)' }}>
              周期收入
            </div>
            <div
              className="text-[15px] font-bold tabular-nums mt-0.5 truncate"
              style={{ color: 'var(--neon-income)' }}
            >
              {settings.currencySymbol}
              {totals.income.toFixed(1)}
            </div>
          </div>
          <div className="neon-card p-3">
            <div className="text-[10.5px]" style={{ color: 'var(--text-muted)' }}>
              净结余
            </div>
            <div
              className="text-[15px] font-bold tabular-nums mt-0.5 truncate"
              style={{ color: 'var(--neon-primary)' }}
            >
              {totals.net >= 0 ? '+' : ''}
              {settings.currencySymbol}
              {totals.net.toFixed(1)}
            </div>
          </div>
        </div>

        {/* 同环比对比 · 日均支出 · 超预算天数 紧凑洞察胶囊条 */}
        <div
          className="px-3 py-2 rounded-2xl flex items-center justify-between gap-2 text-[11px] flex-wrap"
          style={{
            background: 'var(--bg-card)',
            border: '1px solid var(--border-subtle)',
          }}
        >
          <div className="flex items-center gap-1.5">
            <span style={{ color: 'var(--text-muted)' }}>日均支出</span>
            <span className="font-bold tabular-nums" style={{ color: 'var(--text-primary)' }}>
              {settings.currencySymbol}
              {insights.avgDailyExpense.toFixed(1)}
            </span>
          </div>

          <div className="flex items-center gap-1">
            {insights.expenseMomPercent !== null ? (
              <>
                {insights.expenseMomPercent > 0 ? (
                  <TrendingUp size={12} style={{ color: 'var(--neon-expense)' }} />
                ) : (
                  <TrendingDown size={12} style={{ color: 'var(--neon-income)' }} />
                )}
                <span style={{ color: 'var(--text-muted)' }}>较上周期</span>
                <span
                  className="font-bold tabular-nums"
                  style={{
                    color:
                      insights.expenseMomPercent > 0
                        ? 'var(--neon-expense)'
                        : 'var(--neon-income)',
                  }}
                >
                  {insights.expenseMomPercent > 0 ? '+' : ''}
                  {insights.expenseMomPercent}%
                </span>
              </>
            ) : (
              <span style={{ color: 'var(--text-muted)' }}>上周期无支出对比</span>
            )}
          </div>

          {settings.dailyBudget > 0 && (
            <div className="flex items-center gap-1">
              <span style={{ color: 'var(--text-muted)' }}>超预算</span>
              <span
                className="font-bold tabular-nums"
                style={{
                  color:
                    insights.overBudgetDays > 0 ? 'var(--neon-warn)' : 'var(--neon-income)',
                }}
              >
                {insights.overBudgetDays}天
              </span>
            </div>
          )}
        </div>
      </div>

      {/* 金融级主图卡：支持「每日波动（含日预算虚线）↔ 累计结余成长曲线」双模切换 */}
      <div className="neon-card-accent p-3.5 space-y-2.5">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          {/* 双模滑块：每日波动 | 累计结余 */}
          <div
            className="relative grid grid-cols-2 p-0.5 rounded-full text-[10.5px] font-semibold shrink-0"
            style={{
              background: 'var(--bg-input)',
              border: '1px solid var(--border-subtle)',
            }}
          >
            <div
              className="seg-indicator absolute top-0.5 bottom-0.5 left-0.5 rounded-full pointer-events-none"
              style={{
                width: 'calc((100% - 4px) / 2)',
                transform: `translateX(${chartMode === 'daily' ? 0 : 100}%)`,
                background: 'var(--neon-primary)',
              }}
            />
            <button
              type="button"
              onClick={() => {
                hapticLight();
                setChartMode('daily');
              }}
              className="relative z-10 px-2.5 py-1 rounded-full cursor-pointer whitespace-nowrap"
              style={{
                color: chartMode === 'daily' ? 'var(--on-neon-primary)' : 'var(--text-secondary)',
              }}
            >
              每日波动
            </button>
            <button
              type="button"
              onClick={() => {
                hapticLight();
                setChartMode('cumulative');
              }}
              className="relative z-10 px-2.5 py-1 rounded-full cursor-pointer whitespace-nowrap"
              style={{
                color:
                  chartMode === 'cumulative' ? 'var(--on-neon-primary)' : 'var(--text-secondary)',
              }}
            >
              累计结余
            </button>
          </div>

          {chartMode === 'daily' ? (
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => {
                  hapticLight();
                  if (!showExpense || showIncome || showNet) setShowExpense((v) => !v);
                }}
                className="px-2 py-0.5 rounded-full text-[10px] font-semibold cursor-pointer whitespace-nowrap"
                style={{
                  background: showExpense ? 'var(--neon-expense)' : 'var(--bg-input)',
                  color: showExpense ? '#FFFFFF' : 'var(--text-muted)',
                  border: `1px solid ${showExpense ? 'var(--neon-expense)' : 'var(--border-subtle)'}`,
                }}
              >
                支出
              </button>
              <button
                type="button"
                onClick={() => {
                  hapticLight();
                  if (!showIncome || showExpense || showNet) setShowIncome((v) => !v);
                }}
                className="px-2 py-0.5 rounded-full text-[10px] font-semibold cursor-pointer whitespace-nowrap"
                style={{
                  background: showIncome ? 'var(--neon-income)' : 'var(--bg-input)',
                  color: showIncome ? '#FFFFFF' : 'var(--text-muted)',
                  border: `1px solid ${showIncome ? 'var(--neon-income)' : 'var(--border-subtle)'}`,
                }}
              >
                收入
              </button>
              <button
                type="button"
                onClick={() => {
                  hapticLight();
                  if (!showNet || showExpense || showIncome) setShowNet((v) => !v);
                }}
                className="px-2 py-0.5 rounded-full text-[10px] font-semibold cursor-pointer whitespace-nowrap"
                style={{
                  background: showNet ? 'var(--neon-primary)' : 'var(--bg-input)',
                  color: showNet ? 'var(--on-neon-primary)' : 'var(--text-muted)',
                  border: `1px solid ${showNet ? 'var(--neon-primary)' : 'var(--border-subtle)'}`,
                }}
              >
                净盈亏
              </button>
            </div>
          ) : (
            <span className="text-[10.5px] font-medium" style={{ color: 'var(--neon-secondary)' }}>
              小金库净成长曲线
            </span>
          )}
        </div>

        <NeonCurveChart
          data={curveData}
          currencySymbol={settings.currencySymbol}
          showExpense={showExpense}
          showIncome={showIncome}
          showNet={showNet}
          mode={chartMode}
          dailyBudget={settings.dailyBudget}
        />
      </div>

      {/* 黄金三件套 #2：大额支出 Top 5 & 高频商户 Top 5 排行榜 */}
      <div className="neon-card p-4 space-y-3 overflow-hidden">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <Award size={15} style={{ color: 'var(--neon-warn)' }} />
            <span className="text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
              周期消费排行榜
            </span>
          </div>

          <div
            className="relative grid grid-cols-2 p-0.5 rounded-full text-[10.5px] font-semibold shrink-0"
            style={{
              background: 'var(--bg-input)',
              border: '1px solid var(--border-subtle)',
            }}
          >
            <div
              className="seg-indicator absolute top-0.5 bottom-0.5 left-0.5 rounded-full pointer-events-none"
              style={{
                width: 'calc((100% - 4px) / 2)',
                transform: `translateX(${rankTab === 'topExpense' ? 0 : 100}%)`,
                background: 'var(--neon-primary)',
              }}
            />
            <button
              type="button"
              onClick={() => {
                hapticLight();
                setRankTab('topExpense');
              }}
              className="relative z-10 px-2.5 py-1 rounded-full cursor-pointer whitespace-nowrap flex items-center justify-center gap-1"
              style={{
                color: rankTab === 'topExpense' ? 'var(--on-neon-primary)' : 'var(--text-secondary)',
              }}
            >
              <Flame size={10.5} />
              大额Top5
            </button>
            <button
              type="button"
              onClick={() => {
                hapticLight();
                setRankTab('topMerchant');
              }}
              className="relative z-10 px-2.5 py-1 rounded-full cursor-pointer whitespace-nowrap flex items-center justify-center gap-1"
              style={{
                color:
                  rankTab === 'topMerchant' ? 'var(--on-neon-primary)' : 'var(--text-secondary)',
              }}
            >
              <Store size={10.5} />
              常去商户
            </button>
          </div>
        </div>

        <div
          key={`rank_${rankTab}_${startKey}_${endKey}`}
          className={rankTab === 'topMerchant' ? 'motion-slide-right' : 'motion-slide-left'}
        >
          {rankTab === 'topExpense' ? (
            insights.topExpenses.length === 0 ? (
              <div className="py-5 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
                本周期暂无支出记录
              </div>
            ) : (
              <div className="space-y-2">
                {insights.topExpenses.map((tx, idx) => {
                  const cat = categories.find((c) => c.id === tx.categoryId);
                  const pct =
                    totals.expense > 0 ? Math.round((tx.amount / totals.expense) * 100) : 0;
                  return (
                    <button
                      key={tx.id}
                      type="button"
                      onClick={() => onEditTransaction?.(tx)}
                      className="w-full text-left p-2.5 rounded-2xl flex items-center justify-between gap-2.5 cursor-pointer transition-colors active:scale-[0.99]"
                      style={{
                        background: 'var(--bg-input)',
                        border: '1px solid var(--border-subtle)',
                      }}
                    >
                      <div className="flex items-center gap-2.5 min-w-0 flex-1">
                        <span
                          className="w-5 h-5 rounded-full text-[10px] font-extrabold flex items-center justify-center shrink-0 tabular-nums"
                          style={{
                            background:
                              idx === 0
                                ? '#F59E0B'
                                : idx === 1
                                ? '#94A3B8'
                                : idx === 2
                                ? '#CD7F32'
                                : 'var(--bg-card-solid)',
                            color: idx < 3 ? '#FFFFFF' : 'var(--text-muted)',
                          }}
                        >
                          {idx + 1}
                        </span>
                        <IconBadge
                          icon={cat?.icon || 'Tag'}
                          color={cat?.color || '#4F46E5'}
                          size={13}
                          boxSize={28}
                        />
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-semibold truncate" style={{ color: 'var(--text-primary)' }}>
                            {tx.merchant || cat?.name || '支出'}
                          </div>
                          <div className="text-[10px] truncate" style={{ color: 'var(--text-muted)' }}>
                            {formatDateKey(tx.timestamp).slice(5)} · {cat?.name} · 占总支 {pct}%
                          </div>
                        </div>
                      </div>
                      <span
                        className="text-xs font-bold tabular-nums shrink-0"
                        style={{ color: 'var(--neon-expense)' }}
                      >
                        -{settings.currencySymbol}
                        {tx.amount.toFixed(2)}
                      </span>
                    </button>
                  );
                })}
              </div>
            )
          ) : insights.topMerchants.length === 0 ? (
            <div className="py-5 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
              本周期暂无商户消费记录
            </div>
          ) : (
            <div className="space-y-2.5">
              {insights.topMerchants.map((m, idx) => {
                const cat = categories.find((c) => c.id === m.categoryId);
                return (
                  <div
                    key={m.merchant}
                    className="p-2.5 rounded-2xl space-y-1.5"
                    style={{
                      background: 'var(--bg-input)',
                      border: '1px solid var(--border-subtle)',
                    }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="w-5 h-5 rounded-full text-[10px] font-extrabold flex items-center justify-center shrink-0 tabular-nums"
                          style={{
                            background:
                              idx === 0
                                ? 'var(--neon-primary)'
                                : 'var(--bg-card-solid)',
                            color: idx === 0 ? 'var(--on-neon-primary)' : 'var(--text-muted)',
                          }}
                        >
                          {idx + 1}
                        </span>
                        <span className="text-xs font-semibold truncate" style={{ color: 'var(--text-primary)' }}>
                          {m.merchant}
                        </span>
                        <span
                          className="px-1.5 py-0.5 rounded-full text-[9.5px] font-semibold shrink-0"
                          style={{
                            background: 'color-mix(in srgb, var(--neon-primary) 13%, transparent)',
                            color: 'var(--neon-primary)',
                          }}
                        >
                          {m.count} 次
                        </span>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="text-xs font-bold tabular-nums" style={{ color: 'var(--neon-expense)' }}>
                          -{settings.currencySymbol}
                          {m.totalAmount.toFixed(1)}
                        </div>
                        <div className="text-[9.5px] tabular-nums" style={{ color: 'var(--text-muted)' }}>
                          均 {settings.currencySymbol}
                          {m.avgAmount.toFixed(1)}/笔
                        </div>
                      </div>
                    </div>
                    <div
                      className="h-1.5 rounded-full overflow-hidden"
                      style={{ background: 'var(--bg-card-solid)' }}
                    >
                      <div
                        className="h-full rounded-full motion-bar-grow"
                        style={{
                          width: `${Math.max(6, m.ratio)}%`,
                          backgroundColor: cat?.color || 'var(--neon-primary)',
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* 分类结构占比 */}
      <div className="neon-card p-4 space-y-4 overflow-hidden">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
            分类结构占比
          </span>

          <div
            className="relative grid grid-cols-2 p-0.5 rounded-full text-[11px] font-semibold shrink-0"
            style={{
              background: 'var(--bg-input)',
              border: '1px solid var(--border-subtle)',
            }}
          >
            <div
              className="seg-indicator absolute top-0.5 bottom-0.5 left-0.5 rounded-full pointer-events-none"
              style={{
                width: 'calc((100% - 4px) / 2)',
                transform: `translateX(${pieType === 'expense' ? 0 : 100}%)`,
                background: 'var(--neon-primary)',
              }}
            />
            {(['expense', 'income'] as const).map((t) => {
              const active = pieType === t;
              return (
                <button
                  key={t}
                  type="button"
                  onClick={() => {
                    hapticLight();
                    setPieType(t);
                  }}
                  className="relative z-10 px-3 py-1 rounded-full cursor-pointer transition-colors whitespace-nowrap"
                  style={{
                    color: active ? 'var(--on-neon-primary)' : 'var(--text-secondary)',
                  }}
                >
                  {t === 'expense' ? '支出占比' : '收入来源'}
                </button>
              );
            })}
          </div>
        </div>

        {categoryBreakdown.slices.length === 0 ? (
          <div
            key={`empty_${pieType}_${range}`}
            className="py-6 text-center text-xs motion-panel"
            style={{ color: 'var(--text-muted)' }}
          >
            该周期暂无{pieType === 'expense' ? '支出' : '收入'}数据
          </div>
        ) : (
          <div
            key={`pie_${pieType}_${range}_${startKey}_${endKey}`}
            className={`space-y-4 ${
              pieType === 'income' ? 'motion-slide-right' : 'motion-slide-left'
            }`}
          >
            <div className="flex items-center gap-3.5">
              <CategoryDonut
                slices={categoryBreakdown.slices}
                total={categoryBreakdown.total}
                centerLabel={pieType === 'expense' ? '总支出' : '总收入'}
                currencySymbol={settings.currencySymbol}
                animKey={`${pieType}_${range}_${startKey}_${endKey}`}
                activeId={selectedSliceId}
                onSelectSlice={setSelectedSliceId}
              />
              <div className="flex-1 space-y-2 min-w-0">
                {categoryBreakdown.slices.slice(0, 5).map((s, idx) => {
                  const active = selectedSliceId === s.id;
                  return (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => {
                        hapticLight();
                        setSelectedSliceId(active ? null : s.id);
                      }}
                      className="w-full text-left px-2 py-1 rounded-xl transition-colors cursor-pointer space-y-1 motion-stagger-item"
                      style={{
                        animationDelay: `${Math.min(idx, 5) * 26}ms`,
                        background: active ? 'var(--bg-input)' : 'transparent',
                      }}
                    >
                      <div className="flex items-center justify-between text-[11.5px] gap-1.5">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span
                            className="w-2 h-2 rounded-full shrink-0"
                            style={{ backgroundColor: s.color }}
                          />
                          <span
                            className="truncate font-medium"
                            style={{ color: 'var(--text-primary)' }}
                          >
                            {s.name}
                          </span>
                        </div>
                        <span
                          className="tabular-nums font-semibold shrink-0"
                          style={{ color: active ? s.color : 'var(--text-secondary)' }}
                        >
                          {s.percent}%
                        </span>
                      </div>
                      <div
                        className="h-1 rounded-full overflow-hidden"
                        style={{ background: 'var(--bg-input)' }}
                      >
                        <div
                          className="h-full rounded-full motion-bar-grow"
                          style={{
                            animationDelay: `${Math.min(idx, 5) * 26 + 40}ms`,
                            width: `${Math.max(4, s.percent)}%`,
                            backgroundColor: s.color,
                            opacity: selectedSliceId && !active ? 0.35 : 0.9,
                          }}
                        />
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2.5 pt-2" style={{ borderTop: '1px solid var(--border-subtle)' }}>
              {categoryBreakdown.slices.map((s, idx) => {
                const cat = categories.find((c) => c.id === s.id);
                const active = selectedSliceId === s.id;
                return (
                  <div
                    key={s.id}
                    onClick={() => {
                      hapticLight();
                      setSelectedSliceId(active ? null : s.id);
                    }}
                    className="p-2 rounded-xl space-y-1.5 cursor-pointer transition-colors motion-stagger-item"
                    style={{
                      animationDelay: `${Math.min(idx, 6) * 24}ms`,
                      background: active ? 'var(--bg-input)' : 'transparent',
                    }}
                  >
                    <div className="flex items-center justify-between text-xs">
                      <div className="flex items-center gap-2">
                        <IconBadge
                          icon={cat?.icon || 'Tag'}
                          color={s.color}
                          size={14}
                          boxSize={26}
                        />
                        <span className="font-medium" style={{ color: 'var(--text-primary)' }}>
                          {s.name}
                        </span>
                        <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                          {s.percent}%
                        </span>
                      </div>
                      <span
                        className="font-semibold tabular-nums"
                        style={{ color: 'var(--text-primary)' }}
                      >
                        {settings.currencySymbol}
                        {s.amount.toFixed(2)}
                      </span>
                    </div>
                    <div
                      className="h-1.5 rounded-full overflow-hidden"
                      style={{ background: 'var(--bg-input)' }}
                    >
                      <div
                        className="h-full rounded-full motion-bar-grow"
                        style={{
                          animationDelay: `${Math.min(idx, 6) * 24 + 50}ms`,
                          width: `${Math.max(4, s.percent)}%`,
                          backgroundColor: s.color,
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* 各账户收支概况 */}
      {allAccountRows.length > 0 && (
        <div className="neon-card p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <span className="text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
                各账户收支概况
              </span>
              <span className="text-[10.5px]" style={{ color: 'var(--text-muted)' }}>
                ({visibleAccountRows.length}/{allAccountRows.length})
              </span>
            </div>

            <div className="flex items-center gap-1.5">
              {hasCustomAccFilter && (
                <button
                  type="button"
                  onClick={() => {
                    hapticLight();
                    setAccFlowFilter('all');
                    setSelectedAccountIds([]);
                  }}
                  className="px-2 py-1 rounded-full text-[10px] font-semibold flex items-center gap-0.5 cursor-pointer"
                  style={{
                    background: 'var(--bg-input)',
                    color: 'var(--text-muted)',
                  }}
                >
                  <X size={10} />
                  重置
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  hapticLight();
                  setAccFilterOpen((v) => !v);
                }}
                className={`px-2.5 py-1 text-[10.5px] font-semibold flex items-center gap-1 cursor-pointer ${
                  accFilterOpen || hasCustomAccFilter
                    ? 'neon-pill neon-pill-active'
                    : 'neon-pill'
                }`}
              >
                <Filter size={11} />
                筛选
              </button>
            </div>
          </div>

          {accFilterOpen && (
            <div
              className="p-2.5 rounded-2xl space-y-2 motion-expand"
              style={{
                background: 'var(--bg-input)',
                border: '1px solid var(--border-subtle)',
              }}
            >
              <div className="flex items-center gap-1.5">
                {(
                  [
                    { id: 'all', label: '全部流向' },
                    { id: 'expense', label: '只看有支出' },
                    { id: 'income', label: '只看有收入' },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => {
                      hapticLight();
                      setAccFlowFilter(f.id);
                    }}
                    className={`px-2.5 py-1 text-[10.5px] font-semibold cursor-pointer ${
                      accFlowFilter === f.id ? 'neon-pill neon-pill-active' : 'neon-pill'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-1.5 flex-wrap pt-1">
                {allAccountRows.map(({ acc }) => {
                  const picked =
                    selectedAccountIds.length === 0 || selectedAccountIds.includes(acc.id);
                  const explicitlyPicked = selectedAccountIds.includes(acc.id);
                  return (
                    <button
                      key={acc.id}
                      type="button"
                      onClick={() => toggleAccountFilterId(acc.id)}
                      className="px-2.5 py-1 rounded-full text-[10.5px] font-semibold flex items-center gap-1 cursor-pointer"
                      style={{
                        background: explicitlyPicked
                          ? 'var(--neon-primary)'
                          : 'var(--bg-card-solid)',
                        color: explicitlyPicked
                          ? 'var(--on-neon-primary)'
                          : picked
                          ? 'var(--text-primary)'
                          : 'var(--text-muted)',
                        border: `1px solid ${
                          explicitlyPicked ? 'var(--neon-primary)' : 'var(--border-subtle)'
                        }`,
                        opacity: picked ? 1 : 0.55,
                      }}
                    >
                      {explicitlyPicked && <Check size={10} />}
                      {acc.name}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {visibleAccountRows.length === 0 ? (
            <div className="py-4 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
              当前筛选条件下暂无匹配账户
            </div>
          ) : (
            <div
              key={`acc_${accFlowFilter}_${selectedAccountIds.join(',')}`}
              className="space-y-2 motion-panel"
            >
              {visibleAccountRows.map(({ acc, exp, inc }) => (
                <div
                  key={acc.id}
                  className="flex items-center justify-between py-2 px-3 rounded-xl"
                  style={{
                    background: 'var(--bg-input)',
                    border: '1px solid var(--border-subtle)',
                  }}
                >
                  <div className="flex items-center gap-2.5">
                    <IconBadge icon={acc.icon} color={acc.color} size={15} boxSize={28} />
                    <span className="text-xs font-medium" style={{ color: 'var(--text-primary)' }}>
                      {acc.name}
                    </span>
                  </div>
                  <div className="flex items-center gap-3 text-xs tabular-nums">
                    {accFlowFilter !== 'income' && (
                      <span style={{ color: 'var(--neon-expense)' }}>
                        -{settings.currencySymbol}
                        {exp.toFixed(0)}
                      </span>
                    )}
                    {accFlowFilter !== 'expense' && (
                      <span style={{ color: 'var(--neon-income)' }}>
                        +{settings.currencySymbol}
                        {inc.toFixed(0)}
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 复用节日时光日历的自定义区间弹窗 */}
      <DatePickerModal
        open={rangePickerOpen}
        title="选择曲线自定义日期区间"
        selectedDate={endKey}
        rangeMode
        rangeStart={startKey}
        rangeEnd={endKey}
        transactions={transactions}
        aiReviews={aiReviews}
        dailyNotes={dailyNotes}
        schedules={schedules}
        currencySymbol={settings.currencySymbol}
        dailyBudget={settings.dailyBudget}
        onSelect={() => {}}
        onSelectRange={(s, e) => {
          setCustomStart(s);
          setCustomEnd(e);
          setRange('custom');
        }}
        onClose={() => setRangePickerOpen(false)}
      />
    </div>
  );
};
