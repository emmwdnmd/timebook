import React, { useEffect, useState } from 'react';
import { Check, ChevronDown, ChevronUp, Delete, ExternalLink, MessageSquareText, Plus, Trash2, X } from 'lucide-react';
import { openSourceSmsNative } from '../services/nativeBridge';
import {
  Account,
  Category,
  Transaction,
  TransactionType,
} from '../types/ledger';
import { AVAILABLE_ICON_NAMES, IconBadge } from './IconBadge';

interface QuickAddSheetProps {
  open: boolean;
  editingTx: Transaction | null;
  categories: Category[];
  accounts: Account[];
  currencySymbol: string;
  onClose: () => void;
  onSave: (tx: Omit<Transaction, 'id' | 'createdAt' | 'updatedAt'>, editingId?: string) => void;
  onDelete?: (id: string) => void;
  onAddCategory: (cat: Omit<Category, 'id'>) => Category;
  onAddAccount: (acc: Omit<Account, 'id'>) => Account;
}

const NEON_COLORS = [
  '#4F46E5',
  '#E11D48',
  '#059669',
  '#06B6D4',
  '#F59E0B',
  '#8B5CF6',
  '#EC4899',
  '#0EA5E9',
];

function toDatetimeLocalValue(ts: number): string {
  const d = new Date(ts);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function evalAmountExpression(expr: string): number {
  const sanitized = expr.replace(/[^0-9.+-]/g, '');
  if (!sanitized) return 0;
  const tokens = sanitized.match(/[+-]?[0-9]*\.?[0-9]+/g);
  if (!tokens) return 0;
  const sum = tokens.reduce((acc, tk) => {
    const n = Number.parseFloat(tk);
    return Number.isFinite(n) ? acc + n : acc;
  }, 0);
  return Math.max(0, Math.round(sum * 100) / 100);
}

export const QuickAddSheet: React.FC<QuickAddSheetProps> = ({
  open,
  editingTx,
  categories,
  accounts,
  currencySymbol,
  onClose,
  onSave,
  onDelete,
  onAddCategory,
  onAddAccount,
}) => {
  const [type, setType] = useState<TransactionType>('expense');
  const [amountExpr, setAmountExpr] = useState<string>('');
  const [categoryId, setCategoryId] = useState<string>('');
  const [accountId, setAccountId] = useState<string>('');
  const [merchant, setMerchant] = useState<string>('');
  const [note, setNote] = useState<string>('');
  const [dateTimeStr, setDateTimeStr] = useState<string>(toDatetimeLocalValue(Date.now()));
  const [keypadExpanded, setKeypadExpanded] = useState<boolean>(true);

  const [showNewCat, setShowNewCat] = useState(false);
  const [newCatName, setNewCatName] = useState('');
  const [newCatColor, setNewCatColor] = useState(NEON_COLORS[0]);
  const [newCatIcon, setNewCatIcon] = useState('Tag');

  const [showNewAcc, setShowNewAcc] = useState(false);
  const [newAccName, setNewAccName] = useState('');

  useEffect(() => {
    if (!open) return;
    if (editingTx) {
      setType(editingTx.type);
      setAmountExpr(String(editingTx.amount));
      setCategoryId(editingTx.categoryId);
      setAccountId(editingTx.accountId);
      setMerchant(editingTx.merchant);
      setNote(editingTx.note);
      setDateTimeStr(toDatetimeLocalValue(editingTx.timestamp));
    } else {
      setType('expense');
      setAmountExpr('');
      const firstExp = categories.find((c) => c.type === 'expense');
      setCategoryId(firstExp?.id || categories[0]?.id || '');
      setAccountId(accounts[0]?.id || '');
      setMerchant('');
      setNote('');
      setDateTimeStr(toDatetimeLocalValue(Date.now()));
    }
    setKeypadExpanded(true);
    setShowNewCat(false);
    setShowNewAcc(false);
  }, [open, editingTx, categories, accounts]);

  if (!open) return null;

  const filteredCats = categories.filter((c) => c.type === type);
  const activeCat = categories.find((c) => c.id === categoryId) || filteredCats[0];
  const activeAcc = accounts.find((a) => a.id === accountId) || accounts[0];
  const resolvedAmount = evalAmountExpression(amountExpr);

  const handleTypeSwitch = (nextType: TransactionType) => {
    setType(nextType);
    const matching = categories.filter((c) => c.type === nextType);
    if (!matching.some((c) => c.id === categoryId)) {
      setCategoryId(matching[0]?.id || '');
    }
  };

  const handleKeyTap = (key: string) => {
    if (key === 'DEL') {
      setAmountExpr((prev) => prev.slice(0, -1));
      return;
    }
    if (key === 'C') {
      setAmountExpr('');
      return;
    }
    setAmountExpr((prev) => {
      if (prev.length >= 16) return prev;
      if (key === '.' && prev.split(/[+-]/).pop()?.includes('.')) return prev;
      if ((key === '+' || key === '-') && (!prev || /[+-]$/.test(prev))) return prev;
      return prev + key;
    });
  };

  const handleCreateCategory = () => {
    const trimmed = newCatName.trim();
    if (!trimmed) return;
    const created = onAddCategory({
      name: trimmed,
      type,
      icon: newCatIcon,
      color: newCatColor,
      isCustom: true,
    });
    setCategoryId(created.id);
    setNewCatName('');
    setShowNewCat(false);
  };

  const handleCreateAccount = () => {
    const trimmed = newAccName.trim();
    if (!trimmed) return;
    const created = onAddAccount({
      name: trimmed,
      icon: 'Wallet',
      color: NEON_COLORS[Math.floor(Math.random() * NEON_COLORS.length)],
      initialBalance: 0,
      isCustom: true,
    });
    setAccountId(created.id);
    setNewAccName('');
    setShowNewAcc(false);
  };

  const handleSubmit = () => {
    if (resolvedAmount <= 0) return;
    const ts = Date.parse(dateTimeStr) || Date.now();
    onSave(
      {
        type,
        amount: resolvedAmount,
        categoryId: activeCat?.id || 'exp_other',
        accountId: activeAcc?.id || 'acc_wechat',
        merchant: merchant.trim() || activeCat?.name || (type === 'expense' ? '日常支出' : '日常收入'),
        note: note.trim(),
        timestamp: ts,
        source: editingTx ? editingTx.source : 'manual',
        rawText: editingTx?.rawText,
        smsSender: editingTx?.smsSender,
        smsThreadId: editingTx?.smsThreadId,
      },
      editingTx?.id
    );
    onClose();
  };

  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div
        className="sheet-panel"
        style={{ height: '88vh', maxHeight: '88vh' }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* ============ 1. 顶部吸顶固定区（永远可见，绝不会随滚动消失） ============ */}
        <div
          className="shrink-0 px-4 pt-3.5 pb-3 space-y-2.5"
          style={{
            background: 'var(--bg-elevated)',
            borderBottom: '1px solid var(--border-subtle)',
          }}
        >
          {/* 第一行：支出/收入切换 + 操作按钮 */}
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => handleTypeSwitch('expense')}
                className="px-4 py-1.5 rounded-full text-xs font-bold transition-all cursor-pointer"
                style={{
                  background:
                    type === 'expense'
                      ? 'color-mix(in srgb, var(--neon-expense) 18%, transparent)'
                      : 'var(--bg-input)',
                  color: type === 'expense' ? 'var(--neon-expense)' : 'var(--text-secondary)',
                  border: `1px solid ${
                    type === 'expense' ? 'var(--neon-expense)' : 'transparent'
                  }`,
                }}
              >
                支出
              </button>
              <button
                type="button"
                onClick={() => handleTypeSwitch('income')}
                className="px-4 py-1.5 rounded-full text-xs font-bold transition-all cursor-pointer"
                style={{
                  background:
                    type === 'income'
                      ? 'color-mix(in srgb, var(--neon-income) 18%, transparent)'
                      : 'var(--bg-input)',
                  color: type === 'income' ? 'var(--neon-income)' : 'var(--text-secondary)',
                  border: `1px solid ${
                    type === 'income' ? 'var(--neon-income)' : 'transparent'
                  }`,
                }}
              >
                收入
              </button>
            </div>

            <div className="flex items-center gap-2">
              {editingTx && onDelete && (
                <button
                  type="button"
                  onClick={() => {
                    onDelete(editingTx.id);
                    onClose();
                  }}
                  className="p-1.5 rounded-full cursor-pointer"
                  style={{
                    background: 'color-mix(in srgb, var(--neon-expense) 14%, transparent)',
                    color: 'var(--neon-expense)',
                  }}
                  title="删除此记录"
                >
                  <Trash2 size={16} />
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                className="p-1.5 rounded-full cursor-pointer"
                style={{
                  background: 'var(--bg-input)',
                  color: 'var(--text-secondary)',
                }}
              >
                <X size={17} />
              </button>
            </div>
          </div>

          {/* 第二行：常驻金额实时预览条（点击可一键唤起小键盘） */}
          <div
            onClick={() => setKeypadExpanded(true)}
            className="rounded-2xl px-3.5 py-2.5 flex items-center justify-between gap-2 cursor-pointer"
            style={{
              background: 'var(--bg-input)',
              border: `1.5px solid ${
                type === 'expense' ? 'var(--neon-expense)' : 'var(--neon-income)'
              }`,
            }}
          >
            {/* 左侧：已选分类 & 账户徽章 */}
            <div className="flex items-center gap-2 min-w-0">
              {activeCat && (
                <IconBadge icon={activeCat.icon} color={activeCat.color} size={16} boxSize={32} />
              )}
              <div className="min-w-0">
                <div className="text-xs font-bold truncate" style={{ color: 'var(--text-primary)' }}>
                  {activeCat?.name || '选择分类'}
                </div>
                <div className="text-[10px] truncate" style={{ color: 'var(--text-muted)' }}>
                  {activeAcc?.name || '默认账户'}
                </div>
              </div>
            </div>

            {/* 右侧：实时金额大字预览 */}
            <div className="text-right shrink-0">
              <div className="flex items-baseline justify-end gap-0.5">
                <span
                  className="text-sm font-bold"
                  style={{
                    color: type === 'expense' ? 'var(--neon-expense)' : 'var(--neon-income)',
                  }}
                >
                  {type === 'expense' ? '-' : '+'}
                  {currencySymbol}
                </span>
                <span
                  className="text-2xl font-extrabold tabular-nums tracking-tight"
                  style={{ color: 'var(--text-primary)' }}
                >
                  {amountExpr || '0.00'}
                </span>
              </div>
              {/[+-]/.test(amountExpr) && (
                <div className="text-[11px] font-semibold tabular-nums" style={{ color: 'var(--neon-primary)' }}>
                  = {currencySymbol}
                  {resolvedAmount.toFixed(2)}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* ============ 2. 中间独立可滚动区（分类、账户、商户与备注） ============ */}
        <div className="flex-1 min-h-0 overflow-y-auto px-4 py-3 space-y-3.5">
          {/* 分类网格 */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>
                选择分类（{filteredCats.length}）
              </span>
              <button
                type="button"
                onClick={() => {
                  setShowNewCat((v) => !v);
                  if (!showNewCat) setKeypadExpanded(false);
                }}
                className="text-xs flex items-center gap-1 font-medium cursor-pointer"
                style={{ color: 'var(--neon-primary)' }}
              >
                <Plus size={13} />
                自定义分类
              </button>
            </div>

            {showNewCat && (
              <div
                className="p-3 rounded-2xl mb-3 space-y-2.5"
                style={{
                  background: 'var(--bg-input)',
                  border: '1px solid var(--border-strong)',
                }}
              >
                <input
                  value={newCatName}
                  onChange={(e) => setNewCatName(e.target.value)}
                  onFocus={() => setKeypadExpanded(false)}
                  placeholder="输入新分类名称（如：保险、母婴、茶饮）"
                  className="w-full px-3 py-2 rounded-xl text-xs outline-none"
                  style={{
                    background: 'var(--bg-elevated)',
                    color: 'var(--text-primary)',
                    border: '1px solid var(--border-subtle)',
                  }}
                />
                <div className="flex items-center gap-2 flex-wrap">
                  {NEON_COLORS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setNewCatColor(c)}
                      className="w-6 h-6 rounded-full cursor-pointer"
                      style={{
                        backgroundColor: c,
                        outline: newCatColor === c ? '2px solid var(--text-primary)' : 'none',
                        outlineOffset: 2,
                      }}
                    />
                  ))}
                </div>
                <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                  {AVAILABLE_ICON_NAMES.slice(0, 18).map((ic) => (
                    <button
                      key={ic}
                      type="button"
                      onClick={() => setNewCatIcon(ic)}
                      className="p-1 rounded-lg cursor-pointer shrink-0"
                      style={{
                        border:
                          newCatIcon === ic
                            ? '1px solid var(--neon-primary)'
                            : '1px solid transparent',
                      }}
                    >
                      <IconBadge icon={ic} color={newCatColor} size={14} boxSize={26} />
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={handleCreateCategory}
                  className="w-full py-2 rounded-xl text-xs font-bold cursor-pointer"
                  style={{
                    background: 'var(--neon-primary)',
                    color: 'var(--on-neon-primary)',
                  }}
                >
                  添加并选中
                </button>
              </div>
            )}

            <div className="grid grid-cols-4 gap-1.5">
              {filteredCats.map((cat) => {
                const active = cat.id === categoryId;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setCategoryId(cat.id)}
                    className="flex flex-col items-center gap-1 py-2 px-1 rounded-2xl transition-all cursor-pointer"
                    style={{
                      background: active
                        ? `color-mix(in srgb, ${cat.color} 18%, transparent)`
                        : 'var(--bg-input)',
                      border: `1px solid ${active ? cat.color : 'transparent'}`,
                    }}
                  >
                    <IconBadge icon={cat.icon} color={cat.color} size={16} boxSize={32} />
                    <span
                      className="text-[10.5px] truncate max-w-full"
                      style={{
                        color: active ? 'var(--text-primary)' : 'var(--text-secondary)',
                        fontWeight: active ? 700 : 400,
                      }}
                    >
                      {cat.name}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 账户选择 */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>
                账户
              </span>
              <button
                type="button"
                onClick={() => {
                  setShowNewAcc((v) => !v);
                  if (!showNewAcc) setKeypadExpanded(false);
                }}
                className="text-xs flex items-center gap-1 font-medium cursor-pointer"
                style={{ color: 'var(--neon-primary)' }}
              >
                <Plus size={13} />
                自定义账户
              </button>
            </div>

            {showNewAcc && (
              <div className="flex gap-2 mb-2">
                <input
                  value={newAccName}
                  onChange={(e) => setNewAccName(e.target.value)}
                  onFocus={() => setKeypadExpanded(false)}
                  placeholder="新账户名（如：招行信用卡）"
                  className="flex-1 px-3 py-1.5 rounded-xl text-xs outline-none"
                  style={{
                    background: 'var(--bg-input)',
                    color: 'var(--text-primary)',
                    border: '1px solid var(--border-strong)',
                  }}
                />
                <button
                  type="button"
                  onClick={handleCreateAccount}
                  className="px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer"
                  style={{ background: 'var(--neon-primary)', color: 'var(--on-neon-primary)' }}
                >
                  添加
                </button>
              </div>
            )}

            <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
              {accounts.map((acc) => {
                const active = acc.id === accountId;
                return (
                  <button
                    key={acc.id}
                    type="button"
                    onClick={() => setAccountId(acc.id)}
                    className={`px-3 py-1.5 text-xs whitespace-nowrap cursor-pointer ${
                      active ? 'neon-pill neon-pill-active font-semibold' : 'neon-pill'
                    }`}
                  >
                    {acc.name}
                  </button>
                );
              })}
            </div>
          </div>

          {/* 商户、时间、备注（聚焦输入文字时自动收起内置数字键盘，避免双键盘打架） */}
          <div className="grid grid-cols-2 gap-2">
            <input
              value={merchant}
              onFocus={() => setKeypadExpanded(false)}
              onChange={(e) => setMerchant(e.target.value)}
              placeholder="商户/对方（选填）"
              className="px-3 py-2 rounded-xl text-xs outline-none"
              style={{
                background: 'var(--bg-input)',
                color: 'var(--text-primary)',
                border: '1px solid var(--border-subtle)',
              }}
            />
            <input
              type="datetime-local"
              value={dateTimeStr}
              onFocus={() => setKeypadExpanded(false)}
              onChange={(e) => setDateTimeStr(e.target.value)}
              className="px-2.5 py-2 rounded-xl text-xs outline-none tabular-nums"
              style={{
                background: 'var(--bg-input)',
                color: 'var(--text-primary)',
                border: '1px solid var(--border-subtle)',
              }}
            />
          </div>

          <input
            value={note}
            onFocus={() => setKeypadExpanded(false)}
            onChange={(e) => setNote(e.target.value)}
            placeholder="添加备注（点击输入文字会自动收起数字键盘）..."
            className="w-full px-3 py-2 rounded-xl text-xs outline-none"
            style={{
              background: 'var(--bg-input)',
              color: 'var(--text-primary)',
              border: '1px solid var(--border-subtle)',
            }}
          />

          {(editingTx?.rawText || editingTx?.source === 'sms' || editingTx?.smsSender) && (
            <div
              className="p-2.5 rounded-xl text-[11px] leading-relaxed space-y-1.5"
              style={{
                background: 'var(--bg-input)',
                color: 'var(--text-muted)',
                border: '1px dashed var(--border-subtle)',
              }}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-medium flex items-center gap-1" style={{ color: 'var(--text-secondary)' }}>
                  <MessageSquareText size={12} />
                  {editingTx?.smsSender ? `原始短信（来自 ${editingTx.smsSender}）` : '原始捕获文案'}
                </span>
                {(editingTx?.source === 'sms' || editingTx?.smsSender) && (
                  <button
                    type="button"
                    onClick={() => {
                      void openSourceSmsNative({
                        sender: editingTx.smsSender,
                        threadId: editingTx.smsThreadId,
                        rawText: editingTx.rawText,
                        timestamp: editingTx.timestamp,
                      });
                    }}
                    className="px-2.5 py-1 rounded-lg text-[10.5px] font-semibold flex items-center gap-1 cursor-pointer shrink-0 active:scale-95 transition-transform"
                    style={{
                      background: 'color-mix(in srgb, #0EA5E9 16%, transparent)',
                      color: '#0284C7',
                      border: '1px solid color-mix(in srgb, #0EA5E9 35%, transparent)',
                    }}
                  >
                    <span>跳转原短信</span>
                    <ExternalLink size={11} />
                  </button>
                )}
              </div>
              {editingTx?.rawText && <div>{editingTx.rawText}</div>}
            </div>
          )}
        </div>

        {/* ============ 3. 底部常驻粘性数字键盘区（永远贴底 + 可折叠） ============ */}
        <div
          className="shrink-0 px-4 pt-2 pb-1"
          style={{
            background: 'var(--bg-elevated)',
            borderTop: '1px solid var(--border-subtle)',
          }}
        >
          <div className="flex items-center justify-between mb-2">
            <button
              type="button"
              onClick={() => setKeypadExpanded((v) => !v)}
              className="text-[11px] font-medium flex items-center gap-1 cursor-pointer"
              style={{ color: 'var(--text-secondary)' }}
            >
              {keypadExpanded ? <ChevronDown size={14} /> : <ChevronUp size={14} />}
              {keypadExpanded ? '收起数字键盘（查看更多分类）' : '展开数字键盘输入金额'}
            </button>

            {!keypadExpanded && (
              <button
                type="button"
                disabled={resolvedAmount <= 0}
                onClick={handleSubmit}
                className="px-4 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1 cursor-pointer disabled:opacity-40"
                style={{
                  background: 'linear-gradient(135deg, var(--neon-primary), var(--neon-secondary))',
                  color: '#FFFFFF',
                }}
              >
                <Check size={14} />
                保存
              </button>
            )}
          </div>

          {keypadExpanded && (
            <div className="grid grid-cols-4 gap-1.5">
              {['7', '8', '9', 'DEL', '4', '5', '6', '+', '1', '2', '3', '-', '.', '0', 'C', 'OK'].map(
                (key) => {
                  if (key === 'OK') {
                    return (
                      <button
                        key={key}
                        type="button"
                        disabled={resolvedAmount <= 0}
                        onClick={handleSubmit}
                        className="h-11 rounded-2xl font-bold text-sm flex items-center justify-center gap-1 cursor-pointer disabled:opacity-40 active:scale-95 transition-transform"
                        style={{
                          background:
                            'linear-gradient(135deg, var(--neon-primary), var(--neon-secondary))',
                          color: '#FFFFFF',
                        }}
                      >
                        <Check size={16} strokeWidth={2.6} />
                        保存
                      </button>
                    );
                  }
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => handleKeyTap(key)}
                      className="h-11 rounded-2xl text-base font-semibold tabular-nums flex items-center justify-center active:scale-95 transition-transform cursor-pointer"
                      style={{
                        background: 'var(--bg-input)',
                        color:
                          key === 'DEL' || key === 'C'
                            ? 'var(--neon-expense)'
                            : key === '+' || key === '-'
                            ? 'var(--neon-primary)'
                            : 'var(--text-primary)',
                        border: '1px solid var(--border-subtle)',
                      }}
                    >
                      {key === 'DEL' ? <Delete size={17} /> : key}
                    </button>
                  );
                }
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
