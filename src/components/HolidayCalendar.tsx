import React, { useMemo, useState } from 'react';
import { ChevronDown, ChevronLeft, ChevronRight, Sparkles } from 'lucide-react';
import { DailyReviewNote, SavedAiReview, ScheduleItem, Transaction } from '../types/ledger';
import { formatDateKey } from '../services/reviewEngine';
import { getHolidayInfo } from '../data/holidays';

interface HolidayCalendarProps {
  year: number;
  month: number; // 1-12
  selectedDate: string; // YYYY-MM-DD
  transactions: Transaction[];
  aiReviews: Record<string, SavedAiReview>;
  dailyNotes?: Record<string, DailyReviewNote>;
  schedules?: ScheduleItem[];
  currencySymbol: string;
  dailyBudget?: number;
  compact?: boolean;
  onSelectDate: (dateKey: string) => void;
  onChangeMonth: (year: number, month: number) => void;
}

const WEEK_LABELS = ['一', '二', '三', '四', '五', '六', '日'];
const MONTHS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];

function formatCompactMoney(val: number): string {
  if (val >= 10000) return `${(val / 10000).toFixed(1)}w`;
  if (val >= 1000) return `${Math.round(val)}`;
  return Number.isInteger(val) ? String(val) : val.toFixed(1);
}

