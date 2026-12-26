import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlarmClock,
  Bell,
  BellOff,
  BookOpen,
  Check,
  CheckCircle2,
  Circle,
  Clock,
  PartyPopper,
  Plus,
  Save,
  Search,
  StickyNote,
  Trash2,
  X,
} from 'lucide-react';
import {
  DailyReviewNote,
  DiaryMood,
  DiaryWeather,
  ScheduleCategory,
  ScheduleItem,
  ScheduleRemindMode,
  Transaction,
} from '../types/ledger';
import { formatDateKey } from '../services/reviewEngine';
import { computeScheduleTriggerAtMs } from '../services/nativeBridge';
import { getHolidayInfo } from '../data/holidays';
import { DIARY_MOOD_CATALOG, getMoodMeta } from '../services/diaryPrintService';
import { HandDrawnMoodIcon } from './DiaryHandDrawnIcons';
import { SafeDeleteModal } from './SafeDeleteModal';

export const DIARY_WEATHER_OPTIONS: Array<{ id: DiaryWeather; emoji: string; label: string }> = [
  { id: 'sunny', emoji: '☀️', label: '晴朗' },
  { id: 'cloudy', emoji: '⛅', label: '多云' },
  { id: 'rainy', emoji: '🌧️', label: '下雨' },
  { id: 'snowy', emoji: '❄️', label: '下雪' },
  { id: 'night', emoji: '🌙', label: '夜风' },
];

// 全量 12 种心情（同步自 diaryPrintService）
export const DIARY_MOOD_OPTIONS = DIARY_MOOD_CATALOG;

// 极简便利贴快速心情（精选 6 种高频轻情绪，兼顾 3 秒速记的清爽与丰富度）
const STICKY_QUICK_MOODS: DiaryMood[] = [
  'great',
  'sweet',
  'steady',
  'caution',
  'emo',
  'overspend',
];

export interface DiaryTagGroup {
  id: string;
  label: string;
  tags: string[];
}

export const DIARY_TAG_GROUPS: DiaryTagGroup[] = [
  {
    id: 'daily',
    label: '日常生活',
    tags: [
      '小确幸',
      '碎碎念',
      '治愈瞬间',
      '慢生活',
      '晒太阳',
      '散步',
      '发呆',
      '早睡早起',
      '独处',
      '仪式感',
    ],
  },
  {
    id: 'fun',
    label: '吃喝玩乐',
    tags: [
      '美食',
      '探店',
      '咖啡奶茶',
      '做饭日记',
      '小聚',
      '电影剧集',
      '听歌',
      '看书',
      '游戏',
      '旅行出行',
      '拍照打卡',
    ],
  },
  {
    id: 'growth',
    label: '成长自律',
    tags: [
      '攒钱',
      '自律',
      '运动健身',
      '学习充电',
      '工作复盘',
      '灵感闪现',
      '目标达成',
      '断舍离',
    ],
  },
  {
    id: 'love',
    label: '情感陪伴',
    tags: [
      '恋爱日常',
      '家人温暖',
      '友情万岁',
      '撸猫撸狗',
      '纪念日',
      '节日快乐',
      '感恩',
      '情绪释放',
      '给自己加油',
    ],
  },
];

export const DIARY_PRESET_TAGS = DIARY_TAG_GROUPS.flatMap((g) => g.tags);

const WEEK_CN = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];

const SCHEDULE_CATEGORIES: Array<{
  id: ScheduleCategory;
  label: string;
  color: string;
}> = [
  { id: 'life', label: '生活', color: '#0EA5E9' },
  { id: 'work', label: '工作', color: '#6366F1' },
  { id: 'health', label: '健康', color: '#10B981' },
  { id: 'finance', label: '财务', color: '#F59E0B' },
  { id: 'travel', label: '出行', color: '#EC4899' },
];

const REMIND_BEFORE_OPTIONS = [
  { mins: 0, label: '准点' },
  { mins: 10, label: '提前10分' },
  { mins: 30, label: '提前30分' },
  { mins: 60, label: '提前1小时' },
];

function isDiaryFilled(note?: DailyReviewNote): boolean {
  if (!note) return false;
  return Boolean(
    note.reflection?.trim() ||
      note.diaryTitle?.trim() ||
      (note.diaryTags && note.diaryTags.length > 0)
  );
}

function getWeekdayLabel(dateKey: string): string {
  const d = new Date(`${dateKey}T12:00:00`);
  if (Number.isNaN(d.getTime())) return '';
  return WEEK_CN[d.getDay()] || '';
}

interface CalendarDayDiaryPanelProps {
  dateKey: string;
  note: DailyReviewNote;
  allNotes?: Record<string, DailyReviewNote>;
  dayTransactions?: Transaction[];
  daySchedules?: ScheduleItem[];
  currencySymbol?: string;
  onSaveNote: (note: DailyReviewNote) => void;
  onDeleteNote?: (dateKey: string) => void;
  onJumpToDate?: (dateKey: string) => void;
  onNotify?: (msg: string) => void;
}

