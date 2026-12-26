import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import {
  CalendarClock,
  ChevronDown,
  Pause,
  Play,
  Plus,
  Sparkles,
  Trash2,
  X,
  Zap,
} from 'lucide-react';
import {
  Account,
  Category,
  CurrencyCode,
  RecurringFrequency,
  RecurringRule,
  TransactionType,
} from '../types/ledger';
import {
  describeRecurringCycle,
  getNextDueDateKey,
  RECURRING_QUICK_TEMPLATES,
  RecurringTemplate,
} from '../services/recurringEngine';
import { getCurrencyMeta, roundMoney2 } from '../services/currencyEngine';
import { formatDateKey } from '../services/reviewEngine';
import { hapticLight, hapticSuccess } from '../services/haptics';
import { SafeDeleteModal } from './SafeDeleteModal';
import { CurrencyPickerModal, FxLiveStatus } from './CurrencyPickerModal';

interface RecurringBillsModalProps {
  open: boolean;
  bookId: string;
  primaryCurrency: CurrencyCode;
  fxRatesToUsd?: Partial<Record<CurrencyCode, number>>;
  fxUpdatedAt?: number;
  fxLiveStatus?: FxLiveStatus;
  rules: RecurringRule[];
  categories: Category[];
  accounts: Account[];
  onClose: () => void;
  onSaveRule: (rule: Omit<RecurringRule, 'id' | 'createdAt' | 'updatedAt'>, editingId?: string) => void;
  onToggleRule: (ruleId: string) => void;
  onDeleteRule: (ruleId: string) => void;
  onTriggerNow: (rule: RecurringRule) => void;
  onNotify: (msg: string) => void;
}

const WEEK_OPTIONS = [
  { val: 1, label: '周一' },
  { val: 2, label: '周二' },
  { val: 3, label: '周三' },
  { val: 4, label: '周四' },
  { val: 5, label: '周五' },
  { val: 6, label: '周六' },
  { val: 0, label: '周日' },
];

