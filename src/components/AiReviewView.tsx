import React, { useEffect, useMemo, useState } from 'react';
import {
  Bot,
  Calendar,
  ChevronRight,
  KeyRound,
  Loader2,
  PartyPopper,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  Account,
  AiConfig,
  AppSettings,
  Category,
  SavedAiReview,
  Transaction,
} from '../types/ledger';
import {
  AI_PROVIDER_PRESETS,
  buildReviewPrompt,
  requestAiReviewCompletion,
} from '../services/aiService';
import { formatDateKey } from '../services/reviewEngine';
import { getHolidayInfo } from '../data/holidays';
import { DatePickerModal } from './DatePickerModal';
import { SafeDeleteModal } from './SafeDeleteModal';

interface AiReviewViewProps {
  transactions: Transaction[];
  categories: Category[];
  accounts: Account[];
  settings: AppSettings;
  aiConfig: AiConfig;
  aiReviews: Record<string, SavedAiReview>;
  initialDateKey?: string;
  initialScope?: 'daily' | 'monthly';
  resetSignal?: number;
  onOpenAiSettings: () => void;
  onSaveAiReview: (review: SavedAiReview) => void;
  onDeleteAiReview: (key: string) => void;
  onNotify: (msg: string) => void;
}

export const AiReviewView: React.FC<AiReviewViewProps> = ({
  transactions,
  categories,
  accounts,
  settings,
  aiConfig,
  aiReviews,
  initialDateKey,
  initialScope,
  resetSignal = 0,
  onOpenAiSettings,
  onSaveAiReview,
  onDeleteAiReview,
  onNotify,
}) => {
  const [scope, setScope] = useState<'daily' | 'monthly'>(initialScope || 'daily');
  const [selectedDate, setSelectedDate] = useState<string>(
    initialDateKey || formatDateKey(Date.now())
  );

  useEffect(() => {
    if (initialScope) setScope(initialScope);
  }, [initialScope]);

  useEffect(() => {
    if (initialDateKey) setSelectedDate(initialDateKey);
  }, [initialDateKey]);

  const [pickerOpen, setPickerOpen] = useState(false);

  useEffect(() => {
    if (resetSignal > 0) {
      setPickerOpen(false);
    }
  }, [resetSignal]);

  const [userFocus, setUserFocus] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [pendingDeleteKey, setPendingDeleteKey] = useState<string | null>(null);

  const activeKey = scope === 'daily' ? selectedDate : selectedDate.slice(0, 7);
  const activePreset =
    AI_PROVIDER_PRESETS.find((p) => p.id === aiConfig.provider) || AI_PROVIDER_PRESETS[0];
  const holiday = scope === 'daily' ? getHolidayInfo(selectedDate) : null;
  const currentSaved = aiReviews[activeKey];
  const hasApiKey = Boolean(aiConfig.apiKey.trim());

  const previewSummary = useMemo(
    () =>
      buildReviewPrompt({
        scope,
        dateKey: activeKey,
        transactions,
        categories,
        accounts,
        settings,
        userFocus,
      }),
    [scope, activeKey, transactions, categories, accounts, settings, userFocus]
  );

  const savedHistoryList = useMemo(
    () => Object.values(aiReviews).sort((a, b) => b.createdAt - a.createdAt),
    [aiReviews]
  );

  const handleGenerate = async () => {
    setErrorMsg(null);
    if (!hasApiKey) {
      onNotify('请先在「设置 → AI 模型与免费钥匙」填好免费钥匙');
      onOpenAiSettings();
      return;
    }

    setLoading(true);
    try {
      const content = await requestAiReviewCompletion(aiConfig, previewSummary.prompt);
      const saved: SavedAiReview = {
        id: `ai_${activeKey}_${Date.now()}`,
        dateKey: activeKey,
        scope,
        provider: aiConfig.provider,
        model: aiConfig.model,
        content,
        holidayName: previewSummary.holidayName,
        expenseTotal: previewSummary.expenseTotal,
        incomeTotal: previewSummary.incomeTotal,
        createdAt: Date.now(),
      };
      onSaveAiReview(saved);
      onNotify(`已生成并保存到 ${activeKey}`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : '生成失败，请检查网络或在设置里重测钥匙';
      setErrorMsg(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-3.5">
      {/* 1. 极简 AI 钥匙状态直达条（模型选择与填钥匙已统一移至「设置」） */}
      <button
        type="button"
        onClick={onOpenAiSettings}
        className="w-full px-3.5 py-2.5 rounded-2xl flex items-center justify-between gap-2 text-left cursor-pointer"
        style={{
          background: hasApiKey
            ? 'var(--bg-card)'
            : 'color-mix(in srgb, var(--neon-warn) 12%, var(--bg-card))',
          border: `1px solid ${
            hasApiKey ? 'var(--border-subtle)' : 'color-mix(in srgb, var(--neon-warn) 45%, transparent)'
          }`,
        }}
      >
        <div className="flex items-center gap-2 min-w-0">
          <KeyRound
            size={15}
            className="shrink-0"
            style={{ color: hasApiKey ? 'var(--neon-primary)' : 'var(--neon-warn)' }}
          />
          <span className="text-xs font-semibold truncate" style={{ color: 'var(--text-primary)' }}>
            {hasApiKey
              ? `当前使用：${activePreset.name}`
              : '还没填 AI 钥匙（可去设置 1 分钟免费领）'}
          </span>
        </div>
        <span
          className="text-[11px] font-bold inline-flex items-center gap-0.5 shrink-0 whitespace-nowrap"
          style={{ color: hasApiKey ? 'var(--text-muted)' : 'var(--neon-primary)' }}
        >
          <span>{hasApiKey ? '去设置更换' : '去设置'}</span>
          <ChevronRight size={13} />
        </span>
      </button>

      {/* 2. 复盘生成控制台 */}
      <div className="neon-card-accent p-4 space-y-3.5">
        <div className="flex items-center justify-between gap-2">
          <div
            className="relative grid grid-cols-2 p-0.5 rounded-full text-xs font-semibold"
            style={{
              background: 'var(--bg-input)',
              border: '1px solid var(--border-subtle)',
            }}
          >
            <div
              className="seg-indicator absolute top-0.5 bottom-0.5 left-0.5 rounded-full pointer-events-none"
              style={{
                width: 'calc((100% - 4px) / 2)',
                transform: `translateX(${scope === 'daily' ? 0 : 100}%)`,
                background: 'var(--neon-primary)',
              }}
            />
            {(['daily', 'monthly'] as const).map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setScope(s)}
                className="relative z-10 px-3 py-1.5 rounded-full transition-colors cursor-pointer whitespace-nowrap"
                style={{
                  color: scope === s ? 'var(--on-neon-primary)' : 'var(--text-secondary)',
                }}
              >
                {s === 'daily' ? '看这一天' : '看这一月'}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setPickerOpen(true)}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold cursor-pointer"
            style={{
              background: 'var(--bg-input)',
              border: '1px solid var(--border-strong)',
              color: 'var(--text-primary)',
            }}
          >
            <Calendar size={13} style={{ color: 'var(--neon-primary)' }} />
            <span className="tabular-nums">{activeKey}</span>
          </button>
        </div>

        <div
          className="p-3 rounded-2xl flex items-center justify-between text-xs"
          style={{ background: 'var(--bg-input)' }}
        >
          <div className="space-y-0.5">
            <div className="flex items-center gap-1.5 font-semibold" style={{ color: 'var(--text-primary)' }}>
              <span>共 {previewSummary.count} 笔账单</span>
              {holiday && (
                <span
                  className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-[10px]"
                  style={{
                    background: 'color-mix(in srgb, var(--neon-warn) 18%, transparent)',
                    color: 'var(--neon-warn)',
                  }}
                >
                  <PartyPopper size={10} />
                  {holiday.fullName}
                </span>
              )}
            </div>
            <div className="text-[11px] tabular-nums" style={{ color: 'var(--text-secondary)' }}>
              花了 {settings.currencySymbol}
              {previewSummary.expenseTotal.toFixed(2)} · 赚了 {settings.currencySymbol}
              {previewSummary.incomeTotal.toFixed(2)}
            </div>
          </div>

          <div
            className="text-right font-bold tabular-nums"
            style={{
              color:
                previewSummary.incomeTotal - previewSummary.expenseTotal >= 0
                  ? 'var(--neon-income)'
                  : 'var(--neon-expense)',
            }}
          >
            {previewSummary.incomeTotal - previewSummary.expenseTotal >= 0 ? '+' : ''}
            {settings.currencySymbol}
            {(previewSummary.incomeTotal - previewSummary.expenseTotal).toFixed(2)}
          </div>
        </div>

        <input
          value={userFocus}
          onChange={(e) => setUserFocus(e.target.value)}
          placeholder="想让 AI 重点帮你看什么？（选填，如：外卖、存钱建议）"
          className="w-full px-3 py-2.5 rounded-xl text-xs outline-none"
          style={{
            background: 'var(--bg-input)',
            color: 'var(--text-primary)',
            border: '1px solid var(--border-subtle)',
          }}
        />

        {errorMsg && (
          <div
            className="p-3 rounded-xl text-xs"
            style={{
              background: 'color-mix(in srgb, var(--neon-expense) 12%, transparent)',
              color: 'var(--neon-expense)',
              border: '1px solid color-mix(in srgb, var(--neon-expense) 35%, transparent)',
            }}
          >
            {errorMsg}
          </div>
        )}

        <button
          type="button"
          disabled={loading}
          onClick={handleGenerate}
          className="w-full py-3 rounded-2xl text-sm font-bold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 transition-transform active:scale-[0.98]"
          style={{
            background: 'linear-gradient(135deg, var(--neon-primary), var(--neon-secondary))',
            color: '#FFFFFF',
          }}
        >
          {loading ? (
            <>
              <Loader2 size={16} className="animate-spin" />
              AI 正在帮你分析账单...
            </>
          ) : (
            <>
              <Sparkles size={16} />
              {currentSaved ? `重新生成 ${activeKey} 总结` : `生成 ${activeKey} AI 总结`}
            </>
          )}
        </button>
      </div>

      {/* 3. 当前周期 AI 复盘结果展示 */}
      {currentSaved && (
        <div className="neon-card p-4 space-y-2.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Bot size={16} style={{ color: 'var(--neon-secondary)' }} />
              <span className="text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
                {currentSaved.dateKey} AI 总结
              </span>
            </div>
            <button
              type="button"
              onClick={() => setPendingDeleteKey(currentSaved.dateKey)}
              className="p-1.5 rounded-lg cursor-pointer"
              style={{ color: 'var(--neon-expense)' }}
            >
              <Trash2 size={14} />
            </button>
          </div>
          <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
            生成于 {new Date(currentSaved.createdAt).toLocaleString('zh-CN', { hour12: false })}
          </div>
          <div
            className="text-xs leading-relaxed whitespace-pre-wrap pt-2"
            style={{
              color: 'var(--text-primary)',
              borderTop: '1px solid var(--border-subtle)',
            }}
          >
            {currentSaved.content}
          </div>
        </div>
      )}

      {/* 4. 历史已保存 AI 复盘归档 */}
      <div className="neon-card p-4 space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
            历史 AI 总结（{savedHistoryList.length}）
          </span>
        </div>

        {savedHistoryList.length === 0 ? (
          <div className="py-5 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
            还没有保存过 AI 总结
          </div>
        ) : (
          <div className="space-y-2">
            {savedHistoryList.map((item) => (
              <div
                key={item.id}
                onClick={() => {
                  setScope(item.scope);
                  setSelectedDate(item.scope === 'daily' ? item.dateKey : `${item.dateKey}-01`);
                }}
                className="p-3 rounded-2xl space-y-1 cursor-pointer transition-all"
                style={{
                  background:
                    item.dateKey === activeKey
                      ? 'color-mix(in srgb, var(--neon-primary) 12%, var(--bg-input))'
                      : 'var(--bg-input)',
                  border: `1px solid ${
                    item.dateKey === activeKey ? 'var(--neon-primary)' : 'var(--border-subtle)'
                  }`,
                }}
              >
                <div className="flex items-center justify-between text-xs">
                  <div className="flex items-center gap-1.5 font-semibold" style={{ color: 'var(--text-primary)' }}>
                    <span>{item.dateKey}</span>
                    <span
                      className="px-1.5 py-0.5 rounded-full text-[9px]"
                      style={{
                        background: 'var(--bg-elevated)',
                        color: 'var(--neon-primary)',
                      }}
                    >
                      {item.scope === 'daily' ? '日总结' : '月总结'}
                    </span>
                    {item.holidayName && (
                      <span className="text-[10px]" style={{ color: 'var(--neon-warn)' }}>
                        {item.holidayName}
                      </span>
                    )}
                  </div>
                  <span className="text-[10px] tabular-nums" style={{ color: 'var(--text-muted)' }}>
                    {new Date(item.createdAt).toLocaleDateString('zh-CN')}
                  </span>
                </div>
                <div
                  className="text-[11px] line-clamp-2 leading-relaxed"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  {item.content}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <DatePickerModal
        open={pickerOpen}
        title={scope === 'daily' ? '选择日期' : '选择月份'}
        selectedDate={selectedDate}
        transactions={transactions}
        aiReviews={aiReviews}
        currencySymbol={settings.currencySymbol}
        primaryCurrency={settings.primaryCurrency || 'CNY'}
        dailyBudget={settings.dailyBudget}
        onSelect={(k) => setSelectedDate(k)}
        onClose={() => setPickerOpen(false)}
      />

      <SafeDeleteModal
        open={Boolean(pendingDeleteKey)}
        title="确定要删除这份 AI 总结吗？"
        targetSummary={pendingDeleteKey ? `${pendingDeleteKey} AI 总结` : undefined}
        description="删掉后就没法找回了，需要重新生成。"
        onCancel={() => setPendingDeleteKey(null)}
        onConfirm={() => {
          if (pendingDeleteKey) {
            onDeleteAiReview(pendingDeleteKey);
            onNotify('已删除该条 AI 总结');
          }
          setPendingDeleteKey(null);
        }}
      />
    </div>
  );
};
