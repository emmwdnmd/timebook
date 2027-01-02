import React, { memo, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  CalendarClock,
  CalendarDays,
  Check,
  CheckCircle2,
  CheckSquare,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  FileUp,
  HelpCircle,
  MessageSquareText,
  MoreHorizontal,
  PartyPopper,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
  Users,
  Wifi,
  X,
  Zap,
} from 'lucide-react';
import {
  Account,
  AppSettings,
  Category,
  CurrencyCode,
  DailyReviewNote,
  LedgerBook,
  NativePermissionStatus,
  RecurringRule,
  SavedAiReview,
  ScheduleItem,
  Transaction,
  TransactionSource,
} from '../types/ledger';
import { formatDateKey, getMonthKey } from '../services/reviewEngine';
import { getHolidayInfo } from '../data/holidays';
import {
  ForeignCurrencyBucket,
  getCurrencyMeta,
  resolveTxCurrency,
} from '../services/currencyEngine';
import { getRecurringItemsForDate } from '../services/recurringEngine';
import { IconBadge } from './IconBadge';
import { HolidayCalendar } from './HolidayCalendar';
import { CurrencyVaultCard } from './CurrencyVaultCard';
import { FxLiveStatus } from './CurrencyPickerModal';
import { SafeDeleteModal } from './SafeDeleteModal';
import { SmsSyncRangeModal } from './SmsSyncRangeModal';
import { openSourceSmsNative } from '../services/nativeBridge';
import { hapticLight } from '../services/haptics';
import {
  localizeAccountName,
  localizeBookName,
  localizeCategoryName,
  useI18n,
} from '../i18n';

interface HomeViewProps {
  isActive?: boolean;
  todayDateKey?: string;
  transactions: Transaction[];
  activeBook: LedgerBook;
  categories: Category[];
  accounts: Account[];
  aiReviews: Record<string, SavedAiReview>;
  dailyNotes?: Record<string, DailyReviewNote>;
  schedules?: ScheduleItem[];
  recurringRules?: RecurringRule[];
  settings: AppSettings;
  permStatus: NativePermissionStatus;
  syncing: boolean;
  onScanSmsRange: (startDateKey: string, endDateKey: string) => void;
  onSyncPendingEvents: () => void;
  onScanLatestScreenshotIOS?: () => void;
  onImportCsvFile: (file: File) => void;
  onEditTransaction: (tx: Transaction) => void;
  onBatchDeleteTransactions?: (ids: string[]) => void;
  onOpenAutoSettings: () => void;
  onOpenBookModal: () => void;
  onOpenGuide?: () => void;
  hasDemoBackup?: boolean;
  onRestoreDemoBackup?: () => void;
  foreignBuckets?: ForeignCurrencyBucket[];
  fxLiveStatus?: FxLiveStatus;
  onSettleForeignToPrimary?: (params: {
    fromCurrency: CurrencyCode;
    fromAmount: number;
    rate: number;
    targetAccountId: string;
    note?: string;
  }) => void;
  recurringCount?: number;
  onOpenRecurringModal?: () => void;
  onTriggerRecurringNow?: (rule: RecurringRule) => void;
  onOpenExportModal?: () => void;
}

const SOURCE_LABELS: Record<TransactionSource, { text: string; textEn: string; color: string }> = {
  notification: { text: '通知记账', textEn: 'Notice', color: '#06B6D4' },
  sms: { text: '短信记账', textEn: 'SMS', color: '#3B82F6' },
  accessibility: { text: '自动记账', textEn: 'Auto', color: '#8B5CF6' },
  overlay_verified: { text: '截屏记账', textEn: 'OCR', color: '#0D9488' },
  csv_import: { text: '账单导入', textEn: 'Import', color: '#F59E0B' },
  shortcut: { text: '快捷指令', textEn: 'Shortcut', color: '#10B981' },
  lan_sync: { text: '家庭同步', textEn: 'LAN Sync', color: '#6366F1' },
  recurring: { text: '定期账单', textEn: 'Recurring', color: '#EA580C' },
  fx_exchange: { text: '结汇入账', textEn: 'FX Settle', color: '#2563EB' },
  manual: { text: '手记', textEn: 'Manual', color: '#94A3B8' },
};

