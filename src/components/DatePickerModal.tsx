import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowRight, X } from 'lucide-react';
import { CurrencyCode, DailyReviewNote, SavedAiReview, ScheduleItem, Transaction } from '../types/ledger';
import { HolidayCalendar } from './HolidayCalendar';
import { formatDateKey } from '../services/reviewEngine';

interface DatePickerModalProps {
  open: boolean;
  title?: string;
  selectedDate: string; // YYYY-MM-DD
  transactions: Transaction[];
  aiReviews: Record<string, SavedAiReview>;
  dailyNotes?: Record<string, DailyReviewNote>;
  schedules?: ScheduleItem[];
  currencySymbol: string;
  primaryCurrency?: CurrencyCode;
  dailyBudget?: number;
  /** 区间选择模式（供消费曲线自定义日期范围复用同一套日历） */
  rangeMode?: boolean;
  rangeStart?: string;
  rangeEnd?: string;
  /** 二级弹窗层级（默认 110，确保从短信同步/曲线等任意一级弹窗内打开时永远浮在最上方） */
  zIndex?: number;
  /** 区间模式底部确认按钮前缀文案 */
  confirmPrefix?: string;
  onSelectRange?: (startKey: string, endKey: string) => void;
  onSelect: (dateKey: string) => void;
  onClose: () => void;
}

