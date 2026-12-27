import React, { useEffect, useMemo, useState } from 'react';
import { ChevronDown, ChevronLeft, ChevronRight, Sparkles } from 'lucide-react';
import { CurrencyCode, DailyReviewNote, DiaryEntry, SavedAiReview, ScheduleItem, Transaction } from '../types/ledger';
import { formatDateKey } from '../services/reviewEngine';
import { resolveTxCurrency } from '../services/currencyEngine';
import { getHolidayInfo } from '../data/holidays';
import { useI18n } from '../i18n';

interface HolidayCalendarProps {
  year: number;
  month: number; // 1-12
  selectedDate: string; // YYYY-MM-DD
  rangeStart?: string; // 区间选择模式起点 YYYY-MM-DD
  rangeEnd?: string; // 区间选择模式终点 YYYY-MM-DD
  transactions: Transaction[];
  aiReviews: Record<string, SavedAiReview>;
  dailyNotes?: Record<string, DailyReviewNote>;
  diaryEntries?: Record<string, DiaryEntry>;
  schedules?: ScheduleItem[];
  currencySymbol: string;
  /** 主货币代码：传入后日历收支金额仅汇总本国主货币，避免将外币面额与主货币直接相加 */
  primaryCurrency?: CurrencyCode;
  dailyBudget?: number;
  compact?: boolean;
  resetSignal?: number;
  onSelectDate: (dateKey: string) => void;
  onChangeMonth: (year: number, month: number) => void;
}

const WEEK_LABELS = ['一', '二', '三', '四', '五', '六', '日'];
const MONTHS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];

function formatExactMoney(val: number): string {
  const safe = Number.isFinite(val) ? val : 0;
  return safe.toFixed(2);
}

function getDayCellFontSize(text: string): string {
  if (text.length >= 9) return '6.5px';
  if (text.length >= 7) return '7.2px';
  return '8px';
}

