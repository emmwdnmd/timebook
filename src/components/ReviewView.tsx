import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  BookMarked,
  Bot,
  Calendar,
  CalendarDays,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Flame,
  PartyPopper,
  Sparkles,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import {
  Account,
  AiConfig,
  AppSettings,
  Category,
  DailyReviewNote,
  SavedAiReview,
  ScheduleItem,
  Transaction,
} from '../types/ledger';
import { buildDailyReviewReport, formatDateKey } from '../services/reviewEngine';
import { getHolidayInfo } from '../data/holidays';
import { IconBadge } from './IconBadge';
import { HolidayCalendar } from './HolidayCalendar';
import {
  CalendarDayDiaryPanel,
  CalendarDaySchedulePanel,
} from './CalendarDayJournal';
import { openSourceSmsNative } from '../services/nativeBridge';
import { DatePickerModal } from './DatePickerModal';
import { AiReviewView } from './AiReviewView';

export type ReviewSubMode = 'daily' | 'overview' | 'ai';

interface ReviewViewProps {
  transactions: Transaction[];
  categories: Category[];
  accounts: Account[];
  dailyNotes: Record<string, DailyReviewNote>;
  schedules: ScheduleItem[];
  aiReviews: Record<string, SavedAiReview>;
  aiConfig: AiConfig;
  settings: AppSettings;
  initialSubMode?: ReviewSubMode;
  initialSubNonce?: number;
  onSaveDailyNote: (note: DailyReviewNote) => void;
  onAddSchedule: (item: Omit<ScheduleItem, 'id' | 'createdAt' | 'updatedAt'>) => void;
  onToggleSchedule: (id: string) => void;
  onDeleteSchedule: (id: string) => void;
  onEditTransaction: (tx: Transaction) => void;
  onUpdateAiConfig: (patch: Partial<AiConfig>) => void;
  onSaveAiReview: (review: SavedAiReview) => void;
  onDeleteAiReview: (key: string) => void;
  onNotify: (msg: string) => void;
}

const MOOD_OPTIONS: Array<{
  id: DailyReviewNote['mood'];
  label: string;
  color: string;
}> = [
  { id: 'great', label: '克制满意', color: '#059669' },
  { id: 'steady', label: '正常平稳', color: '#4F46E5' },
  { id: 'caution', label: '略微冲动', color: '#D97706' },
  { id: 'overspend', label: '超支反思', color: '#E11D48' },
];