const HomeViewImpl: React.FC<HomeViewProps> = ({
  isActive = true,
  todayDateKey,
  transactions,
  activeBook,
  categories,
  accounts,
  aiReviews,
  dailyNotes,
  schedules,
  recurringRules = [],
  settings,
  permStatus,
  syncing,
  onScanSmsRange,
  onSyncPendingEvents,
  onScanLatestScreenshotIOS,
  onImportCsvFile,
  onEditTransaction,
  onBatchDeleteTransactions,
  onOpenAutoSettings,
  onOpenBookModal,
  onOpenGuide,
  hasDemoBackup = false,
  onRestoreDemoBackup,
  foreignBuckets = [],
  fxLiveStatus = 'live',
  onSettleForeignToPrimary,
  recurringCount = 0,
  onOpenRecurringModal,
  onTriggerRecurringNow,
  onOpenExportModal,
}) => {
  const { lang, t } = useI18n();
  const primaryCurrency: CurrencyCode = settings.primaryCurrency || 'CNY';
  const todayKey = todayDateKey || formatDateKey(Date.now());
  const prevTodayKeyRef = useRef(todayKey);
  const [monthOffset, setMonthOffset] = useState(0);
  // 进入 APP 默认展示「只看当日」，随时可一键切「整月视图」或点日历选任意一天
  const [selectedDayKey, setSelectedDayKey] = useState<string | null>(todayKey);

  // 跨午夜 0 点且用户当时处于「今日」视图时，自动切换至新的一天
  useEffect(() => {
    if (prevTodayKeyRef.current !== todayKey) {
      const prevToday = prevTodayKeyRef.current;
      prevTodayKeyRef.current = todayKey;
      setSelectedDayKey((cur) => (cur === prevToday ? todayKey : cur));
    }
  }, [todayKey]);
  const [timePickerOpen, setTimePickerOpen] = useState(false);
  const [timePickerTab, setTimePickerTab] = useState<'day' | 'month'>('day');
  const [calendarYear, setCalendarYear] = useState(() => new Date().getFullYear());
  const [calendarMonth, setCalendarMonth] = useState(() => new Date().getMonth() + 1);
  const [filterType, setFilterType] = useState<'all' | 'expense' | 'income' | 'auto'>('all');
  const [searchText, setSearchText] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [toolsOpen, setToolsOpen] = useState(false);
  const [batchMode, setBatchMode] = useState(false);
  const [selectedTxIds, setSelectedTxIds] = useState<string[]>([]);
  const [batchDeleteModalOpen, setBatchDeleteModalOpen] = useState(false);
  const [smsSyncModalOpen, setSmsSyncModalOpen] = useState(false);
  const [balanceBreakdownOpen, setBalanceBreakdownOpen] = useState(false);
  const [pickerYear, setPickerYear] = useState(() => new Date().getFullYear());
  const csvInputRef = useRef<HTMLInputElement | null>(null);

  // 切走再返回「流水」栏时，自动收起展开的搜索栏、快捷工具栏与批量多选态，保持初始清爽态
  useEffect(() => {
    if (!isActive) {
      setSearchOpen(false);
      setToolsOpen(false);
      setTimePickerOpen(false);
      setBatchMode(false);
      setSelectedTxIds([]);
      setBatchDeleteModalOpen(false);
      setSmsSyncModalOpen(false);
      setBalanceBreakdownOpen(false);
    }
  }, [isActive]);

  // O(1) 哈希表加速海量流水渲染，消除列表内 O(N*M) 线性查找
  const categoryMap = useMemo(() => {
    const m = new Map<string, Category>();
    categories.forEach((c) => m.set(c.id, c));
    return m;
  }, [categories]);

  const accountMap = useMemo(() => {
    const m = new Map<string, Account>();
    accounts.forEach((a) => m.set(a.id, a));
    return m;
  }, [accounts]);

  const currentMonthDate = useMemo(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth() + monthOffset, 1);
  }, [monthOffset]);

  const activeMonthKey = getMonthKey(currentMonthDate.getTime());
  const selectedHoliday = selectedDayKey ? getHolidayInfo(selectedDayKey) : null;

  const scopedTransactions = useMemo(() => {
    if (selectedDayKey) {
      return transactions.filter((tx) => formatDateKey(tx.timestamp) === selectedDayKey);
    }
    return transactions.filter((tx) => getMonthKey(tx.timestamp) === activeMonthKey);
  }, [transactions, selectedDayKey, activeMonthKey]);

  // 今日（或选定查看日）命中的定时账单：当日没有定时账单时严格为空数组、零显示！
  const recurringFocusDateKey = selectedDayKey || todayKey;
  const dayRecurringItems = useMemo(
    () =>
      getRecurringItemsForDate({
        rules: recurringRules,
        transactions,
        bookId: activeBook.id,
        dateKey: recurringFocusDateKey,
      }),
    [recurringRules, transactions, activeBook.id, recurringFocusDateKey]
  );

  const summary = useMemo(() => {
    let expense = 0;
    let income = 0;
    // 主货币与外币分开算：主卡只汇总本国主货币交易，避免美元/日元等直接混加失真
    scopedTransactions.forEach((t) => {
      if (resolveTxCurrency(t, primaryCurrency) !== primaryCurrency) return;
      if (t.type === 'expense') expense += t.amount;
      else income += t.amount;
    });
    let allTimeIncome = 0;
    let allTimeExpense = 0;
    let allTimeIncomeCount = 0;
    let allTimeExpenseCount = 0;
    const monthStatMap = new Map<
      string,
      { monthKey: string; income: number; expense: number; count: number }
    >();
    transactions.forEach((t) => {
      if (resolveTxCurrency(t, primaryCurrency) !== primaryCurrency) return;
      const mk = getMonthKey(t.timestamp);
      const entry = monthStatMap.get(mk) || { monthKey: mk, income: 0, expense: 0, count: 0 };
      entry.count += 1;
      if (t.type === 'expense') {
        allTimeExpense += t.amount;
        allTimeExpenseCount += 1;
        entry.expense += t.amount;
      } else {
        allTimeIncome += t.amount;
        allTimeIncomeCount += 1;
        entry.income += t.amount;
      }
      monthStatMap.set(mk, entry);
    });
    const initBal = accounts.reduce((s, a) => s + (a.initialBalance || 0), 0);
    const totalRemaining = initBal + allTimeIncome - allTimeExpense;
    const monthBreakdown = [...monthStatMap.values()].sort((a, b) =>
      b.monthKey.localeCompare(a.monthKey)
    );

    const budgetTarget = selectedDayKey ? settings.dailyBudget : settings.monthlyBudget;
    const budgetPercent =
      budgetTarget > 0 ? Math.min(100, Math.round((expense / budgetTarget) * 100)) : 0;
    return {
      expense,
      income,
      net: income - expense,
      totalRemaining,
      initBal,
      allTimeIncome,
      allTimeExpense,
      allTimeIncomeCount,
      allTimeExpenseCount,
      monthBreakdown,
      budgetTarget,
      budgetPercent,
      overBudget: budgetTarget > 0 && expense > budgetTarget,
    };
  }, [scopedTransactions, transactions, accounts, selectedDayKey, settings.dailyBudget, settings.monthlyBudget, primaryCurrency]);

  const jumpToMonthKey = (monthKey: string) => {
    const [y, m] = monthKey.split('-').map((n) => Number.parseInt(n, 10));
    if (!y || !m) return;
    const now = new Date();
    const diff = (y - now.getFullYear()) * 12 + (m - (now.getMonth() + 1));
    setSelectedDayKey(null);
    setMonthOffset(diff);
    setBatchMode(false);
    setSelectedTxIds([]);
    setBalanceBreakdownOpen(false);
    setTimePickerOpen(false);
  };

  const openUnifiedTimePicker = (initialTab: 'day' | 'month') => {
    hapticLight();
    const baseDate = selectedDayKey || `${activeMonthKey}-01`;
    const y = Number(baseDate.slice(0, 4)) || new Date().getFullYear();
    const m = Number(baseDate.slice(5, 7)) || new Date().getMonth() + 1;
    setCalendarYear(y);
    setCalendarMonth(m);
    setPickerYear(selectedDayKey ? y : currentMonthDate.getFullYear());
    setTimePickerTab(initialTab);
    setTimePickerOpen(true);
  };

  const handleReturnToday = () => {
    hapticLight();
    setMonthOffset(0);
    setSelectedDayKey(todayKey);
    setBatchMode(false);
    setSelectedTxIds([]);
    setTimePickerOpen(false);
    setBalanceBreakdownOpen(false);
  };

  // 按月份索引全部账单笔数与本国主货币月度盈余（红增绿减），供「按某一月查看」网格直观展示
  const monthOverviewMap = useMemo(() => {
    const map = new Map<
      string,
      { count: number; primaryCount: number; income: number; expense: number; net: number }
    >();
    transactions.forEach((t) => {
      const mk = getMonthKey(t.timestamp);
      const cur = map.get(mk) || { count: 0, primaryCount: 0, income: 0, expense: 0, net: 0 };
      cur.count += 1;
      if (resolveTxCurrency(t, primaryCurrency) === primaryCurrency) {
        cur.primaryCount += 1;
        if (t.type === 'expense') cur.expense += t.amount;
        else cur.income += t.amount;
        cur.net = cur.income - cur.expense;
      }
      map.set(mk, cur);
    });
    return map;
  }, [transactions, primaryCurrency]);

  const filteredList = useMemo(() => {
    const kw = searchText.trim().toLowerCase();
    return scopedTransactions.filter((t) => {
      if (filterType === 'expense' && t.type !== 'expense') return false;
      if (filterType === 'income' && t.type !== 'income') return false;
      if (filterType === 'auto' && t.source === 'manual') return false;
      if (kw) {
        const catName = categoryMap.get(t.categoryId)?.name || '';
        const accName = accountMap.get(t.accountId)?.name || '';
        const hay = `${t.merchant} ${t.note} ${catName} ${accName}`.toLowerCase();
        if (!hay.includes(kw)) return false;
      }
      return true;
    });
  }, [scopedTransactions, filterType, searchText, categoryMap, accountMap]);

  const filteredIdSet = useMemo(() => new Set(filteredList.map((t) => t.id)), [filteredList]);
  const selectedSet = useMemo(
    () => new Set(selectedTxIds.filter((id) => filteredIdSet.has(id))),
    [selectedTxIds, filteredIdSet]
  );

  // 若筛选切换后没有剩余流水，退出批量选择
  useEffect(() => {
    if (batchMode && filteredList.length === 0) {
      setBatchMode(false);
      setSelectedTxIds([]);
    }
  }, [batchMode, filteredList.length]);

  const toggleSelectTx = (id: string) => {
    hapticLight();
    setSelectedTxIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const toggleSelectGroup = (items: Transaction[]) => {
    hapticLight();
    const ids = items.map((i) => i.id);
    const allPicked = ids.every((id) => selectedSet.has(id));
    setSelectedTxIds((prev) => {
      if (allPicked) return prev.filter((id) => !ids.includes(id));
      const merged = new Set([...prev, ...ids]);
      return Array.from(merged);
    });
  };

  const toggleSelectAllFiltered = () => {
    hapticLight();
    if (selectedSet.size === filteredList.length) {
      setSelectedTxIds([]);
    } else {
      setSelectedTxIds(filteredList.map((t) => t.id));
    }
  };

  const selectedBatchSummary = useMemo(() => {
    if (selectedSet.size === 0) return '';
    let primaryExp = 0;
    let primaryInc = 0;
    let foreignCnt = 0;
    filteredList.forEach((tx) => {
      if (!selectedSet.has(tx.id)) return;
      if (resolveTxCurrency(tx, primaryCurrency) !== primaryCurrency) {
        foreignCnt += 1;
        return;
      }
      if (tx.type === 'expense') primaryExp += tx.amount;
      else primaryInc += tx.amount;
    });
    const parts: string[] = [`已选 ${selectedSet.size} 笔账单`];
    if (primaryExp > 0) parts.push(`支出 ${settings.currencySymbol}${primaryExp.toFixed(2)}`);
    if (primaryInc > 0) parts.push(`收入 ${settings.currencySymbol}${primaryInc.toFixed(2)}`);
    if (foreignCnt > 0) parts.push(`含 ${foreignCnt} 笔外币`);
    return parts.join(' · ');
  }, [selectedSet, filteredList, primaryCurrency, settings.currencySymbol]);

  const groupedByDate = useMemo(() => {
    const map = new Map<string, Transaction[]>();
    filteredList.forEach((tx) => {
      const k = formatDateKey(tx.timestamp);
      const arr = map.get(k) || [];
      arr.push(tx);
      map.set(k, arr);
    });
    return [...map.entries()].sort((a, b) => b[0].localeCompare(a[0]));
  }, [filteredList]);

  const activeAutoCount = [
    permStatus.notificationListenerEnabled,
    permStatus.smsPermissionGranted,
    permStatus.mediaImagesPermissionGranted && settings.screenshotWatchEnabled,
  ].filter(Boolean).length;

  return (
    <div className="space-y-3">
      {/* 1. 极简顶栏：账本切换 + 今日/整月一键切换 + 局域网同步 + 日历 */}
      <div className="flex items-center justify-between pt-1 gap-1.5">
        <button
          type="button"
          onClick={onOpenBookModal}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-2xl cursor-pointer transition-transform active:scale-95 min-w-0"
          style={{
            background: 'var(--bg-card)',
            border: '1px solid var(--border-strong)',
          }}
        >
          {activeBook.isShared ? (
            <Users size={15} className="shrink-0" style={{ color: 'var(--neon-primary)' }} />
          ) : (
            <Sparkles size={14} className="shrink-0" style={{ color: 'var(--neon-primary)' }} />
          )}
          <span
            className="text-sm font-bold tracking-tight truncate max-w-[125px]"
            style={{ color: 'var(--text-primary)' }}
          >
            {localizeBookName(activeBook, lang)}
          </span>
          {activeBook.isShared && (
            <span
              className="px-1.5 py-0.5 rounded-full text-[9.5px] font-semibold whitespace-nowrap shrink-0"
              style={{
                background: 'color-mix(in srgb, var(--neon-primary) 15%, transparent)',
                color: 'var(--neon-primary)',
              }}
            >
              {activeBook.members.length}人
            </span>
          )}
          <ChevronDown size={14} className="shrink-0" style={{ color: 'var(--text-muted)' }} />
        </button>

        <div className="flex items-center gap-1.5 shrink-0">
          {activeBook.isShared && (
            <button
              type="button"
              onClick={onOpenBookModal}
              className="px-2 h-8 rounded-xl text-[11px] font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap"
              style={{
                background: 'color-mix(in srgb, var(--neon-income) 14%, transparent)',
                color: 'var(--neon-income)',
                border: '1px solid color-mix(in srgb, var(--neon-income) 34%, transparent)',
              }}
              title="同 Wi-Fi 局域网双向同步账单"
            >
              <Wifi size={12} />
              {t('home.sync')}
            </button>
          )}

          {/* 统一极简时间入口：按日 / 按月合二为一，彻底告别多处重复控件 */}
          {selectedDayKey === null ? (
            <div
              className="flex items-center gap-0.5 px-1 h-8 rounded-xl text-[11px] font-bold tabular-nums"
              style={{
                background: 'var(--bg-card)',
                border: '1px solid var(--border-strong)',
              }}
            >
              <button
                type="button"
                onClick={() => {
                  hapticLight();
                  setMonthOffset((m) => m - 1);
                  setSelectedTxIds([]);
                }}
                className="p-1 rounded-lg cursor-pointer active:scale-90"
                style={{ color: 'var(--text-secondary)' }}
                aria-label="上个月"
              >
                <ChevronLeft size={13} />
              </button>
              <button
                type="button"
                onClick={() => openUnifiedTimePicker('month')}
                className="px-1 py-0.5 rounded-lg inline-flex items-center gap-0.5 cursor-pointer whitespace-nowrap active:scale-95"
                style={{ color: 'var(--text-primary)' }}
                title="切换按日或按月查看流水"
              >
                <span>
                  {currentMonthDate.getFullYear() === new Date().getFullYear()
                    ? `${currentMonthDate.getMonth() + 1}月`
                    : `${String(currentMonthDate.getFullYear()).slice(2)}年${currentMonthDate.getMonth() + 1}月`}
                </span>
                <ChevronDown size={11} style={{ color: 'var(--neon-primary)' }} />
              </button>
              <button
                type="button"
                onClick={() => {
                  hapticLight();
                  setMonthOffset((m) => Math.min(0, m + 1));
                  setSelectedTxIds([]);
                }}
                disabled={monthOffset >= 0}
                className="p-1 rounded-lg cursor-pointer disabled:opacity-30 active:scale-90"
                style={{ color: 'var(--text-secondary)' }}
                aria-label="下个月"
              >
                <ChevronRight size={13} />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => openUnifiedTimePicker('day')}
              className="h-8 px-2.5 rounded-xl inline-flex items-center gap-1 text-[11.5px] font-bold tabular-nums cursor-pointer whitespace-nowrap transition-transform active:scale-95"
              style={{
                background:
                  selectedDayKey === todayKey
                    ? 'var(--bg-card)'
                    : 'color-mix(in srgb, var(--neon-primary) 13%, var(--bg-card))',
                color: selectedDayKey === todayKey ? 'var(--text-primary)' : 'var(--neon-primary)',
                border: '1px solid var(--border-strong)',
              }}
              title="点击切换查看任意日期或整月流水"
            >
              <CalendarDays size={13} style={{ color: 'var(--neon-primary)' }} />
              <span>
                {selectedDayKey === todayKey
                  ? t('home.today')
                  : selectedDayKey.startsWith(`${new Date().getFullYear()}-`)
                  ? `${Number(selectedDayKey.slice(5, 7))}/${Number(selectedDayKey.slice(8, 10))}`
                  : `${selectedDayKey.slice(2, 4)}/${selectedDayKey.slice(5, 7)}/${selectedDayKey.slice(8, 10)}`}
              </span>
              <ChevronDown size={11} style={{ color: 'var(--neon-primary)' }} />
            </button>
          )}

          {/* 只要不在「今天」视图，右上角紧挨一个清爽小药丸一键秒回今天 */}
          {selectedDayKey !== todayKey && (
            <button
              type="button"
              onClick={handleReturnToday}
              className="h-8 px-2 rounded-xl text-[11px] font-bold inline-flex items-center gap-0.5 cursor-pointer whitespace-nowrap active:scale-95"
              style={{
                background: 'var(--neon-primary)',
                color: 'var(--on-neon-primary)',
              }}
              title="一键回到今日流水"
            >
              <RotateCcw size={11} />
              <span>{t('home.today')}</span>
            </button>
          )}
        </div>
      </div>

      {/* 体验模式保护微条：随时一键撤销演示数据、无损回到原账单与原日记 */}
      {hasDemoBackup && onRestoreDemoBackup && (
        <div
          className="px-3 py-2 rounded-2xl flex items-center justify-between gap-2 text-[11px] motion-expand"
          style={{
            background: 'color-mix(in srgb, var(--neon-income) 11%, var(--bg-card))',
            border: '1px solid color-mix(in srgb, var(--neon-income) 40%, transparent)',
          }}
        >
          <span className="truncate font-semibold" style={{ color: 'var(--neon-income)' }}>
            正在体验演示账单与图文日记（原数据已安全备份）
          </span>
          <button
            type="button"
            onClick={onRestoreDemoBackup}
            className="px-2.5 py-1 rounded-xl text-[10.5px] font-bold inline-flex items-center gap-1 shrink-0 cursor-pointer active:scale-95"
            style={{
              background: 'var(--neon-income)',
              color: '#FFFFFF',
            }}
          >
            <RotateCcw size={11} />
            <span>恢复原数据</span>
          </button>
        </div>
      )}

      {/* 2. 紧凑霓虹资产主卡（平板端自动和左侧概览/右侧流水协调呈现） */}
      <div className="neon-card-accent p-4 relative overflow-hidden">
        <div key={selectedDayKey || activeMonthKey} className="motion-pop flex items-start justify-between gap-2">
          <div>
            <div className="text-xs flex items-center gap-1.5 flex-wrap" style={{ color: 'var(--text-secondary)' }}>
              <span>
                {selectedDayKey === todayKey
                  ? t('home.todayExpense')
                  : selectedDayKey
                  ? `${selectedDayKey}`
                  : monthOffset === 0
                  ? t('home.monthExpense')
                  : `${currentMonthDate.getFullYear()}-${String(currentMonthDate.getMonth() + 1).padStart(2, '0')}`}
              </span>
              <span
                className="text-[10px] px-1.5 py-0.5 rounded-full tabular-nums"
                style={{ background: 'var(--bg-input)', color: 'var(--text-muted)' }}
              >
                {scopedTransactions.length}{t('home.txUnit')}
              </span>
              {selectedHoliday && (
                <span
                  className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-[10px] font-semibold"
                  style={{
                    background: 'color-mix(in srgb, var(--neon-warn) 18%, transparent)',
                    color: 'var(--neon-warn)',
                  }}
                >
                  <PartyPopper size={10} />
                  {selectedHoliday.shortName}
                </span>
              )}
            </div>
            <div
              className="text-3xl font-bold tabular-nums mt-1 tracking-tight neon-text-glow"
              style={{ color: 'var(--text-primary)' }}
            >
              {settings.currencySymbol}
              {summary.expense.toFixed(2)}
            </div>
          </div>
          <div className="text-right space-y-1.5">
            <div>
              <div className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                {selectedDayKey ? t('home.dayNet') : monthOffset === 0 ? t('home.monthNet') : t('home.thatMonthNet')}
              </div>
              <div
                className="text-base font-bold tabular-nums leading-tight mt-0.5"
                style={{
                  color: summary.net >= 0 ? 'var(--neon-income)' : 'var(--neon-expense)',
                }}
              >
                {summary.net >= 0 ? '+' : '-'}
                {settings.currencySymbol}
                {Math.abs(summary.net).toFixed(2)}
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                hapticLight();
                setBalanceBreakdownOpen(true);
              }}
              className="px-2 py-0.5 rounded-lg inline-flex items-center gap-1 text-[10.5px] tabular-nums font-semibold cursor-pointer active:scale-95"
              style={{
                background: 'var(--bg-input)',
                color: summary.totalRemaining >= 0 ? 'var(--neon-income)' : 'var(--neon-expense)',
              }}
              title="点击查看总剩余是由哪些月份的账单汇总出来的"
            >
              <span style={{ color: 'var(--text-muted)', fontWeight: 500 }}>{t('home.totalRemaining')}</span>
              <span>
                {summary.totalRemaining >= 0 ? '+' : '-'}
                {settings.currencySymbol}
                {Math.abs(summary.totalRemaining).toFixed(2)}
              </span>
              <HelpCircle size={10} style={{ color: 'var(--text-muted)' }} />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 mt-4 pt-3.5" style={{ borderTop: '1px solid var(--border-subtle)' }}>
          <div>
            <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
              {selectedDayKey ? t('home.dayIncome') : monthOffset === 0 ? t('home.monthIncome') : t('home.thatMonthIncome')}
            </div>
            <div
              className="text-base font-semibold tabular-nums mt-0.5"
              style={{ color: 'var(--neon-income)' }}
            >
              +{settings.currencySymbol}
              {summary.income.toFixed(2)}
            </div>
          </div>
          <div>
            <div className="flex items-center justify-between text-[11px]">
              <span style={{ color: 'var(--text-muted)' }}>
                {selectedDayKey ? t('home.dayBudget') : t('home.monthBudget')} {settings.currencySymbol}
                {summary.budgetTarget.toFixed(2)}
              </span>
              <span
                className="tabular-nums font-medium"
                style={{
                  color: summary.overBudget ? 'var(--neon-expense)' : 'var(--neon-primary)',
                }}
              >
                {summary.budgetPercent}%
              </span>
            </div>
            <div
              className="h-2 rounded-full mt-2 overflow-hidden"
              style={{ background: 'var(--bg-input)' }}
            >
              <div
                className="h-full rounded-full transition-all duration-300"
                style={{
                  width: `${summary.budgetPercent}%`,
                  background: summary.overBudget
                    ? 'var(--neon-expense)'
                    : 'linear-gradient(90deg, var(--neon-primary), var(--neon-secondary))',
                }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* 2.5 今日定时账单（仅当日有定时账单时显示，没有则完全隐藏零占位！） */}
      {dayRecurringItems.length > 0 && (
        <div className="neon-card p-3 space-y-2 motion-expand">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 min-w-0">
              <div
                className="w-6 h-6 rounded-lg flex items-center justify-center shrink-0"
                style={{
                  background: 'color-mix(in srgb, var(--neon-primary) 14%, transparent)',
                  color: 'var(--neon-primary)',
                }}
              >
                <CalendarClock size={13} />
              </div>
              <span className="text-xs font-bold truncate" style={{ color: 'var(--text-primary)' }}>
                {recurringFocusDateKey === todayKey
                  ? `今日定时账单（${dayRecurringItems.length} 笔）`
                  : `${recurringFocusDateKey} 定时账单（${dayRecurringItems.length} 笔）`}
              </span>
            </div>
            {onOpenRecurringModal && (
              <button
                type="button"
                onClick={() => {
                  hapticLight();
                  onOpenRecurringModal();
                }}
                className="px-2 py-1 rounded-xl text-[10.5px] font-bold inline-flex items-center gap-0.5 shrink-0 cursor-pointer"
                style={{
                  background: 'var(--bg-input)',
                  color: 'var(--neon-primary)',
                }}
              >
                <Plus size={11} />
                <span>管理</span>
              </button>
            )}
          </div>

          <div className="space-y-1.5">
            {dayRecurringItems.map((item) => {
              const curMeta = getCurrencyMeta(item.currency || primaryCurrency);
              const sym =
                (item.currency || primaryCurrency) === primaryCurrency
                  ? settings.currencySymbol
                  : curMeta.symbol;
              return (
                <div
                  key={item.id}
                  className="px-2.5 py-2 rounded-xl flex items-center justify-between gap-2"
                  style={{
                    background: 'var(--bg-input)',
                    border: '1px solid var(--border-subtle)',
                  }}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs font-semibold truncate" style={{ color: 'var(--text-primary)' }}>
                        {item.name}
                      </span>
                      <span
                        className="px-1.5 py-0.5 rounded-full text-[9px] font-bold inline-flex items-center gap-0.5 shrink-0"
                        style={{
                          background: item.posted
                            ? 'color-mix(in srgb, var(--neon-income) 15%, transparent)'
                            : 'color-mix(in srgb, var(--neon-warn) 16%, transparent)',
                          color: item.posted ? 'var(--neon-income)' : 'var(--neon-warn)',
                        }}
                      >
                        {item.posted && <CheckCircle2 size={9} />}
                        {item.posted ? '已入账' : '待执行'}
                      </span>
                    </div>
                    <div className="text-[10px] truncate mt-0.5" style={{ color: 'var(--text-muted)' }}>
                      {item.cycleLabel} · {accountMap.get(item.accountId)?.name || '默认账户'}
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {!item.posted && item.rule && onTriggerRecurringNow && (
                      <button
                        type="button"
                        onClick={() => onTriggerRecurringNow(item.rule!)}
                        className="px-2 py-1 rounded-lg text-[10px] font-bold inline-flex items-center gap-0.5 cursor-pointer"
                        style={{
                          background: 'var(--neon-primary)',
                          color: 'var(--on-neon-primary)',
                        }}
                      >
                        <Zap size={10} />
                        记一笔
                      </button>
                    )}
                    <span
                      className="text-xs font-extrabold tabular-nums"
                      style={{
                        color:
                          item.type === 'income' ? 'var(--neon-income)' : 'var(--neon-expense)',
                      }}
                    >
                      {item.type === 'income' ? '+' : '-'}
                      {sym}
                      {item.amount.toFixed(2)}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* 2.8 流水快捷操作栏：直接添加定时账单 + 批量删除账单 + 多格式导入导出 */}
      <div className="grid grid-cols-3 gap-1.5">
        {onOpenRecurringModal && (
          <button
            type="button"
            onClick={() => {
              hapticLight();
              onOpenRecurringModal();
            }}
            className="px-2.5 py-2 rounded-2xl text-[11px] font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-transform active:scale-95"
            style={{
              background: 'var(--bg-card)',
              color: 'var(--neon-primary)',
              border: '1px solid var(--border-subtle)',
            }}
          >
            <CalendarClock size={13} className="shrink-0" />
            <span className="truncate">
              定时账单{recurringCount > 0 ? `(${recurringCount})` : ''}
            </span>
          </button>
        )}

        <button
          type="button"
          disabled={filteredList.length === 0 && !batchMode}
          onClick={() => {
            hapticLight();
            if (batchMode) {
              setBatchMode(false);
              setSelectedTxIds([]);
            } else {
              setBatchMode(true);
              setSelectedTxIds([]);
            }
          }}
          className="px-2.5 py-2 rounded-2xl text-[11px] font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-transform active:scale-95 disabled:opacity-45"
          style={{
            background: batchMode
              ? 'color-mix(in srgb, var(--neon-expense) 14%, var(--bg-card))'
              : 'var(--bg-card)',
            color: batchMode ? 'var(--neon-expense)' : 'var(--text-primary)',
            border: `1px solid ${batchMode ? 'var(--neon-expense)' : 'var(--border-subtle)'}`,
          }}
        >
          <CheckSquare size={13} className="shrink-0" />
          <span className="truncate">{batchMode ? t('home.exitBatch') : t('home.batchDelete')}</span>
        </button>

        <button
          type="button"
          onClick={() => {
            hapticLight();
            if (onOpenExportModal) onOpenExportModal();
            else csvInputRef.current?.click();
          }}
          className="px-2.5 py-2 rounded-2xl text-[11px] font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-transform active:scale-95"
          style={{
            background: 'var(--bg-card)',
            color: 'var(--text-secondary)',
            border: '1px solid var(--border-subtle)',
          }}
        >
          <FileUp size={13} className="shrink-0" />
          <span className="truncate">{t('home.importExport')}</span>
        </button>
      </div>

      {/* 批量删除浮动操作条（仅在多选模式展开） */}
      {batchMode && (
        <div
          className="motion-expand px-3 py-2.5 rounded-2xl flex items-center justify-between gap-2"
          style={{
            background: 'color-mix(in srgb, var(--neon-expense) 10%, var(--bg-card))',
            border: '1.5px solid color-mix(in srgb, var(--neon-expense) 42%, transparent)',
          }}
        >
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={toggleSelectAllFiltered}
              className="px-2.5 py-1 rounded-xl text-[11px] font-bold cursor-pointer whitespace-nowrap"
              style={{
                background: 'var(--bg-card-solid)',
                color: 'var(--neon-primary)',
                border: '1px solid var(--border-strong)',
              }}
            >
              {selectedSet.size === filteredList.length && filteredList.length > 0
                ? '取消全选'
                : '全选当前'}
            </button>
            <span className="text-[11px] font-semibold truncate tabular-nums" style={{ color: 'var(--text-primary)' }}>
              已选 {selectedSet.size}/{filteredList.length} 笔
            </span>
          </div>

          <button
            type="button"
            disabled={selectedSet.size === 0 || !onBatchDeleteTransactions}
            onClick={() => {
              hapticLight();
              setBatchDeleteModalOpen(true);
            }}
            className="px-3 py-1.5 rounded-xl text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer shrink-0 whitespace-nowrap disabled:opacity-40"
            style={{
              background: 'var(--neon-expense)',
              color: '#FFFFFF',
            }}
          >
            <Trash2 size={12} />
            <span>删除所选({selectedSet.size})</span>
          </button>
        </div>
      )}

      {/* 3. 单行合并工具条：筛选 + 搜索/同步/更多工具按需展开（告别首页堆满卡片！） */}
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar min-w-0">
            {(
              [
                { id: 'all', label: `${t('home.filterAll')} ${scopedTransactions.length}` },
                { id: 'expense', label: t('home.filterExpense') },
                { id: 'income', label: t('home.filterIncome') },
                { id: 'auto', label: t('home.filterAuto') },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilterType(tab.id)}
                className={`px-2.5 py-1 text-[11px] whitespace-nowrap cursor-pointer ${
                  filterType === tab.id ? 'neon-pill neon-pill-active font-semibold' : 'neon-pill'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => {
                setSearchOpen((v) => !v);
                if (searchOpen) setSearchText('');
              }}
              className="w-8 h-8 rounded-xl flex items-center justify-center cursor-pointer transition-colors"
              style={{
                background:
                  searchOpen || searchText
                    ? 'color-mix(in srgb, var(--neon-primary) 15%, var(--bg-card))'
                    : 'var(--bg-card)',
                color: searchOpen || searchText ? 'var(--neon-primary)' : 'var(--text-secondary)',
                border: '1px solid var(--border-subtle)',
              }}
              title="搜索账单"
            >
              <Search size={14} />
            </button>
            <button
              type="button"
              onClick={() => {
                hapticLight();
                setSmsSyncModalOpen(true);
              }}
              disabled={syncing}
              className="w-8 h-8 rounded-xl flex items-center justify-center cursor-pointer transition-colors"
              style={{
                background: 'color-mix(in srgb, var(--neon-primary) 13%, var(--bg-card))',
                color: 'var(--neon-primary)',
                border: '1px solid var(--border-strong)',
              }}
              title="选择日期范围同步短信或刷新待入账"
            >
              <RefreshCw size={14} className={syncing ? 'animate-spin' : ''} />
            </button>
            <button
              type="button"
              onClick={() => setToolsOpen((v) => !v)}
              className="w-8 h-8 rounded-xl flex items-center justify-center cursor-pointer transition-colors"
              style={{
                background: toolsOpen
                  ? 'color-mix(in srgb, var(--neon-primary) 15%, var(--bg-card))'
                  : 'var(--bg-card)',
                color: toolsOpen ? 'var(--neon-primary)' : 'var(--text-secondary)',
                border: '1px solid var(--border-subtle)',
              }}
              title="展开抓账通道与账单导入工具"
            >
              <MoreHorizontal size={15} />
            </button>
          </div>
        </div>

        {/* 按需展开的搜索框 */}
        {(searchOpen || searchText) && (
          <div
            className="motion-expand flex items-center gap-2 px-3 py-2 rounded-xl"
            style={{
              background: 'var(--bg-card)',
              border: '1px solid var(--border-strong)',
            }}
          >
            <Search size={14} style={{ color: 'var(--text-muted)' }} />
            <input
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              placeholder="搜索商户、分类、备注或账户..."
              className="flex-1 bg-transparent text-xs outline-none"
              style={{ color: 'var(--text-primary)' }}
              autoFocus
            />
            {searchText && (
              <button
                type="button"
                onClick={() => setSearchText('')}
                className="p-0.5 cursor-pointer"
                style={{ color: 'var(--text-muted)' }}
              >
                <X size={13} />
              </button>
            )}
          </div>
        )}

        {/* 按需展开的工具抽屉（收起自动记账状态、账单导入与新手指南） */}
        {toolsOpen && (
          <div className="motion-expand neon-card p-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => {
                  setToolsOpen(false);
                  onOpenAutoSettings();
                }}
                className="flex items-center gap-2 text-left min-w-0 flex-1 cursor-pointer"
              >
                <div
                  className="w-8 h-8 rounded-xl flex items-center justify-center shrink-0"
                  style={{
                    background: 'color-mix(in srgb, var(--neon-primary) 14%, transparent)',
                    color: 'var(--neon-primary)',
                  }}
                >
                  {permStatus.isNativeAndroid || permStatus.isNativeIOS ? (
                    <ShieldCheck size={16} />
                  ) : (
                    <Sparkles size={16} />
                  )}
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-semibold truncate" style={{ color: 'var(--text-primary)' }}>
                    {permStatus.isNativeAndroid
                      ? `自动记账 · 已开 ${activeAutoCount}/3 项`
                      : permStatus.isNativeIOS
                      ? `iPhone 离线识图 · ${permStatus.mediaImagesPermissionGranted ? '相册已开' : '去配置'}`
                      : '自动记账设置'}
                  </div>
                  <div className="text-[10.5px] truncate" style={{ color: 'var(--text-muted)' }}>
                    {permStatus.isNativeIOS
                      ? 'Apple Vision 截屏识账与敲击背面快捷指令'
                      : '管理截屏、短信与通知自动记账'}
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => {
                  setToolsOpen(false);
                  if (onOpenExportModal) onOpenExportModal();
                  else csvInputRef.current?.click();
                }}
                className="px-2.5 py-2 rounded-xl text-[11px] font-semibold flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
                style={{
                  background: 'var(--bg-input)',
                  color: 'var(--text-primary)',
                  border: '1px solid var(--border-subtle)',
                }}
              >
                <FileUp size={13} />
                {t('home.importExport')}
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              {onOpenRecurringModal && (
                <button
                  type="button"
                  onClick={() => {
                    setToolsOpen(false);
                    onOpenRecurringModal();
                  }}
                  className="py-1.5 px-2.5 rounded-xl text-[11px] font-semibold flex items-center justify-center gap-1 cursor-pointer"
                  style={{
                    background: 'var(--bg-input)',
                    color: 'var(--neon-primary)',
                  }}
                >
                  <CalendarClock size={12} />
                  <span>{t('home.recurring')}{recurringCount > 0 ? ` (${recurringCount})` : ''}</span>
                </button>
              )}

              {onOpenGuide && (
                <button
                  type="button"
                  onClick={() => {
                    setToolsOpen(false);
                    onOpenGuide();
                  }}
                  className="py-1.5 px-2.5 rounded-xl text-[11px] font-semibold flex items-center justify-center gap-1 cursor-pointer"
                  style={{
                    background: 'var(--bg-input)',
                    color: 'var(--neon-primary)',
                  }}
                >
                  <Sparkles size={12} />
                  <span>{t('settings.guide')}</span>
                </button>
              )}
            </div>
          </div>
        )}

        <input
          ref={csvInputRef}
          type="file"
          accept=".csv,.xlsx,.tsv,.json,.txt"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) onImportCsvFile(f);
            e.target.value = '';
          }}
        />
      </div>

      {/* 外币独立资产舱（仅当存在外币流水时自动出现，国际汇率实时自动显示，支持一键结汇转入本币账户） */}
      {foreignBuckets.length > 0 && onSettleForeignToPrimary && (
        <CurrencyVaultCard
          primaryCurrency={primaryCurrency}
          foreignBuckets={foreignBuckets}
          accounts={accounts}
          fxUpdatedAt={settings.fxUpdatedAt}
          fxLiveStatus={fxLiveStatus}
          onSettleToPrimary={onSettleForeignToPrimary}
        />
      )}

      {/* 按天分组的收支流水 */}
      {groupedByDate.length === 0 ? (
        <div key={`empty_${selectedDayKey || activeMonthKey}_${filterType}`} className="motion-panel neon-card p-8 text-center">
          <div className="text-sm font-medium" style={{ color: 'var(--text-secondary)' }}>
            {selectedDayKey ? `${selectedDayKey} · ${t('home.emptyDay')}` : t('home.emptyMonth')}
          </div>
          <div className="text-xs mt-1.5" style={{ color: 'var(--text-muted)' }}>
            点击右下角「+」手动添加，或点击「同步 / 账单」自动归集
          </div>
        </div>
      ) : (
        <div key={`list_${selectedDayKey || activeMonthKey}_${filterType}`} className="motion-panel space-y-3">
          {groupedByDate.map(([dateKey, items], groupIdx) => {
            const dayExp = items
              .filter((i) => i.type === 'expense' && resolveTxCurrency(i, primaryCurrency) === primaryCurrency)
              .reduce((s, i) => s + i.amount, 0);
            const dayInc = items
              .filter((i) => i.type === 'income' && resolveTxCurrency(i, primaryCurrency) === primaryCurrency)
              .reduce((s, i) => s + i.amount, 0);
            const isToday = dateKey === todayKey;
            const dayHoliday = getHolidayInfo(dateKey);

            return (
              <div
                key={dateKey}
                className="neon-card overflow-hidden motion-stagger-item"
                style={{
                  animationDelay: `${Math.min(groupIdx, 4) * 26}ms`,
                  contain: 'layout style',
                }}
              >
                <div
                  className="px-4 py-2.5 flex items-center justify-between text-[11px]"
                  style={{
                    background: 'color-mix(in srgb, var(--bg-input) 65%, transparent)',
                    borderBottom: '1px solid var(--border-subtle)',
                  }}
                >
                  <span className="font-semibold flex items-center gap-1.5" style={{ color: 'var(--text-secondary)' }}>
                    <span>
                      {dateKey} {isToday ? `· ${t('home.today')}` : ''}
                    </span>
                    {dayHoliday && (
                      <span
                        className="px-1.5 py-0.5 rounded text-[9.5px]"
                        style={{
                          background: 'color-mix(in srgb, var(--neon-warn) 16%, transparent)',
                          color: 'var(--neon-warn)',
                        }}
                      >
                        {dayHoliday.shortName}
                      </span>
                    )}
                  </span>
                  <div className="flex items-center gap-2.5 tabular-nums">
                    {batchMode ? (
                      <button
                        type="button"
                        onClick={() => toggleSelectGroup(items)}
                        className="px-2 py-0.5 rounded-lg text-[10px] font-bold cursor-pointer"
                        style={{
                          background: items.every((i) => selectedSet.has(i.id))
                            ? 'var(--neon-primary)'
                            : 'var(--bg-card-solid)',
                          color: items.every((i) => selectedSet.has(i.id))
                            ? 'var(--on-neon-primary)'
                            : 'var(--neon-primary)',
                          border: '1px solid var(--border-strong)',
                        }}
                      >
                        {items.every((i) => selectedSet.has(i.id)) ? '取消本天' : '选本天'}
                      </button>
                    ) : (
                      <>
                        {dayInc > 0 && (
                          <span style={{ color: 'var(--neon-income)' }}>
                            +{settings.currencySymbol}
                            {dayInc.toFixed(2)}
                          </span>
                        )}
                        {dayExp > 0 && (
                          <span style={{ color: 'var(--text-secondary)' }}>
                            -{settings.currencySymbol}
                            {dayExp.toFixed(2)}
                          </span>
                        )}
                      </>
                    )}
                  </div>
                </div>

                <div>
                  {items.map((tx, idx) => {
                    const cat = categoryMap.get(tx.categoryId);
                    const acc = accountMap.get(tx.accountId);
                    const src = SOURCE_LABELS[tx.source] || SOURCE_LABELS.manual;
                    const timeStr = new Date(tx.timestamp).toTimeString().slice(0, 5);
                    const canJumpSms = tx.source === 'sms' || Boolean(tx.smsSender);
                    const txCur = resolveTxCurrency(tx, primaryCurrency);
                    const isForeignTx = txCur !== primaryCurrency;
                    const txSymbol = isForeignTx ? getCurrencyMeta(txCur).symbol : settings.currencySymbol;
                    const isChecked = batchMode && selectedSet.has(tx.id);

                    return (
                      <div
                        key={tx.id}
                        role="button"
                        tabIndex={0}
                        onClick={() => {
                          if (batchMode) toggleSelectTx(tx.id);
                          else onEditTransaction(tx);
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            if (batchMode) toggleSelectTx(tx.id);
                            else onEditTransaction(tx);
                          }
                        }}
                        className="w-full px-4 py-3 flex items-center gap-3 text-left transition-colors cursor-pointer"
                        style={{
                          borderTop: idx > 0 ? '1px solid var(--border-subtle)' : 'none',
                          background: isChecked
                            ? 'color-mix(in srgb, var(--neon-expense) 8%, transparent)'
                            : 'transparent',
                        }}
                      >
                        {batchMode && (
                          <div
                            className="w-5 h-5 rounded-full flex items-center justify-center shrink-0 transition-all"
                            style={{
                              background: isChecked ? 'var(--neon-expense)' : 'var(--bg-input)',
                              border: isChecked
                                ? 'none'
                                : '1.5px solid var(--border-strong)',
                              color: '#FFFFFF',
                            }}
                          >
                            {isChecked && <Check size={12} strokeWidth={3} />}
                          </div>
                        )}
                        <IconBadge
                          icon={cat?.icon || 'Tag'}
                          color={cat?.color || '#4F46E5'}
                          size={18}
                          boxSize={40}
                        />
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span
                              className="text-sm font-medium truncate"
                              style={{ color: 'var(--text-primary)' }}
                            >
                              {tx.merchant || localizeCategoryName(tx.categoryId, cat?.name || '未命名', lang)}
                            </span>
                            {activeBook.isShared && tx.authorName && (
                              <span
                                className="px-1.5 py-0.5 rounded text-[9px] font-semibold shrink-0 whitespace-nowrap"
                                style={{
                                  background: 'color-mix(in srgb, var(--neon-primary) 14%, transparent)',
                                  color: 'var(--neon-primary)',
                                }}
                              >
                                {tx.authorName}
                              </span>
                            )}
                            {isForeignTx && (
                              <span
                                className="px-1.5 py-0.5 rounded text-[9px] font-bold shrink-0 whitespace-nowrap"
                                style={{
                                  background: 'color-mix(in srgb, #2563EB 15%, transparent)',
                                  color: '#2563EB',
                                }}
                              >
                                {txCur}
                              </span>
                            )}
                            {tx.source !== 'manual' && (
                              <span
                                className="px-1.5 py-0.5 rounded text-[9px] font-medium shrink-0 whitespace-nowrap"
                                style={{
                                  background: `${src.color}1F`,
                                  color: src.color,
                                }}
                              >
                                {lang === 'zh-CN' || lang === 'zh-TW' ? src.text : src.textEn}
                              </span>
                            )}
                          </div>
                          <div
                            className="text-[11px] truncate mt-0.5 flex items-center gap-1.5"
                            style={{ color: 'var(--text-muted)' }}
                          >
                            <span>{localizeCategoryName(tx.categoryId, cat?.name || '未分类', lang)}</span>
                            <span>·</span>
                            <span>{localizeAccountName(tx.accountId, acc?.name || '默认账户', lang)}</span>
                            <span>·</span>
                            <span className="tabular-nums">{timeStr}</span>
                            {tx.note && (
                              <>
                                <span>·</span>
                                <span className="truncate">{tx.note}</span>
                              </>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          {canJumpSms && !batchMode && (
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
                              className="px-2 py-1 rounded-xl text-[10px] font-semibold flex items-center gap-1 cursor-pointer transition-transform active:scale-95 whitespace-nowrap"
                              style={{
                                background: 'color-mix(in srgb, #0EA5E9 14%, transparent)',
                                color: '#0284C7',
                                border: '1px solid color-mix(in srgb, #0EA5E9 32%, transparent)',
                              }}
                              title={tx.smsSender ? `跳转到 ${tx.smsSender} 的原短信` : '跳转到系统原短信'}
                            >
                              <MessageSquareText size={11} />
                              <span>{lang === 'zh-CN' || lang === 'zh-TW' ? '原短信' : 'SMS'}</span>
                            </button>
                          )}

                          <div
                            className="text-sm font-bold tabular-nums"
                            style={{
                              color:
                                tx.type === 'income'
                                  ? 'var(--neon-income)'
                                  : 'var(--text-primary)',
                            }}
                          >
                            {tx.type === 'income' ? '+' : '-'}
                            {txSymbol}
                            {tx.amount.toFixed(2)}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* 统一「切换查看时间」弹窗：按日（节日日历）与按月（12个月网格）合二为一，彻底理顺！ */}
      {timePickerOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="sheet-backdrop"
            style={{ zIndex: 92 }}
            onClick={(e) => {
              e.stopPropagation();
              setTimePickerOpen(false);
            }}
          >
            <div className="sheet-panel" style={{ maxHeight: '88vh' }} onClick={(e) => e.stopPropagation()}>
              {/* 顶栏 + 按日 / 按月 弹性切换滑块 */}
              <div
                className="px-4 pt-4 pb-3 space-y-2.5 shrink-0"
                style={{ borderBottom: '1px solid var(--border-subtle)' }}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
                    {t('home.timePickerTitle')}
                  </div>
                  <button
                    type="button"
                    onClick={() => setTimePickerOpen(false)}
                    className="p-1.5 rounded-full cursor-pointer"
                    style={{ background: 'var(--bg-input)', color: 'var(--text-secondary)' }}
                  >
                    <X size={16} />
                  </button>
                </div>

                <div
                  className="relative grid grid-cols-2 p-1 rounded-2xl text-xs font-bold"
                  style={{
                    background: 'var(--bg-input)',
                    border: '1px solid var(--border-subtle)',
                  }}
                >
                  <div
                    className="seg-indicator absolute top-1 bottom-1 left-1 rounded-xl pointer-events-none"
                    style={{
                      width: 'calc((100% - 8px) / 2)',
                      transform: `translateX(${timePickerTab === 'month' ? 100 : 0}%)`,
                      background: 'var(--neon-primary)',
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => {
                      hapticLight();
                      setTimePickerTab('day');
                    }}
                    className="relative z-10 py-1.5 rounded-xl cursor-pointer transition-colors"
                    style={{
                      color: timePickerTab === 'day' ? 'var(--on-neon-primary)' : 'var(--text-secondary)',
                    }}
                  >
                    {t('home.tabByDay')}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      hapticLight();
                      setTimePickerTab('month');
                    }}
                    className="relative z-10 py-1.5 rounded-xl cursor-pointer transition-colors"
                    style={{
                      color: timePickerTab === 'month' ? 'var(--on-neon-primary)' : 'var(--text-secondary)',
                    }}
                  >
                    {t('home.tabByMonth')}
                  </button>
                </div>
              </div>

              {/* 面板主体：按日日历 或 按月 12 格网格 */}
              <div className="p-3.5 overflow-y-auto flex-1 min-h-0">
                {timePickerTab === 'day' ? (
                  <HolidayCalendar
                    year={calendarYear}
                    month={calendarMonth}
                    selectedDate={selectedDayKey || todayKey}
                    transactions={transactions}
                    aiReviews={aiReviews}
                    dailyNotes={dailyNotes}
                    schedules={schedules}
                    currencySymbol={settings.currencySymbol}
                    primaryCurrency={primaryCurrency}
                    dailyBudget={settings.dailyBudget}
                    compact
                    onChangeMonth={(y, m) => {
                      setCalendarYear(y);
                      setCalendarMonth(m);
                    }}
                    onSelectDate={(dateKey) => {
                      hapticLight();
                      setSelectedDayKey(dateKey);
                      setBatchMode(false);
                      setSelectedTxIds([]);
                      setTimePickerOpen(false);
                    }}
                  />
                ) : (
                  <div className="space-y-3.5 py-1">
                    {(() => {
                      const now = new Date();
                      const curYear = now.getFullYear();
                      const curMonth = now.getMonth() + 1;
                      const yearPrefix = `${pickerYear}-`;
                      let yearIncome = 0;
                      let yearExpense = 0;
                      let yearTxCount = 0;
                      monthOverviewMap.forEach((v, k) => {
                        if (!k.startsWith(yearPrefix)) return;
                        yearIncome += v.income;
                        yearExpense += v.expense;
                        yearTxCount += v.count;
                      });
                      const yearNet = yearIncome - yearExpense;
                      const formatMonthNetCompact = (val: number) => {
                        const abs = Math.abs(val);
                        const sign = val > 0 ? '+' : val < 0 ? '-' : '';
                        return `${sign}${settings.currencySymbol}${abs.toFixed(2)}`;
                      };
                      const getNetFontSize = (txt: string) => {
                        if (txt.length >= 11) return '9px';
                        if (txt.length >= 9) return '9.5px';
                        return '10.5px';
                      };
                      return (
                        <>
                          <div
                            className="px-3 py-2 rounded-2xl flex items-center justify-between"
                            style={{
                              background: 'var(--bg-input)',
                              border: '1px solid var(--border-subtle)',
                            }}
                          >
                            <button
                              type="button"
                              onClick={() => {
                                hapticLight();
                                setPickerYear((y) => Math.max(2015, y - 1));
                              }}
                              className="w-8 h-8 rounded-xl flex items-center justify-center cursor-pointer active:scale-90"
                              style={{
                                background: 'var(--bg-card-solid)',
                                color: 'var(--text-primary)',
                                border: '1px solid var(--border-subtle)',
                              }}
                            >
                              <ChevronLeft size={16} />
                            </button>
                            <div className="text-center">
                              <div className="text-sm font-extrabold tabular-nums" style={{ color: 'var(--text-primary)' }}>
                                {pickerYear} 年
                              </div>
                              {yearTxCount > 0 && (
                                <div className="text-[10px] tabular-nums font-bold mt-0.5 flex items-center justify-center gap-1.5">
                                  <span style={{ color: 'var(--text-muted)', fontWeight: 500 }}>{t('home.yearNet')}</span>
                                  <span
                                    style={{
                                      color:
                                        yearNet > 0
                                          ? '#E11D48'
                                          : yearNet < 0
                                          ? '#059669'
                                          : 'var(--text-secondary)',
                                    }}
                                  >
                                    {formatMonthNetCompact(yearNet)}
                                  </span>
                                </div>
                              )}
                            </div>
                            <button
                              type="button"
                              disabled={pickerYear >= curYear}
                              onClick={() => {
                                hapticLight();
                                setPickerYear((y) => Math.min(curYear, y + 1));
                              }}
                              className="w-8 h-8 rounded-xl flex items-center justify-center cursor-pointer disabled:opacity-30 active:scale-90"
                              style={{
                                background: 'var(--bg-card-solid)',
                                color: 'var(--text-primary)',
                                border: '1px solid var(--border-subtle)',
                              }}
                            >
                              <ChevronRight size={16} />
                            </button>
                          </div>

                          {/* 12 个月 3×4 宽裕网格：红增（#E11D48）/ 绿减（#059669）本月盈余精确两位小数一目了然 */}
                          <div className="grid grid-cols-3 gap-2">
                            {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((m) => {
                              const mk = `${pickerYear}-${String(m).padStart(2, '0')}`;
                              const isFuture = pickerYear > curYear || (pickerYear === curYear && m > curMonth);
                              const isSelected = !selectedDayKey && activeMonthKey === mk;
                              const isThisMonth = pickerYear === curYear && m === curMonth;
                              const ov = monthOverviewMap.get(mk);
                              const cnt = ov?.count || 0;
                              const hasPrimary = (ov?.primaryCount || 0) > 0;
                              const mNet = ov?.net || 0;
                              const netText = hasPrimary ? formatMonthNetCompact(mNet) : '';
                              return (
                                <button
                                  key={m}
                                  type="button"
                                  disabled={isFuture && cnt === 0}
                                  onClick={() => {
                                    hapticLight();
                                    jumpToMonthKey(mk);
                                  }}
                                  className="py-2.5 px-2 rounded-2xl flex flex-col items-center justify-center gap-1 cursor-pointer transition-all active:scale-95 disabled:opacity-30"
                                  style={{
                                    background: isSelected
                                      ? 'color-mix(in srgb, var(--neon-primary) 16%, var(--bg-card-solid))'
                                      : cnt > 0
                                      ? 'color-mix(in srgb, var(--neon-primary) 7%, var(--bg-input))'
                                      : 'var(--bg-input)',
                                    color: 'var(--text-primary)',
                                    border: isSelected
                                      ? '2px solid var(--neon-primary)'
                                      : `1px solid ${
                                          isThisMonth ? 'var(--border-strong)' : 'var(--border-subtle)'
                                        }`,
                                  }}
                                >
                                  <div className="w-full flex items-center justify-between gap-1">
                                    <span
                                      className="text-xs font-extrabold tabular-nums"
                                      style={{
                                        color: isSelected
                                          ? 'var(--neon-primary)'
                                          : 'var(--text-primary)',
                                      }}
                                    >
                                      {m}月
                                    </span>
                                    <span
                                      className="text-[9px] tabular-nums font-medium"
                                      style={{ color: 'var(--text-muted)' }}
                                    >
                                      {cnt > 0 ? `${cnt}笔` : isThisMonth ? '本月' : ''}
                                    </span>
                                  </div>
                                  <div className="h-[15px] w-full flex items-center justify-center">
                                    {hasPrimary ? (
                                      <span
                                        className="font-extrabold tabular-nums leading-none whitespace-nowrap"
                                        style={{
                                          fontSize: getNetFontSize(netText),
                                          letterSpacing: '-0.02em',
                                          color:
                                            mNet > 0
                                              ? '#E11D48'
                                              : mNet < 0
                                              ? '#059669'
                                              : 'var(--text-secondary)',
                                        }}
                                      >
                                        {netText}
                                      </span>
                                    ) : cnt > 0 ? (
                                      <span
                                        className="text-[9.5px] font-semibold leading-none"
                                        style={{ color: 'var(--text-muted)' }}
                                      >
                                        外币账单
                                      </span>
                                    ) : (
                                      <span
                                        className="text-[10px] leading-none"
                                        style={{ color: 'var(--text-muted)', opacity: 0.6 }}
                                      >
                                        —
                                      </span>
                                    )}
                                  </div>
                                </button>
                              );
                            })}
                          </div>
                        </>
                      );
                    })()}
                  </div>
                )}
              </div>

              {/* 底部极简双直达按钮 */}
              <div
                className="px-4 pt-3 pb-2 grid grid-cols-2 gap-2 shrink-0"
                style={{ borderTop: '1px solid var(--border-subtle)' }}
              >
                <button
                  type="button"
                  onClick={() => {
                    hapticLight();
                    setSelectedDayKey(null);
                    setMonthOffset(0);
                    setBatchMode(false);
                    setSelectedTxIds([]);
                    setTimePickerOpen(false);
                  }}
                  className="py-2.5 rounded-2xl text-xs font-bold cursor-pointer"
                  style={{
                    background: 'var(--bg-input)',
                    color: 'var(--text-primary)',
                    border: '1px solid var(--border-subtle)',
                  }}
                >
                  {t('home.viewThisMonth')}
                </button>
                <button
                  type="button"
                  onClick={handleReturnToday}
                  className="py-2.5 rounded-2xl text-xs font-bold inline-flex items-center justify-center gap-1 cursor-pointer"
                  style={{
                    background: 'var(--neon-primary)',
                    color: 'var(--on-neon-primary)',
                  }}
                >
                  <RotateCcw size={13} />
                  <span>{t('home.backToday')}</span>
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* 流水页按日期区间同步短信弹窗（iOS 端自动切为 Apple Vision 离线截屏识账面板） */}
      <SmsSyncRangeModal
        open={smsSyncModalOpen}
        todayDateKey={todayKey}
        isNativeAndroid={permStatus.isNativeAndroid}
        isNativeIOS={permStatus.isNativeIOS}
        syncing={syncing}
        transactions={transactions}
        aiReviews={aiReviews}
        dailyNotes={dailyNotes}
        schedules={schedules}
        currencySymbol={settings.currencySymbol}
        primaryCurrency={primaryCurrency}
        dailyBudget={settings.dailyBudget}
        onClose={() => setSmsSyncModalOpen(false)}
        onSyncSmsRange={onScanSmsRange}
        onSyncPendingOnly={onSyncPendingEvents}
        onScanLatestScreenshotIOS={onScanLatestScreenshotIOS}
      />

      {/* 总剩余全历史构成明细弹窗：一眼看清每一分钱来自哪个月，点任意月份直达排查/删除旧账单！ */}
      {balanceBreakdownOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="sheet-backdrop"
            style={{ zIndex: 91 }}
            onClick={(e) => {
              e.stopPropagation();
              setBalanceBreakdownOpen(false);
            }}
          >
            <div
              className="sheet-panel"
              style={{ maxHeight: '80vh' }}
              onClick={(e) => e.stopPropagation()}
            >
              <div
                className="px-4 pt-4 pb-3 flex items-start justify-between gap-2 shrink-0"
                style={{ borderBottom: '1px solid var(--border-subtle)' }}
              >
                <div>
                  <div className="text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
                    总剩余构成明细
                  </div>
                  <div className="text-[10.5px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
                    总剩余 = 全部历史月份主货币总收入 − 总支出（含非本月记录）
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setBalanceBreakdownOpen(false)}
                  className="p-1.5 rounded-full cursor-pointer shrink-0"
                  style={{ background: 'var(--bg-input)', color: 'var(--text-secondary)' }}
                >
                  <X size={16} />
                </button>
              </div>

              <div className="p-4 space-y-3 overflow-y-auto flex-1 min-h-0">
                <div
                  className="p-3 rounded-2xl grid grid-cols-3 gap-2 text-center"
                  style={{
                    background: 'var(--bg-input)',
                    border: '1px solid var(--border-subtle)',
                  }}
                >
                  <div>
                    <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                      历史总收入({summary.allTimeIncomeCount})
                    </div>
                    <div className="text-xs font-extrabold tabular-nums mt-0.5" style={{ color: 'var(--neon-income)' }}>
                      +{settings.currencySymbol}
                      {summary.allTimeIncome.toFixed(2)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                      历史总支出({summary.allTimeExpenseCount})
                    </div>
                    <div className="text-xs font-extrabold tabular-nums mt-0.5" style={{ color: 'var(--neon-expense)' }}>
                      -{settings.currencySymbol}
                      {summary.allTimeExpense.toFixed(2)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                      当前总剩余
                    </div>
                    <div
                      className="text-xs font-extrabold tabular-nums mt-0.5"
                      style={{
                        color:
                          summary.totalRemaining >= 0
                            ? 'var(--neon-income)'
                            : 'var(--neon-expense)',
                      }}
                    >
                      {summary.totalRemaining >= 0 ? '+' : '-'}
                      {settings.currencySymbol}
                      {Math.abs(summary.totalRemaining).toFixed(2)}
                    </div>
                  </div>
                </div>

                {summary.initBal !== 0 && (
                  <div className="text-[11px] px-1 tabular-nums" style={{ color: 'var(--text-secondary)' }}>
                    含账户初始余额：{summary.initBal >= 0 ? '+' : '-'}
                    {settings.currencySymbol}
                    {Math.abs(summary.initBal).toFixed(2)}
                  </div>
                )}

                <div className="space-y-1.5">
                  <div className="text-[11px] font-semibold px-0.5" style={{ color: 'var(--text-secondary)' }}>
                    按月份汇总（点任意月份直接切过去查看或批量删旧账）
                  </div>
                  {summary.monthBreakdown.length === 0 ? (
                    <div className="py-6 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
                      暂无本国主货币历史流水
                    </div>
                  ) : (
                    summary.monthBreakdown.map((m) => {
                      const mNet = m.income - m.expense;
                      const isCurViewing = !selectedDayKey && activeMonthKey === m.monthKey;
                      return (
                        <button
                          key={m.monthKey}
                          type="button"
                          onClick={() => {
                            hapticLight();
                            jumpToMonthKey(m.monthKey);
                          }}
                          className="w-full px-3 py-2.5 rounded-2xl flex items-center justify-between gap-2 text-left cursor-pointer active:scale-[0.99]"
                          style={{
                            background: isCurViewing
                              ? 'color-mix(in srgb, var(--neon-primary) 12%, var(--bg-input))'
                              : 'var(--bg-input)',
                            border: `1px solid ${
                              isCurViewing ? 'var(--neon-primary)' : 'var(--border-subtle)'
                            }`,
                          }}
                        >
                          <div className="min-w-0">
                            <div className="text-xs font-bold flex items-center gap-1.5" style={{ color: 'var(--text-primary)' }}>
                              <span>{m.monthKey}</span>
                              <span
                                className="px-1.5 py-0.5 rounded-full text-[9.5px] font-semibold"
                                style={{
                                  background: 'var(--bg-card-solid)',
                                  color: 'var(--text-muted)',
                                }}
                              >
                                {m.count} 笔
                              </span>
                            </div>
                            <div className="text-[10px] tabular-nums mt-0.5" style={{ color: 'var(--text-muted)' }}>
                              收 +{settings.currencySymbol}
                              {m.income.toFixed(2)} · 支 -{settings.currencySymbol}
                              {m.expense.toFixed(2)}
                            </div>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <span
                              className="text-xs font-extrabold tabular-nums"
                              style={{
                                color: mNet >= 0 ? 'var(--neon-income)' : 'var(--neon-expense)',
                              }}
                            >
                              {mNet >= 0 ? '+' : '-'}
                              {settings.currencySymbol}
                              {Math.abs(mNet).toFixed(2)}
                            </span>
                            <ChevronRight size={13} style={{ color: 'var(--text-muted)' }} />
                          </div>
                        </button>
                      );
                    })
                  )}
                </div>
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* 3 秒防呆确认弹窗：批量删除账单 */}
      <SafeDeleteModal
        open={batchDeleteModalOpen && selectedSet.size > 0}
        title={`确定要批量删除这 ${selectedSet.size} 笔账单吗？`}
        targetSummary={selectedBatchSummary}
        description="批量删除后，这些流水将从收支统计与消费曲线中移除，请冷静确认。"
        confirmLabel={`确认删除 (${selectedSet.size})`}
        onCancel={() => setBatchDeleteModalOpen(false)}
        onConfirm={() => {
          const ids = Array.from(selectedSet);
          setBatchDeleteModalOpen(false);
          setBatchMode(false);
          setSelectedTxIds([]);
          if (ids.length > 0 && onBatchDeleteTransactions) {
            onBatchDeleteTransactions(ids);
          }
        }}
      />
    </div>
  );
};

export const HomeView = memo(
  HomeViewImpl,
  (prev, next) => !prev.isActive && !next.isActive
);