export const HolidayCalendar: React.FC<HolidayCalendarProps> = ({
  year,
  month,
  selectedDate,
  transactions,
  aiReviews,
  dailyNotes = {},
  schedules = [],
  currencySymbol,
  dailyBudget = 0,
  compact = false,
  onSelectDate,
  onChangeMonth,
}) => {
  const [quickPickOpen, setQuickPickOpen] = useState(false);
  const [pickYear, setPickYear] = useState(year);

  const todayKey = formatDateKey(Date.now());
  const monthKey = `${year}-${String(month).padStart(2, '0')}`;

  const { dayStats, monthExpense, monthIncome, monthNet } = useMemo(() => {
    const map = new Map<string, { expense: number; income: number; count: number }>();
    let exp = 0;
    let inc = 0;

    transactions.forEach((tx) => {
      const k = formatDateKey(tx.timestamp);
      if (!k.startsWith(monthKey)) return;
      const cur = map.get(k) || { expense: 0, income: 0, count: 0 };
      if (tx.type === 'expense') {
        cur.expense += tx.amount;
        exp += tx.amount;
      } else {
        cur.income += tx.amount;
        inc += tx.amount;
      }
      cur.count += 1;
      map.set(k, cur);
    });

    return {
      dayStats: map,
      monthExpense: exp,
      monthIncome: inc,
      monthNet: inc - exp,
    };
  }, [transactions, monthKey]);

  // 强制固定为 42 格（6 行 × 7 列），彻底解决切月份时 5 行/6 行高度变化导致顶部按钮上下跳动的问题！
  const cells = useMemo(() => {
    const firstDay = new Date(year, month - 1, 1);
    const daysInMonth = new Date(year, month, 0).getDate();
    const startWeekday = (firstDay.getDay() + 6) % 7;

    const list: Array<{
      dateKey: string | null;
      dayNum?: number;
    }> = [];

    for (let i = 0; i < startWeekday; i++) {
      list.push({ dateKey: null });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      const key = `${year}-${String(month).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      list.push({ dateKey: key, dayNum: d });
    }
    while (list.length < 42) {
      list.push({ dateKey: null });
    }
    return list;
  }, [year, month]);

  const handlePrevMonth = () => {
    if (month === 1) onChangeMonth(year - 1, 12);
    else onChangeMonth(year, month - 1);
  };

  const handleNextMonth = () => {
    if (month === 12) onChangeMonth(year + 1, 1);
    else onChangeMonth(year, month + 1);
  };

  const handleJumpToday = () => {
    const now = new Date();
    setQuickPickOpen(false);
    onChangeMonth(now.getFullYear(), now.getMonth() + 1);
    onSelectDate(todayKey);
  };

  const scheduleDaysSet = useMemo(() => {
    const map = new Map<string, { count: number; hasAlarm: boolean }>();
    schedules.forEach((s) => {
      if (!s.dateKey.startsWith(monthKey)) return;
      const cur = map.get(s.dateKey) || { count: 0, hasAlarm: false };
      cur.count += 1;
      if (!s.completed && s.remindMode !== 'none') cur.hasAlarm = true;
      map.set(s.dateKey, cur);
    });
    return map;
  }, [schedules, monthKey]);

  const hasMonthlyAi = Boolean(aiReviews[monthKey]);
  const cellHeightClass = compact ? 'h-[52px]' : 'h-[64px]';
  // 固定网格容器高度，保证切换到「快选年月」时整体外框也完全不跳动
  const gridFixedMinHeight = compact ? 356 : 428;

  return (
    <div className="space-y-3">
      {/* 年月切换头 + 月度总支出/收入/最终盈亏 */}
      <div
        className="p-3.5 rounded-2xl space-y-3"
        style={{
          background: 'var(--bg-input)',
          border: '1px solid var(--border-subtle)',
        }}
      >
        <div className="flex items-center justify-between gap-1">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handlePrevMonth}
              className="w-8 h-8 rounded-xl flex items-center justify-center cursor-pointer active:scale-95 transition-transform"
              style={{
                background: 'var(--bg-card-solid)',
                color: 'var(--text-secondary)',
                border: '1px solid var(--border-subtle)',
              }}
              aria-label="上个月"
            >
              <ChevronLeft size={16} />
            </button>

            {/* 点击年月直接展开快速年月跳转面板 */}
            <button
              type="button"
              onClick={() => {
                setPickYear(year);
                setQuickPickOpen((v) => !v);
              }}
              className="px-2.5 py-1.5 rounded-xl text-sm font-bold tabular-nums flex items-center gap-1 cursor-pointer transition-colors"
              style={{
                background: quickPickOpen
                  ? 'color-mix(in srgb, var(--neon-primary) 16%, var(--bg-card-solid))'
                  : 'transparent',
                color: quickPickOpen ? 'var(--neon-primary)' : 'var(--text-primary)',
              }}
              title="点击快速跳转任意年份和月份"
            >
              <span>
                {year} 年 {String(month).padStart(2, '0')} 月
              </span>
              <ChevronDown
                size={14}
                style={{
                  transform: quickPickOpen ? 'rotate(180deg)' : 'rotate(0deg)',
                  transition: 'transform 0.2s ease',
                }}
              />
              {hasMonthlyAi && (
                <span
                  className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-[9px] font-semibold"
                  style={{
                    background: 'color-mix(in srgb, var(--neon-secondary) 16%, transparent)',
                    color: 'var(--neon-secondary)',
                  }}
                >
                  <Sparkles size={9} />
                  月AI
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={handleNextMonth}
              className="w-8 h-8 rounded-xl flex items-center justify-center cursor-pointer active:scale-95 transition-transform"
              style={{
                background: 'var(--bg-card-solid)',
                color: 'var(--text-secondary)',
                border: '1px solid var(--border-subtle)',
              }}
              aria-label="下个月"
            >
              <ChevronRight size={16} />
            </button>
          </div>

          <button
            type="button"
            onClick={handleJumpToday}
            className="px-2.5 py-1 rounded-full text-[11px] font-semibold cursor-pointer whitespace-nowrap shrink-0"
            style={{
              background: 'color-mix(in srgb, var(--neon-primary) 14%, transparent)',
              color: 'var(--neon-primary)',
              border: '1px solid var(--border-strong)',
            }}
          >
            回今天
          </button>
        </div>

        {/* 月度总支出 / 总收入 / 最终盈亏三栏 */}
        <div className="grid grid-cols-3 gap-2 pt-1" style={{ borderTop: '1px solid var(--border-subtle)' }}>
          <div>
            <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
              本月支出
            </div>
            <div className="text-xs font-bold tabular-nums mt-0.5" style={{ color: 'var(--neon-expense)' }}>
              -{currencySymbol}
              {monthExpense.toFixed(1)}
            </div>
          </div>
          <div>
            <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
              本月收入
            </div>
            <div className="text-xs font-bold tabular-nums mt-0.5" style={{ color: 'var(--neon-income)' }}>
              +{currencySymbol}
              {monthIncome.toFixed(1)}
            </div>
          </div>
          <div className="text-right">
            <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
              最终盈亏
            </div>
            <div
              className="text-xs font-bold tabular-nums mt-0.5"
              style={{
                color: monthNet >= 0 ? 'var(--neon-income)' : 'var(--neon-expense)',
              }}
            >
              {monthNet >= 0 ? '+' : ''}
              {currencySymbol}
              {monthNet.toFixed(1)}
            </div>
          </div>
        </div>
      </div>

      {/* 固定高度主体区：在「日历网格」与「快速选年月面板」之间无缝切换，绝不跳动！ */}
      <div style={{ minHeight: gridFixedMinHeight }} className="flex flex-col justify-between">
        {quickPickOpen ? (
          <div
            className="p-3.5 rounded-2xl space-y-4 flex-1 flex flex-col justify-center"
            style={{ background: 'var(--bg-input)', border: '1px solid var(--border-subtle)' }}
          >
            {/* 快速切年份 */}
            <div className="flex items-center justify-between px-2">
              <button
                type="button"
                onClick={() => setPickYear((y) => y - 1)}
                className="px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer"
                style={{ background: 'var(--bg-card-solid)', color: 'var(--text-secondary)' }}
              >
                ‹ {pickYear - 1}
              </button>
              <span className="text-base font-extrabold tabular-nums" style={{ color: 'var(--neon-primary)' }}>
                {pickYear} 年
              </span>
              <button
                type="button"
                onClick={() => setPickYear((y) => y + 1)}
                className="px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer"
                style={{ background: 'var(--bg-card-solid)', color: 'var(--text-secondary)' }}
              >
                {pickYear + 1} ›
              </button>
            </div>

            {/* 12 个月份一键直达网格 */}
            <div className="grid grid-cols-3 gap-2">
              {MONTHS.map((m) => {
                const isCurrent = pickYear === year && m === month;
                const mKey = `${pickYear}-${String(m).padStart(2, '0')}`;
                const hasTx = transactions.some((t) => formatDateKey(t.timestamp).startsWith(mKey));
                return (
                  <button
                    key={m}
                    type="button"
                    onClick={() => {
                      onChangeMonth(pickYear, m);
                      setQuickPickOpen(false);
                    }}
                    className="py-3 rounded-2xl text-xs font-bold flex flex-col items-center justify-center gap-1 cursor-pointer transition-all active:scale-95"
                    style={{
                      background: isCurrent
                        ? 'var(--neon-primary)'
                        : 'var(--bg-card-solid)',
                      color: isCurrent ? 'var(--on-neon-primary)' : 'var(--text-primary)',
                      border: `1px solid ${
                        isCurrent ? 'var(--neon-primary)' : 'var(--border-subtle)'
                      }`,
                    }}
                  >
                    <span>{m} 月</span>
                    <span
                      className="w-1.5 h-1.5 rounded-full"
                      style={{
                        backgroundColor: isCurrent
                          ? 'var(--on-neon-primary)'
                          : 'var(--neon-primary)',
                        opacity: hasTx ? 1 : 0.15,
                      }}
                    />
                  </button>
                );
              })}
            </div>
          </div>
        ) : (
          <div className="space-y-1.5">
            {/* 星期表头 */}
            <div className="grid grid-cols-7 gap-1 text-center">
              {WEEK_LABELS.map((w, idx) => (
                <div
                  key={w}
                  className="text-[10px] font-semibold py-1"
                  style={{
                    color: idx >= 5 ? 'var(--neon-primary)' : 'var(--text-muted)',
                  }}
                >
                  {w}
                </div>
              ))}
            </div>

            {/* 恒定 6 行 × 7 列（42格）日期网格 */}
            <div className="grid grid-cols-7 gap-1">
              {cells.map((cell, idx) => {
                if (!cell.dateKey) {
                  return <div key={`empty_${idx}`} className={cellHeightClass} />;
                }

                const stat = dayStats.get(cell.dateKey);
                const holiday = getHolidayInfo(cell.dateKey);
                const hasAi = Boolean(aiReviews[cell.dateKey]);
                const noteObj = dailyNotes[cell.dateKey];
                const hasDiary = Boolean(
                  noteObj && (noteObj.reflection?.trim() || noteObj.diaryTitle?.trim())
                );
                const schedInfo = scheduleDaysSet.get(cell.dateKey);
                const hasSched = Boolean(schedInfo && schedInfo.count > 0);
                const isSelected = cell.dateKey === selectedDate;
                const isToday = cell.dateKey === todayKey;
                const isOverBudget = dailyBudget > 0 && stat && stat.expense > dailyBudget;

                return (
                  <button
                    key={cell.dateKey}
                    type="button"
                    onClick={() => onSelectDate(cell.dateKey!)}
                    className={`relative rounded-xl flex flex-col items-center justify-between py-1 px-0.5 transition-all cursor-pointer ${cellHeightClass}`}
                    style={{
                      background: isSelected
                        ? 'color-mix(in srgb, var(--neon-primary) 18%, var(--bg-card-solid))'
                        : isToday
                        ? 'color-mix(in srgb, var(--neon-secondary) 10%, var(--bg-input))'
                        : 'var(--bg-input)',
                      border: `1px solid ${
                        isSelected
                          ? 'var(--neon-primary)'
                          : isToday
                          ? 'var(--border-strong)'
                          : 'transparent'
                      }`,
                    }}
                  >
                    {(hasAi || hasDiary || hasSched) && (
                      <span className="absolute top-1 right-1 flex items-center gap-0.5">
                        {hasDiary && (
                          <span
                            className="w-1.5 h-1.5 rounded-full"
                            style={{ backgroundColor: '#10B981' }}
                            title="已写时光日记"
                          />
                        )}
                        {hasSched && (
                          <span
                            className="w-1.5 h-1.5 rounded-full"
                            style={{
                              backgroundColor: schedInfo?.hasAlarm ? '#E11D48' : '#0EA5E9',
                            }}
                            title="有行程/足迹"
                          />
                        )}
                        {hasAi && (
                          <span
                            className="w-1.5 h-1.5 rounded-full"
                            style={{ backgroundColor: 'var(--neon-secondary)' }}
                            title="已保存 AI 复盘"
                          />
                        )}
                      </span>
                    )}

                    <span
                      className="text-xs font-bold tabular-nums leading-none mt-0.5"
                      style={{
                        color: isSelected
                          ? 'var(--neon-primary)'
                          : isToday
                          ? 'var(--neon-secondary)'
                          : 'var(--text-primary)',
                      }}
                    >
                      {cell.dayNum}
                    </span>

                    {holiday ? (
                      <span
                        className="text-[8.5px] leading-none font-semibold px-1 py-0.5 rounded truncate max-w-full"
                        style={{
                          color: holiday.isMajor ? 'var(--neon-warn)' : 'var(--neon-primary)',
                          background: holiday.isMajor
                            ? 'color-mix(in srgb, var(--neon-warn) 16%, transparent)'
                            : 'color-mix(in srgb, var(--neon-primary) 12%, transparent)',
                        }}
                      >
                        {holiday.shortName}
                      </span>
                    ) : (
                      <span className="h-[10px]" />
                    )}

                    <div className="w-full text-center leading-none pb-0.5">
                      {stat && stat.expense > 0 ? (
                        <div
                          className="text-[9px] font-semibold tabular-nums truncate"
                          style={{
                            color: isOverBudget ? 'var(--neon-expense)' : 'var(--text-secondary)',
                          }}
                        >
                          -{formatCompactMoney(stat.expense)}
                        </div>
                      ) : stat && stat.income > 0 ? (
                        <div
                          className="text-[9px] font-semibold tabular-nums truncate"
                          style={{ color: 'var(--neon-income)' }}
                        >
                          +{formatCompactMoney(stat.income)}
                        </div>
                      ) : (
                        <div className="text-[9px] opacity-30" style={{ color: 'var(--text-muted)' }}>
                          ·
                        </div>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* 底部图例 */}
      <div className="flex items-center justify-between text-[10px] px-1 gap-2 flex-wrap" style={{ color: 'var(--text-muted)' }}>
        <div className="flex items-center gap-2.5 flex-wrap">
          <span className="inline-flex items-center gap-1">
            <span className="w-1.5 h-1.5 rounded-full" style={{ background: '#10B981' }} />
            日记
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="w-1.5 h-1.5 rounded-full" style={{ background: '#0EA5E9' }} />
            行程
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="w-1.5 h-1.5 rounded-full" style={{ background: '#E11D48' }} />
            闹钟提醒
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="w-1.5 h-1.5 rounded-full" style={{ background: 'var(--neon-secondary)' }} />
            AI复盘
          </span>
        </div>
        <span>点年月可跳转未来/过去</span>
      </div>
    </div>
  );
};