export const DatePickerModal: React.FC<DatePickerModalProps> = ({
  open,
  title = '选择日期（含节日与消费概览）',
  selectedDate,
  transactions,
  aiReviews,
  dailyNotes,
  schedules,
  currencySymbol,
  primaryCurrency,
  dailyBudget,
  rangeMode = false,
  rangeStart,
  rangeEnd,
  zIndex = 110,
  confirmPrefix = '确定查看',
  onSelectRange,
  onSelect,
  onClose,
}) => {
  const anchor = rangeMode ? rangeEnd || selectedDate : selectedDate;
  const [viewYear, setViewYear] = useState(
    () => Number(anchor.slice(0, 4)) || new Date().getFullYear()
  );
  const [viewMonth, setViewMonth] = useState(
    () => Number(anchor.slice(5, 7)) || new Date().getMonth() + 1
  );

  // 区间模式内部临时起止日
  const [draftStart, setDraftStart] = useState(rangeStart || selectedDate);
  const [draftEnd, setDraftEnd] = useState(rangeEnd || selectedDate);
  const [pickingEnd, setPickingEnd] = useState(false);

  useEffect(() => {
    if (!open) return;
    const base = rangeMode ? rangeEnd || selectedDate : selectedDate;
    const y = Number(base.slice(0, 4));
    const m = Number(base.slice(5, 7));
    if (y > 2000 && m >= 1 && m <= 12) {
      setViewYear(y);
      setViewMonth(m);
    }
    if (rangeMode) {
      setDraftStart(rangeStart || selectedDate);
      setDraftEnd(rangeEnd || selectedDate);
      setPickingEnd(false);
    }
  }, [open, selectedDate, rangeMode, rangeStart, rangeEnd]);

  if (!open) return null;

  const handleCalendarTap = (dateKey: string) => {
    if (!rangeMode) {
      onSelect(dateKey);
      onClose();
      return;
    }
    if (!pickingEnd) {
      setDraftStart(dateKey);
      setDraftEnd(dateKey);
      setPickingEnd(true);
    } else {
      if (dateKey < draftStart) {
        setDraftEnd(draftStart);
        setDraftStart(dateKey);
      } else {
        setDraftEnd(dateKey);
      }
      setPickingEnd(false);
    }
  };

  const applyQuickRange = (daysBack: number | 'thisMonth' | 'lastMonth') => {
    const now = new Date();
    let s: Date;
    let e: Date = now;
    if (daysBack === 'thisMonth') {
      s = new Date(now.getFullYear(), now.getMonth(), 1);
    } else if (daysBack === 'lastMonth') {
      s = new Date(now.getFullYear(), now.getMonth() - 1, 1);
      e = new Date(now.getFullYear(), now.getMonth(), 0);
    } else {
      s = new Date(now.getFullYear(), now.getMonth(), now.getDate() - (daysBack - 1));
    }
    const sk = formatDateKey(s.getTime());
    const ek = formatDateKey(e.getTime());
    setDraftStart(sk);
    setDraftEnd(ek);
    setPickingEnd(false);
    setViewYear(e.getFullYear());
    setViewMonth(e.getMonth() + 1);
  };

  return createPortal(
    <div
      className="sheet-backdrop"
      style={{ zIndex }}
      onClick={(e) => {
        e.stopPropagation();
        onClose();
      }}
    >
      <div className="sheet-panel" onClick={(e) => e.stopPropagation()}>
        <div
          className="flex items-center justify-between px-5 pt-4 pb-3"
          style={{ borderBottom: '1px solid var(--border-subtle)' }}
        >
          <span className="text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
            {title}
          </span>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-full cursor-pointer"
            style={{ background: 'var(--bg-input)', color: 'var(--text-secondary)' }}
          >
            <X size={16} />
          </button>
        </div>

        {rangeMode && (
          <div
            className="px-4 pt-3 pb-2 space-y-2"
            style={{ borderBottom: '1px solid var(--border-subtle)' }}
          >
            <div className="flex items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-1.5 tabular-nums font-bold">
                <button
                  type="button"
                  onClick={() => setPickingEnd(false)}
                  className="px-2.5 py-1 rounded-xl cursor-pointer"
                  style={{
                    background: !pickingEnd ? 'var(--neon-primary)' : 'var(--bg-input)',
                    color: !pickingEnd ? 'var(--on-neon-primary)' : 'var(--text-primary)',
                  }}
                >
                  起 {draftStart}
                </button>
                <ArrowRight size={13} style={{ color: 'var(--text-muted)' }} />
                <button
                  type="button"
                  onClick={() => setPickingEnd(true)}
                  className="px-2.5 py-1 rounded-xl cursor-pointer"
                  style={{
                    background: pickingEnd ? 'var(--neon-primary)' : 'var(--bg-input)',
                    color: pickingEnd ? 'var(--on-neon-primary)' : 'var(--text-primary)',
                  }}
                >
                  止 {draftEnd}
                </button>
              </div>
              <span className="text-[10.5px]" style={{ color: 'var(--text-muted)' }}>
                {pickingEnd ? '点选结束日' : '点选开始日'}
              </span>
            </div>

            <div className="flex items-center gap-1.5 flex-wrap">
              {(
                [
                  { label: '近14天', val: 14 as const },
                  { label: '本月', val: 'thisMonth' as const },
                  { label: '上月', val: 'lastMonth' as const },
                  { label: '近90天', val: 90 as const },
                ] as const
              ).map((q) => (
                <button
                  key={q.label}
                  type="button"
                  onClick={() => applyQuickRange(q.val)}
                  className="px-2.5 py-1 rounded-full text-[10.5px] font-semibold cursor-pointer"
                  style={{
                    background: 'var(--bg-input)',
                    color: 'var(--text-secondary)',
                    border: '1px solid var(--border-subtle)',
                  }}
                >
                  {q.label}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="p-3 overflow-y-auto">
          <HolidayCalendar
            year={viewYear}
            month={viewMonth}
            selectedDate={rangeMode ? (pickingEnd ? draftStart : draftEnd) : selectedDate}
            rangeStart={rangeMode ? draftStart : undefined}
            rangeEnd={rangeMode ? draftEnd : undefined}
            transactions={transactions}
            aiReviews={aiReviews}
            dailyNotes={dailyNotes}
            schedules={schedules}
            currencySymbol={currencySymbol}
            primaryCurrency={primaryCurrency}
            dailyBudget={dailyBudget}
            compact
            onChangeMonth={(y, m) => {
              setViewYear(y);
              setViewMonth(m);
            }}
            onSelectDate={handleCalendarTap}
          />
        </div>

        {rangeMode && (
          <div
            className="px-4 pt-2 pb-1 flex items-center gap-2"
            style={{ borderTop: '1px solid var(--border-subtle)' }}
          >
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
              onClick={() => {
                onSelectRange?.(draftStart, draftEnd);
                onClose();
              }}
              className="flex-1 py-2.5 rounded-2xl text-xs font-bold cursor-pointer"
              style={{
                background: 'var(--neon-primary)',
                color: 'var(--on-neon-primary)',
              }}
            >
              {draftStart === draftEnd
                ? `${confirmPrefix} ${draftStart}`
                : `${confirmPrefix} ${draftStart.slice(5)} 至 ${draftEnd.slice(5)}`}
            </button>
          </div>
        )}
      </div>
    </div>,
    document.body
  );
};
