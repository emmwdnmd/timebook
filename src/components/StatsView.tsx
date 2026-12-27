import React, { memo, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Award,
  CalendarRange,
  Check,
  ChevronDown,
  ChevronRight,
  Flame,
  Filter,
  Search,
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
import { useI18n } from '../i18n';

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

interface StatsPanelsState {
  curve: boolean;
  rank: boolean;
  category: boolean;
  accounts: boolean;
}

const DEFAULT_OPEN_PANELS: StatsPanelsState = {
  curve: true,
  rank: true,
  category: true,
  accounts: true,
};

const StatsViewImpl: React.FC<StatsViewProps> = ({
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
  const { t } = useI18n();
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

  // 4 个大卡片窗口：默认全部打开，用户可随时手动收起，切去其他栏位回来自动恢复默认打开！
  const [openPanels, setOpenPanels] = useState<StatsPanelsState>(DEFAULT_OPEN_PANELS);
  // 每次切回曲线页或重新展开分类占比卡时，递增一次 nonce，触发圆盘「砰！+ 折扇展开」动效
  const [donutReplayNonce, setDonutReplayNonce] = useState(0);

  // 曲线双模：每日波动 ↔ 累计结余
  const [chartMode, setChartMode] = useState<'daily' | 'cumulative'>('daily');
  const [showExpense, setShowExpense] = useState(true);
  const [showIncome, setShowIncome] = useState(true);
  const [showNet, setShowNet] = useState(true);

  // 周期消费排行榜（主卡紧凑最多 5 条 + 「详细」弹窗）
  const [rankTab, setRankTab] = useState<'topExpense' | 'topMerchant'>('topExpense');
  const [rankModalOpen, setRankModalOpen] = useState(false);
  const [rankModalKind, setRankModalKind] = useState<'expense' | 'income'>('expense');
  const [rankModalGroup, setRankModalGroup] = useState<'tx' | 'merchant'>('tx');
  const [rankSearch, setRankSearch] = useState('');

  const [pieType, setPieType] = useState<TransactionType>('expense');
  const [selectedSliceId, setSelectedSliceId] = useState<string | null>(null);

  // 各账户收支概况筛选状态
  const [accFilterOpen, setAccFilterOpen] = useState(false);
  const [accFlowFilter, setAccFlowFilter] = useState<AccountFilterMode>('all');
  const [selectedAccountIds, setSelectedAccountIds] = useState<string[]>([]);

  // 跨 Tab 离开再返回「曲线」栏时：自动关闭临时弹窗，并将 4 个大窗口恢复默认打开状态！
  useEffect(() => {
    if (!isActive) {
      setAccFilterOpen(false);
      setRangePickerOpen(false);
      setRankModalOpen(false);
      setSelectedSliceId(null);
      setOpenPanels(DEFAULT_OPEN_PANELS);
    } else {
      setDonutReplayNonce((n) => n + 1);
    }
  }, [isActive]);

  useEffect(() => {
    setSelectedSliceId(null);
  }, [pieType, range, customStart, customEnd]);

  const togglePanel = (key: keyof StatsPanelsState) => {
    hapticLight();
    setOpenPanels((prev) => {
      const nextVal = !prev[key];
      if (key === 'category' && nextVal) {
        setDonutReplayNonce((n) => n + 1);
      }
      return { ...prev, [key]: nextVal };
    });
  };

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

  // 排行「详细」弹窗完整数据（支持顶部搜索 + 消费排行在前 / 收入排行在后）
  const modalRankData = useMemo(() => {
    const kw = rankSearch.trim().toLowerCase();
    const ofKind = scopedTxs.filter((t) => t.type === rankModalKind);
    const kindTotal = ofKind.reduce((s, t) => s + t.amount, 0);

    const matchTx = (t: Transaction) => {
      if (!kw) return true;
      const cat = categories.find((c) => c.id === t.categoryId)?.name || '';
      const acc = accounts.find((a) => a.id === t.accountId)?.name || '';
      const hay = `${t.merchant || ''} ${t.note || ''} ${cat} ${acc} ${t.amount}`.toLowerCase();
      return hay.includes(kw);
    };

    const txRanked = ofKind
      .filter(matchTx)
      .sort((a, b) => b.amount - a.amount || b.timestamp - a.timestamp);

    const mMap = new Map<
      string,
      { merchant: string; count: number; totalAmount: number; categoryId: string }
    >();
    ofKind.forEach((t) => {
      const key = (t.merchant || '').trim() || categories.find((c) => c.id === t.categoryId)?.name || '未命名';
      const cur = mMap.get(key) || {
        merchant: key,
        count: 0,
        totalAmount: 0,
        categoryId: t.categoryId,
      };
      cur.count += 1;
      cur.totalAmount += t.amount;
      mMap.set(key, cur);
    });

    const merchantRanked = [...mMap.values()]
      .filter((m) => {
        if (!kw) return true;
        const cat = categories.find((c) => c.id === m.categoryId)?.name || '';
        return `${m.merchant} ${cat} ${m.totalAmount}`.toLowerCase().includes(kw);
      })
      .sort((a, b) => b.totalAmount - a.totalAmount || b.count - a.count);

    return { kindTotal, txRanked, merchantRanked };
  }, [scopedTxs, rankModalKind, rankSearch, categories, accounts]);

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
      .map(([catId, amount]) => {
        const cat = categories.find((c) => c.id === catId);
        return {
          id: catId,
          name: cat?.name || '其他',
          amount,
          color: cat?.color || '#64748B',
          percent: total > 0 ? Math.round((amount / total) * 1000) / 10 : 0,
        };
      })
      .sort((a, b) => b.amount - a.amount);

    return { total, slices };
  }, [scopedTxs, pieType, categories]);

  const allAccountRows = useMemo(() => {
    return accounts
      .map((acc) => {
        const list = scopedTxs.filter((t) => t.accountId === acc.id);
        const exp = list
          .filter((t) => t.type === 'expense')
          .reduce((s, t) => s + t.amount, 0);
        const inc = list
          .filter((t) => t.type === 'income')
          .reduce((s, t) => s + t.amount, 0);
        return { acc, exp, inc, count: list.length };
      })
      .filter((r) => r.count > 0);
  }, [accounts, scopedTxs]);

  const visibleAccountRows = useMemo(() => {
    return allAccountRows.filter((r) => {
      if (selectedAccountIds.length > 0 && !selectedAccountIds.includes(r.acc.id)) {
        return false;
      }
      if (accFlowFilter === 'expense') return r.exp > 0;
      if (accFlowFilter === 'income') return r.inc > 0;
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

  const top5Expenses = insights.topExpenses.slice(0, 5);
  const top5Merchants = insights.topMerchants.slice(0, 5);

  return (
    <div className="space-y-3.5 motion-panel">
      {/* 顶栏 */}
      <div className="flex items-center justify-between pt-1 gap-2">
        <div className="min-w-0">
          <h1 className="text-xl font-bold tracking-tight" style={{ color: 'var(--text-primary)' }}>
            {t('stats.title')}
          </h1>
          <p className="text-[11px] mt-0.5 truncate" style={{ color: 'var(--text-muted)' }}>
            {t('stats.subtitle')}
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
              攒钱比例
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

      {/* 周期收支三栏 + 紧凑日均对比条（统一保留两位小数） */}
      <div key={`totals_${range}_${startKey}_${endKey}`} className="space-y-2 motion-pop">
        <div className="grid grid-cols-3 gap-2">
          <div className="neon-card p-3">
            <div className="text-[10.5px]" style={{ color: 'var(--text-muted)' }}>
              周期支出
            </div>
            <div
              className="text-[13.5px] font-bold tabular-nums mt-0.5 truncate"
              style={{ color: 'var(--neon-expense)' }}
            >
              {settings.currencySymbol}
              {totals.expense.toFixed(2)}
            </div>
          </div>
          <div className="neon-card p-3">
            <div className="text-[10.5px]" style={{ color: 'var(--text-muted)' }}>
              周期收入
            </div>
            <div
              className="text-[13.5px] font-bold tabular-nums mt-0.5 truncate"
              style={{ color: 'var(--neon-income)' }}
            >
              {settings.currencySymbol}
              {totals.income.toFixed(2)}
            </div>
          </div>
          <div className="neon-card p-3">
            <div className="text-[10.5px]" style={{ color: 'var(--text-muted)' }}>
              净结余
            </div>
            <div
              className="text-[13.5px] font-bold tabular-nums mt-0.5 truncate"
              style={{ color: 'var(--neon-primary)' }}
            >
              {totals.net >= 0 ? '+' : ''}
              {settings.currencySymbol}
              {totals.net.toFixed(2)}
            </div>
          </div>
        </div>

        <div
          className="px-3 py-2 rounded-2xl flex items-center justify-between gap-2 text-[11px] flex-wrap"
          style={{
            background: 'var(--bg-card)',
            border: '1px solid var(--border-subtle)',
          }}
        >
          <div className="flex items-center gap-1.5">
            <span style={{ color: 'var(--text-muted)' }}>每天平均花</span>
            <span className="font-bold tabular-nums" style={{ color: 'var(--text-primary)' }}>
              {settings.currencySymbol}
              {insights.avgDailyExpense.toFixed(2)}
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
                <span style={{ color: 'var(--text-muted)' }}>比上一段</span>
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
              <span style={{ color: 'var(--text-muted)' }}>上一段无花销</span>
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

      {/* ===================== 大窗口 1：收支曲线（默认打开，可收起） ===================== */}
      <div className="neon-card-accent p-3.5 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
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
                  if (!openPanels.curve) setOpenPanels((p) => ({ ...p, curve: true }));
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
                  if (!openPanels.curve) setOpenPanels((p) => ({ ...p, curve: true }));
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
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {openPanels.curve && chartMode === 'daily' && (
              <>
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
              </>
            )}

            <button
              type="button"
              onClick={() => togglePanel('curve')}
              className="p-1 rounded-lg cursor-pointer"
              style={{ color: 'var(--text-muted)' }}
              aria-label={openPanels.curve ? '收起曲线' : '展开曲线'}
            >
              <ChevronDown
                size={16}
                className="transition-transform duration-200"
                style={{ transform: openPanels.curve ? 'rotate(180deg)' : 'rotate(0deg)' }}
              />
            </button>
          </div>
        </div>

        {openPanels.curve && (
          <div className="motion-expand">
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
        )}
      </div>

      {/* ===================== 大窗口 2：周期消费排行榜（紧凑最多5条 + 右上角「详细」弹窗 + 可折叠） ===================== */}
      <div className="neon-card p-3.5 space-y-2.5 overflow-hidden">
        <div className="flex items-center justify-between gap-1.5">
          <button
            type="button"
            onClick={() => togglePanel('rank')}
            className="flex items-center gap-1.5 min-w-0 cursor-pointer text-left"
          >
            <Award size={15} className="shrink-0" style={{ color: 'var(--neon-warn)' }} />
            <span className="text-xs font-bold truncate" style={{ color: 'var(--text-primary)' }}>
              周期消费排行
            </span>
          </button>

          <div className="flex items-center gap-1.5 shrink-0">
            {openPanels.rank && (
              <div
                className="relative grid grid-cols-2 p-0.5 rounded-full text-[10px] font-semibold"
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
                  className="relative z-10 px-2 py-0.5 rounded-full cursor-pointer whitespace-nowrap flex items-center justify-center gap-0.5"
                  style={{
                    color: rankTab === 'topExpense' ? 'var(--on-neon-primary)' : 'var(--text-secondary)',
                  }}
                >
                  <Flame size={10} />
                  单笔
                </button>
                <button
                  type="button"
                  onClick={() => {
                    hapticLight();
                    setRankTab('topMerchant');
                  }}
                  className="relative z-10 px-2 py-0.5 rounded-full cursor-pointer whitespace-nowrap flex items-center justify-center gap-0.5"
                  style={{
                    color:
                      rankTab === 'topMerchant' ? 'var(--on-neon-primary)' : 'var(--text-secondary)',
                  }}
                >
                  <Store size={10} />
                  商户
                </button>
              </div>
            )}

            {/* 右上角「详细」弹窗入口：支持搜索 + 消费排行 + 收入排行 */}
            <button
              type="button"
              onClick={() => {
                hapticLight();
                setRankModalKind('expense');
                setRankModalGroup(rankTab === 'topMerchant' ? 'merchant' : 'tx');
                setRankSearch('');
                setRankModalOpen(true);
              }}
              className="px-2 py-1 rounded-full text-[10.5px] font-bold inline-flex items-center gap-0.5 cursor-pointer whitespace-nowrap"
              style={{
                background: 'color-mix(in srgb, var(--neon-primary) 13%, var(--bg-input))',
                color: 'var(--neon-primary)',
                border: '1px solid var(--border-strong)',
              }}
            >
              <span>详细</span>
              <ChevronRight size={11} />
            </button>

            <button
              type="button"
              onClick={() => togglePanel('rank')}
              className="p-1 rounded-lg cursor-pointer"
              style={{ color: 'var(--text-muted)' }}
              aria-label={openPanels.rank ? '收起排行榜' : '展开排行榜'}
            >
              <ChevronDown
                size={16}
                className="transition-transform duration-200"
                style={{ transform: openPanels.rank ? 'rotate(180deg)' : 'rotate(0deg)' }}
              />
            </button>
          </div>
        </div>

        {openPanels.rank && (
          <div
            key={`rank_${rankTab}_${startKey}_${endKey}`}
            className={rankTab === 'topMerchant' ? 'motion-slide-right' : 'motion-slide-left'}
          >
            {rankTab === 'topExpense' ? (
              top5Expenses.length === 0 ? (
                <div className="py-3.5 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
                  这段时间还没有花钱记录
                </div>
              ) : (
                <div className="space-y-1.5">
                  {top5Expenses.map((tx, idx) => {
                    const cat = categories.find((c) => c.id === tx.categoryId);
                    return (
                      <button
                        key={tx.id}
                        type="button"
                        onClick={() => onEditTransaction?.(tx)}
                        className="w-full text-left px-2.5 py-1.5 rounded-xl flex items-center justify-between gap-2 cursor-pointer active:scale-[0.99]"
                        style={{
                          background: 'var(--bg-input)',
                          border: '1px solid var(--border-subtle)',
                        }}
                      >
                        <div className="flex items-center gap-2 min-w-0 flex-1">
                          <span
                            className="w-4 h-4 rounded-full text-[9.5px] font-extrabold flex items-center justify-center shrink-0 tabular-nums"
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
                            size={12}
                            boxSize={24}
                          />
                          <span className="text-xs font-semibold truncate" style={{ color: 'var(--text-primary)' }}>
                            {tx.merchant || cat?.name || '支出'}
                          </span>
                          <span className="text-[10px] shrink-0 tabular-nums" style={{ color: 'var(--text-muted)' }}>
                            {formatDateKey(tx.timestamp).slice(5)}
                          </span>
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
            ) : top5Merchants.length === 0 ? (
              <div className="py-3.5 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
                这段时间还没有商户消费
              </div>
            ) : (
              <div className="space-y-1.5">
                {top5Merchants.map((m, idx) => (
                  <div
                    key={m.merchant}
                    className="px-2.5 py-1.5 rounded-xl flex items-center justify-between gap-2"
                    style={{
                      background: 'var(--bg-input)',
                      border: '1px solid var(--border-subtle)',
                    }}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-4 h-4 rounded-full text-[9.5px] font-extrabold flex items-center justify-center shrink-0 tabular-nums"
                        style={{
                          background: idx === 0 ? 'var(--neon-primary)' : 'var(--bg-card-solid)',
                          color: idx === 0 ? 'var(--on-neon-primary)' : 'var(--text-muted)',
                        }}
                      >
                        {idx + 1}
                      </span>
                      <span className="text-xs font-semibold truncate" style={{ color: 'var(--text-primary)' }}>
                        {m.merchant}
                      </span>
                      <span
                        className="px-1.5 py-0.5 rounded-full text-[9px] font-semibold shrink-0"
                        style={{
                          background: 'color-mix(in srgb, var(--neon-primary) 13%, transparent)',
                          color: 'var(--neon-primary)',
                        }}
                      >
                        {m.count}次
                      </span>
                    </div>
                    <span className="text-xs font-bold tabular-nums shrink-0" style={{ color: 'var(--neon-expense)' }}>
                      -{settings.currencySymbol}
                      {m.totalAmount.toFixed(2)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* ===================== 大窗口 3：分类结构占比（砰开折扇展开动效 + 默认打开可折叠） ===================== */}
      <div className="neon-card p-4 space-y-3.5 overflow-hidden">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => togglePanel('category')}
            className="text-xs font-bold cursor-pointer text-left"
            style={{ color: 'var(--text-primary)' }}
          >
            分类结构占比
          </button>

          <div className="flex items-center gap-1.5 shrink-0">
            {openPanels.category && (
              <div
                className="relative grid grid-cols-2 p-0.5 rounded-full text-[11px] font-semibold"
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
            )}

            <button
              type="button"
              onClick={() => togglePanel('category')}
              className="p-1 rounded-lg cursor-pointer"
              style={{ color: 'var(--text-muted)' }}
              aria-label={openPanels.category ? '收起分类占比' : '展开分类占比'}
            >
              <ChevronDown
                size={16}
                className="transition-transform duration-200"
                style={{ transform: openPanels.category ? 'rotate(180deg)' : 'rotate(0deg)' }}
              />
            </button>
          </div>
        </div>

        {openPanels.category &&
          (categoryBreakdown.slices.length === 0 ? (
            <div
              key={`empty_${pieType}_${range}`}
              className="py-5 text-center text-xs motion-panel"
              style={{ color: 'var(--text-muted)' }}
            >
              这段时间暂无{pieType === 'expense' ? '支出' : '收入'}
            </div>
          ) : (
            <div
              key={`pie_${pieType}_${range}_${startKey}_${endKey}_${donutReplayNonce}`}
              className="space-y-3.5"
            >
              <div className="flex items-center gap-3.5">
                <CategoryDonut
                  slices={categoryBreakdown.slices}
                  total={categoryBreakdown.total}
                  centerLabel={pieType === 'expense' ? '总支出' : '总收入'}
                  currencySymbol={settings.currencySymbol}
                  animKey={`${pieType}_${range}_${startKey}_${endKey}_${donutReplayNonce}`}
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
                          animationDelay: `${Math.min(idx, 5) * 45}ms`,
                          background: active ? 'var(--bg-input)' : 'transparent',
                        }}
                      >
                        <div className="flex items-center justify-between text-[11.5px] gap-1.5">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span
                              className="w-2 h-2 rounded-full shrink-0"
                              style={{ backgroundColor: s.color }}
                            />
                            <span className="truncate font-medium" style={{ color: 'var(--text-primary)' }}>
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
                        <div className="h-1 rounded-full overflow-hidden" style={{ background: 'var(--bg-input)' }}>
                          <div
                            className="h-full rounded-full motion-bar-grow"
                            style={{
                              animationDelay: `${Math.min(idx, 5) * 45 + 80}ms`,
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

              <div className="space-y-2 pt-2" style={{ borderTop: '1px solid var(--border-subtle)' }}>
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
                        animationDelay: `${Math.min(idx, 6) * 35}ms`,
                        background: active ? 'var(--bg-input)' : 'transparent',
                      }}
                    >
                      <div className="flex items-center justify-between text-xs">
                        <div className="flex items-center gap-2">
                          <IconBadge icon={cat?.icon || 'Tag'} color={s.color} size={14} boxSize={26} />
                          <span className="font-medium" style={{ color: 'var(--text-primary)' }}>
                            {s.name}
                          </span>
                          <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                            {s.percent}%
                          </span>
                        </div>
                        <span className="font-semibold tabular-nums" style={{ color: 'var(--text-primary)' }}>
                          {settings.currencySymbol}
                          {s.amount.toFixed(2)}
                        </span>
                      </div>
                      <div className="h-1.5 rounded-full overflow-hidden" style={{ background: 'var(--bg-input)' }}>
                        <div
                          className="h-full rounded-full motion-bar-grow"
                          style={{
                            animationDelay: `${Math.min(idx, 6) * 35 + 70}ms`,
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
          ))}
      </div>

      {/* ===================== 大窗口 4：各账户收支概况（默认打开，可收起） ===================== */}
      {allAccountRows.length > 0 && (
        <div className="neon-card p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => togglePanel('accounts')}
              className="flex items-center gap-1.5 cursor-pointer text-left"
            >
              <span className="text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
                各账户收支概况
              </span>
              <span className="text-[10.5px]" style={{ color: 'var(--text-muted)' }}>
                ({visibleAccountRows.length}/{allAccountRows.length})
              </span>
            </button>

            <div className="flex items-center gap-1.5 shrink-0">
              {openPanels.accounts && hasCustomAccFilter && (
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
              {openPanels.accounts && (
                <button
                  type="button"
                  onClick={() => {
                    hapticLight();
                    setAccFilterOpen((v) => !v);
                  }}
                  className={`px-2.5 py-1 text-[10.5px] font-semibold flex items-center gap-1 cursor-pointer ${
                    accFilterOpen || hasCustomAccFilter ? 'neon-pill neon-pill-active' : 'neon-pill'
                  }`}
                >
                  <Filter size={11} />
                  筛选
                </button>
              )}
              <button
                type="button"
                onClick={() => togglePanel('accounts')}
                className="p-1 rounded-lg cursor-pointer"
                style={{ color: 'var(--text-muted)' }}
                aria-label={openPanels.accounts ? '收起账户概况' : '展开账户概况'}
              >
                <ChevronDown
                  size={16}
                  className="transition-transform duration-200"
                  style={{ transform: openPanels.accounts ? 'rotate(180deg)' : 'rotate(0deg)' }}
                />
              </button>
            </div>
          </div>

          {openPanels.accounts && (
            <div className="space-y-3 motion-expand">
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
                        { id: 'all', label: '全部' },
                        { id: 'expense', label: '只看支出' },
                        { id: 'income', label: '只看收入' },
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
                            background: explicitlyPicked ? 'var(--neon-primary)' : 'var(--bg-card-solid)',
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
                  没有符合条件的账户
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
                            {exp.toFixed(2)}
                          </span>
                        )}
                        {accFlowFilter !== 'expense' && (
                          <span style={{ color: 'var(--neon-income)' }}>
                            +{settings.currencySymbol}
                            {inc.toFixed(2)}
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* ===================== 排行「详细」全屏弹窗（顶部搜索 + 消费排行在前 / 收入排行在后） ===================== */}
      {rankModalOpen &&
        createPortal(
          <div className="sheet-backdrop" onClick={() => setRankModalOpen(false)}>
            <div
              className="sheet-panel"
              style={{ height: '86vh', maxHeight: '86vh' }}
              onClick={(e) => e.stopPropagation()}
            >
              {/* 顶部固定：标题 + 搜索框 + 消费排行/收入排行双栏 */}
              <div
                className="shrink-0 px-4 pt-4 pb-3 space-y-2.5"
                style={{ borderBottom: '1px solid var(--border-subtle)' }}
              >
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
                      收支排行榜详情
                    </div>
                    <div className="text-[10.5px] tabular-nums" style={{ color: 'var(--text-muted)' }}>
                      {startKey} 至 {endKey}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setRankModalOpen(false)}
                    className="p-1.5 rounded-full cursor-pointer"
                    style={{ background: 'var(--bg-input)', color: 'var(--text-secondary)' }}
                  >
                    <X size={16} />
                  </button>
                </div>

                {/* 最顶部搜索框 */}
                <div
                  className="flex items-center gap-2 px-3 py-2 rounded-2xl"
                  style={{
                    background: 'var(--bg-input)',
                    border: '1px solid var(--border-strong)',
                  }}
                >
                  <Search size={14} style={{ color: 'var(--text-muted)' }} />
                  <input
                    value={rankSearch}
                    onChange={(e) => setRankSearch(e.target.value)}
                    placeholder="搜商户、分类、备注或金额..."
                    className="flex-1 bg-transparent text-xs outline-none"
                    style={{ color: 'var(--text-primary)' }}
                  />
                  {rankSearch && (
                    <button
                      type="button"
                      onClick={() => setRankSearch('')}
                      className="p-0.5 cursor-pointer"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      <X size={13} />
                    </button>
                  )}
                </div>

                {/* 消费排行（在前） | 收入排行（在后） */}
                <div className="flex items-center justify-between gap-2">
                  <div
                    className="relative flex-1 grid grid-cols-2 p-1 rounded-2xl text-xs font-bold"
                    style={{ background: 'var(--bg-input)' }}
                  >
                    <div
                      className="seg-indicator absolute top-1 bottom-1 left-1 rounded-xl pointer-events-none"
                      style={{
                        width: 'calc((100% - 8px) / 2)',
                        transform: `translateX(${rankModalKind === 'expense' ? 0 : 100}%)`,
                        background:
                          rankModalKind === 'expense' ? 'var(--neon-expense)' : 'var(--neon-income)',
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => {
                        hapticLight();
                        setRankModalKind('expense');
                      }}
                      className="relative z-10 py-1.5 rounded-xl cursor-pointer transition-colors whitespace-nowrap"
                      style={{
                        color: rankModalKind === 'expense' ? '#FFFFFF' : 'var(--text-secondary)',
                      }}
                    >
                      消费排行
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        hapticLight();
                        setRankModalKind('income');
                      }}
                      className="relative z-10 py-1.5 rounded-xl cursor-pointer transition-colors whitespace-nowrap"
                      style={{
                        color: rankModalKind === 'income' ? '#FFFFFF' : 'var(--text-secondary)',
                      }}
                    >
                      收入排行
                    </button>
                  </div>

                  {/* 单笔 / 按商户汇总小切换 */}
                  <button
                    type="button"
                    onClick={() => {
                      hapticLight();
                      setRankModalGroup((g) => (g === 'tx' ? 'merchant' : 'tx'));
                    }}
                    className="px-2.5 py-2 rounded-2xl text-[11px] font-semibold cursor-pointer whitespace-nowrap shrink-0"
                    style={{
                      background: 'var(--bg-input)',
                      color: 'var(--neon-primary)',
                      border: '1px solid var(--border-subtle)',
                    }}
                  >
                    {rankModalGroup === 'tx' ? '按单笔' : '按商户'}
                  </button>
                </div>
              </div>

              {/* 滚动详情列表 */}
              <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-2">
                {rankModalGroup === 'tx' ? (
                  modalRankData.txRanked.length === 0 ? (
                    <div className="py-12 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
                      没有找到匹配的{rankModalKind === 'expense' ? '消费' : '收入'}记录
                    </div>
                  ) : (
                    modalRankData.txRanked.map((tx, idx) => {
                      const cat = categories.find((c) => c.id === tx.categoryId);
                      const acc = accounts.find((a) => a.id === tx.accountId);
                      const pct =
                        modalRankData.kindTotal > 0
                          ? Math.round((tx.amount / modalRankData.kindTotal) * 100)
                          : 0;
                      return (
                        <button
                          key={tx.id}
                          type="button"
                          onClick={() => {
                            setRankModalOpen(false);
                            onEditTransaction?.(tx);
                          }}
                          className="w-full text-left p-2.5 rounded-2xl flex items-center justify-between gap-2.5 cursor-pointer active:scale-[0.99]"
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
                                {tx.merchant || cat?.name || '记录'}
                              </div>
                              <div className="text-[10px] truncate" style={{ color: 'var(--text-muted)' }}>
                                {[
                                  formatDateKey(tx.timestamp),
                                  cat?.name || '未分类',
                                  acc?.name,
                                  `占 ${pct}%`,
                                ]
                                  .filter(Boolean)
                                  .join(' · ')}
                              </div>
                            </div>
                          </div>
                          <span
                            className="text-xs font-bold tabular-nums shrink-0"
                            style={{
                              color:
                                rankModalKind === 'expense'
                                  ? 'var(--neon-expense)'
                                  : 'var(--neon-income)',
                            }}
                          >
                            {rankModalKind === 'expense' ? '-' : '+'}
                            {settings.currencySymbol}
                            {tx.amount.toFixed(2)}
                          </span>
                        </button>
                      );
                    })
                  )
                ) : modalRankData.merchantRanked.length === 0 ? (
                  <div className="py-12 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
                    没有找到匹配的商户/来源
                  </div>
                ) : (
                  modalRankData.merchantRanked.map((m, idx) => {
                    const cat = categories.find((c) => c.id === m.categoryId);
                    const ratio =
                      modalRankData.kindTotal > 0
                        ? Math.round((m.totalAmount / modalRankData.kindTotal) * 100)
                        : 0;
                    return (
                      <div
                        key={m.merchant}
                        className="p-3 rounded-2xl space-y-1.5"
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
                                background: idx === 0 ? 'var(--neon-primary)' : 'var(--bg-card-solid)',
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
                                background: 'var(--bg-card-solid)',
                                color: 'var(--text-secondary)',
                              }}
                            >
                              {m.count} 笔 · {ratio}%
                            </span>
                          </div>
                          <span
                            className="text-xs font-bold tabular-nums shrink-0"
                            style={{
                              color:
                                rankModalKind === 'expense'
                                  ? 'var(--neon-expense)'
                                  : 'var(--neon-income)',
                            }}
                          >
                            {rankModalKind === 'expense' ? '-' : '+'}
                            {settings.currencySymbol}
                            {m.totalAmount.toFixed(2)}
                          </span>
                        </div>
                        <div className="h-1.5 rounded-full overflow-hidden" style={{ background: 'var(--bg-card-solid)' }}>
                          <div
                            className="h-full rounded-full"
                            style={{
                              width: `${Math.max(5, ratio)}%`,
                              backgroundColor: cat?.color || 'var(--neon-primary)',
                            }}
                          />
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* 复用节日时光日历的自定义区间弹窗（已 Portal 至 document.body，永远精准居中弹出） */}
      <DatePickerModal
        open={rangePickerOpen}
        title="选择自定义日期区间"
        selectedDate={endKey}
        rangeMode
        rangeStart={startKey}
        rangeEnd={endKey}
        transactions={transactions}
        aiReviews={aiReviews}
        dailyNotes={dailyNotes}
        schedules={schedules}
        currencySymbol={settings.currencySymbol}
        primaryCurrency={settings.primaryCurrency || 'CNY'}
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

export const StatsView = memo(
  StatsViewImpl,
  (prev, next) => !prev.isActive && !next.isActive
);
