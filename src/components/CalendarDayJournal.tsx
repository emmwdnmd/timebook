import React, { useMemo, useState } from 'react';
import {
  AlarmClock,
  Bell,
  BellOff,
  CheckCircle2,
  Circle,
  Clock,
  Plus,
  Trash2,
} from 'lucide-react';
import {
  DailyReviewNote,
  DiaryWeather,
  ScheduleCategory,
  ScheduleItem,
  ScheduleRemindMode,
} from '../types/ledger';
import { formatDateKey } from '../services/reviewEngine';
import { computeScheduleTriggerAtMs } from '../services/nativeBridge';

const WEATHER_OPTIONS: Array<{ id: DiaryWeather; emoji: string; label: string }> = [
  { id: 'sunny', emoji: '☀️', label: '晴朗' },
  { id: 'cloudy', emoji: '⛅', label: '多云' },
  { id: 'rainy', emoji: '🌧️', label: '下雨' },
  { id: 'snowy', emoji: '❄️', label: '下雪' },
  { id: 'night', emoji: '🌙', label: '夜风' },
];

const MOOD_OPTIONS: Array<{
  id: DailyReviewNote['mood'];
  label: string;
  color: string;
}> = [
  { id: 'great', label: '开心充实', color: '#059669' },
  { id: 'steady', label: '平静小确幸', color: '#4F46E5' },
  { id: 'caution', label: '略微忙碌', color: '#D97706' },
  { id: 'overspend', label: '疲惫反思', color: '#E11D48' },
];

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

interface CalendarDayDiaryPanelProps {
  dateKey: string;
  note: DailyReviewNote;
  onSaveNote: (note: DailyReviewNote) => void;
}

export const CalendarDayDiaryPanel: React.FC<CalendarDayDiaryPanelProps> = ({
  dateKey,
  note,
  onSaveNote,
}) => {
  const weather = note.weather || 'sunny';
  const title = note.diaryTitle || '';

  const updateNote = (patch: Partial<DailyReviewNote>) => {
    onSaveNote({
      ...note,
      ...patch,
      dateKey,
      updatedAt: Date.now(),
    });
  };

  return (
    <div className="space-y-2.5">
      {/* 天气 + 心情单行轻量选择 */}
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-1">
          {WEATHER_OPTIONS.map((w) => {
            const active = weather === w.id;
            return (
              <button
                key={w.id}
                type="button"
                onClick={() => updateNote({ weather: w.id })}
                className="px-2 py-1 rounded-xl text-[11px] flex items-center gap-0.5 cursor-pointer transition-all"
                style={{
                  background: active
                    ? 'color-mix(in srgb, var(--neon-primary) 16%, var(--bg-input))'
                    : 'var(--bg-input)',
                  border: `1px solid ${active ? 'var(--neon-primary)' : 'var(--border-subtle)'}`,
                  color: active ? 'var(--neon-primary)' : 'var(--text-secondary)',
                }}
                title={w.label}
              >
                <span>{w.emoji}</span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-1 flex-wrap">
          {MOOD_OPTIONS.map((m) => {
            const active = note.mood === m.id;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => updateNote({ mood: m.id })}
                className="px-2 py-0.5 rounded-full text-[10.5px] font-medium cursor-pointer"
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
      </div>

      {/* 日记标题 */}
      <input
        value={title}
        onChange={(e) => updateNote({ diaryTitle: e.target.value })}
        placeholder={`${dateKey} 日记标题（选填，例如：超开心的一天）`}
        className="w-full px-3 py-2 rounded-xl text-xs font-semibold outline-none"
        style={{
          background: 'var(--bg-input)',
          color: 'var(--text-primary)',
          border: '1px solid var(--border-subtle)',
        }}
      />

      {/* 日记正文 */}
      <textarea
        rows={4}
        value={note.reflection}
        onChange={(e) => updateNote({ reflection: e.target.value })}
        placeholder="写下今天发生的故事、心情、小确幸或消费感悟（实时自动离线保存）..."
        className="w-full p-3 rounded-2xl text-xs leading-relaxed outline-none resize-none"
        style={{
          background: 'var(--bg-input)',
          color: 'var(--text-primary)',
          border: '1px solid var(--border-subtle)',
        }}
      />

      <div className="flex items-center justify-between text-[10px] px-0.5" style={{ color: 'var(--text-muted)' }}>
        <span>{note.reflection.length} 字 · 自动离线保存到本机</span>
        {note.updatedAt > 0 && (
          <span>
            更新于 {new Date(note.updatedAt).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })}
          </span>
        )}
      </div>
    </div>
  );
};

interface CalendarDaySchedulePanelProps {
  dateKey: string;
  schedules: ScheduleItem[];
  onAddSchedule: (item: Omit<ScheduleItem, 'id' | 'createdAt' | 'updatedAt'>) => void;
  onToggleSchedule: (id: string) => void;
  onDeleteSchedule: (id: string) => void;
}

export const CalendarDaySchedulePanel: React.FC<CalendarDaySchedulePanelProps> = ({
  dateKey,
  schedules,
  onAddSchedule,
  onToggleSchedule,
  onDeleteSchedule,
}) => {
  const todayKey = formatDateKey(Date.now());
  const isPastDay = dateKey < todayKey;
  const isFutureDay = dateKey > todayKey;

  const [formOpen, setFormOpen] = useState(false);
  const [timeStr, setTimeStr] = useState(() => {
    if (isPastDay) return '14:00';
    const d = new Date(Date.now() + 3600_000);
    return `${String(d.getHours()).padStart(2, '0')}:00`;
  });
  const [title, setTitle] = useState('');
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
    const cleanTitle = title.trim();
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
          className="p-3 rounded-2xl space-y-2.5"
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
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleSubmit()}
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
            disabled={!title.trim()}
            onClick={handleSubmit}
            className="w-full py-2 rounded-xl text-xs font-bold cursor-pointer disabled:opacity-45"
            style={{
              background: 'linear-gradient(135deg, var(--neon-primary), var(--neon-secondary))',
              color: 'var(--on-neon-primary)',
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
                  onClick={() => onDeleteSchedule(item.id)}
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
    </div>
  );
};
