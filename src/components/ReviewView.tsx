import React, { memo, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  ArrowLeft,
  BookOpen,
  Bot,
  Calendar,
  CalendarDays,
  ChevronDown,
  ChevronRight,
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
  DiaryChapter,
  DiaryEntry,
  DiaryFontId,
  SavedAiReview,
  ScheduleItem,
  Transaction,
} from '../types/ledger';
import { buildDailyReviewReport, formatDateKey } from '../services/reviewEngine';
import { resolveTxCurrency } from '../services/currencyEngine';
import { getHolidayInfo } from '../data/holidays';
import { IconBadge } from './IconBadge';
import { HolidayCalendar } from './HolidayCalendar';
import {
  CalendarDayDiaryPanel,
  CalendarDaySchedulePanel,
} from './CalendarDayJournal';
import { AiReviewView } from './AiReviewView';
import { WatercolorDiaryStudio } from './WatercolorDiaryStudio';
import { openSourceSmsNative } from '../services/nativeBridge';
import { DatePickerModal } from './DatePickerModal';
import { hapticLight } from '../services/haptics';
import { useI18n } from '../i18n';

export type ReviewSubMode = 'overview' | 'ai' | 'diary';

interface ReviewViewProps {
  isActive?: boolean;
  transactions: Transaction[];
  categories: Category[];
  accounts: Account[];
  dailyNotes: Record<string, DailyReviewNote>;
  diaryEntries: Record<string, DiaryEntry>;
  schedules: ScheduleItem[];
  aiReviews: Record<string, SavedAiReview>;
  aiConfig: AiConfig;
  settings: AppSettings;
  initialSubMode?: ReviewSubMode;
  initialSubNonce?: number;
  initialAiDateKey?: string;
  initialAiScope?: 'daily' | 'monthly';
  onSaveDailyNote: (note: DailyReviewNote) => void;
  onDeleteDailyNote: (dateKey: string) => void;
  onSaveDiaryEntry: (entry: DiaryEntry) => void;
  onDeleteDiaryEntry: (dateKey: string) => void;
  onUpdateDiaryFont?: (fontId: DiaryFontId) => void;
  onAddCustomDiaryTag?: (tag: string) => void;
  onRemoveCustomDiaryTag?: (tag: string) => void;
  onUpdateDiaryChapters?: (chapters: DiaryChapter[]) => void;
  onSubModeChange?: (mode: ReviewSubMode) => void;
  onAddSchedule: (item: Omit<ScheduleItem, 'id' | 'createdAt' | 'updatedAt'>) => void;
  onToggleSchedule: (id: string) => void;
  onDeleteSchedule: (id: string) => void;
  onOpenAiSettings: () => void;
  onSaveAiReview: (review: SavedAiReview) => void;
  onDeleteAiReview: (key: string) => void;
  onEditTransaction: (tx: Transaction) => void;
  onNotify: (msg: string) => void;
}