export const ReviewView: React.FC<ReviewViewProps> = ({
  transactions,
  categories,
  accounts,
  dailyNotes,
  schedules,
  aiReviews,
  aiConfig,
  settings,
  initialSubMode,
  initialSubNonce,
  onSaveDailyNote,
  onAddSchedule,
  onToggleSchedule,
  onDeleteSchedule,
  onEditTransaction,
  onUpdateAiConfig,
  onSaveAiReview,
  onDeleteAiReview,
  onNotify,
}) => {
  const todayKey = formatDateKey(Date.now());
  const [subMode, setSubMode] = useState<ReviewSubMode>(initialSubMode || 'daily');
  const [selectedDate, setSelectedDate] = useState<string>(todayKey);
  const [aiScopeTarget, setAiScopeTarget] = useState<'daily' | 'monthly'>('daily');
  const [calendarYear, setCalendarYear] = useState(() => new Date().getFullYear());
  const [calendarMonth, setCalendarMonth] = useState(() => new Date().getMonth() + 1);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [diaryOpen, setDiaryOpen] = useState(false);
  const [aiNoteOpen, setAiNoteOpen] = useState(true);
  const [calendarDayTab, setCalendarDayTab] = useState<'schedule' | 'diary' | 'finance'>('schedule');

  useEffect(() => {
    if (initialSubMode) {
      setSubMode(initialSubMode);
    }
  }, [initialSubMode, initialSubNonce]);

  const selectedMonthKey = `${calendarYear}-${String(calendarMonth).padStart(2, '0')}`;
  const holiday = useMemo(() => getHolidayInfo(selectedDate), [selectedDate]);

  const recent7Days = useMemo(() => {
    const list: Array<{
      key: string;
      dayNum: string;
      week: string;
      hasExpense: boolean;
      over: boolean;
      hasHoliday: boolean;
      hasAi: boolean;
    }> = [];
    const weeks = ['日', '一', '二', '三', '四', '五', '六'];
    const now = new Date();
    for (let i = 6; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
      const key = formatDateKey(d.getTime());
      const exp = transactions
        .filter((t) => t.type === 'expense' && formatDateKey(t.timestamp) === key)
        .reduce((s, t) => s + t.amount, 0);
      list.push({
        key,
        dayNum: String(d.getDate()),
        week: i === 0 ? '今' : weeks[d.getDay()],
        hasExpense: exp > 0,
        over: settings.dailyBudget > 0 && exp > settings.dailyBudget,
        hasHoliday: Boolean(getHolidayInfo(key)),
        hasAi: Boolean(aiReviews[key]),
      });
    }
    return list;
  }, [transactions, settings.dailyBudget, aiReviews]);

  const report = useMemo(
    () => buildDailyReviewReport(selectedDate, transactions, categories, settings),
    [selectedDate, transactions, categories, settings]
  );

  const savedDayAi = aiReviews[selectedDate];
  const savedMonthAi = aiReviews[selectedMonthKey];

  const existingNote = dailyNotes[selectedDate] || {
    dateKey: selectedDate,
    mood: report.statusBadge.tone === 'expense' ? 'overspend' : 'steady',
    reflection: '',
    updatedAt: 0,
  };

  const badgeColorMap = {
    income: 'var(--neon-income)',
    primary: 'var(--neon-primary)',
    warn: 'var(--neon-warn)',
    expense: 'var(--neon-expense)',
  };
  const badgeColor = badgeColorMap[report.statusBadge.tone];

  const handleSelectDateSync = (dateKey: string) => {
    setSelectedDate(dateKey);
    const y = Number(dateKey.slice(0, 4));
    const m = Number(dateKey.slice(5, 7));
    if (y > 2000 && m >= 1 && m <= 12) {
      setCalendarYear(y);
      setCalendarMonth(m);
    }
  };

  const jumpToInnerAi = (dateKey: string, scope: 'daily' | 'monthly') => {
    handleSelectDateSync(dateKey);
    setAiScopeTarget(scope);
    setSubMode('ai');
  };

  const modeIndex = subMode === 'daily' ? 0 : subMode === 'overview' ? 1 : 2;

  return (
    <div className="space-y-4">
      {/* 顶部标题 */}
      <div className="pt-1 space-y-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight" style={{ color: 'var(--text-primary)' }}>
            时光与复盘
          </h1>
          <p className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
            每日详盘 · 日历日记与行程闹钟 · AI 深度复盘
          </p>
        </div>

        {/* 三段式液态滑块模式切换条（每日 / 总览日历 / AI 复盘） */}
        <div
          className="relative grid grid-cols-3 p-1 rounded-2xl text-xs font-semibold"
          style={{
            background: 'var(--bg-card)',
            border: '1px solid var(--border-subtle)',
          }}
        >
          <div
            className="absolute top-1 bottom-1 left-1 rounded-xl transition-transform duration-300"
            style={{
              width: 'calc((100% - 8px) / 3)',
              transform: `translateX(${modeIndex * 100}%)`,
              transitionTimingFunction: 'cubic-bezier(0.34, 1.38, 0.64, 1)',
              background: 'var(--neon-primary)',
            }}
          />
          {(
            [
              { id: 'daily', label: '每日详盘', icon: Sparkles },
              { id: 'overview', label: '时光日历', icon: CalendarDays },
              { id: 'ai', label: 'AI 复盘', icon: Bot },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = subMode === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSubMode(tab.id)}
                className="relative z-10 py-2 rounded-xl flex items-center justify-center gap-1 cursor-pointer transition-colors whitespace-nowrap"
                style={{
                  color: active ? 'var(--on-neon-primary)' : 'var(--text-secondary)',
                }}
              >
                <Icon size={13} />
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* ===================== 子模式 C：并入复盘栏的 AI 复盘 ===================== */}
      {subMode === 'ai' && (
        <AiReviewView
          key={`inner_ai_${selectedDate}_${aiScopeTarget}`}
          transactions={transactions}
          categories={categories}
          accounts={accounts}
          settings={settings}
          aiConfig={aiConfig}
          aiReviews={aiReviews}
          initialDateKey={selectedDate}
          initialScope={aiScopeTarget}
          onUpdateAiConfig={onUpdateAiConfig}
          onSaveAiReview={onSaveAiReview}
          onDeleteAiReview={onDeleteAiReview}
          onNotify={onNotify}
        />
      )}

      {/* ===================== 子模式 B：时光日历（收支 · 日记 · 过去足迹 / 未来行程闹钟） ===================== */}
      {subMode === 'overview' && (
        <div className="space-y-3.5">
          <div className="neon-card-accent p-3.5">
            <HolidayCalendar
              year={calendarYear}
              month={calendarMonth}
              selectedDate={selectedDate}
              transactions={transactions}
              aiReviews={aiReviews}
              dailyNotes={dailyNotes}
              schedules={schedules}
              currencySymbol={settings.currencySymbol}
              dailyBudget={settings.dailyBudget}
              onChangeMonth={(y, m) => {
                setCalendarYear(y);
                setCalendarMonth(m);
              }}
              onSelectDate={(key) => {
                setSelectedDate(key);
                if (key > todayKey) setCalendarDayTab('schedule');
              }}
            />
          </div>

          {/* 选中日期的三合一时光手账卡：🗓️ 行程  |  📖 日记  |  💰 收支 */}
          <div className="neon-card p-3.5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 flex-wrap min-w-0">
                <span className="text-sm font-bold tabular-nums" style={{ color: 'var(--text-primary)' }}>
                  {selectedDate}
                </span>
                <span
                  className="px-1.5 py-0.5 rounded-full text-[9.5px] font-semibold"
                  style={{
                    background:
                      selectedDate > todayKey
                        ? 'color-mix(in srgb, #0EA5E9 16%, transparent)'
                        : selectedDate === todayKey
                        ? 'color-mix(in srgb, var(--neon-income) 16%, transparent)'
                        : 'var(--bg-input)',
                    color:
                      selectedDate > todayKey
                        ? '#0284C7'
                        : selectedDate === todayKey
                        ? 'var(--neon-income)'
                        : 'var(--text-muted)',
                  }}
                >
                  {selectedDate > todayKey ? '未来' : selectedDate === todayKey ? '今天' : '过去'}
                </span>
                {holiday && (
                  <span
                    className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full text-[10px] font-semibold"
                    style={{
                      background: 'color-mix(in srgb, var(--neon-warn) 16%, transparent)',
                      color: 'var(--neon-warn)',
                    }}
                  >
                    <PartyPopper size={10} />
                    {holiday.fullName}
                  </span>
                )}
              </div>

              <button
                type="button"
                onClick={() => setSubMode('daily')}
                className="text-[11px] font-semibold flex items-center gap-0.5 cursor-pointer whitespace-nowrap shrink-0"
                style={{ color: 'var(--neon-primary)' }}
              >
                当日详盘
                <ChevronRight size={13} />
              </button>
            </div>

            {/* 三栏紧凑切换：行程 / 日记 / 收支 */}
            {(() => {
              const daySchedCount = schedules.filter((s) => s.dateKey === selectedDate).length;
              const hasDiaryText = Boolean(
                existingNote.reflection?.trim() || existingNote.diaryTitle?.trim()
              );
              return (
                <div
                  className="grid grid-cols-3 p-1 rounded-xl gap-1 text-[11.5px] font-semibold"
                  style={{ background: 'var(--bg-input)' }}
                >
                  <button
                    type="button"
                    onClick={() => setCalendarDayTab('schedule')}
                    className="py-1.5 rounded-lg cursor-pointer transition-all"
                    style={{
                      background: calendarDayTab === 'schedule' ? 'var(--bg-card-solid)' : 'transparent',
                      color: calendarDayTab === 'schedule' ? 'var(--neon-primary)' : 'var(--text-secondary)',
                    }}
                  >
                    🗓️ {selectedDate < todayKey ? '足迹' : '行程'}
                    {daySchedCount > 0 ? `(${daySchedCount})` : ''}
                  </button>
                  <button
                    type="button"
                    onClick={() => setCalendarDayTab('diary')}
                    className="py-1.5 rounded-lg cursor-pointer transition-all"
                    style={{
                      background: calendarDayTab === 'diary' ? 'var(--bg-card-solid)' : 'transparent',
                      color: calendarDayTab === 'diary' ? '#059669' : 'var(--text-secondary)',
                    }}
                  >
                    📖 日记{hasDiaryText ? ' · 已写' : ''}
                  </button>
                  <button
                    type="button"
                    onClick={() => setCalendarDayTab('finance')}
                    className="py-1.5 rounded-lg cursor-pointer transition-all"
                    style={{
                      background: calendarDayTab === 'finance' ? 'var(--bg-card-solid)' : 'transparent',
                      color: calendarDayTab === 'finance' ? 'var(--neon-secondary)' : 'var(--text-secondary)',
                    }}
                  >
                    💰 收支({report.txCount})
                  </button>
                </div>
              );
            })()}

            {calendarDayTab === 'schedule' && (
              <CalendarDaySchedulePanel
                key={`sched_${selectedDate}`}
                dateKey={selectedDate}
                schedules={schedules}
                onAddSchedule={onAddSchedule}
                onToggleSchedule={onToggleSchedule}
                onDeleteSchedule={onDeleteSchedule}
              />
            )}

            {calendarDayTab === 'diary' && (
              <CalendarDayDiaryPanel
                key={`diary_${selectedDate}`}
                dateKey={selectedDate}
                note={existingNote}
                onSaveNote={onSaveDailyNote}
              />
            )}

            {calendarDayTab === 'finance' && (
              <div className="space-y-3">
                <div className="grid grid-cols-3 gap-2 text-xs">
                  <div className="p-2.5 rounded-xl" style={{ background: 'var(--bg-input)' }}>
                    <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                      当日支出
                    </div>
                    <div className="font-bold tabular-nums mt-0.5" style={{ color: 'var(--neon-expense)' }}>
                      -{settings.currencySymbol}
                      {report.expenseTotal.toFixed(2)}
                    </div>
                  </div>
                  <div className="p-2.5 rounded-xl" style={{ background: 'var(--bg-input)' }}>
                    <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                      当日收入
                    </div>
                    <div className="font-bold tabular-nums mt-0.5" style={{ color: 'var(--neon-income)' }}>
                      +{settings.currencySymbol}
                      {report.incomeTotal.toFixed(2)}
                    </div>
                  </div>
                  <div className="p-2.5 rounded-xl" style={{ background: 'var(--bg-input)' }}>
                    <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                      当日盈亏
                    </div>
                    <div
                      className="font-bold tabular-nums mt-0.5"
                      style={{
                        color: report.netTotal >= 0 ? 'var(--neon-income)' : 'var(--neon-expense)',
                      }}
                    >
                      {report.netTotal >= 0 ? '+' : ''}
                      {settings.currencySymbol}
                      {report.netTotal.toFixed(2)}
                    </div>
                  </div>
                </div>

                {savedDayAi ? (
                  <div
                    className="p-3 rounded-2xl space-y-1.5"
                    style={{
                      background: 'color-mix(in srgb, var(--neon-secondary) 8%, var(--bg-input))',
                      border: '1px solid color-mix(in srgb, var(--neon-secondary) 36%, transparent)',
                    }}
                  >
                    <div className="flex items-center justify-between text-xs gap-2">
                      <span className="font-semibold flex items-center gap-1.5" style={{ color: 'var(--neon-secondary)' }}>
                        <Bot size={14} />
                        当日 AI 复盘（{savedDayAi.model}）
                      </span>
                      <button
                        type="button"
                        onClick={() => jumpToInnerAi(selectedDate, 'daily')}
                        className="text-[11px] cursor-pointer whitespace-nowrap"
                        style={{ color: 'var(--neon-primary)' }}
                      >
                        重新生成
                      </button>
                    </div>
                    <div
                      className="text-xs leading-relaxed whitespace-pre-wrap"
                      style={{ color: 'var(--text-primary)' }}
                    >
                      {savedDayAi.content}
                    </div>
                  </div>
                ) : (
                  <div
                    className="p-3 rounded-2xl flex items-center justify-between gap-2"
                    style={{
                      background: 'var(--bg-input)',
                      border: '1px dashed var(--border-subtle)',
                    }}
                  >
                    <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                      {selectedDate} 尚未生成 AI 复盘
                    </span>
                    <button
                      type="button"
                      onClick={() => jumpToInnerAi(selectedDate, 'daily')}
                      className="px-3 py-1.5 rounded-xl text-[11px] font-semibold flex items-center gap-1 cursor-pointer shrink-0 whitespace-nowrap"
                      style={{
                        background: 'color-mix(in srgb, var(--neon-primary) 15%, transparent)',
                        color: 'var(--neon-primary)',
                      }}
                    >
                      <Bot size={12} />
                      去 AI 复盘
                    </button>
                  </div>
                )}

                {savedMonthAi && (
                  <div
                    className="p-3 rounded-2xl space-y-1.5"
                    style={{
                      background: 'color-mix(in srgb, var(--neon-primary) 8%, var(--bg-input))',
                      border: '1px solid var(--border-strong)',
                    }}
                  >
                    <div className="flex items-center justify-between text-xs gap-2">
                      <span className="font-semibold flex items-center gap-1.5" style={{ color: 'var(--neon-primary)' }}>
                        <Sparkles size={14} />
                        {selectedMonthKey} 月度 AI 复盘
                      </span>
                      <button
                        type="button"
                        onClick={() => jumpToInnerAi(selectedDate, 'monthly')}
                        className="text-[11px] cursor-pointer whitespace-nowrap"
                        style={{ color: 'var(--neon-secondary)' }}
                      >
                        更新
                      </button>
                    </div>
                    <div
                      className="text-xs leading-relaxed whitespace-pre-wrap"
                      style={{ color: 'var(--text-primary)' }}
                    >
                      {savedMonthAi.content}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ===================== 子模式 A：单日深度复盘 ===================== */}
      {subMode === 'daily' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setPickerOpen(true)}
              className="flex items-center gap-2 px-3.5 py-2 rounded-2xl text-xs font-semibold cursor-pointer"
              style={{
                background: 'var(--bg-card)',
                border: '1px solid var(--border-strong)',
                color: 'var(--text-primary)',
              }}
            >
              <Calendar size={14} style={{ color: 'var(--neon-primary)' }} />
              <span className="tabular-nums">{selectedDate}</span>
              {holiday && (
                <span
                  className="px-1.5 py-0.5 rounded-full text-[10px] whitespace-nowrap"
                  style={{
                    background: 'color-mix(in srgb, var(--neon-warn) 18%, transparent)',
                    color: 'var(--neon-warn)',
                  }}
                >
                  {holiday.shortName}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => jumpToInnerAi(selectedDate, 'daily')}
              className="px-3 py-2 rounded-2xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              style={{
                background: 'color-mix(in srgb, var(--neon-secondary) 14%, transparent)',
                color: 'var(--neon-secondary)',
                border: '1px solid color-mix(in srgb, var(--neon-secondary) 36%, transparent)',
              }}
            >
              <Bot size={14} />
              {savedDayAi ? '查看/更新 AI' : 'AI 复盘'}
            </button>
          </div>

          <div className="grid grid-cols-7 gap-1.5">
            {recent7Days.map((d) => {
              const active = d.key === selectedDate;
              return (
                <button
                  key={d.key}
                  type="button"
                  onClick={() => handleSelectDateSync(d.key)}
                  className="py-2 rounded-2xl flex flex-col items-center gap-1 transition-all cursor-pointer relative"
                  style={{
                    background: active
                      ? 'color-mix(in srgb, var(--neon-primary) 16%, var(--bg-card-solid))'
                      : 'var(--bg-card)',
                    border: `1px solid ${
                      active ? 'var(--neon-primary)' : 'var(--border-subtle)'
                    }`,
                  }}
                >
                  {d.hasAi && (
                    <span
                      className="w-1.5 h-1.5 rounded-full absolute top-1.5 right-1.5"
                      style={{ backgroundColor: 'var(--neon-secondary)' }}
                    />
                  )}
                  <span className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                    {d.week}
                  </span>
                  <span
                    className="text-xs font-bold tabular-nums"
                    style={{ color: active ? 'var(--neon-primary)' : 'var(--text-primary)' }}
                  >
                    {d.dayNum}
                  </span>
                  <span
                    className="w-1.5 h-1.5 rounded-full"
                    style={{
                      backgroundColor: d.hasHoliday
                        ? 'var(--neon-warn)'
                        : d.over
                        ? 'var(--neon-expense)'
                        : d.hasExpense
                        ? 'var(--neon-primary)'
                        : 'var(--neon-income)',
                      opacity: d.hasExpense || d.hasHoliday || active ? 1 : 0.45,
                    }}
                  />
                </button>
              );
            })}
          </div>

          <div className="neon-card-accent p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <div className="text-xs flex items-center gap-1.5" style={{ color: 'var(--text-secondary)' }}>
                  <span>{selectedDate} 复盘总览</span>
                  {holiday && (
                    <span
                      className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full text-[10px] font-semibold"
                      style={{
                        background: 'color-mix(in srgb, var(--neon-warn) 16%, transparent)',
                        color: 'var(--neon-warn)',
                      }}
                    >
                      <PartyPopper size={10} />
                      {holiday.fullName}
                    </span>
                  )}
                </div>
                <div className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
                  共 {report.txCount} 笔交易 · 日预算 {settings.currencySymbol}
                  {settings.dailyBudget}
                </div>
              </div>
              <span
                className="px-3 py-1 rounded-full text-xs font-semibold shrink-0 whitespace-nowrap"
                style={{
                  background: `color-mix(in srgb, ${badgeColor} 16%, transparent)`,
                  color: badgeColor,
                  border: `1px solid ${badgeColor}`,
                }}
              >
                {report.statusBadge.label}
              </span>
            </div>

            <div className="grid grid-cols-3 gap-2.5 pt-1">
              <div className="p-3 rounded-2xl" style={{ background: 'var(--bg-input)' }}>
                <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  当日支出
                </div>
                <div
                  className="text-base font-bold tabular-nums mt-1"
                  style={{ color: 'var(--neon-expense)' }}
                >
                  -{settings.currencySymbol}
                  {report.expenseTotal.toFixed(2)}
                </div>
              </div>
              <div className="p-3 rounded-2xl" style={{ background: 'var(--bg-input)' }}>
                <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  当日收入
                </div>
                <div
                  className="text-base font-bold tabular-nums mt-1"
                  style={{ color: 'var(--neon-income)' }}
                >
                  +{settings.currencySymbol}
                  {report.incomeTotal.toFixed(2)}
                </div>
              </div>
              <div className="p-3 rounded-2xl" style={{ background: 'var(--bg-input)' }}>
                <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  当日盈亏
                </div>
                <div
                  className="text-base font-bold tabular-nums mt-1"
                  style={{
                    color: report.netTotal >= 0 ? 'var(--neon-income)' : 'var(--text-primary)',
                  }}
                >
                  {report.netTotal >= 0 ? '+' : ''}
                  {settings.currencySymbol}
                  {report.netTotal.toFixed(2)}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5 text-xs">
              <div
                className="p-3 rounded-2xl flex items-center gap-2.5"
                style={{
                  background: 'var(--bg-input)',
                  border: '1px solid var(--border-subtle)',
                }}
              >
                {report.vsAvgPercent > 0 ? (
                  <TrendingUp size={16} style={{ color: 'var(--neon-expense)' }} />
                ) : (
                  <TrendingDown size={16} style={{ color: 'var(--neon-income)' }} />
                )}
                <div>
                  <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                    对比近7日日均
                  </div>
                  <div className="font-semibold tabular-nums mt-0.5" style={{ color: 'var(--text-primary)' }}>
                    {report.avg7DayExpense > 0
                      ? `${report.vsAvgPercent > 0 ? '+' : ''}${report.vsAvgPercent}%`
                      : '数据积累中'}
                  </div>
                </div>
              </div>

              <div
                className="p-3 rounded-2xl flex items-center gap-2.5"
                style={{
                  background: 'var(--bg-input)',
                  border: '1px solid var(--border-subtle)',
                }}
              >
                <Activity size={16} style={{ color: 'var(--neon-primary)' }} />
                <div>
                  <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                    高频消费时段
                  </div>
                  <div className="font-semibold mt-0.5" style={{ color: 'var(--text-primary)' }}>
                    {report.peakPeriod}
                  </div>
                </div>
              </div>
            </div>

            {/* 合并进主卡底部的离线复盘精炼点评（消灭重复小卡片） */}
            {(holiday || report.insights.length > 0) && (
              <div
                className="pt-3 space-y-1.5"
                style={{ borderTop: '1px solid var(--border-subtle)' }}
              >
                {holiday && (
                  <div
                    className="text-[11.5px] leading-relaxed pl-3 relative"
                    style={{ color: 'var(--neon-warn)' }}
                  >
                    <span
                      className="w-1.5 h-1.5 rounded-full absolute left-0 top-1.5"
                      style={{ backgroundColor: 'var(--neon-warn)' }}
                    />
                    今日是「{holiday.fullName}」，节日开销可与日常刚需分开评估。
                  </div>
                )}
                {report.insights.map((line, i) => (
                  <div
                    key={i}
                    className="text-[11.5px] leading-relaxed pl-3 relative"
                    style={{ color: 'var(--text-secondary)' }}
                  >
                    <span
                      className="w-1.5 h-1.5 rounded-full absolute left-0 top-1.5"
                      style={{ backgroundColor: 'var(--neon-primary)' }}
                    />
                    {line}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* 可一键折叠的 AI 复盘存档 */}
          {savedDayAi && (
            <div
              className="neon-card overflow-hidden"
              style={{
                borderColor: 'color-mix(in srgb, var(--neon-secondary) 45%, transparent)',
              }}
            >
              <button
                type="button"
                onClick={() => setAiNoteOpen((v) => !v)}
                className="w-full p-3.5 flex items-center justify-between gap-2 text-left cursor-pointer"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <Bot size={15} className="shrink-0" style={{ color: 'var(--neon-secondary)' }} />
                  <span className="text-xs font-semibold truncate" style={{ color: 'var(--text-primary)' }}>
                    AI 深度复盘存档
                  </span>
                  <span className="text-[10px] shrink-0" style={{ color: 'var(--text-muted)' }}>
                    {savedDayAi.model}
                  </span>
                </div>
                <span style={{ color: 'var(--text-muted)' }}>
                  {aiNoteOpen ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
                </span>
              </button>
              {aiNoteOpen && (
                <div
                  className="px-3.5 pb-3.5 pt-2 text-xs leading-relaxed whitespace-pre-wrap"
                  style={{
                    color: 'var(--text-secondary)',
                    borderTop: '1px solid var(--border-subtle)',
                  }}
                >
                  {savedDayAi.content}
                </div>
              )}
            </div>
          )}

          {/* 默认收起的「今日消费反思随记」（平时占 1 行，点开记随笔与心情） */}
          <div className="neon-card overflow-hidden">
            <button
              type="button"
              onClick={() => setDiaryOpen((v) => !v)}
              className="w-full p-3.5 flex items-center justify-between gap-2 text-left cursor-pointer"
            >
              <div className="flex items-center gap-2 min-w-0 flex-1">
                <BookMarked size={15} className="shrink-0" style={{ color: 'var(--neon-secondary)' }} />
                <span className="text-xs font-semibold shrink-0" style={{ color: 'var(--text-primary)' }}>
                  消费随记
                </span>
                {(() => {
                  const curMood = MOOD_OPTIONS.find((m) => m.id === existingNote.mood);
                  return curMood ? (
                    <span
                      className="px-2 py-0.5 rounded-full text-[10px] font-semibold shrink-0"
                      style={{ background: `${curMood.color}1F`, color: curMood.color }}
                    >
                      {curMood.label}
                    </span>
                  ) : null;
                })()}
                <span className="text-[11px] truncate" style={{ color: 'var(--text-muted)' }}>
                  {existingNote.reflection.trim() || '点此记录今日心情与复盘随笔'}
                </span>
              </div>
              <span className="shrink-0" style={{ color: 'var(--text-muted)' }}>
                {diaryOpen ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
              </span>
            </button>

            {diaryOpen && (
              <div
                className="px-3.5 pb-3.5 pt-2.5 space-y-2.5"
                style={{ borderTop: '1px solid var(--border-subtle)' }}
              >
                <div className="flex items-center gap-1.5 flex-wrap">
                  {MOOD_OPTIONS.map((m) => {
                    const active = existingNote.mood === m.id;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() =>
                          onSaveDailyNote({
                            ...existingNote,
                            dateKey: selectedDate,
                            mood: m.id,
                            updatedAt: Date.now(),
                          })
                        }
                        className="px-3 py-1 rounded-full text-[11px] font-medium cursor-pointer"
                        style={{
                          background: active ? `${m.color}22` : 'var(--bg-input)',
                          color: active ? m.color : 'var(--text-secondary)',
                          border: `1px solid ${active ? m.color : 'var(--border-subtle)'}`,
                        }}
                      >
                        {m.label}
                      </button>
                    );
                  })}
                </div>

                <textarea
                  rows={3}
                  value={existingNote.reflection}
                  onChange={(e) =>
                    onSaveDailyNote({
                      ...existingNote,
                      dateKey: selectedDate,
                      reflection: e.target.value,
                      updatedAt: Date.now(),
                    })
                  }
                  placeholder="写一句今天的复盘：哪笔钱花得最值？哪笔下次可以省下？"
                  className="w-full p-3 rounded-2xl text-xs leading-relaxed outline-none resize-none"
                  style={{
                    background: 'var(--bg-input)',
                    color: 'var(--text-primary)',
                    border: '1px solid var(--border-subtle)',
                  }}
                />
              </div>
            )}
          </div>

          <div className="neon-card p-4 space-y-3">
            <div className="flex items-center gap-2">
              <Flame size={15} style={{ color: 'var(--neon-expense)' }} />
              <span className="text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
                当日收支明细 ({report.dayTransactions.length})
              </span>
            </div>

            {report.dayTransactions.length === 0 ? (
              <div className="py-5 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
                这一天没有任何交易流水
              </div>
            ) : (
              <div className="space-y-2">
                {report.dayTransactions.map((tx) => {
                  const cat = categories.find((c) => c.id === tx.categoryId);
                  const canJumpSms = tx.source === 'sms' || Boolean(tx.smsSender);
                  return (
                    <div
                      key={tx.id}
                      role="button"
                      tabIndex={0}
                      onClick={() => onEditTransaction(tx)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') onEditTransaction(tx);
                      }}
                      className="w-full flex items-center justify-between gap-2 p-2.5 rounded-2xl text-left cursor-pointer"
                      style={{
                        background: 'var(--bg-input)',
                        border: '1px solid var(--border-subtle)',
                      }}
                    >
                      <div className="flex items-center gap-2.5 min-w-0 flex-1">
                        <IconBadge
                          icon={cat?.icon || 'Tag'}
                          color={cat?.color || '#4F46E5'}
                          size={15}
                          boxSize={34}
                        />
                        <div className="min-w-0">
                          <div className="text-xs font-medium truncate" style={{ color: 'var(--text-primary)' }}>
                            {tx.merchant || cat?.name}
                          </div>
                          <div className="text-[10px] truncate" style={{ color: 'var(--text-muted)' }}>
                            {new Date(tx.timestamp).toTimeString().slice(0, 5)} · {cat?.name}
                            {tx.note ? ` · ${tx.note}` : ''}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        {canJumpSms && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              void openSourceSmsNative({
                                sender: tx.smsSender,
                                threadId: tx.smsThreadId,
                                rawText: tx.rawText,
                                timestamp: tx.timestamp,
                              });
                            }}
                            className="px-2 py-0.5 rounded-lg text-[10px] font-semibold cursor-pointer active:scale-95 transition-transform whitespace-nowrap"
                            style={{
                              background: 'color-mix(in srgb, #0EA5E9 14%, transparent)',
                              color: '#0284C7',
                              border: '1px solid color-mix(in srgb, #0EA5E9 32%, transparent)',
                            }}
                          >
                            原短信
                          </button>
                        )}
                        <div
                          className="text-xs font-bold tabular-nums"
                          style={{
                            color:
                              tx.type === 'income' ? 'var(--neon-income)' : 'var(--neon-expense)',
                          }}
                        >
                          {tx.type === 'income' ? '+' : '-'}
                          {settings.currencySymbol}
                          {tx.amount.toFixed(2)}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      <DatePickerModal
        open={pickerOpen}
        selectedDate={selectedDate}
        transactions={transactions}
        aiReviews={aiReviews}
        currencySymbol={settings.currencySymbol}
        dailyBudget={settings.dailyBudget}
        onSelect={handleSelectDateSync}
        onClose={() => setPickerOpen(false)}
      />
    </div>
  );
};