export const HolidayCalendar: React.FC<HolidayCalendarProps> = ({
  year,
  month,
  selectedDate,
  rangeStart,
  rangeEnd,
  transactions,
  aiReviews,
  dailyNotes = {},
  diaryEntries = {},
  schedules = [],
  currencySymbol,
  primaryCurrency,
  dailyBudget = 0,
  compact = false,
  resetSignal = 0,
  onSelectDate,
  onChangeMonth,
}) => {
  const { weekLabels } = useI18n();
  const [quickPickOpen, setQuickPickOpen] = useState(false);
  const [pickYear, setPickYear] = useState(year);
  const [navDir, setNavDir] = useState<'prev' | 'next' | 'none'>('none');

  // 切离当前栏位返回时，自动收起「快速选年月」展开面板
  useEffect(() => {
    if (resetSignal > 0) {
      setQuickPickOpen(false);
    }
  }, [resetSignal]);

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
      cur.count += 1;
      // 与资产卡口径保持严格一致：外币账单仅保留当天记账标记点，不把外币面额与本国主货币直接混加
      if (!primaryCurrency || resolveTxCurrency(tx, primaryCurrency) === primaryCurrency) {
        if (tx.type === 'expense') {
          cur.expense += tx.amount;
          exp += tx.amount;
        } else {
          cur.income += tx.amount;
          inc += tx.amount;
        }
      }
      map.set(k, cur);
    });

    return {
      dayStats: map,
      monthExpense: exp,
      monthIncome: inc,
      monthNet: inc - exp,
    };
  }, [transactions, monthKey, primaryCurrency]);

  // 弹窗模式(compact)固定 42 格防底部弹出高度跳动；主页面按当月实际周数（5行/6行）紧致排布，彻底消除底部大块空白！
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
    const targetLen = compact ? 42 : Math.ceil(list.length / 7) * 7;
    while (list.length < targetLen) {
      list.push({ dateKey: null });
    }
    return list;
  }, [year, month, compact]);

  const handlePrevMonth = () => {
    setNavDir('prev');
    if (month === 1) onChangeMonth(year - 1, 12);
    else onChangeMonth(year, month - 1);
  };

  const handleNextMonth = () => {
    setNavDir('next');
    if (month === 12) onChangeMonth(year + 1, 1);
    else onChangeMonth(year, month + 1);
  };

  const handleJumpToday = () => {
    const now = new Date();
    setNavDir('none');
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
  // 黄金比例紧致单元格：常规 48px / 弹窗 44px，四层严格分离（数字→节日→金额→底部微点）
  const cellHeightClass = compact ? 'h-[44px]' : 'h-[48px]';
  // 弹窗模式锁定 6 行高度不跳动；主页面紧贴实际周数，高度更秀气、绝无尴尬空底边
  const gridFixedMinHeight = compact ? 298 : quickPickOpen ? 268 : undefined;

  return (
    <div className="space-y-2">
      {/* 紧致一体化头部：年月快速切换 + 单行月度支出/收入/盈亏 */}
      <div
        className="px-2.5 py-2 rounded-2xl space-y-1.5"
        style={{
          background: 'var(--bg-input)',
          border: '1px solid var(--border-subtle)',
        }}
      >
        <div className="flex items-center justify-between gap-1">
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={handlePrevMonth}
              className="w-7 h-7 rounded-xl flex items-center justify-center cursor-pointer active:scale-95 transition-transform"
              style={{
                background: 'var(--bg-card-solid)',
                color: 'var(--text-secondary)',
                border: '1px solid var(--border-subtle)',
              }}
              aria-label="上个月"
            >
              <ChevronLeft size={15} />
            </button>

            {/* 点击年月直接展开快速年月跳转面板 */}
            <button
              type="button"
              onClick={() => {
                setPickYear(year);
                setQuickPickOpen((v) => !v);
              }}
              className="px-2 py-1 rounded-xl text-[13px] font-bold tabular-nums flex items-center gap-1 cursor-pointer transition-colors"
              style={{
                background: quickPickOpen
                  ? 'color-mix(in srgb, var(--neon-primary) 16%, var(--bg-card-solid))'
                  : 'transparent',
                color: quickPickOpen ? 'var(--neon-primary)' : 'var(--text-primary)',
              }}
              title="点击快速跳转任意年份和月份"
            >
              <span>
                {year}年{String(month).padStart(2, '0')}月
              </span>
              <ChevronDown
                size={13}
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
                  <Sparkles size={8.5} />
                  月AI
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={handleNextMonth}
              className="w-7 h-7 rounded-xl flex items-center justify-center cursor-pointer active:scale-95 transition-transform"
              style={{
                background: 'var(--bg-card-solid)',
                color: 'var(--text-secondary)',
                border: '1px solid var(--border-subtle)',
              }}
              aria-label="下个月"
            >
              <ChevronRight size={15} />
            </button>
          </div>

          <button
            type="button"
            onClick={handleJumpToday}
            className="px-2.5 py-1 rounded-full text-[10.5px] font-semibold cursor-pointer whitespace-nowrap shrink-0"
            style={{
              background: 'color-mix(in srgb, var(--neon-primary) 14%, transparent)',
              color: 'var(--neon-primary)',
              border: '1px solid var(--border-strong)',
            }}
          >
            回今天
          </button>
        </div>

        {/* 单行紧凑月度统计条（大幅压缩纵向占用） */}
        <div
          key={monthKey}
          className="motion-pop grid grid-cols-3 gap-1 pt-1.5 text-[10.5px]"
          style={{ borderTop: '1px solid var(--border-subtle)' }}
        >
          <div className="flex items-baseline gap-1 min-w-0">
            <span className="shrink-0" style={{ color: 'var(--text-muted)' }}>
              支
            </span>
            <span className="font-bold tabular-nums truncate" style={{ color: 'var(--neon-expense)' }}>
              -{currencySymbol}
              {formatExactMoney(monthExpense)}
            </span>
          </div>
          <div className="flex items-baseline justify-center gap-1 min-w-0">
            <span className="shrink-0" style={{ color: 'var(--text-muted)' }}>
              收
            </span>
            <span className="font-bold tabular-nums truncate" style={{ color: 'var(--neon-income)' }}>
              +{currencySymbol}
              {formatExactMoney(monthIncome)}
            </span>
          </div>
          <div className="flex items-baseline justify-end gap-1 min-w-0">
            <span className="shrink-0" style={{ color: 'var(--text-muted)' }}>
              净
            </span>
            <span
              className="font-bold tabular-nums truncate"
              style={{
                color: monthNet >= 0 ? 'var(--neon-income)' : 'var(--neon-expense)',
              }}
            >
              {monthNet >= 0 ? '+' : '-'}
              {currencySymbol}
              {formatExactMoney(Math.abs(monthNet))}
            </span>
          </div>
        </div>
      </div>

      {/* 固定高度主体区：在「日历网格」与「快速选年月面板」之间无缝切换，绝不跳动！ */}
      <div style={{ minHeight: gridFixedMinHeight }} className="flex flex-col justify-between">
        {quickPickOpen ? (
          <div
            className="motion-expand p-3 rounded-2xl space-y-3 flex-1 flex flex-col justify-center"
            style={{ background: 'var(--bg-input)', border: '1px solid var(--border-subtle)' }}
          >
            {/* 快速切年份 */}
            <div className="flex items-center justify-between px-2">
              <button
                type="button"
                onClick={() => setPickYear((y) => y - 1)}
                className="px-3 py-1 rounded-xl text-xs font-semibold cursor-pointer"
                style={{ background: 'var(--bg-card-solid)', color: 'var(--text-secondary)' }}
              >
                ‹ {pickYear - 1}
              </button>
              <span className="text-sm font-extrabold tabular-nums" style={{ color: 'var(--neon-primary)' }}>
                {pickYear} 年
              </span>
              <button
                type="button"
                onClick={() => setPickYear((y) => y + 1)}
                className="px-3 py-1 rounded-xl text-xs font-semibold cursor-pointer"
                style={{ background: 'var(--bg-card-solid)', color: 'var(--text-secondary)' }}
              >
                {pickYear + 1} ›
              </button>
            </div>

            {/* 12 个月份一键直达网格（同步展示红增/绿减本月盈余数字） */}
            <div className="grid grid-cols-3 gap-2">
              {MONTHS.map((m) => {
                const isCurrent = pickYear === year && m === month;
                const mKey = `${pickYear}-${String(m).padStart(2, '0')}`;
                let mIncome = 0;
                let mExpense = 0;
                let hasPrimary = false;
                let totalCnt = 0;
                transactions.forEach((t) => {
                  if (!formatDateKey(t.timestamp).startsWith(mKey)) return;
                  totalCnt += 1;
                  if (!primaryCurrency || resolveTxCurrency(t, primaryCurrency) === primaryCurrency) {
                    hasPrimary = true;
                    if (t.type === 'expense') mExpense += t.amount;
                    else mIncome += t.amount;
                  }
                });
                const mNet = mIncome - mExpense;
                const netLabel = hasPrimary
                  ? `${mNet > 0 ? '+' : mNet < 0 ? '-' : ''}${currencySymbol}${formatExactMoney(
                      Math.abs(mNet)
                    )}`
                  : '';
                return (
                  <button
                    key={m}
                    type="button"
                    onClick={() => {
                      setNavDir('none');
                      onChangeMonth(pickYear, m);
                      setQuickPickOpen(false);
                    }}
                    className="py-2 px-1.5 rounded-2xl text-xs font-bold flex flex-col items-center justify-center gap-0.5 cursor-pointer transition-all active:scale-95"
                    style={{
                      background: isCurrent
                        ? 'color-mix(in srgb, var(--neon-primary) 16%, var(--bg-card-solid))'
                        : 'var(--bg-card-solid)',
                      color: isCurrent ? 'var(--neon-primary)' : 'var(--text-primary)',
                      border: isCurrent
                        ? '2px solid var(--neon-primary)'
                        : '1px solid var(--border-subtle)',
                    }}
                  >
                    <span className="tabular-nums">{m} 月</span>
                    <span
                      className="text-[9.5px] font-extrabold tabular-nums leading-none whitespace-nowrap"
                      style={{
                        color: hasPrimary
                          ? mNet > 0
                            ? '#E11D48'
                            : mNet < 0
                            ? '#059669'
                            : 'var(--text-secondary)'
                          : 'var(--text-muted)',
                        opacity: totalCnt > 0 ? 1 : 0.45,
                      }}
                    >
                      {hasPrimary ? netLabel : totalCnt > 0 ? `${totalCnt}笔` : '—'}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        ) : (
          <div className="space-y-1">
            {/* 星期表头（自动随 5 语种切换） */}
            <div className="grid grid-cols-7 gap-[3px] text-center">
              {(weekLabels || WEEK_LABELS).map((w, idx) => (
                <div
                  key={w}
                  className="text-[10px] font-semibold py-0.5 leading-none"
                  style={{
                    color: idx >= 5 ? 'var(--neon-primary)' : 'var(--text-muted)',
                  }}
                >
                  {w}
                </div>
              ))}
            </div>

            {/* 恒定 6 行 × 7 列（42格）日期网格：宽敞紧凑 + 四层绝对零遮挡 */}
            <div
              key={monthKey}
              className={`grid grid-cols-7 gap-[3px] ${
                navDir === 'next'
                  ? 'motion-slide-right'
                  : navDir === 'prev'
                  ? 'motion-slide-left'
                  : 'motion-panel'
              }`}
            >
              {cells.map((cell, idx) => {
                if (!cell.dateKey) {
                  return <div key={`empty_${idx}`} className={cellHeightClass} />;
                }

                const stat = dayStats.get(cell.dateKey);
                const holiday = getHolidayInfo(cell.dateKey);
                const hasAi = Boolean(aiReviews[cell.dateKey]);
                const noteObj = dailyNotes[cell.dateKey];
                const hasQuickNote = Boolean(
                  noteObj &&
                    (noteObj.reflection?.trim() ||
                      noteObj.diaryTitle?.trim() ||
                      (noteObj.diaryTags && noteObj.diaryTags.length > 0))
                );
                const diaryObj = diaryEntries[cell.dateKey];
                const hasBookDiary = Boolean(
                  diaryObj &&
                    (diaryObj.content?.trim() ||
                      diaryObj.title?.trim() ||
                      (diaryObj.images && diaryObj.images.length > 0))
                );
                const schedInfo = scheduleDaysSet.get(cell.dateKey);
                const hasSched = Boolean(schedInfo && schedInfo.count > 0);
                const isRangeMode = Boolean(rangeStart && rangeEnd);
                const rStart = isRangeMode ? (rangeStart! <= rangeEnd! ? rangeStart! : rangeEnd!) : '';
                const rEnd = isRangeMode ? (rangeStart! <= rangeEnd! ? rangeEnd! : rangeStart!) : '';
                const isRangeEdge = isRangeMode && (cell.dateKey === rStart || cell.dateKey === rEnd);
                const isInRange = isRangeMode && cell.dateKey > rStart && cell.dateKey < rEnd;
                const isSelected = isRangeMode ? isRangeEdge : cell.dateKey === selectedDate;
                const isToday = cell.dateKey === todayKey;
                const is3CharHoliday = Boolean(holiday && holiday.shortName.length >= 3);
                const dayNet = stat ? Math.round((stat.income - stat.expense) * 100) / 100 : 0;
                const hasTx = Boolean(stat && stat.count > 0);
                // dailyBudget 保留参数兼容（日历每日数字改为：减钱绿、钱变多红）
                void dailyBudget;

                return (
                  <button
                    key={cell.dateKey}
                    type="button"
                    onClick={() => onSelectDate(cell.dateKey!)}
                    className={`rounded-xl flex flex-col items-center justify-between py-[2.5px] px-0 transition-all cursor-pointer select-none ${cellHeightClass}`}
                    style={{
                      background: isRangeEdge
                        ? 'var(--neon-primary)'
                        : isInRange
                        ? 'color-mix(in srgb, var(--neon-primary) 16%, var(--bg-card-solid))'
                        : isSelected
                        ? 'color-mix(in srgb, var(--neon-primary) 18%, var(--bg-card-solid))'
                        : isToday
                        ? 'color-mix(in srgb, var(--neon-secondary) 10%, var(--bg-input))'
                        : 'var(--bg-input)',
                      border: `1px solid ${
                        isSelected
                          ? 'var(--neon-primary)'
                          : isInRange
                          ? 'var(--border-strong)'
                          : isToday
                          ? 'var(--border-strong)'
                          : 'transparent'
                      }`,
                    }}
                  >
                    {/* 第 1 层：日期数字完全居中独占，彻底杜绝被圆点遮挡 */}
                    <span
                      className="text-[12px] font-bold tabular-nums leading-none pt-[1px]"
                      style={{
                        color: isRangeEdge
                          ? 'var(--on-neon-primary)'
                          : isSelected
                          ? 'var(--neon-primary)'
                          : isToday
                          ? 'var(--neon-secondary)'
                          : 'var(--text-primary)',
                      }}
                    >
                      {cell.dayNum}
                    </span>

                    {/* 第 2 层：节日名（零省略完整展示 2~3 字节日，如平安夜/情人节/母亲节） */}
                    <div className="h-[10px] w-full flex items-center justify-center overflow-visible">
                      {holiday ? (
                        <span
                          className="leading-none font-semibold whitespace-nowrap rounded-[3px] px-[2px] py-[0.5px]"
                          style={{
                            fontSize: is3CharHoliday ? '8.5px' : '9px',
                            letterSpacing: is3CharHoliday ? '-0.04em' : '0',
                            color: isRangeEdge
                              ? 'var(--on-neon-primary)'
                              : holiday.isMajor
                              ? 'var(--neon-warn)'
                              : 'var(--neon-primary)',
                            background: isRangeEdge
                              ? 'rgba(255,255,255,0.2)'
                              : holiday.isMajor
                              ? 'color-mix(in srgb, var(--neon-warn) 14%, transparent)'
                              : 'color-mix(in srgb, var(--neon-primary) 10%, transparent)',
                          }}
                        >
                          {holiday.shortName}
                        </span>
                      ) : null}
                    </div>

                    {/* 第 3 层：当日净额（精确到后两位，减钱=绿色，钱变多了=红色） */}
                    <div className="h-[10px] w-full flex items-center justify-center px-[1px]">
                      {hasTx && dayNet < 0 ? (
                        (() => {
                          const label = `-${formatExactMoney(Math.abs(dayNet))}`;
                          return (
                            <span
                              className="font-bold tabular-nums leading-none whitespace-nowrap"
                              style={{
                                fontSize: getDayCellFontSize(label),
                                letterSpacing: '-0.04em',
                                color: isRangeEdge ? 'var(--on-neon-primary)' : '#059669',
                              }}
                            >
                              {label}
                            </span>
                          );
                        })()
                      ) : hasTx && dayNet > 0 ? (
                        (() => {
                          const label = `+${formatExactMoney(dayNet)}`;
                          return (
                            <span
                              className="font-bold tabular-nums leading-none whitespace-nowrap"
                              style={{
                                fontSize: getDayCellFontSize(label),
                                letterSpacing: '-0.04em',
                                color: isRangeEdge ? 'var(--on-neon-primary)' : '#E11D48',
                              }}
                            >
                              {label}
                            </span>
                          );
                        })()
                      ) : hasTx ? (
                        <span
                          className="text-[7.5px] font-semibold tabular-nums leading-none"
                          style={{
                            color: isRangeEdge ? 'var(--on-neon-primary)' : 'var(--text-muted)',
                          }}
                        >
                          0.00
                        </span>
                      ) : (
                        <span
                          className="text-[8px] leading-none opacity-25"
                          style={{ color: isRangeEdge ? 'var(--on-neon-primary)' : 'var(--text-muted)' }}
                        >
                          ·
                        </span>
                      )}
                    </div>

                    {/* 第 4 层：底部独立微点条（绘本日记/随记/行程/闹钟/AI 整齐排列于底边，绝不侵入数字行） */}
                    <div className="h-[4px] flex items-center justify-center gap-[2.5px]">
                      {hasBookDiary && (
                        <span
                          className="w-[4px] h-[4px] rounded-full"
                          style={{
                            backgroundColor: isRangeEdge ? 'rgba(255,255,255,0.92)' : '#F59E0B',
                          }}
                          title="已写绘本日记"
                        />
                      )}
                      {hasQuickNote && (
                        <span
                          className="w-[4px] h-[4px] rounded-full"
                          style={{
                            backgroundColor: isRangeEdge ? 'rgba(255,255,255,0.92)' : '#10B981',
                          }}
                          title="已写随记"
                        />
                      )}
                      {hasSched && (
                        <span
                          className="w-[4px] h-[4px] rounded-full"
                          style={{
                            backgroundColor: isRangeEdge
                              ? 'rgba(255,255,255,0.92)'
                              : schedInfo?.hasAlarm
                              ? '#EF4444'
                              : '#0EA5E9',
                          }}
                          title="有行程/足迹"
                        />
                      )}
                      {hasAi && (
                        <span
                          className="w-[4px] h-[4px] rounded-full"
                          style={{
                            backgroundColor: isRangeEdge ? 'rgba(255,255,255,0.92)' : '#8B5CF6',
                          }}
                          title="已保存 AI 复盘"
                        />
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* 底部紧致图例（简洁左齐，彻底避让右下角悬浮快记按钮） */}
      <div
        className="flex items-center gap-2.5 text-[9.5px] px-1 flex-wrap leading-none pt-0.5"
        style={{ color: 'var(--text-muted)' }}
      >
        <span className="inline-flex items-center gap-1">
          <span className="w-[5px] h-[5px] rounded-full" style={{ background: '#F59E0B' }} />
          日记
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="w-[5px] h-[5px] rounded-full" style={{ background: '#10B981' }} />
          随记
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="w-[5px] h-[5px] rounded-full" style={{ background: '#0EA5E9' }} />
          行程
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="w-[5px] h-[5px] rounded-full" style={{ background: '#EF4444' }} />
          闹钟
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="w-[5px] h-[5px] rounded-full" style={{ background: '#8B5CF6' }} />
          AI
        </span>
      </div>
    </div>
  );
};
