import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  CalendarRange,
  Camera,
  MessageSquareText,
  RefreshCw,
  Sparkles,
  X,
} from 'lucide-react';
import {
  CurrencyCode,
  DailyReviewNote,
  SavedAiReview,
  ScheduleItem,
  Transaction,
} from '../types/ledger';
import { formatDateKey } from '../services/reviewEngine';
import { DatePickerModal } from './DatePickerModal';
import { hapticLight, hapticSuccess } from '../services/haptics';

interface SmsSyncRangeModalProps {
  open: boolean;
  todayDateKey: string;
  isNativeAndroid: boolean;
  isNativeIOS?: boolean;
  syncing: boolean;
  transactions: Transaction[];
  aiReviews: Record<string, SavedAiReview>;
  dailyNotes?: Record<string, DailyReviewNote>;
  schedules?: ScheduleItem[];
  currencySymbol: string;
  primaryCurrency?: CurrencyCode;
  dailyBudget: number;
  onClose: () => void;
  onSyncSmsRange: (startDateKey: string, endDateKey: string) => void;
  onSyncPendingOnly: () => void;
  onScanLatestScreenshotIOS?: () => void;
}

function shiftDateKey(baseDateKey: string, deltaDays: number): string {
  const [y, m, d] = baseDateKey.split('-').map((n) => Number.parseInt(n, 10));
  const dt = new Date(y || 2026, (m || 1) - 1, d || 1, 12, 0, 0, 0);
  dt.setDate(dt.getDate() + deltaDays);
  return formatDateKey(dt.getTime());
}

function monthStartKey(baseDateKey: string): string {
  return `${baseDateKey.slice(0, 7)}-01`;
}

function countInclusiveDays(startKey: string, endKey: string): number {
  const [a, b] = startKey <= endKey ? [startKey, endKey] : [endKey, startKey];
  const pa = a.split('-').map((n) => Number.parseInt(n, 10));
  const pb = b.split('-').map((n) => Number.parseInt(n, 10));
  const t1 = new Date(pa[0], pa[1] - 1, pa[2], 12, 0, 0).getTime();
  const t2 = new Date(pb[0], pb[1] - 1, pb[2], 12, 0, 0).getTime();
  return Math.max(1, Math.round((t2 - t1) / 86400_000) + 1);
}

/**
 * 流水页刷新/补读短信的日期范围选择弹窗：
 * - 默认精准锁定「仅今天」，防止把早已平掉的古早历史短信全量刷入账本；
 * - 支持一键快捷选段（仅今天 / 近3天 / 近7天 / 本月 / 近30天）或呼出主题日历自由选「从哪天到哪天」。
 */
