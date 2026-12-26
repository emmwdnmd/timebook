import React, { useEffect, useMemo, useState } from 'react';
import {
  Bot,
  Calendar,
  CheckCircle2,
  ChevronDown,
  Copy,
  Eye,
  EyeOff,
  Gift,
  HelpCircle,
  KeyRound,
  Loader2,
  PartyPopper,
  PlugZap,
  Sliders,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  Account,
  AiConfig,
  AiProviderId,
  AppSettings,
  Category,
  SavedAiReview,
  Transaction,
} from '../types/ledger';
import {
  AI_PROVIDER_PRESETS,
  buildReviewPrompt,
  isZhipuApiKey,
  requestAiReviewCompletion,
  sanitizeApiKey,
  testAiConnection,
  ZHIPU_BASE_URL,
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
  onUpdateAiConfig: (patch: Partial<AiConfig>) => void;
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
  onUpdateAiConfig,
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
  const [showKey, setShowKey] = useState(false);
  const [configExpanded, setConfigExpanded] = useState(!aiConfig.apiKey);
  const [showGuideSteps, setShowGuideSteps] = useState(!aiConfig.apiKey);
  const [showAdvanced, setShowAdvanced] = useState(aiConfig.provider === 'custom');

  // 切离当前主栏位返回时，自动收起配置展开区、引导步骤与日期选择弹窗
  useEffect(() => {
    if (resetSignal > 0) {
      setPickerOpen(false);
      setShowGuideSteps(false);
      setShowAdvanced(false);
      if (aiConfig.apiKey) setConfigExpanded(false);
    }
  }, [resetSignal, aiConfig.apiKey]);
  const [userFocus, setUserFocus] = useState('');
  const [loading, setLoading] = useState(false);
  const [testing, setTesting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [pendingDeleteKey, setPendingDeleteKey] = useState<string | null>(null);

  const activeKey = scope === 'daily' ? selectedDate : selectedDate.slice(0, 7);
  const activePreset =
    AI_PROVIDER_PRESETS.find((p) => p.id === aiConfig.provider) || AI_PROVIDER_PRESETS[0];
  const holiday = scope === 'daily' ? getHolidayInfo(selectedDate) : null;
  const currentSaved = aiReviews[activeKey];

  const freePresets = AI_PROVIDER_PRESETS.filter((p) => p.isFreeFriendly);
  const proPresets = AI_PROVIDER_PRESETS.filter((p) => !p.isFreeFriendly);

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

  const handleSelectProvider = (providerId: AiProviderId) => {
    const preset = AI_PROVIDER_PRESETS.find((p) => p.id === providerId);
    if (!preset) return;
    onUpdateAiConfig({
      provider: preset.id,
      baseUrl: preset.baseUrl,
      model: preset.defaultModel,
    });
    if (providerId === 'custom') setShowAdvanced(true);
    setShowGuideSteps(true);
  };

  const handleCopyRegisterUrl = async (url: string) => {
    if (!url) return;
    try {
      await navigator.clipboard.writeText(url);
      onNotify(`已复制注册网址：${url}，请粘贴到手机浏览器打开`);
    } catch {
      onNotify(`请手动在浏览器打开：${url}`);
    }
  };

  const handleApiKeyInput = (rawValue: string) => {
    const cleaned = sanitizeApiKey(rawValue);
    if (isZhipuApiKey(cleaned)) {
      const needSwitch =
        aiConfig.provider !== 'zhipu' ||
        !aiConfig.baseUrl.includes('bigmodel.cn') ||
        !/^glm-/i.test(aiConfig.model || '');
      onUpdateAiConfig({
        apiKey: cleaned,
        provider: 'zhipu',
        baseUrl: ZHIPU_BASE_URL,
        model: /^glm-/i.test(aiConfig.model || '') ? aiConfig.model : 'glm-4-flash',
      });
      if (needSwitch) {
        onNotify('已自动识别智谱 id.secret 格式 Key，并匹配免费模型 glm-4-flash');
      }
      return;
    }
    onUpdateAiConfig({ apiKey: cleaned });
  };

  const handlePasteFromClipboard = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (!text || !text.trim()) {
        onNotify('剪贴板为空，请先去智谱页面复制 API Key');
        return;
      }
      handleApiKeyInput(text);
      onNotify('已粘贴并自动清理格式，点右侧「测试」即可验证连通');
    } catch {
      onNotify('请长按输入框直接粘贴你的 API Key');
    }
  };

  const handleTestKey = async () => {
    setErrorMsg(null);
    if (!aiConfig.apiKey.trim()) {
      setErrorMsg('请先粘贴 API Key 再测试');
      return;
    }
    setTesting(true);
    try {
      await testAiConnection(aiConfig);
      onNotify(`连接成功！${activePreset.name} 已就绪，可以开始 AI 复盘`);
      setConfigExpanded(false);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : '连接测试失败，请检查 Key 是否复制完整');
    } finally {
      setTesting(false);
    }
  };

  const handleGenerate = async () => {
    setErrorMsg(null);
    if (!aiConfig.apiKey.trim()) {
      setConfigExpanded(true);
      setShowGuideSteps(true);
      setErrorMsg('还没有填 API Key：按上方“免费 AI 3 步教程”免费领一个 Key 粘贴进来即可使用');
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
      onNotify(`AI 复盘已生成并自动保存到 ${activeKey}（日历中可随时查看）`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : '生成失败，请检查网络或 API Key';
      setErrorMsg(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* 1. 极简小白友好大模型配置卡 */}
      <div className="neon-card p-4 space-y-3">
        <button
          type="button"
          onClick={() => setConfigExpanded((v) => !v)}
          className="w-full flex items-center justify-between text-left cursor-pointer"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
              style={{
                background: 'color-mix(in srgb, var(--neon-primary) 14%, transparent)',
                color: 'var(--neon-primary)',
              }}
            >
              <KeyRound size={17} />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-bold flex items-center gap-1.5" style={{ color: 'var(--text-primary)' }}>
                {activePreset.name}
                {aiConfig.apiKey ? (
                  <CheckCircle2 size={13} style={{ color: 'var(--neon-income)' }} />
                ) : null}
              </div>
              <div className="text-[11px] truncate" style={{ color: 'var(--text-muted)' }}>
                {aiConfig.apiKey
                  ? `已配置（${aiConfig.model}）· 点此可切换或看教程`
                  : '未配置 Key · 点此按 3 步免费领取（约 1 分钟）'}
              </div>
            </div>
          </div>
          <ChevronDown
            size={16}
            className="transition-transform duration-200 shrink-0"
            style={{
              color: 'var(--text-muted)',
              transform: configExpanded ? 'rotate(180deg)' : 'rotate(0deg)',
            }}
          />
        </button>

        {configExpanded && (
          <div className="motion-expand space-y-3.5 pt-2.5" style={{ borderTop: '1px solid var(--border-subtle)' }}>
            {/* 免费小白专区 */}
            <div className="space-y-1.5">
              <div className="flex items-center gap-1.5 text-xs font-bold" style={{ color: 'var(--neon-income)' }}>
                <Gift size={14} />
                新手首选 · 免费 AI（无需充钱）
              </div>
              <div className="grid grid-cols-1 gap-1.5">
                {freePresets.map((p) => {
                  const active = aiConfig.provider === p.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => handleSelectProvider(p.id)}
                      className="px-3 py-2.5 rounded-xl flex items-center justify-between text-left transition-all cursor-pointer"
                      style={{
                        background: active
                          ? 'color-mix(in srgb, var(--neon-income) 12%, var(--bg-input))'
                          : 'var(--bg-input)',
                        border: `1.5px solid ${active ? 'var(--neon-income)' : 'var(--border-subtle)'}`,
                      }}
                    >
                      <div>
                        <div className="text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
                          {p.name}
                        </div>
                        <div className="text-[10px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
                          默认已配好模型：{p.defaultModel}
                        </div>
                      </div>
                      <span
                        className="px-2 py-0.5 rounded-full text-[10px] font-semibold shrink-0"
                        style={{
                          background: 'color-mix(in srgb, var(--neon-income) 16%, transparent)',
                          color: 'var(--neon-income)',
                        }}
                      >
                        {p.badge}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 其他主流付费/进阶厂商 */}
            <div className="space-y-1.5">
              <div className="text-[11px] font-medium" style={{ color: 'var(--text-secondary)' }}>
                其他主流大模型（DeepSeek / GPT / 通义 / Kimi）
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {proPresets.map((p) => {
                  const active = aiConfig.provider === p.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => handleSelectProvider(p.id)}
                      className="px-2.5 py-2 rounded-xl text-left transition-all cursor-pointer"
                      style={{
                        background: active
                          ? 'color-mix(in srgb, var(--neon-primary) 13%, var(--bg-input))'
                          : 'var(--bg-input)',
                        border: `1px solid ${active ? 'var(--neon-primary)' : 'var(--border-subtle)'}`,
                      }}
                    >
                      <div className="text-xs font-semibold truncate" style={{ color: 'var(--text-primary)' }}>
                        {p.name}
                      </div>
                      <div className="text-[10px] truncate" style={{ color: 'var(--text-muted)' }}>
                        {p.badge}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 手把手 3 步免费领 Key 教程卡片 */}
            <div
              className="p-3 rounded-2xl space-y-2"
              style={{
                background: 'color-mix(in srgb, var(--neon-primary) 7%, var(--bg-input))',
                border: '1px solid var(--border-strong)',
              }}
            >
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setShowGuideSteps((v) => !v)}
                  className="text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                  style={{ color: 'var(--neon-primary)' }}
                >
                  <HelpCircle size={14} />
                  {activePreset.name} · 3 步获取 Key 教程
                </button>
                {activePreset.registerUrl && (
                  <button
                    type="button"
                    onClick={() => handleCopyRegisterUrl(activePreset.registerUrl)}
                    className="px-2.5 py-1 rounded-lg text-[10px] font-semibold flex items-center gap-1 cursor-pointer shrink-0"
                    style={{
                      background: 'var(--neon-primary)',
                      color: 'var(--on-neon-primary)',
                    }}
                  >
                    <Copy size={11} />
                    复制注册网址
                  </button>
                )}
              </div>

              {showGuideSteps && (
                <ol className="space-y-1.5 text-[11px] leading-relaxed pl-4 list-decimal" style={{ color: 'var(--text-secondary)' }}>
                  {activePreset.setupSteps.map((step, idx) => (
                    <li key={idx}>{step}</li>
                  ))}
                </ol>
              )}
            </div>

            {/* 只需填这一个框：API Key + 一键测试连通 */}
            <div className="space-y-1.5">
              <div className="text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
                粘贴你的 API Key（只保存在本机，绝不上传他人服务器）
              </div>
              <div className="flex gap-2">
                <div
                  className="flex-1 flex items-center gap-1.5 px-3 py-2 rounded-xl"
                  style={{
                    background: 'var(--bg-input)',
                    border: '1px solid var(--border-strong)',
                  }}
                >
                  <input
                    type={showKey ? 'text' : 'password'}
                    value={aiConfig.apiKey}
                    onChange={(e) => handleApiKeyInput(e.target.value)}
                    placeholder={activePreset.keyPlaceholder}
                    className="flex-1 bg-transparent text-xs outline-none font-mono min-w-0"
                    style={{ color: 'var(--text-primary)' }}
                  />
                  <button
                    type="button"
                    onClick={handlePasteFromClipboard}
                    className="px-1.5 py-0.5 rounded-md text-[10px] font-semibold cursor-pointer shrink-0"
                    style={{
                      background: 'color-mix(in srgb, var(--neon-primary) 12%, transparent)',
                      color: 'var(--neon-primary)',
                    }}
                    title="一键从剪贴板粘贴并自动识别智谱格式"
                  >
                    粘贴
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowKey((v) => !v)}
                    className="p-1 cursor-pointer shrink-0"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    {showKey ? <EyeOff size={14} /> : <Eye size={14} />}
                  </button>
                </div>

                <button
                  type="button"
                  disabled={testing}
                  onClick={handleTestKey}
                  className="px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-1 cursor-pointer shrink-0 disabled:opacity-50"
                  style={{
                    background: 'var(--neon-primary)',
                    color: 'var(--on-neon-primary)',
                  }}
                >
                  {testing ? <Loader2 size={13} className="animate-spin" /> : <PlugZap size={13} />}
                  测试
                </button>
              </div>
            </div>

            {/* 高级参数默认折叠，避免小白看着头晕 */}
            <div>
              <button
                type="button"
                onClick={() => setShowAdvanced((v) => !v)}
                className="text-[11px] flex items-center gap-1 cursor-pointer"
                style={{ color: 'var(--text-muted)' }}
              >
                <Sliders size={12} />
                {showAdvanced ? '收起高级参数（模型名/接口地址）' : '展开高级参数（可选，新手不用管）'}
              </button>

              {showAdvanced && (
                <div className="motion-expand mt-2.5 space-y-2.5 p-3 rounded-xl" style={{ background: 'var(--bg-input)' }}>
                  <div className="space-y-1.5">
                    <div className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                      切换模型名称
                    </div>
                    {activePreset.models.length > 0 && (
                      <div className="flex items-center gap-1.5 flex-wrap">
                        {activePreset.models.map((m) => (
                          <button
                            key={m}
                            type="button"
                            onClick={() => onUpdateAiConfig({ model: m })}
                            className={`px-2.5 py-1 text-[10px] font-mono cursor-pointer ${
                              aiConfig.model === m ? 'neon-pill neon-pill-active font-semibold' : 'neon-pill'
                            }`}
                          >
                            {m}
                          </button>
                        ))}
                      </div>
                    )}
                    <input
                      value={aiConfig.model}
                      onChange={(e) => onUpdateAiConfig({ model: e.target.value })}
                      placeholder="手动输入任意模型 ID"
                      className="w-full px-3 py-1.5 rounded-lg text-xs font-mono outline-none"
                      style={{
                        background: 'var(--bg-elevated)',
                        color: 'var(--text-primary)',
                        border: '1px solid var(--border-subtle)',
                      }}
                    />
                  </div>

                  <div className="space-y-1">
                    <div className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                      API 接口地址（中转站可改）
                    </div>
                    <input
                      value={aiConfig.baseUrl}
                      onChange={(e) => onUpdateAiConfig({ baseUrl: e.target.value })}
                      className="w-full px-3 py-1.5 rounded-lg text-[11px] font-mono outline-none"
                      style={{
                        background: 'var(--bg-elevated)',
                        color: 'var(--text-primary)',
                        border: '1px solid var(--border-subtle)',
                      }}
                    />
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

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
                {s === 'daily' ? '单日 AI 复盘' : '整月 AI 复盘'}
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
              支出 {settings.currencySymbol}
              {previewSummary.expenseTotal.toFixed(2)} · 收入 {settings.currencySymbol}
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
            {(previewSummary.incomeTotal - previewSummary.expenseTotal).toFixed(1)}
          </div>
        </div>

        <input
          value={userFocus}
          onChange={(e) => setUserFocus(e.target.value)}
          placeholder="可选：告诉 AI 你想重点分析什么（如：外卖、门店盈利、股票盈亏）"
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
              正在呼叫 {activePreset.name} 深度分析...
            </>
          ) : (
            <>
              <Sparkles size={16} />
              {currentSaved ? `重新生成 ${activeKey} AI 复盘并覆盖保存` : `生成 ${activeKey} AI 复盘并存入日历`}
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
                {currentSaved.dateKey} AI 复盘报告（已自动存入日历）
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
            模型：{currentSaved.model} · 生成于{' '}
            {new Date(currentSaved.createdAt).toLocaleString('zh-CN', { hour12: false })}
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
            已保存的 AI 复盘档案（{savedHistoryList.length}）
          </span>
          <span className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
            均可在“日历”中随时回看
          </span>
        </div>

        {savedHistoryList.length === 0 ? (
          <div className="py-5 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
            还没有保存的 AI 复盘记录，按上方 3 步免费领 Key 后即可一键生成
          </div>
        ) : (
          <div className="space-y-2">
            {savedHistoryList.map((item) => (
              <div
                key={item.id}
                className="p-3 rounded-2xl space-y-1.5 cursor-pointer"
                style={{
                  background: 'var(--bg-input)',
                  border: `1px solid ${
                    item.dateKey === activeKey ? 'var(--neon-primary)' : 'var(--border-subtle)'
                  }`,
                }}
                onClick={() => {
                  setScope(item.scope);
                  if (item.scope === 'daily') setSelectedDate(item.dateKey);
                  else setSelectedDate(`${item.dateKey}-01`);
                }}
              >
                <div className="flex items-center justify-between text-xs">
                  <div className="flex items-center gap-1.5 font-semibold" style={{ color: 'var(--text-primary)' }}>
                    <span className="tabular-nums">{item.dateKey}</span>
                    <span
                      className="px-1.5 py-0.5 rounded text-[9px]"
                      style={{
                        background: 'color-mix(in srgb, var(--neon-primary) 14%, transparent)',
                        color: 'var(--neon-primary)',
                      }}
                    >
                      {item.scope === 'daily' ? '日复盘' : '月复盘'}
                    </span>
                    {item.holidayName && (
                      <span
                        className="px-1.5 py-0.5 rounded text-[9px]"
                        style={{
                          background: 'color-mix(in srgb, var(--neon-warn) 16%, transparent)',
                          color: 'var(--neon-warn)',
                        }}
                      >
                        {item.holidayName}
                      </span>
                    )}
                  </div>
                  <span className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                    {item.model}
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
        title={scope === 'daily' ? '选择要 AI 复盘的日期' : '选择要 AI 复盘的月份（点该月任意一天）'}
        selectedDate={selectedDate}
        transactions={transactions}
        aiReviews={aiReviews}
        currencySymbol={settings.currencySymbol}
        dailyBudget={settings.dailyBudget}
        onSelect={(k) => setSelectedDate(k)}
        onClose={() => setPickerOpen(false)}
      />

      <SafeDeleteModal
        open={Boolean(pendingDeleteKey)}
        title="确定要删除这份 AI 复盘报告吗？"
        targetSummary={pendingDeleteKey ? `${pendingDeleteKey} AI 复盘存档` : undefined}
        description="删除后该日期在日历中的 AI 复盘记录将被移除，需重新联网生成。"
        onCancel={() => setPendingDeleteKey(null)}
        onConfirm={() => {
          if (pendingDeleteKey) {
            onDeleteAiReview(pendingDeleteKey);
            onNotify('已删除该条 AI 复盘存档');
          }
          setPendingDeleteKey(null);
        }}
      />
    </div>
  );
};
