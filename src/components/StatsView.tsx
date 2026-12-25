import React, { useMemo, useState } from 'react';
import { Account, AppSettings, Category, Transaction, TransactionType } from '../types/ledger';
import { buildTrendCurveData, CurveRange } from '../services/reviewEngine';
import { NeonCurveChart } from './NeonCurveChart';
import { CategoryDonut, DonutSlice } from './CategoryDonut';
import { IconBadge } from './IconBadge';

interface StatsViewProps {
  transactions: Transaction[];
  categories: Category[];
  accounts: Account[];
  settings: AppSettings;
}

export const StatsView: React.FC<StatsViewProps> = ({
  transactions,
  categories,
  accounts,
  settings,
}) => {
  const [range, setRange] = useState<CurveRange>('7d');
  const [showExpense, setShowExpense] = useState(true);
  const [showIncome, setShowIncome] = useState(true);
  const [showNet, setShowNet] = useState(true);
  const [pieType, setPieType] = useState<TransactionType>('expense');

  const curveData = useMemo(
    () => buildTrendCurveData(transactions, range),
    [transactions, range]
  );

  const rangeBounds = useMemo(() => {
    const now = Date.now();
    const daysMap: Record<CurveRange, number> = {
      '7d': 7,
      '30d': 30,
      '6m': 180,
      '1y': 365,
    };
    return now - daysMap[range] * 86400_000;
  }, [range]);

  const scopedTxs = useMemo(
    () => transactions.filter((t) => t.timestamp >= rangeBounds),
    [transactions, rangeBounds]
  );

  const totals = useMemo(() => {
    let expense = 0;
    let income = 0;
    scopedTxs.forEach((t) => {
      if (t.type === 'expense') expense += t.amount;
      else income += t.amount;
    });
    return { expense, income, net: income - expense };
  }, [scopedTxs]);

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

  const accountSummary = useMemo(() => {
    return accounts
      .map((acc) => {
        let exp = 0;
        let inc = 0;
        scopedTxs
          .filter((t) => t.accountId === acc.id)
          .forEach((t) => {
            if (t.type === 'expense') exp += t.amount;
            else inc += t.amount;
          });
        return { acc, exp, inc };
      })
      .filter((row) => row.exp > 0 || row.inc > 0);
  }, [scopedTxs, accounts]);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between pt-1">
        <div>
          <h1 className="text-xl font-bold tracking-tight" style={{ color: 'var(--text-primary)' }}>
            消费曲线
          </h1>
          <p className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
            收入与支出全周期趋势洞察
          </p>
        </div>

        {/* 周期切换 */}
        <div
          className="flex items-center p-1 rounded-full text-[11px]"
          style={{
            background: 'var(--bg-card)',
            border: '1px solid var(--border-subtle)',
          }}
        >
          {(
            [
              { id: '7d', label: '7天' },
              { id: '30d', label: '30天' },
              { id: '6m', label: '半年' },
              { id: '1y', label: '1年' },
            ] as const
          ).map((r) => (
            <button
              key={r.id}
              type="button"
              onClick={() => setRange(r.id)}
              className="px-2.5 py-1 rounded-full transition-all cursor-pointer font-medium"
              style={{
                background: range === r.id ? 'var(--neon-primary)' : 'transparent',
                color: range === r.id ? 'var(--on-neon-primary)' : 'var(--text-secondary)',
              }}
            >
              {r.label}
            </button>
          ))}
        </div>
      </div>

      {/* 周期收支三栏卡片 */}
      <div className="grid grid-cols-3 gap-2.5">
        <div className="neon-card p-3.5">
          <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
            周期支出
          </div>
          <div
            className="text-base font-bold tabular-nums mt-1 truncate"
            style={{ color: 'var(--neon-expense)' }}
          >
            {settings.currencySymbol}
            {totals.expense.toFixed(1)}
          </div>
        </div>
        <div className="neon-card p-3.5">
          <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
            周期收入
          </div>
          <div
            className="text-base font-bold tabular-nums mt-1 truncate"
            style={{ color: 'var(--neon-income)' }}
          >
            {settings.currencySymbol}
            {totals.income.toFixed(1)}
          </div>
        </div>
        <div className="neon-card p-3.5">
          <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
            净结余
          </div>
          <div
            className="text-base font-bold tabular-nums mt-1 truncate"
            style={{ color: 'var(--neon-primary)' }}
          >
            {totals.net >= 0 ? '+' : ''}
            {settings.currencySymbol}
            {totals.net.toFixed(1)}
          </div>
        </div>
      </div>

      {/* 霓虹三曲线主图（支出 + 收入 + 净盈亏） */}
      <div className="neon-card-accent p-4">
        <div className="flex items-center justify-between gap-2 mb-3 flex-wrap">
          <span className="text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
            收支与净盈亏曲线
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                if (!showExpense || showIncome || showNet) setShowExpense((v) => !v);
              }}
              className="px-2.5 py-1 rounded-full text-[10.5px] font-semibold cursor-pointer whitespace-nowrap"
              style={{
                background: showExpense
                  ? 'color-mix(in srgb, var(--neon-expense) 18%, transparent)'
                  : 'var(--bg-input)',
                color: showExpense ? 'var(--neon-expense)' : 'var(--text-muted)',
                border: `1px solid ${
                  showExpense ? 'var(--neon-expense)' : 'var(--border-subtle)'
                }`,
              }}
            >
              支出
            </button>
            <button
              type="button"
              onClick={() => {
                if (!showIncome || showExpense || showNet) setShowIncome((v) => !v);
              }}
              className="px-2.5 py-1 rounded-full text-[10.5px] font-semibold cursor-pointer whitespace-nowrap"
              style={{
                background: showIncome
                  ? 'color-mix(in srgb, var(--neon-income) 18%, transparent)'
                  : 'var(--bg-input)',
                color: showIncome ? 'var(--neon-income)' : 'var(--text-muted)',
                border: `1px solid ${
                  showIncome ? 'var(--neon-income)' : 'var(--border-subtle)'
                }`,
              }}
            >
              收入
            </button>
            <button
              type="button"
              onClick={() => {
                if (!showNet || showExpense || showIncome) setShowNet((v) => !v);
              }}
              className="px-2.5 py-1 rounded-full text-[10.5px] font-semibold cursor-pointer whitespace-nowrap"
              style={{
                background: showNet
                  ? 'color-mix(in srgb, var(--neon-primary) 18%, transparent)'
                  : 'var(--bg-input)',
                color: showNet ? 'var(--neon-primary)' : 'var(--text-muted)',
                border: `1px solid ${
                  showNet ? 'var(--neon-primary)' : 'var(--border-subtle)'
                }`,
              }}
            >
              净盈亏
            </button>
          </div>
        </div>

        <NeonCurveChart
          data={curveData}
          currencySymbol={settings.currencySymbol}
          showExpense={showExpense}
          showIncome={showIncome}
          showNet={showNet}
        />
      </div>

      {/* 分类占比环形图 + 排行 */}
      <div className="neon-card p-4 space-y-4">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
            分类结构占比
          </span>
          <div className="flex items-center gap-1.5">
            {(['expense', 'income'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setPieType(t)}
                className={`px-3 py-1 text-[11px] cursor-pointer ${
                  pieType === t ? 'neon-pill neon-pill-active font-semibold' : 'neon-pill'
                }`}
              >
                {t === 'expense' ? '支出占比' : '收入来源'}
              </button>
            ))}
          </div>
        </div>

        {categoryBreakdown.slices.length === 0 ? (
          <div className="py-6 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
            该周期暂无{pieType === 'expense' ? '支出' : '收入'}数据
          </div>
        ) : (
          <>
            <div className="flex items-center gap-4">
              <CategoryDonut
                slices={categoryBreakdown.slices}
                total={categoryBreakdown.total}
                centerLabel={pieType === 'expense' ? '总支出' : '总收入'}
                currencySymbol={settings.currencySymbol}
              />
              <div className="flex-1 space-y-2 min-w-0">
                {categoryBreakdown.slices.slice(0, 4).map((s) => (
                  <div key={s.id} className="flex items-center justify-between text-xs gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: s.color }}
                      />
                      <span className="truncate" style={{ color: 'var(--text-primary)' }}>
                        {s.name}
                      </span>
                    </div>
                    <span className="tabular-nums shrink-0" style={{ color: 'var(--text-secondary)' }}>
                      {s.percent}%
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="space-y-3 pt-2" style={{ borderTop: '1px solid var(--border-subtle)' }}>
              {categoryBreakdown.slices.map((s) => {
                const cat = categories.find((c) => c.id === s.id);
                return (
                  <div key={s.id} className="space-y-1.5">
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
                        className="h-full rounded-full"
                        style={{
                          width: `${Math.max(4, s.percent)}%`,
                          backgroundColor: s.color,
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>

      {/* 账户分布 */}
      {accountSummary.length > 0 && (
        <div className="neon-card p-4 space-y-3">
          <div className="text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
            各账户收支概况
          </div>
          <div className="space-y-2.5">
            {accountSummary.map(({ acc, exp, inc }) => (
              <div
                key={acc.id}
                className="flex items-center justify-between py-2 px-3 rounded-xl"
                style={{
                  background: 'var(--bg-input)',
                  border: '1px solid var(--border-subtle)',
                }}
              >
                <div className="flex items-center gap-2.5">
                  <IconBadge icon={acc.icon} color={acc.color} size={15} boxSize={30} />
                  <span className="text-xs font-medium" style={{ color: 'var(--text-primary)' }}>
                    {acc.name}
                  </span>
                </div>
                <div className="flex items-center gap-3 text-xs tabular-nums">
                  <span style={{ color: 'var(--neon-expense)' }}>
                    -{settings.currencySymbol}
                    {exp.toFixed(0)}
                  </span>
                  <span style={{ color: 'var(--neon-income)' }}>
                    +{settings.currencySymbol}
                    {inc.toFixed(0)}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