export const CalendarDayDiaryPanel: React.FC<CalendarDayDiaryPanelProps> = ({
  dateKey,
  note,
  allNotes = {},
  dayTransactions = [],
  currencySymbol = '¥',
  onSaveNote,
  onDeleteNote,
  onJumpToDate,
  onNotify,
}) => {
  const legacyTitle = note.diaryTitle?.trim() || '';
  const legacyTags = note.diaryTags || [];
  const hasContent = isDiaryFilled(note);

  // 已保存过随记默认呈极简便利贴卡（轻点即改），空白日期直接进入 3 秒速记输入态
  const [editing, setEditing] = useState<boolean>(() => !hasContent);
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [moodFilter, setMoodFilter] = useState<'all' | DiaryMood>('all');
  const [confirmClear, setConfirmClear] = useState(false);
  const [confirmArchiveDeleteKey, setConfirmArchiveDeleteKey] = useState<string | null>(null);
  const [justSaved, setJustSaved] = useState(false);

  const savedTimerRef = useRef<number | null>(null);

  useEffect(() => {
    setEditing(!isDiaryFilled(note));
    setConfirmClear(false);
    // 仅切换日期时重置模式，编辑过程中保持编辑态
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dateKey]);

  useEffect(() => {
    return () => {
      if (savedTimerRef.current) window.clearTimeout(savedTimerRef.current);
    };
  }, []);

  const updateNote = (patch: Partial<DailyReviewNote>) => {
    setConfirmClear(false);
    onSaveNote({
      ...note,
      ...patch,
      dateKey,
      updatedAt: Date.now(),
    });
    setJustSaved(true);
    if (savedTimerRef.current) window.clearTimeout(savedTimerRef.current);
    savedTimerRef.current = window.setTimeout(() => setJustSaved(false), 1500);
  };

  const handleManualSave = () => {
    if (!isDiaryFilled(note)) {
      onNotify?.('先随手记两句话再保存便利贴哦');
      return;
    }
    onSaveNote({
      ...note,
      dateKey,
      updatedAt: Date.now(),
    });
    setJustSaved(true);
    setConfirmClear(false);
    setEditing(false);
    onNotify?.('已贴好本条随记 ✓');
  };

  const handleClearDiary = () => {
    setConfirmClear(true);
  };

  const executeClearDiary = () => {
    setConfirmClear(false);
    if (onDeleteNote) {
      onDeleteNote(dateKey);
    } else {
      onSaveNote({
        dateKey,
        mood: 'steady',
        diaryTitle: '',
        reflection: '',
        diaryTags: [],
        updatedAt: 0,
      });
    }
    setEditing(true);
    onNotify?.('已撕下当日随记');
  };

  // 汇总全部历史随记（倒序）
  const archiveEntries = useMemo(() => {
    const merged: Record<string, DailyReviewNote> = { ...allNotes, [dateKey]: note };
    return Object.values(merged)
      .filter((item) => isDiaryFilled(item))
      .sort((a, b) => b.dateKey.localeCompare(a.dateKey));
  }, [allNotes, dateKey, note]);

  const filteredArchive = useMemo(() => {
    const kw = searchQuery.trim().toLowerCase();
    return archiveEntries.filter((item) => {
      if (moodFilter !== 'all' && item.mood !== moodFilter) return false;
      if (!kw) return true;
      const hay = [
        item.dateKey,
        item.diaryTitle || '',
        item.reflection || '',
        ...(item.diaryTags || []),
        getHolidayInfo(item.dateKey)?.fullName || '',
      ]
        .join(' ')
        .toLowerCase();
      return hay.includes(kw);
    });
  }, [archiveEntries, searchQuery, moodFilter]);

  const curMood = getMoodMeta(note.mood);
  const quickMoodList = useMemo(() => {
    const base = STICKY_QUICK_MOODS.map((id) => getMoodMeta(id));
    if (!STICKY_QUICK_MOODS.includes(curMood.id)) {
      return [curMood, ...base.slice(0, 5)];
    }
    return base;
  }, [curMood]);

  const dayExpenseSum = useMemo(
    () => dayTransactions.filter((t) => t.type === 'expense').reduce((s, t) => s + t.amount, 0),
    [dayTransactions]
  );
  const dayIncomeSum = useMemo(
    () => dayTransactions.filter((t) => t.type === 'income').reduce((s, t) => s + t.amount, 0),
    [dayTransactions]
  );

  return (
    <div className="space-y-2">
      {/* 顶部单行极简栏：左侧 6 个轻巧心情徽章 + 右侧「随记本(N)」 */}
      <div className="flex items-center justify-between gap-1.5">
        <div className="flex items-center gap-1 overflow-x-auto no-scrollbar py-0.5 flex-1">
          {quickMoodList.map((m) => {
            const active = note.mood === m.id;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => updateNote({ mood: m.id })}
                className="h-7 pl-1 pr-2 rounded-full text-[10.5px] font-semibold inline-flex items-center gap-1 shrink-0 cursor-pointer transition-all active:scale-95"
                style={{
                  background: active ? `${m.color}20` : 'var(--bg-input)',
                  color: active ? m.color : 'var(--text-secondary)',
                  border: `1px solid ${active ? m.color : 'var(--border-subtle)'}`,
                }}
                title={m.label}
              >
                <HandDrawnMoodIcon mood={m.id} size={20} />
                {active && <span>{m.shortLabel}</span>}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => setArchiveOpen(true)}
          className="px-2.5 py-1 rounded-xl text-[10.5px] font-semibold inline-flex items-center gap-1 cursor-pointer active:scale-95 transition-transform whitespace-nowrap shrink-0"
          style={{
            background: 'color-mix(in srgb, var(--neon-primary) 13%, var(--bg-input))',
            color: 'var(--neon-primary)',
            border: '1px solid var(--border-strong)',
          }}
        >
          <BookOpen size={11} />
          随记本({archiveEntries.length})
        </button>
      </div>

      {/* ===================== 3 秒极简便利贴主体 ===================== */}
      {!editing && hasContent ? (
        <div
          role="button"
          tabIndex={0}
          onClick={() => setEditing(true)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') setEditing(true);
          }}
          className="motion-panel relative p-3 pl-4 rounded-2xl space-y-2 cursor-pointer transition-all overflow-hidden"
          style={{
            background: `color-mix(in srgb, ${curMood.color} 6%, var(--bg-input))`,
            border: `1px solid color-mix(in srgb, ${curMood.color} 26%, var(--border-subtle))`,
          }}
        >
          {/* 左侧便签彩条 */}
          <div
            className="absolute top-2.5 bottom-2.5 left-1.5 w-[3px] rounded-full"
            style={{ background: curMood.color }}
          />

          <div className="flex items-center justify-between gap-2">
            <span
              className="inline-flex items-center gap-1 text-[10.5px] font-bold"
              style={{ color: curMood.color }}
            >
              <StickyNote size={11} />
              <HandDrawnMoodIcon mood={curMood.id} size={18} />
              <span>
                {curMood.label}
                {legacyTitle ? ` · ${legacyTitle}` : ''}
              </span>
            </span>
            <span className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
              轻点即改
            </span>
          </div>

          {note.reflection.trim() && (
            <div
              className="text-xs leading-[1.7] whitespace-pre-wrap break-words"
              style={{ color: 'var(--text-primary)' }}
            >
              {note.reflection}
            </div>
          )}

          {legacyTags.length > 0 && (
            <div className="flex items-center gap-1 flex-wrap">
              {legacyTags.map((t) => (
                <span
                  key={t}
                  className="px-1.5 py-0.5 rounded-full text-[9.5px]"
                  style={{
                    background: 'var(--bg-card-solid)',
                    color: 'var(--text-muted)',
                  }}
                >
                  #{t}
                </span>
              ))}
            </div>
          )}

          <div
            className="pt-1.5 flex items-center justify-between gap-2 text-[10px]"
            style={{
              borderTop: '1px dashed var(--border-subtle)',
              color: 'var(--text-muted)',
            }}
          >
            <div className="flex items-center gap-1.5 tabular-nums truncate">
              <span>{note.reflection.length} 字</span>
              {dayTransactions.length > 0 && (
                <span>
                  · 当日
                  {dayExpenseSum > 0 ? ` 支-${currencySymbol}${dayExpenseSum.toFixed(2)}` : ''}
                  {dayIncomeSum > 0 ? ` 收+${currencySymbol}${dayIncomeSum.toFixed(2)}` : ''}
                </span>
              )}
            </div>

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                handleClearDiary();
              }}
              className="px-2 py-0.5 rounded-lg text-[10px] font-semibold inline-flex items-center gap-0.5 cursor-pointer shrink-0"
              style={{
                background: 'var(--bg-card-solid)',
                color: 'var(--neon-expense)',
              }}
            >
              <Trash2 size={10} />
              删除
            </button>
          </div>
        </div>
      ) : (
        /* 3 秒速记输入便利贴 */
        <div
          className="motion-panel relative rounded-2xl p-2.5 pl-3.5 space-y-2 overflow-hidden"
          style={{
            background: `color-mix(in srgb, ${curMood.color} 5%, var(--bg-input))`,
            border: `1px solid color-mix(in srgb, ${curMood.color} 28%, var(--border-subtle))`,
          }}
        >
          <div
            className="absolute top-2.5 bottom-2.5 left-1.5 w-[3px] rounded-full"
            style={{ background: curMood.color }}
          />

          <textarea
            rows={3}
            value={note.reflection}
            onChange={(e) => updateNote({ reflection: e.target.value })}
            onInput={(e) => updateNote({ reflection: e.currentTarget.value })}
            placeholder="3 秒随手记一句今日消费备忘、灵感或碎碎念（深度长文与插图请切顶部「日记」绘本）..."
            className="w-full px-1 py-0.5 text-xs leading-[1.7] outline-none resize-none bg-transparent"
            style={{ color: 'var(--text-primary)' }}
          />

          <div
            className="pt-1.5 flex items-center justify-between gap-2 flex-wrap"
            style={{ borderTop: '1px dashed var(--border-subtle)' }}
          >
            <div className="flex items-center gap-1.5 text-[10px] min-w-0" style={{ color: 'var(--text-muted)' }}>
              <span>{note.reflection.length} 字</span>
              {justSaved ? (
                <span className="inline-flex items-center gap-0.5 font-semibold" style={{ color: 'var(--neon-income)' }}>
                  <Check size={10} />
                  已保存
                </span>
              ) : note.updatedAt > 0 ? (
                <span className="truncate">
                  ·{' '}
                  {new Date(note.updatedAt).toLocaleTimeString('zh-CN', {
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </span>
              ) : (
                <span>· 极简便利贴</span>
              )}
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {hasContent && (
                <button
                  type="button"
                  onClick={handleClearDiary}
                  className="px-2.5 py-1 rounded-xl text-[10.5px] font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors"
                  style={{
                    background: 'var(--bg-card-solid)',
                    color: 'var(--neon-expense)',
                    border: '1px solid color-mix(in srgb, var(--neon-expense) 30%, transparent)',
                  }}
                >
                  <Trash2 size={10.5} />
                  <span>删除</span>
                </button>
              )}

              <button
                type="button"
                onClick={handleManualSave}
                className="px-3 py-1 rounded-xl text-[10.5px] font-bold inline-flex items-center gap-1 cursor-pointer active:scale-95 transition-transform"
                style={{
                  background: 'var(--neon-primary)',
                  color: 'var(--on-neon-primary)',
                }}
              >
                <Save size={10.5} />
                <span>保存随记</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ===================== 全部历史「时光随记本」全屏抽屉 ===================== */}
      {archiveOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div className="sheet-backdrop" onClick={() => setArchiveOpen(false)}>
          <div
            className="sheet-panel max-h-[84vh] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div
              className="flex items-center justify-between px-4 pt-4 pb-3 shrink-0"
              style={{ borderBottom: '1px solid var(--border-subtle)' }}
            >
              <div>
                <div className="text-sm font-bold flex items-center gap-1.5" style={{ color: 'var(--text-primary)' }}>
                  <BookOpen size={15} style={{ color: 'var(--neon-primary)' }} />
                  时光随记本
                  <span className="text-[11px] font-semibold" style={{ color: 'var(--text-muted)' }}>
                    ({archiveEntries.length} 条)
                  </span>
                </div>
                <div className="text-[10.5px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
                  点任意一条便利贴直接定位到日历对应日期
                </div>
              </div>
              <button
                type="button"
                onClick={() => setArchiveOpen(false)}
                className="p-2 rounded-full cursor-pointer"
                style={{ background: 'var(--bg-input)', color: 'var(--text-secondary)' }}
              >
                <X size={16} />
              </button>
            </div>

            {/* 搜索框 + 心情筛选 */}
            <div
              className="px-4 py-2.5 space-y-2 shrink-0"
              style={{ borderBottom: '1px solid var(--border-subtle)' }}
            >
              <div
                className="flex items-center gap-2 px-3 py-2 rounded-xl"
                style={{
                  background: 'var(--bg-input)',
                  border: '1px solid var(--border-subtle)',
                }}
              >
                <Search size={13} style={{ color: 'var(--text-muted)' }} />
                <input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="搜索随记正文、日期或节日..."
                  className="flex-1 text-xs outline-none bg-transparent"
                  style={{ color: 'var(--text-primary)' }}
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="p-0.5 cursor-pointer"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    <X size={12} />
                  </button>
                )}
              </div>

              <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 no-scrollbar">
                <button
                  type="button"
                  onClick={() => setMoodFilter('all')}
                  className="px-2.5 py-1 rounded-full text-[10.5px] font-semibold shrink-0 cursor-pointer"
                  style={{
                    background: moodFilter === 'all' ? 'var(--neon-primary)' : 'var(--bg-input)',
                    color: moodFilter === 'all' ? 'var(--on-neon-primary)' : 'var(--text-secondary)',
                  }}
                >
                  全部心情
                </button>
                {DIARY_MOOD_CATALOG.map((m) => {
                  const active = moodFilter === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setMoodFilter(m.id)}
                      className="pl-1.5 pr-2.5 py-1 rounded-full text-[10.5px] font-semibold inline-flex items-center gap-1 shrink-0 cursor-pointer"
                      style={{
                        background: active ? `${m.color}22` : 'var(--bg-input)',
                        color: active ? m.color : 'var(--text-secondary)',
                        border: `1px solid ${active ? m.color : 'transparent'}`,
                      }}
                    >
                      <HandDrawnMoodIcon mood={m.id} size={16} />
                      <span>{m.shortLabel}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 倒序时间轴随记流 */}
            <div className="p-4 overflow-y-auto space-y-2.5 flex-1">
              {filteredArchive.length === 0 ? (
                <div
                  className="py-10 text-center rounded-2xl text-xs space-y-1.5"
                  style={{
                    background: 'var(--bg-input)',
                    color: 'var(--text-muted)',
                    border: '1px dashed var(--border-subtle)',
                  }}
                >
                  <div>{archiveEntries.length === 0 ? '还没有贴过便利贴随记哦' : '没有匹配筛选条件的随记'}</div>
                  <div className="text-[10.5px]">
                    {archiveEntries.length === 0
                      ? '在日历下方随手写一句今天的小事就能立刻贴上'
                      : '换个关键词或心情筛选试试'}
                  </div>
                </div>
              ) : (
                filteredArchive.map((entry) => {
                  const mMeta = getMoodMeta(entry.mood);
                  const hol = getHolidayInfo(entry.dateKey);
                  const isCurrent = entry.dateKey === dateKey;

                  return (
                    <div
                      key={entry.dateKey}
                      role="button"
                      tabIndex={0}
                      onClick={() => {
                        setArchiveOpen(false);
                        setConfirmArchiveDeleteKey(null);
                        onJumpToDate?.(entry.dateKey);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          setArchiveOpen(false);
                          setConfirmArchiveDeleteKey(null);
                          onJumpToDate?.(entry.dateKey);
                        }
                      }}
                      className="w-full text-left p-3.5 rounded-2xl space-y-1.5 cursor-pointer transition-all active:scale-[0.99]"
                      style={{
                        background: 'var(--bg-input)',
                        border: `1px solid ${
                          isCurrent ? 'var(--neon-primary)' : 'var(--border-subtle)'
                        }`,
                      }}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 flex-wrap min-w-0">
                          <span
                            className="text-xs font-extrabold tabular-nums"
                            style={{ color: 'var(--neon-primary)' }}
                          >
                            {entry.dateKey}
                          </span>
                          <span className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                            {getWeekdayLabel(entry.dateKey)}
                          </span>
                          {hol && (
                            <span
                              className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-[9.5px] font-semibold"
                              style={{
                                background: 'color-mix(in srgb, var(--neon-warn) 16%, transparent)',
                                color: 'var(--neon-warn)',
                              }}
                            >
                              <PartyPopper size={9} />
                              {hol.shortName}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <span
                            className="pl-1 pr-2 py-0.5 rounded-full text-[9.5px] font-semibold inline-flex items-center gap-1"
                            style={{ background: `${mMeta.color}1F`, color: mMeta.color }}
                          >
                            <HandDrawnMoodIcon mood={entry.mood} size={15} />
                            <span>{mMeta.shortLabel}</span>
                          </span>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setConfirmArchiveDeleteKey(entry.dateKey);
                            }}
                            className="px-1.5 py-0.5 rounded-lg text-[9.5px] font-semibold inline-flex items-center gap-0.5 cursor-pointer"
                            style={{
                              background: 'var(--bg-card-solid)',
                              color: 'var(--neon-expense)',
                            }}
                            title="删除该条随记"
                          >
                            <Trash2 size={10} />
                          </button>
                        </div>
                      </div>

                      {entry.diaryTitle?.trim() && (
                        <div
                          className="text-xs font-bold truncate"
                          style={{ color: 'var(--text-primary)' }}
                        >
                          {entry.diaryTitle}
                        </div>
                      )}

                      {entry.reflection?.trim() && (
                        <div
                          className="text-[11.5px] leading-relaxed line-clamp-3 whitespace-pre-wrap"
                          style={{ color: 'var(--text-secondary)' }}
                        >
                          {entry.reflection}
                        </div>
                      )}

                      {entry.diaryTags && entry.diaryTags.length > 0 && (
                        <div className="flex items-center gap-1 flex-wrap pt-0.5">
                          {entry.diaryTags.map((t) => (
                            <span
                              key={t}
                              className="px-1.5 py-0.5 rounded-full text-[9.5px]"
                              style={{
                                background: 'var(--bg-card-solid)',
                                color: 'var(--text-muted)',
                              }}
                            >
                              #{t}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>,
        document.body
      )}

      <SafeDeleteModal
        open={confirmClear}
        title="确定要撕下这条随记吗？"
        targetSummary={`${dateKey} 随记便利贴`}
        description="撕下后当日随记内容将被永久清除，无法找回。"
        onCancel={() => setConfirmClear(false)}
        onConfirm={executeClearDiary}
      />

      <SafeDeleteModal
        open={Boolean(confirmArchiveDeleteKey)}
        title="确定要删除这条历史随记吗？"
        targetSummary={confirmArchiveDeleteKey ? `${confirmArchiveDeleteKey} 随记记录` : undefined}
        description="删除后该日期的随记便利贴将永久移除。"
        onCancel={() => setConfirmArchiveDeleteKey(null)}
        onConfirm={() => {
          const targetKey = confirmArchiveDeleteKey;
          setConfirmArchiveDeleteKey(null);
          if (!targetKey) return;
          if (onDeleteNote) {
            onDeleteNote(targetKey);
          } else {
            onSaveNote({
              dateKey: targetKey,
              mood: 'steady',
              diaryTitle: '',
              reflection: '',
              diaryTags: [],
              updatedAt: 0,
            });
          }
          onNotify?.(`已删除 ${targetKey} 随记`);
        }}
      />
    </div>
  );
};

interface CalendarDaySchedulePanelProps {
  dateKey: string;
  schedules: ScheduleItem[];
  resetSignal?: number;
  onAddSchedule: (item: Omit<ScheduleItem, 'id' | 'createdAt' | 'updatedAt'>) => void;
  onToggleSchedule: (id: string) => void;
  onDeleteSchedule: (id: string) => void;
}

export const CalendarDaySchedulePanel: React.FC<CalendarDaySchedulePanelProps> = ({
  dateKey,
  schedules,
  resetSignal = 0,
  onAddSchedule,
  onToggleSchedule,
  onDeleteSchedule,
}) => {
  const todayKey = formatDateKey(Date.now());
  const isPastDay = dateKey < todayKey;
  const isFutureDay = dateKey > todayKey;

  const [formOpen, setFormOpen] = useState(false);
  const [pendingDeleteSchedule, setPendingDeleteSchedule] = useState<ScheduleItem | null>(null);

  // 切离当前栏位返回时，自动收起新增行程表单
  useEffect(() => {
    if (resetSignal > 0) {
      setFormOpen(false);
    }
  }, [resetSignal]);
  const [timeStr, setTimeStr] = useState(() => {
    if (isPastDay) return '14:00';
    const d = new Date(Date.now() + 3600_000);
    return `${String(d.getHours()).padStart(2, '0')}:00`;
  });
  const [title, setTitle] = useState('');
  const titleInputRef = useRef<HTMLInputElement | null>(null);
  const [note, setNote] = useState('');
  const [category, setCategory] = useState<ScheduleCategory>('life');
  const [remindMode, setRemindMode] = useState<ScheduleRemindMode>(isPastDay ? 'none' : 'notify');
  const [remindBeforeMinutes, setRemindBeforeMinutes] = useState(10);

  // 判断当前表单填的日期+时间是不是未来时刻（如果是今天，未到的时刻也支持设提醒/闹钟！）
  const isTargetInFuture = useMemo(() => {
    if (isPastDay) return false;
    if (isFutureDay) return true;
    return computeScheduleTriggerAtMs(dateKey, timeStr, 0) > Date.now() + 5000;
  }, [dateKey, timeStr, isPastDay, isFutureDay]);

  const dayList = useMemo(
    () =>
      schedules
        .filter((s) => s.dateKey === dateKey)
        .sort((a, b) => a.timeStr.localeCompare(b.timeStr)),
    [schedules, dateKey]
  );

  const handleSubmit = () => {
    const cleanTitle = (titleInputRef.current?.value || title).trim();
    if (!cleanTitle) return;
    const effectiveRemind: ScheduleRemindMode = isTargetInFuture ? remindMode : 'none';
    onAddSchedule({
      dateKey,
      timeStr: timeStr || '09:00',
      title: cleanTitle,
      note: note.trim() || undefined,
      category,
      completed: isPastDay, // 过去的足迹默认标记为已发生
      remindMode: effectiveRemind,
      remindBeforeMinutes: effectiveRemind === 'none' ? 0 : remindBeforeMinutes,
    });
    setTitle('');
    if (titleInputRef.current) titleInputRef.current.value = '';
    setNote('');
    setFormOpen(false);
  };

  return (
    <div className="space-y-2.5">
      {/* 过去足迹 vs 未来行程 状态引导头 */}
      <div className="flex items-center justify-between gap-2">
        <div className="text-[11px] font-medium" style={{ color: 'var(--text-muted)' }}>
          {isPastDay
            ? '🕰️ 过去时光足迹 · 记录那天做了什么'
            : isFutureDay
            ? '⏰ 未来行程计划 · 可设通知或响铃闹钟'
            : '✨ 今日行程安排 · 未到时间支持通知/闹钟'}
        </div>
        <button
          type="button"
          onClick={() => {
            setRemindMode(isPastDay ? 'none' : 'notify');
            setFormOpen((v) => !v);
          }}
          className="px-2.5 py-1 rounded-xl text-[11px] font-bold flex items-center gap-1 cursor-pointer shrink-0 active:scale-95 transition-transform"
          style={{
            background: formOpen ? 'var(--bg-input)' : 'var(--neon-primary)',
            color: formOpen ? 'var(--text-secondary)' : 'var(--on-neon-primary)',
          }}
        >
          <Plus size={12} />
          <span>{formOpen ? '收起' : isPastDay ? '记足迹' : '加行程'}</span>
        </button>
      </div>

      {/* 按需展开的新增表单（平时收起不占空间） */}
      {formOpen && (
        <div
          className="motion-expand p-3 rounded-2xl space-y-2.5"
          style={{
            background: 'var(--bg-input)',
            border: '1px solid var(--border-strong)',
          }}
        >
          <div className="grid grid-cols-[100px_1fr] gap-2">
            <input
              type="time"
              value={timeStr}
              onChange={(e) => setTimeStr(e.target.value)}
              className="px-2.5 py-2 rounded-xl text-xs font-semibold tabular-nums outline-none"
              style={{
                background: 'var(--bg-card-solid)',
                color: 'var(--text-primary)',
                border: '1px solid var(--border-subtle)',
              }}
            />
            <input
              ref={titleInputRef}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              onInput={(e) => setTitle(e.currentTarget.value)}
              onCompositionUpdate={(e) => setTitle(e.currentTarget.value)}
              onCompositionEnd={(e) => setTitle(e.currentTarget.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  handleSubmit();
                }
              }}
              placeholder={isPastDay ? '那天干了什么？（如：和朋友聚餐）' : '安排什么事？（如：牙医复诊 / 交房租）'}
              className="px-3 py-2 rounded-xl text-xs outline-none"
              style={{
                background: 'var(--bg-card-solid)',
                color: 'var(--text-primary)',
                border: '1px solid var(--border-subtle)',
              }}
              autoFocus
            />
          </div>

          <input
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="补充地点或备注（选填）..."
            className="w-full px-3 py-1.5 rounded-xl text-[11px] outline-none"
            style={{
              background: 'var(--bg-card-solid)',
              color: 'var(--text-primary)',
              border: '1px solid var(--border-subtle)',
            }}
          />

          {/* 分类胶囊 */}
          <div className="flex items-center gap-1.5 flex-wrap">
            {SCHEDULE_CATEGORIES.map((c) => {
              const active = category === c.id;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setCategory(c.id)}
                  className="px-2.5 py-1 rounded-full text-[10.5px] font-semibold cursor-pointer"
                  style={{
                    background: active ? `${c.color}22` : 'var(--bg-card-solid)',
                    color: active ? c.color : 'var(--text-secondary)',
                    border: `1px solid ${active ? c.color : 'var(--border-subtle)'}`,
                  }}
                >
                  {c.label}
                </button>
              );
            })}
          </div>

          {/* 仅当为未来时间时才展示提醒/闹钟设置（过去日期自动隐藏，零干扰！） */}
          {isTargetInFuture && (
            <div
              className="pt-2 space-y-2"
              style={{ borderTop: '1px dashed var(--border-subtle)' }}
            >
              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    { id: 'none', label: '不提醒', icon: BellOff, color: 'var(--text-secondary)' },
                    { id: 'notify', label: '系统通知', icon: Bell, color: '#0EA5E9' },
                    { id: 'alarm', label: '闹钟响铃', icon: AlarmClock, color: '#E11D48' },
                  ] as const
                ).map((opt) => {
                  const Icon = opt.icon;
                  const active = remindMode === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setRemindMode(opt.id)}
                      className="py-1.5 px-1.5 rounded-xl text-[11px] font-semibold flex items-center justify-center gap-1 cursor-pointer"
                      style={{
                        background: active
                          ? opt.id === 'none'
                            ? 'var(--bg-card-solid)'
                            : `color-mix(in srgb, ${opt.color} 16%, var(--bg-card-solid))`
                          : 'var(--bg-card-solid)',
                        color: active ? opt.color : 'var(--text-muted)',
                        border: `1px solid ${active ? opt.color : 'var(--border-subtle)'}`,
                      }}
                    >
                      <Icon size={12} />
                      <span>{opt.label}</span>
                    </button>
                  );
                })}
              </div>

              {remindMode !== 'none' && (
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="text-[10.5px]" style={{ color: 'var(--text-muted)' }}>
                    提醒时间：
                  </span>
                  {REMIND_BEFORE_OPTIONS.map((opt) => {
                    const active = remindBeforeMinutes === opt.mins;
                    return (
                      <button
                        key={opt.mins}
                        type="button"
                        onClick={() => setRemindBeforeMinutes(opt.mins)}
                        className="px-2 py-0.5 rounded-lg text-[10.5px] font-medium cursor-pointer"
                        style={{
                          background: active
                            ? 'color-mix(in srgb, var(--neon-primary) 16%, var(--bg-card-solid))'
                            : 'var(--bg-card-solid)',
                          color: active ? 'var(--neon-primary)' : 'var(--text-secondary)',
                          border: `1px solid ${active ? 'var(--neon-primary)' : 'var(--border-subtle)'}`,
                        }}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={handleSubmit}
            className="w-full py-2 rounded-xl text-xs font-bold cursor-pointer"
            style={{
              background: 'linear-gradient(135deg, var(--neon-primary), var(--neon-secondary))',
              color: 'var(--on-neon-primary)',
              opacity: title.trim() ? 1 : 0.7,
            }}
          >
            {isPastDay
              ? '保存这条时光足迹'
              : isTargetInFuture && remindMode === 'alarm'
              ? '保存行程并设好闹钟提醒 ⏰'
              : isTargetInFuture && remindMode === 'notify'
              ? '保存行程并开启系统通知 🔔'
              : '保存这条行程'}
          </button>
        </div>
      )}

      {/* 当日时间轴列表 */}
      {dayList.length === 0 ? (
        <div
          className="py-5 text-center rounded-2xl text-xs"
          style={{
            background: 'var(--bg-input)',
            color: 'var(--text-muted)',
            border: '1px dashed var(--border-subtle)',
          }}
        >
          {isPastDay
            ? '这一天还没记录足迹，点右上角「+ 记足迹」记下当时干了什么'
            : '这一天还没有行程安排，点右上角「+ 加行程」可设通知或闹钟提醒'}
        </div>
      ) : (
        <div className="space-y-1.5">
          {dayList.map((item) => {
            const cat = SCHEDULE_CATEGORIES.find((c) => c.id === item.category) || SCHEDULE_CATEGORIES[0];
            const triggerMs = computeScheduleTriggerAtMs(
              item.dateKey,
              item.timeStr,
              item.remindBeforeMinutes
            );
            const isUpcomingReminder =
              !item.completed && item.remindMode !== 'none' && triggerMs > Date.now();

            return (
              <div
                key={item.id}
                className="px-3 py-2.5 rounded-2xl flex items-center gap-2.5"
                style={{
                  background: 'var(--bg-input)',
                  border: `1px solid ${
                    isUpcomingReminder && item.remindMode === 'alarm'
                      ? 'color-mix(in srgb, #E11D48 35%, transparent)'
                      : 'var(--border-subtle)'
                  }`,
                }}
              >
                <button
                  type="button"
                  onClick={() => onToggleSchedule(item.id)}
                  className="shrink-0 cursor-pointer"
                  style={{ color: item.completed ? 'var(--neon-income)' : 'var(--text-muted)' }}
                  title={item.completed ? '标记为未完成' : '标记为已完成'}
                >
                  {item.completed ? <CheckCircle2 size={17} /> : <Circle size={17} />}
                </button>

                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span
                      className="text-[11px] font-bold tabular-nums inline-flex items-center gap-0.5"
                      style={{ color: 'var(--neon-primary)' }}
                    >
                      <Clock size={10} />
                      {item.timeStr}
                    </span>
                    <span
                      className="px-1.5 py-0.5 rounded text-[9.5px] font-semibold"
                      style={{ background: `${cat.color}1F`, color: cat.color }}
                    >
                      {cat.label}
                    </span>
                    <span
                      className={`text-xs font-semibold truncate ${item.completed ? 'line-through opacity-60' : ''}`}
                      style={{ color: 'var(--text-primary)' }}
                    >
                      {item.title}
                    </span>
                  </div>
                  {item.note && (
                    <div className="text-[10.5px] truncate mt-0.5" style={{ color: 'var(--text-muted)' }}>
                      {item.note}
                    </div>
                  )}
                </div>

                {item.remindMode !== 'none' && !isPastDay && (
                  <span
                    className="px-1.5 py-0.5 rounded-lg text-[9.5px] font-semibold flex items-center gap-0.5 shrink-0 whitespace-nowrap"
                    style={{
                      background:
                        item.remindMode === 'alarm'
                          ? 'color-mix(in srgb, #E11D48 15%, transparent)'
                          : 'color-mix(in srgb, #0EA5E9 15%, transparent)',
                      color: item.remindMode === 'alarm' ? '#E11D48' : '#0284C7',
                      opacity: isUpcomingReminder ? 1 : 0.45,
                    }}
                  >
                    {item.remindMode === 'alarm' ? <AlarmClock size={10} /> : <Bell size={10} />}
                    <span>
                      {item.remindBeforeMinutes > 0
                        ? `前${item.remindBeforeMinutes}分`
                        : item.remindMode === 'alarm'
                        ? '闹钟'
                        : '通知'}
                    </span>
                  </span>
                )}

                <button
                  type="button"
                  onClick={() => setPendingDeleteSchedule(item)}
                  className="p-1 rounded-lg cursor-pointer shrink-0 opacity-65 hover:opacity-100"
                  style={{ color: 'var(--neon-expense)' }}
                  title="删除行程"
                >
                  <Trash2 size={13} />
                </button>
              </div>
            );
          })}
        </div>
      )}

      <SafeDeleteModal
        open={Boolean(pendingDeleteSchedule)}
        title="确定要删除这条行程安排吗？"
        targetSummary={
          pendingDeleteSchedule
            ? `${pendingDeleteSchedule.dateKey} ${pendingDeleteSchedule.timeStr} · ${pendingDeleteSchedule.title}`
            : undefined
        }
        description="删除后关联的系统通知或闹钟提醒也会一并取消。"
        onCancel={() => setPendingDeleteSchedule(null)}
        onConfirm={() => {
          if (pendingDeleteSchedule) {
            onDeleteSchedule(pendingDeleteSchedule.id);
          }
          setPendingDeleteSchedule(null);
        }}
      />
    </div>
  );
};