const ReviewViewImpl: React.FC<ReviewViewProps> = ({
  isActive = true,
  transactions,
  categories,
  accounts,
  dailyNotes,
  diaryEntries,
  schedules,
  aiReviews,
  aiConfig,
  settings,
  initialSubMode,
  initialSubNonce,
  initialAiDateKey,
  initialAiScope,
  onSaveDailyNote,
  onDeleteDailyNote,
  onSaveDiaryEntry,
  onDeleteDiaryEntry,
  onUpdateDiaryFont,
  onAddCustomDiaryTag,
  onRemoveCustomDiaryTag,
  onUpdateDiaryChapters,
  onSubModeChange,
  onAddSchedule,
  onToggleSchedule,
  onDeleteSchedule,
  onOpenAiSettings,
  onSaveAiReview,
  onDeleteAiReview,
  onEditTransaction,
  onNotify,
}) => {
  const { t } = useI18n();
  const todayKey = formatDateKey(Date.now());
  const [subMode, setSubMode] = useState<ReviewSubMode>(initialSubMode || 'overview');
  const [selectedDate, setSelectedDate] = useState<string>(todayKey);
  const [calendarYear, setCalendarYear] = useState(() => new Date().getFullYear());
  const [calendarMonth, setCalendarMonth] = useState(() => new Date().getMonth() + 1);
  const [detailOpen, setDetailOpen] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [aiNoteOpen, setAiNoteOpen] = useState(false);
  const [txListOpen, setTxListOpen] = useState(false);
  const [calendarDayTab, setCalendarDayTab] = useState<'schedule' | 'note' | 'finance'>('schedule');
  const [aiTarget, setAiTarget] = useState<{
    dateKey: string;
    scope: 'daily' | 'monthly';
    nonce: number;
  }>({
    dateKey: initialAiDateKey || todayKey,
    scope: initialAiScope || 'daily',
    nonce: 0,
  });
  const [resetSignal, setResetSignal] = useState(0);

  useEffect(() => {
    if (initialSubMode) {
      setSubMode(initialSubMode);
      setDetailOpen(false);
    }
    if (initialAiDateKey || initialAiScope) {
      setAiTarget({
        dateKey: initialAiDateKey || todayKey,
        scope: initialAiScope || 'daily',
        nonce: Date.now(),
      });
    }
  }, [initialSubMode, initialSubNonce, initialAiDateKey, initialAiScope, todayKey]);

  useEffect(() => {
    onSubModeChange?.(subMode);
  }, [subMode, onSubModeChange]);

  // 跨 Tab 切换离开再返回时，所有局部展开项自动恢复初始收起态
  useEffect(() => {
    if (!isActive) {
      setResetSignal((n) => n + 1);
      setDetailOpen(false);
      setTxListOpen(false);
      setAiNoteOpen(false);
      setPickerOpen(false);
    }
  }, [isActive]);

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
    const primaryCurrency = settings.primaryCurrency || 'CNY';
    for (let i = 6; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
      const key = formatDateKey(d.getTime());
      const exp = transactions
        .filter(
          (t) =>
            t.type === 'expense' &&
            formatDateKey(t.timestamp) === key &&
            resolveTxCurrency(t, primaryCurrency) === primaryCurrency
        )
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
    setAiTarget({ dateKey, scope, nonce: Date.now() });
    setDetailOpen(false);
    setSubMode('ai');
  };

  const modeIndex = subMode === 'overview' ? 0 : subMode === 'diary' ? 1 : 2;

  return (
    <div className="space-y-3">
      {/* 顶部标题 + 精致三栏弹性滑块切换（日历 | AI复盘 | 日记） */}
      <div className="space-y-2 pt-0.5">
        <div className="flex items-center justify-between gap-2">
          <h1 className="text-lg font-bold tracking-tight" style={{ color: 'var(--text-primary)' }}>
            {subMode === 'overview'
              ? detailOpen
                ? t('review.detail')
                : t('review.calendar')
              : subMode === 'ai'
              ? t('review.ai')
              : t('review.diary')}
          </h1>

          <div
            className="relative grid grid-cols-3 p-1 rounded-2xl text-[11px] font-semibold shrink-0"
            style={{
              background: 'var(--bg-card)',
              border: '1px solid var(--border-subtle)',
            }}
          >
            <div
              className="seg-indicator absolute top-1 bottom-1 left-1 rounded-xl pointer-events-none"
              style={{
                width: 'calc((100% - 8px) / 3)',
                transform: `translateX(${modeIndex * 100}%)`,
                background: 'var(--neon-primary)',
              }}
            />
            {(
              [
                { id: 'overview', label: t('nav.review'), icon: CalendarDays },
                { id: 'diary', label: t('review.diary'), icon: BookOpen },
                { id: 'ai', label: t('review.ai'), icon: Bot },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              const active = subMode === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    hapticLight();
                    setDetailOpen(false);
                    setSubMode(tab.id);
                  }}
                  className="relative z-10 px-2.5 py-1.5 rounded-xl flex items-center justify-center gap-1 cursor-pointer transition-colors whitespace-nowrap"
                  style={{
                    color: active ? 'var(--on-neon-primary)' : 'var(--text-secondary)',
                  }}
                >
                  <Icon size={12.5} />
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* ===================== 栏位 1：时光日历（含子视图：当日详盘；平板大屏自动左右双栏） ===================== */}
      {subMode === 'overview' && !detailOpen && (
        <div key="sub_overview" className="motion-panel tb-tablet-split">
          <div className="neon-card-accent p-2.5">
            <HolidayCalendar
              year={calendarYear}
              month={calendarMonth}
              selectedDate={selectedDate}
              transactions={transactions}
              aiReviews={aiReviews}
              dailyNotes={dailyNotes}
              diaryEntries={diaryEntries}
              schedules={schedules}
              currencySymbol={settings.currencySymbol}
              primaryCurrency={settings.primaryCurrency || 'CNY'}
              dailyBudget={settings.dailyBudget}
              resetSignal={resetSignal}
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

          {/* 选中日期三合一轻卡：🗓️ 行程/足迹 | 📝 随记 | 💰 收支 */}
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
                onClick={() => {
                  hapticLight();
                  setTxListOpen(false);
                  setDetailOpen(true);
                }}
                className="text-[11px] font-semibold flex items-center gap-0.5 cursor-pointer whitespace-nowrap shrink-0"
                style={{ color: 'var(--neon-primary)' }}
              >
                当日详盘
                <ChevronRight size={13} />
              </button>
            </div>

            {(() => {
              const daySchedCount = schedules.filter((s) => s.dateKey === selectedDate).length;
              const hasQuickNoteText = Boolean(
                existingNote.reflection?.trim() ||
                  existingNote.diaryTitle?.trim() ||
                  (existingNote.diaryTags && existingNote.diaryTags.length > 0)
              );
              const dayTabIdx =
                calendarDayTab === 'schedule' ? 0 : calendarDayTab === 'note' ? 1 : 2;
              return (
                <div
                  className="relative grid grid-cols-3 p-1 rounded-xl text-[11.5px] font-semibold"
                  style={{ background: 'var(--bg-input)' }}
                >
                  <div
                    className="seg-indicator absolute top-1 bottom-1 left-1 rounded-lg pointer-events-none shadow-sm"
                    style={{
                      width: 'calc((100% - 8px) / 3)',
                      transform: `translateX(${dayTabIdx * 100}%)`,
                      background: 'var(--bg-card-solid)',
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => setCalendarDayTab('schedule')}
                    className="relative z-10 py-1.5 rounded-lg cursor-pointer transition-colors"
                    style={{
                      color:
                        calendarDayTab === 'schedule'
                          ? 'var(--neon-primary)'
                          : 'var(--text-secondary)',
                    }}
                  >
                    🗓️ {selectedDate < todayKey ? '足迹' : '行程'}
                    {daySchedCount > 0 ? `(${daySchedCount})` : ''}
                  </button>
                  <button
                    type="button"
                    onClick={() => setCalendarDayTab('note')}
                    className="relative z-10 py-1.5 rounded-lg cursor-pointer transition-colors"
                    style={{
                      color: calendarDayTab === 'note' ? '#059669' : 'var(--text-secondary)',
                    }}
                  >
                    📝 随记{hasQuickNoteText ? ' · 已写' : ''}
                  </button>
                  <button
                    type="button"
                    onClick={() => setCalendarDayTab('finance')}
                    className="relative z-10 py-1.5 rounded-lg cursor-pointer transition-colors"
                    style={{
                      color:
                        calendarDayTab === 'finance'
                          ? 'var(--neon-secondary)'
                          : 'var(--text-secondary)',
                    }}
                  >
                    💰 收支({report.txCount})
                  </button>
                </div>
              );
            })()}

            <div key={`${calendarDayTab}_${selectedDate}`} className="motion-panel">
              {calendarDayTab === 'schedule' && (
                <CalendarDaySchedulePanel
                  key={`sched_${selectedDate}`}
                  dateKey={selectedDate}
                  schedules={schedules}
                  resetSignal={resetSignal}
                  onAddSchedule={onAddSchedule}
                  onToggleSchedule={onToggleSchedule}
                  onDeleteSchedule={onDeleteSchedule}
                />
              )}

              {calendarDayTab === 'note' && (
                <CalendarDayDiaryPanel
                  key={`note_${selectedDate}`}
                  dateKey={selectedDate}
                  note={existingNote}
                  allNotes={dailyNotes}
                  dayTransactions={report.dayTransactions}
                  daySchedules={schedules.filter((s) => s.dateKey === selectedDate)}
                  currencySymbol={settings.currencySymbol}
                  onSaveNote={onSaveDailyNote}
                  onDeleteNote={onDeleteDailyNote}
                  onJumpToDate={handleSelectDateSync}
                  onNotify={onNotify}
                />
              )}

              {calendarDayTab === 'finance' && (
                <div className="space-y-3">
                  <div className="grid grid-cols-3 gap-2 text-xs">
                    <div className="p-2.5 rounded-xl" style={{ background: 'var(--bg-input)' }}>
                      <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                        当日支出
                      </div>
                      <div
                        className="font-bold tabular-nums mt-0.5"
                        style={{ color: 'var(--neon-expense)' }}
                      >
                        -{settings.currencySymbol}
                        {report.expenseTotal.toFixed(2)}
                      </div>
                    </div>
                    <div className="p-2.5 rounded-xl" style={{ background: 'var(--bg-input)' }}>
                      <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                        当日收入
                      </div>
                      <div
                        className="font-bold tabular-nums mt-0.5"
                        style={{ color: 'var(--neon-income)' }}
                      >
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
                        border:
                          '1px solid color-mix(in srgb, var(--neon-secondary) 36%, transparent)',
                      }}
                    >
                      <div className="flex items-center justify-between text-xs gap-2">
                        <span
                          className="font-semibold flex items-center gap-1.5"
                          style={{ color: 'var(--neon-secondary)' }}
                        >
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
                        <span
                          className="font-semibold flex items-center gap-1.5"
                          style={{ color: 'var(--neon-primary)' }}
                        >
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
        </div>
      )}

      {/* ===================== 当日详盘子视图（已移除消费随记 + 当日收支明细可展开/收起） ===================== */}
      {subMode === 'overview' && detailOpen && (
        <div key="sub_detail" className="motion-slide-right space-y-3.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  hapticLight();
                  setDetailOpen(false);
                }}
                className="px-2.5 py-2 rounded-2xl text-xs font-semibold flex items-center gap-1 cursor-pointer"
                style={{
                  background: 'var(--bg-card)',
                  border: '1px solid var(--border-subtle)',
                  color: 'var(--text-secondary)',
                }}
              >
                <ArrowLeft size={14} />
                日历
              </button>

              <button
                type="button"
                onClick={() => setPickerOpen(true)}
                className="flex items-center gap-1.5 px-3 py-2 rounded-2xl text-xs font-semibold cursor-pointer"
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
            </div>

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
              {savedDayAi ? '更新 AI' : 'AI 复盘'}
            </button>
          </div>

          {/* 7天快选条 */}
          <div className="space-y-1.5">
            <div className="grid grid-cols-7 gap-1.5">
              {recent7Days.map((d) => {
                const active = d.key === selectedDate;
                const dotColor = d.over
                  ? '#EF4444'
                  : d.hasHoliday
                  ? '#F59E0B'
                  : d.hasExpense
                  ? '#3B82F6'
                  : '#10B981';
                return (
                  <button
                    key={d.key}
                    type="button"
                    onClick={() => handleSelectDateSync(d.key)}
                    className="py-1.5 rounded-2xl flex flex-col items-center gap-0.5 transition-all cursor-pointer relative"
                    style={{
                      background: active ? 'var(--neon-primary)' : 'var(--bg-card)',
                      border: `1px solid ${active ? 'var(--neon-primary)' : 'var(--border-subtle)'}`,
                    }}
                  >
                    {d.hasAi && (
                      <span
                        className="w-1.5 h-1.5 rounded-full absolute top-1 right-1"
                        style={{ backgroundColor: active ? 'var(--on-neon-primary)' : '#8B5CF6' }}
                      />
                    )}
                    <span
                      className="text-[9.5px]"
                      style={{
                        color: active ? 'var(--on-neon-primary)' : 'var(--text-muted)',
                        opacity: active ? 0.85 : 1,
                      }}
                    >
                      {d.week}
                    </span>
                    <span
                      className="text-xs font-bold tabular-nums"
                      style={{ color: active ? 'var(--on-neon-primary)' : 'var(--text-primary)' }}
                    >
                      {d.dayNum}
                    </span>
                    <span
                      className="w-2 h-2 rounded-full"
                      style={{
                        backgroundColor: dotColor,
                        boxShadow: active ? '0 0 0 1.5px rgba(255,255,255,0.85)' : 'none',
                      }}
                    />
                  </button>
                );
              })}
            </div>
          </div>

          {/* 每日总览主卡 */}
          <div key={`daily_card_${selectedDate}`} className="motion-panel neon-card-accent p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
                <span className="text-xs font-bold tabular-nums" style={{ color: 'var(--text-primary)' }}>
                  {selectedDate}
                </span>
                {holiday && (
                  <span
                    className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-[9.5px] font-semibold"
                    style={{
                      background: 'color-mix(in srgb, #F59E0B 18%, transparent)',
                      color: '#D97706',
                    }}
                  >
                    <PartyPopper size={9} />
                    {holiday.shortName}
                  </span>
                )}
                <span className="text-[10.5px]" style={{ color: 'var(--text-muted)' }}>
                  {report.txCount}笔 · 预算{settings.currencySymbol}
                  {settings.dailyBudget}
                </span>
              </div>
              <span
                className="px-2 py-0.5 rounded-full text-[10.5px] font-semibold shrink-0 whitespace-nowrap"
                style={{
                  background: `color-mix(in srgb, ${badgeColor} 14%, transparent)`,
                  color: badgeColor,
                  border: `1px solid ${badgeColor}`,
                }}
              >
                {report.statusBadge.label}
              </span>
            </div>

            <div className="grid grid-cols-3 rounded-xl py-2 px-1" style={{ background: 'var(--bg-input)' }}>
              <div className="text-center px-1">
                <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                  支出
                </div>
                <div
                  className="text-sm font-bold tabular-nums mt-0.5 truncate"
                  style={{ color: 'var(--neon-expense)' }}
                >
                  -{settings.currencySymbol}
                  {report.expenseTotal.toFixed(2)}
                </div>
              </div>
              <div
                className="text-center px-1"
                style={{
                  borderLeft: '1px solid var(--border-subtle)',
                  borderRight: '1px solid var(--border-subtle)',
                }}
              >
                <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                  收入
                </div>
                <div
                  className="text-sm font-bold tabular-nums mt-0.5 truncate"
                  style={{ color: 'var(--neon-income)' }}
                >
                  +{settings.currencySymbol}
                  {report.incomeTotal.toFixed(2)}
                </div>
              </div>
              <div className="text-center px-1">
                <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                  盈亏
                </div>
                <div
                  className="text-sm font-bold tabular-nums mt-0.5 truncate"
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

            <div className="flex items-center justify-between gap-2 text-[11px] px-1">
              <div className="flex items-center gap-1.5 min-w-0">
                {report.vsAvgPercent > 0 ? (
                  <TrendingUp size={13} style={{ color: 'var(--neon-expense)' }} />
                ) : (
                  <TrendingDown size={13} style={{ color: 'var(--neon-income)' }} />
                )}
                <span style={{ color: 'var(--text-muted)' }}>较7日均</span>
                <span className="font-bold tabular-nums" style={{ color: 'var(--text-primary)' }}>
                  {report.avg7DayExpense > 0
                    ? `${report.vsAvgPercent > 0 ? '+' : ''}${report.vsAvgPercent}%`
                    : '积累中'}
                </span>
              </div>
              <div className="flex items-center gap-1.5 min-w-0">
                <Activity size={13} style={{ color: 'var(--neon-primary)' }} />
                <span style={{ color: 'var(--text-muted)' }}>高频</span>
                <span className="font-bold truncate" style={{ color: 'var(--text-primary)' }}>
                  {report.peakPeriod}
                </span>
              </div>
            </div>

            {(holiday || report.insights.length > 0) && (
              <div className="pt-2 space-y-1" style={{ borderTop: '1px solid var(--border-subtle)' }}>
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

          {/* 可折叠 AI 复盘存档 */}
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
                <ChevronDown
                  size={15}
                  className="transition-transform duration-200 shrink-0"
                  style={{
                    color: 'var(--text-muted)',
                    transform: aiNoteOpen ? 'rotate(180deg)' : 'rotate(0deg)',
                  }}
                />
              </button>
              {aiNoteOpen && (
                <div
                  className="motion-expand px-3.5 pb-3.5 pt-2 text-xs leading-relaxed whitespace-pre-wrap"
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

          {/* 当日收支明细（支持一键展开/收起；切走再回来自动收起） */}
          <div className="neon-card overflow-hidden">
            <button
              type="button"
              onClick={() => {
                hapticLight();
                setTxListOpen((v) => !v);
              }}
              className="w-full p-3.5 flex items-center justify-between gap-2 text-left cursor-pointer"
            >
              <div className="flex items-center gap-2 min-w-0">
                <Flame size={15} className="shrink-0" style={{ color: 'var(--neon-expense)' }} />
                <span className="text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
                  当日收支明细 ({report.dayTransactions.length})
                </span>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <span className="text-[10.5px]" style={{ color: 'var(--text-muted)' }}>
                  {txListOpen ? '收起' : '展开查看'}
                </span>
                <ChevronDown
                  size={15}
                  className="transition-transform duration-200"
                  style={{
                    color: 'var(--text-muted)',
                    transform: txListOpen ? 'rotate(180deg)' : 'rotate(0deg)',
                  }}
                />
              </div>
            </button>

            {txListOpen && (
              <div
                className="motion-expand px-3.5 pb-3.5 pt-2.5 space-y-2"
                style={{ borderTop: '1px solid var(--border-subtle)' }}
              >
                {report.dayTransactions.length === 0 ? (
                  <div className="py-4 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
                    这一天没有任何交易流水
                  </div>
                ) : (
                  report.dayTransactions.map((tx) => {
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
                            <div
                              className="text-xs font-medium truncate"
                              style={{ color: 'var(--text-primary)' }}
                            >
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
                                tx.type === 'income'
                                  ? 'var(--neon-income)'
                                  : 'var(--neon-expense)',
                            }}
                          >
                            {tx.type === 'income' ? '+' : '-'}
                            {settings.currencySymbol}
                            {tx.amount.toFixed(2)}
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ===================== 栏位 2：AI 复盘（从曲线页正式迁回日历！） ===================== */}
      {subMode === 'ai' && (
        <div key="sub_ai" className="motion-panel">
          <AiReviewView
            key={`review_ai_${aiTarget.dateKey}_${aiTarget.scope}_${aiTarget.nonce}`}
            transactions={transactions}
            categories={categories}
            accounts={accounts}
            settings={settings}
            aiConfig={aiConfig}
            aiReviews={aiReviews}
            initialDateKey={aiTarget.dateKey}
            initialScope={aiTarget.scope}
            resetSignal={resetSignal}
            onOpenAiSettings={onOpenAiSettings}
            onSaveAiReview={onSaveAiReview}
            onDeleteAiReview={onDeleteAiReview}
            onNotify={onNotify}
          />
        </div>
      )}

      {/* ===================== 栏位 3：独立手绘水彩绘本日记系统 ===================== */}
      {subMode === 'diary' && (
        <WatercolorDiaryStudio
          key="sub_diary"
          selectedDate={selectedDate}
          diaryEntries={diaryEntries}
          dailyNotes={dailyNotes}
          transactions={transactions}
          schedules={schedules}
          aiReviews={aiReviews}
          currencySymbol={settings.currencySymbol}
          dailyBudget={settings.dailyBudget}
          defaultFontStyle={settings.diaryFontId}
          customDiaryTags={settings.customDiaryTags}
          diaryChapters={settings.diaryChapters}
          resetSignal={resetSignal}
          onSelectDate={handleSelectDateSync}
          onSaveDiaryEntry={onSaveDiaryEntry}
          onDeleteDiaryEntry={onDeleteDiaryEntry}
          onChangeDefaultFont={onUpdateDiaryFont}
          onAddCustomTag={onAddCustomDiaryTag}
          onRemoveCustomTag={onRemoveCustomDiaryTag}
          onUpdateChapters={onUpdateDiaryChapters}
          onNotify={onNotify}
        />
      )}

      <DatePickerModal
        open={pickerOpen}
        selectedDate={selectedDate}
        transactions={transactions}
        aiReviews={aiReviews}
        dailyNotes={dailyNotes}
        schedules={schedules}
        currencySymbol={settings.currencySymbol}
        primaryCurrency={settings.primaryCurrency || 'CNY'}
        dailyBudget={settings.dailyBudget}
        onSelect={handleSelectDateSync}
        onClose={() => setPickerOpen(false)}
      />
    </div>
  );
};

export const ReviewView = memo(
  ReviewViewImpl,
  (prev, next) =>
    !prev.isActive &&
    !next.isActive &&
    prev.initialSubNonce === next.initialSubNonce
);