export const RecurringBillsModal: React.FC<RecurringBillsModalProps> = ({
  open,
  bookId,
  primaryCurrency,
  fxRatesToUsd,
  fxUpdatedAt,
  fxLiveStatus = 'live',
  rules,
  categories,
  accounts,
  onClose,
  onSaveRule,
  onToggleRule,
  onDeleteRule,
  onTriggerNow,
  onNotify,
}) => {
  const [formOpen, setFormOpen] = useState(false);
  const [currencyPickerOpen, setCurrencyPickerOpen] = useState(false);
  const [name, setName] = useState('');
  const [type, setType] = useState<TransactionType>('expense');
  const [amountStr, setAmountStr] = useState('');
  const [currency, setCurrency] = useState<CurrencyCode>(primaryCurrency);
  const [frequency, setFrequency] = useState<RecurringFrequency>('monthly');
  const [dayOfMonth, setDayOfMonth] = useState(1);
  const [dayOfWeek, setDayOfWeek] = useState(1);
  const [monthOfYear, setMonthOfYear] = useState(1);
  const [categoryId, setCategoryId] = useState('exp_housing');
  const [accountId, setAccountId] = useState(accounts[0]?.id || 'acc_bank');
  const [note, setNote] = useState('');
  const [pendingDelete, setPendingDelete] = useState<RecurringRule | null>(null);

  if (!open || typeof document === 'undefined') return null;

  const bookRules = rules.filter((r) => r.bookId === bookId);
  const filteredCats = categories.filter((c) => c.type === type);

  const applyTemplate = (tpl: RecurringTemplate) => {
    hapticLight();
    setName(tpl.name);
    setType(tpl.type);
    setAmountStr(tpl.amount.toFixed(2));
    setCurrency(primaryCurrency);
    setFrequency(tpl.frequency);
    setDayOfMonth(tpl.dayOfMonth ?? 1);
    setDayOfWeek(tpl.dayOfWeek ?? 1);
    setCategoryId(tpl.categoryId);
    setAccountId(tpl.accountId);
    setNote(tpl.note || '');
    setFormOpen(true);
  };

  const handleSubmit = () => {
    const cleanName = name.trim();
    const amt = roundMoney2(Number.parseFloat(amountStr) || 0);
    if (!cleanName) {
      onNotify('先给这笔定期账单起个名字（比如：每月房租）');
      return;
    }
    if (amt <= 0) {
      onNotify('请填写大于 0 的金额');
      return;
    }
    const validCat = filteredCats.some((c) => c.id === categoryId)
      ? categoryId
      : filteredCats[0]?.id || 'exp_other';

    hapticSuccess();
    onSaveRule({
      bookId,
      name: cleanName,
      type,
      amount: amt,
      currency,
      categoryId: validCat,
      accountId: accountId || accounts[0]?.id || 'acc_bank',
      merchant: cleanName,
      note: note.trim(),
      frequency,
      dayOfMonth: frequency === 'monthly' || frequency === 'yearly' ? dayOfMonth : undefined,
      dayOfWeek: frequency === 'weekly' ? dayOfWeek : undefined,
      monthOfYear: frequency === 'yearly' ? monthOfYear : undefined,
      startDateKey: formatDateKey(Date.now()),
      enabled: true,
    });
    setName('');
    setAmountStr('');
    setNote('');
    setFormOpen(false);
  };

  return createPortal(
    <div className="sheet-backdrop" style={{ zIndex: 84 }} onClick={onClose}>
      <div
        className="sheet-panel"
        style={{ height: '86vh', maxHeight: '86vh' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="px-4 pt-4 pb-3 flex items-center justify-between gap-2 shrink-0"
          style={{ borderBottom: '1px solid var(--border-subtle)' }}
        >
          <div className="flex items-center gap-2">
            <div
              className="w-8 h-8 rounded-xl flex items-center justify-center"
              style={{
                background: 'color-mix(in srgb, var(--neon-primary) 14%, transparent)',
                color: 'var(--neon-primary)',
              }}
            >
              <CalendarClock size={16} />
            </div>
            <div>
              <div className="text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
                定期固定账单（{bookRules.length} 条）
              </div>
              <div className="text-[10.5px]" style={{ color: 'var(--text-muted)' }}>
                房租、工资、会员订阅到期自动入账，省心不漏记
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                hapticLight();
                setCurrency(primaryCurrency);
                setFormOpen((v) => !v);
              }}
              className="px-2.5 py-1.5 rounded-xl text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
              style={{
                background: 'var(--neon-primary)',
                color: 'var(--on-neon-primary)',
              }}
            >
              <Plus size={12} />
              <span>{formOpen ? '收起表单' : '新增定期'}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-full cursor-pointer"
              style={{ background: 'var(--bg-input)', color: 'var(--text-secondary)' }}
            >
              <X size={16} />
            </button>
          </div>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-3.5">
          {/* 快捷模板条 */}
          <div className="space-y-1.5">
            <div className="text-[11px] font-semibold flex items-center gap-1" style={{ color: 'var(--text-secondary)' }}>
              <Sparkles size={12} style={{ color: 'var(--neon-primary)' }} />
              常用固定账单一键套用
            </div>
            <div className="flex items-center gap-1.5 flex-wrap">
              {RECURRING_QUICK_TEMPLATES.map((tpl) => (
                <button
                  key={tpl.name}
                  type="button"
                  onClick={() => applyTemplate(tpl)}
                  className="px-2.5 py-1 rounded-full text-[11px] font-semibold cursor-pointer"
                  style={{
                    background: 'var(--bg-input)',
                    color: 'var(--text-primary)',
                    border: '1px solid var(--border-subtle)',
                  }}
                >
                  + {tpl.name}
                </button>
              ))}
            </div>
          </div>

          {/* 新建表单 */}
          {formOpen && (
            <div
              className="p-3.5 rounded-2xl space-y-2.5 motion-expand"
              style={{
                background: 'var(--bg-input)',
                border: '1.5px solid var(--border-strong)',
              }}
            >
              <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl" style={{ background: 'var(--bg-card-solid)' }}>
                {(['expense', 'income'] as const).map((t) => {
                  const active = type === t;
                  return (
                    <button
                      key={t}
                      type="button"
                      onClick={() => {
                        setType(t);
                        const first = categories.find((c) => c.type === t);
                        if (first) setCategoryId(first.id);
                      }}
                      className="py-1.5 rounded-lg text-xs font-bold cursor-pointer"
                      style={{
                        background: active
                          ? t === 'expense'
                            ? 'var(--neon-expense)'
                            : 'var(--neon-income)'
                          : 'transparent',
                        color: active ? '#FFFFFF' : 'var(--text-secondary)',
                      }}
                    >
                      {t === 'expense' ? '固定支出（自动减钱）' : '固定收入（自动加钱）'}
                    </button>
                  );
                })}
              </div>

              <div className="grid grid-cols-2 gap-2">
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="账单名称（如：每月房租）"
                  className="px-3 py-2 rounded-xl text-xs outline-none"
                  style={{ background: 'var(--bg-card-solid)', color: 'var(--text-primary)' }}
                />
                <div className="flex items-center gap-1.5 px-2.5 py-2 rounded-xl" style={{ background: 'var(--bg-card-solid)' }}>
                  <button
                    type="button"
                    onClick={() => setCurrencyPickerOpen(true)}
                    className="px-1.5 py-0.5 rounded-lg text-[11px] font-bold inline-flex items-center gap-0.5 shrink-0 cursor-pointer"
                    style={{
                      background: 'var(--bg-input)',
                      color: 'var(--neon-primary)',
                    }}
                  >
                    <span>{getCurrencyMeta(currency).flag}</span>
                    <span>{getCurrencyMeta(currency).symbol}</span>
                    <ChevronDown size={10} />
                  </button>
                  <input
                    type="number"
                    step="0.01"
                    value={amountStr}
                    onChange={(e) => setAmountStr(e.target.value)}
                    placeholder="0.00"
                    className="w-full bg-transparent text-xs font-bold tabular-nums outline-none min-w-0"
                    style={{ color: 'var(--text-primary)' }}
                  />
                </div>
              </div>

              {/* 周期选择 */}
              <div className="flex items-center gap-1.5 flex-wrap">
                {(
                  [
                    { id: 'monthly', label: '每月' },
                    { id: 'weekly', label: '每周' },
                    { id: 'daily', label: '每天' },
                    { id: 'yearly', label: '每年' },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setFrequency(f.id)}
                    className="px-2.5 py-1 rounded-full text-[11px] font-semibold cursor-pointer"
                    style={{
                      background: frequency === f.id ? 'var(--neon-primary)' : 'var(--bg-card-solid)',
                      color: frequency === f.id ? 'var(--on-neon-primary)' : 'var(--text-secondary)',
                    }}
                  >
                    {f.label}
                  </button>
                ))}

                {frequency === 'monthly' && (
                  <label className="flex items-center gap-1 text-[11px] ml-auto" style={{ color: 'var(--text-secondary)' }}>
                    每月
                    <input
                      type="number"
                      min={1}
                      max={31}
                      value={dayOfMonth}
                      onChange={(e) => setDayOfMonth(Math.min(31, Math.max(1, Number(e.target.value) || 1)))}
                      className="w-12 px-1.5 py-1 rounded-lg text-center font-bold tabular-nums"
                      style={{ background: 'var(--bg-card-solid)', color: 'var(--neon-primary)' }}
                    />
                    号
                  </label>
                )}

                {frequency === 'weekly' && (
                  <select
                    value={dayOfWeek}
                    onChange={(e) => setDayOfWeek(Number(e.target.value))}
                    className="ml-auto px-2 py-1 rounded-lg text-[11px] font-bold"
                    style={{ background: 'var(--bg-card-solid)', color: 'var(--neon-primary)' }}
                  >
                    {WEEK_OPTIONS.map((w) => (
                      <option key={w.val} value={w.val}>
                        {w.label}
                      </option>
                    ))}
                  </select>
                )}

                {frequency === 'yearly' && (
                  <div className="flex items-center gap-1 text-[11px] ml-auto" style={{ color: 'var(--text-secondary)' }}>
                    <input
                      type="number"
                      min={1}
                      max={12}
                      value={monthOfYear}
                      onChange={(e) => setMonthOfYear(Math.min(12, Math.max(1, Number(e.target.value) || 1)))}
                      className="w-11 px-1 py-1 rounded-lg text-center font-bold"
                      style={{ background: 'var(--bg-card-solid)', color: 'var(--neon-primary)' }}
                    />
                    月
                    <input
                      type="number"
                      min={1}
                      max={31}
                      value={dayOfMonth}
                      onChange={(e) => setDayOfMonth(Math.min(31, Math.max(1, Number(e.target.value) || 1)))}
                      className="w-11 px-1 py-1 rounded-lg text-center font-bold"
                      style={{ background: 'var(--bg-card-solid)', color: 'var(--neon-primary)' }}
                    />
                    日
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2">
                <select
                  value={categoryId}
                  onChange={(e) => setCategoryId(e.target.value)}
                  className="px-2.5 py-2 rounded-xl text-xs outline-none"
                  style={{ background: 'var(--bg-card-solid)', color: 'var(--text-primary)' }}
                >
                  {filteredCats.map((c) => (
                    <option key={c.id} value={c.id}>
                      分类：{c.name}
                    </option>
                  ))}
                </select>
                <select
                  value={accountId}
                  onChange={(e) => setAccountId(e.target.value)}
                  className="px-2.5 py-2 rounded-xl text-xs outline-none"
                  style={{ background: 'var(--bg-card-solid)', color: 'var(--text-primary)' }}
                >
                  {accounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      账户：{a.name}
                    </option>
                  ))}
                </select>
              </div>

              <button
                type="button"
                onClick={handleSubmit}
                className="w-full py-2.5 rounded-xl text-xs font-bold cursor-pointer"
                style={{
                  background: 'var(--neon-primary)',
                  color: 'var(--on-neon-primary)',
                }}
              >
                保存这条定期账单
              </button>
            </div>
          )}

          {/* 已设置的定期账单列表 */}
          {bookRules.length === 0 ? (
            <div
              className="py-10 text-center rounded-2xl text-xs space-y-1.5"
              style={{
                background: 'var(--bg-input)',
                color: 'var(--text-muted)',
              }}
            >
              <CalendarClock size={22} className="mx-auto opacity-50" />
              <div>还没有定期固定账单</div>
              <div className="text-[10.5px]">点上方「每月房租」「每月发工资」一键添一条吧</div>
            </div>
          ) : (
            <div className="space-y-2">
              {bookRules.map((rule) => {
                const curMeta = getCurrencyMeta(rule.currency || primaryCurrency);
                const cat = categories.find((c) => c.id === rule.categoryId);
                const acc = accounts.find((a) => a.id === rule.accountId);
                const nextDue = getNextDueDateKey(rule);
                return (
                  <div
                    key={rule.id}
                    className="p-3 rounded-2xl space-y-2"
                    style={{
                      background: 'var(--bg-input)',
                      border: `1px solid ${rule.enabled ? 'var(--border-subtle)' : 'transparent'}`,
                      opacity: rule.enabled ? 1 : 0.62,
                    }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-xs font-bold flex items-center gap-1.5" style={{ color: 'var(--text-primary)' }}>
                          <span className="truncate">{rule.name}</span>
                          <span
                            className="px-1.5 py-0.5 rounded-full text-[9.5px] font-semibold shrink-0"
                            style={{
                              background: 'var(--bg-card-solid)',
                              color: 'var(--neon-primary)',
                            }}
                          >
                            {describeRecurringCycle(rule)}
                          </span>
                        </div>
                        <div className="text-[10px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
                          {cat?.name || '分类'} · {acc?.name || '账户'} · 下次执行 {nextDue}
                        </div>
                      </div>
                      <span
                        className="text-xs font-extrabold tabular-nums shrink-0"
                        style={{
                          color: rule.type === 'expense' ? 'var(--neon-expense)' : 'var(--neon-income)',
                        }}
                      >
                        {rule.type === 'expense' ? '-' : '+'}
                        {curMeta.symbol}
                        {rule.amount.toFixed(2)}
                      </span>
                    </div>

                    <div className="flex items-center justify-end gap-1.5 pt-1" style={{ borderTop: '1px dashed var(--border-subtle)' }}>
                      <button
                        type="button"
                        onClick={() => {
                          hapticSuccess();
                          onTriggerNow(rule);
                        }}
                        className="px-2.5 py-1 rounded-xl text-[10.5px] font-bold inline-flex items-center gap-1 cursor-pointer"
                        style={{
                          background: 'var(--bg-card-solid)',
                          color: 'var(--neon-primary)',
                          border: '1px solid var(--border-subtle)',
                        }}
                      >
                        <Zap size={11} />
                        立即记一笔
                      </button>
                      <button
                        type="button"
                        onClick={() => onToggleRule(rule.id)}
                        className="px-2.5 py-1 rounded-xl text-[10.5px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                        style={{
                          background: 'var(--bg-card-solid)',
                          color: 'var(--text-secondary)',
                        }}
                      >
                        {rule.enabled ? <Pause size={11} /> : <Play size={11} />}
                        {rule.enabled ? '暂停' : '启用'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setPendingDelete(rule)}
                        className="p-1.5 rounded-xl cursor-pointer"
                        style={{
                          background: 'color-mix(in srgb, var(--neon-expense) 12%, var(--bg-card-solid))',
                          color: 'var(--neon-expense)',
                        }}
                        title="删除定期账单"
                      >
                        <Trash2 size={12} />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      <CurrencyPickerModal
        open={currencyPickerOpen}
        title="选择定时账单币种"
        subtitle="支持 10 种主流国家货币按周期自动入账"
        selectedCurrency={currency}
        primaryCurrency={primaryCurrency}
        fxRatesToUsd={fxRatesToUsd}
        fxUpdatedAt={fxUpdatedAt}
        fxLiveStatus={fxLiveStatus}
        onSelect={(code) => setCurrency(code)}
        onClose={() => setCurrencyPickerOpen(false)}
      />

      <SafeDeleteModal
        open={Boolean(pendingDelete)}
        title="确定要删除这条定期账单吗？"
        targetSummary={pendingDelete ? `定期账单「${pendingDelete.name}」` : undefined}
        description="删掉后后续周期不再自动入账，之前已经记过的流水会保留。"
        onCancel={() => setPendingDelete(null)}
        onConfirm={() => {
          if (pendingDelete) onDeleteRule(pendingDelete.id);
          setPendingDelete(null);
        }}
      />
    </div>,
    document.body
  );
};