export const SmsSyncRangeModal: React.FC<SmsSyncRangeModalProps> = ({
  open,
  todayDateKey,
  isNativeAndroid,
  isNativeIOS = false,
  syncing,
  transactions,
  aiReviews,
  dailyNotes,
  schedules,
  currencySymbol,
  primaryCurrency,
  dailyBudget,
  onClose,
  onSyncSmsRange,
  onSyncPendingOnly,
  onScanLatestScreenshotIOS,
}) => {
  const [startKey, setStartKey] = useState(todayDateKey);
  const [endKey, setEndKey] = useState(todayDateKey);
  const [calendarOpen, setCalendarOpen] = useState(false);

  useEffect(() => {
    if (open) {
      // 默认优先定位「仅今天」，彻底避免手滑把很古早的已平旧短信误刷进来
      setStartKey(todayDateKey);
      setEndKey(todayDateKey);
      setCalendarOpen(false);
    }
  }, [open, todayDateKey]);

  const presets = useMemo(
    () => [
      { id: 'today', label: '仅今天', start: todayDateKey, end: todayDateKey },
      { id: '3d', label: '近 3 天', start: shiftDateKey(todayDateKey, -2), end: todayDateKey },
      { id: '7d', label: '近 7 天', start: shiftDateKey(todayDateKey, -6), end: todayDateKey },
      { id: 'month', label: '本月至今', start: monthStartKey(todayDateKey), end: todayDateKey },
      { id: '30d', label: '近 30 天', start: shiftDateKey(todayDateKey, -29), end: todayDateKey },
    ],
    [todayDateKey]
  );

  const [orderedStart, orderedEnd] = startKey <= endKey ? [startKey, endKey] : [endKey, startKey];
  const spanDays = countInclusiveDays(orderedStart, orderedEnd);

  if (!open || typeof document === 'undefined') return null;

  return (
    <>
      {createPortal(
        <div
          className="sheet-backdrop"
          style={{ zIndex: 92 }}
          onClick={(e) => {
            e.stopPropagation();
            onClose();
          }}
        >
          <div className="sheet-panel" onClick={(e) => e.stopPropagation()}>
        {/* 顶栏 */}
        <div
          className="px-4 pt-4 pb-3 flex items-start justify-between gap-2 shrink-0"
          style={{ borderBottom: '1px solid var(--border-subtle)' }}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className="w-9 h-9 rounded-2xl flex items-center justify-center shrink-0"
              style={{
                background: 'color-mix(in srgb, var(--neon-primary) 14%, transparent)',
                color: 'var(--neon-primary)',
              }}
            >
              {isNativeIOS ? <Camera size={18} /> : <MessageSquareText size={18} />}
            </div>
            <div className="min-w-0">
              <div className="text-sm font-bold truncate" style={{ color: 'var(--text-primary)' }}>
                {isNativeIOS ? 'iPhone 离线截屏识账' : '按日期范围同步短信账单'}
              </div>
              <div className="text-[10.5px] truncate mt-0.5" style={{ color: 'var(--text-muted)' }}>
                {isNativeIOS
                  ? '调用 Apple Vision 本机离线识别刚截的账单图，绝不上传云端'
                  : '只读取你选定日期内的短信，不刷古早旧账单（自动去重）'}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-full cursor-pointer shrink-0"
            style={{ background: 'var(--bg-input)', color: 'var(--text-secondary)' }}
          >
            <X size={16} />
          </button>
        </div>

        {/* 内容区 */}
        <div className="p-4 space-y-3.5 overflow-y-auto">
          {isNativeIOS ? (
            <div className="space-y-3">
              <div
                className="p-3.5 rounded-2xl space-y-2"
                style={{
                  background: 'color-mix(in srgb, var(--neon-primary) 9%, var(--bg-input))',
                  border: '1px solid var(--border-strong)',
                }}
              >
                <div className="text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
                  1 秒离线识别相册最新账单截屏
                </div>
                <div className="text-[11px] leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                  在微信、支付宝、美团或银行 App 支付后截一张图，回到这里点下方按钮（或在「设置 → 自动记账」配好敲击背面两下快捷指令），系统内置 Apple Vision 会 100% 离线提取金额与商户并自动去重入账。
                </div>
              </div>
              <div
                className="px-3 py-2 rounded-xl text-[10.5px] leading-relaxed"
                style={{
                  background: 'var(--bg-input)',
                  color: 'var(--text-muted)',
                }}
              >
                💡 提示：因 iOS 系统隐私限制，苹果手机不支持 App 直接读取历史短信，推荐使用「截屏识账 + 敲击背面快捷指令」体验更流畅。
              </div>
            </div>
          ) : (
            <>
              {/* 快捷时间段胶囊 */}
              <div className="space-y-1.5">
                <div className="text-[11px] font-semibold" style={{ color: 'var(--text-secondary)' }}>
                  快捷选择时段
                </div>
                <div className="flex items-center gap-1.5 flex-wrap">
                  {presets.map((p) => {
                    const active = orderedStart === p.start && orderedEnd === p.end;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => {
                          hapticLight();
                          setStartKey(p.start);
                          setEndKey(p.end);
                        }}
                        className="px-3 py-1.5 rounded-full text-[11px] font-bold cursor-pointer transition-all"
                        style={{
                          background: active ? 'var(--neon-primary)' : 'var(--bg-input)',
                          color: active ? 'var(--on-neon-primary)' : 'var(--text-secondary)',
                          border: `1px solid ${active ? 'var(--neon-primary)' : 'var(--border-subtle)'}`,
                        }}
                      >
                        {p.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 精准自定义起止日期卡片（点击弹出主题节日日历选区间） */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-semibold" style={{ color: 'var(--text-secondary)' }}>
                    自定义起止日期（含首尾两天）
                  </span>
                  <span className="font-bold tabular-nums" style={{ color: 'var(--neon-primary)' }}>
                    共 {spanDays} 天
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    hapticLight();
                    setCalendarOpen(true);
                  }}
                  className="w-full p-3.5 rounded-2xl flex items-center justify-between gap-2 cursor-pointer text-left active:scale-[0.99]"
                  style={{
                    background: 'var(--bg-input)',
                    border: '1.5px solid var(--border-strong)',
                  }}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <CalendarRange size={18} className="shrink-0" style={{ color: 'var(--neon-primary)' }} />
                    <div className="min-w-0">
                      <div className="text-xs font-extrabold tabular-nums" style={{ color: 'var(--text-primary)' }}>
                        {orderedStart === orderedEnd
                          ? `${orderedStart}（当天 00:00 ~ 23:59）`
                          : `${orderedStart}  至  ${orderedEnd}`}
                      </div>
                      <div className="text-[10.5px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
                        点这里打开日历，自由挑选从哪天刷到哪天
                      </div>
                    </div>
                  </div>
                  <span
                    className="px-2 py-1 rounded-xl text-[10.5px] font-bold shrink-0"
                    style={{
                      background: 'var(--bg-card-solid)',
                      color: 'var(--neon-primary)',
                      border: '1px solid var(--border-subtle)',
                    }}
                  >
                    选日期
                  </span>
                </button>
              </div>

              <div
                className="px-3 py-2 rounded-xl text-[10.5px] leading-relaxed"
                style={{
                  background: 'color-mix(in srgb, var(--neon-primary) 7%, var(--bg-input))',
                  color: 'var(--text-secondary)',
                }}
              >
                💡 已经入过账的同一笔短信会自动按时间窗去重跳过；选「仅今天」或「近 3 天」最清爽，不会把早些天已经平掉的旧短信重新刷回来。
              </div>
            </>
          )}
        </div>

        {/* 底部按钮 */}
        <div
          className="px-4 pt-3 pb-2 space-y-2 shrink-0"
          style={{ borderTop: '1px solid var(--border-subtle)' }}
        >
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-2xl text-xs font-semibold cursor-pointer"
              style={{ background: 'var(--bg-input)', color: 'var(--text-secondary)' }}
            >
              取消
            </button>
            <button
              type="button"
              disabled={syncing}
              onClick={() => {
                hapticSuccess();
                if (isNativeIOS && onScanLatestScreenshotIOS) {
                  onScanLatestScreenshotIOS();
                } else {
                  onSyncSmsRange(orderedStart, orderedEnd);
                }
                onClose();
              }}
              className="flex-1 py-2.5 rounded-2xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
              style={{
                background: 'var(--neon-primary)',
                color: 'var(--on-neon-primary)',
              }}
            >
              {isNativeIOS ? (
                <Camera size={13} />
              ) : (
                <RefreshCw size={13} className={syncing ? 'animate-spin' : ''} />
              )}
              <span>
                {isNativeIOS
                  ? '立即识别相册最新截屏'
                  : isNativeAndroid
                  ? `同步 ${orderedStart === orderedEnd ? '当日' : `${spanDays} 天内`}短信`
                  : '同步待入账记录'}
              </span>
            </button>
          </div>

          {(isNativeAndroid || isNativeIOS) && (
            <button
              type="button"
              onClick={() => {
                hapticLight();
                onSyncPendingOnly();
                onClose();
              }}
              className="w-full py-1.5 rounded-xl text-[11px] font-semibold inline-flex items-center justify-center gap-1 cursor-pointer"
              style={{ color: 'var(--text-muted)' }}
            >
              <Sparkles size={11} />
              <span>
                {isNativeIOS
                  ? '仅刷新待入账与局域网同步队列'
                  : '不扫历史短信，仅刷新最新截屏/通知待入账'}
              </span>
            </button>
          )}
        </div>
      </div>
        </div>,
        document.body
      )}

      {/* 复用全站主题节日日历进行起止日期区间选择（与父弹窗平级 Portal + zIndex=110，永远覆盖在最上方且不冒泡误关父弹窗） */}
      <DatePickerModal
        open={calendarOpen}
        title="选择要同步短信的起止日期"
        selectedDate={orderedEnd}
        rangeMode
        rangeStart={orderedStart}
        rangeEnd={orderedEnd}
        zIndex={110}
        confirmPrefix="确定选择"
        transactions={transactions}
        aiReviews={aiReviews}
        dailyNotes={dailyNotes}
        schedules={schedules}
        currencySymbol={currencySymbol}
        primaryCurrency={primaryCurrency}
        dailyBudget={dailyBudget}
        onSelect={() => {}}
        onSelectRange={(s, e) => {
          setStartKey(s);
          setEndKey(e);
        }}
        onClose={() => setCalendarOpen(false)}
      />
    </>
  );
};
