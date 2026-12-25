import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { DailyReviewNote, SavedAiReview, ScheduleItem, Transaction } from '../types/ledger';
import { HolidayCalendar } from './HolidayCalendar';

interface DatePickerModalProps {
  open: boolean;
  title?: string;
  selectedDate: string; // YYYY-MM-DD
  transactions: Transaction[];
  aiReviews: Record<string, SavedAiReview>;
  dailyNotes?: Record<string, DailyReviewNote>;
  schedules?: ScheduleItem[];
  currencySymbol: string;
  dailyBudget?: number;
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
  dailyBudget,
  onSelect,
  onClose,
}) => {
  const [viewYear, setViewYear] = useState(() => Number(selectedDate.slice(0, 4)) || new Date().getFullYear());
  const [viewMonth, setViewMonth] = useState(() => Number(selectedDate.slice(5, 7)) || new Date().getMonth() + 1);

  useEffect(() => {
    if (!open) return;
    const y = Number(selectedDate.slice(0, 4));
    const m = Number(selectedDate.slice(5, 7));
    if (y > 2000 && m >= 1 && m <= 12) {
      setViewYear(y);
      setViewMonth(m);
    }
  }, [open, selectedDate]);

  if (!open) return null;

  return (
    <div className="sheet-backdrop" onClick={onClose}>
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

        <div className="p-4 overflow-y-auto">
          <HolidayCalendar
            year={viewYear}
            month={viewMonth}
            selectedDate={selectedDate}
            transactions={transactions}
            aiReviews={aiReviews}
            dailyNotes={dailyNotes}
            schedules={schedules}
            currencySymbol={currencySymbol}
            dailyBudget={dailyBudget}
            compact
            onChangeMonth={(y, m) => {
              setViewYear(y);
              setViewMonth(m);
            }}
            onSelectDate={(dateKey) => {
              onSelect(dateKey);
              onClose();
            }}
          />
        </div>
      </div>
    </div>
  );
};
