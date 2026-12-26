import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  BatteryCharging,
  BellRing,
  BookOpen,
  Bot,
  Camera,
  CheckCircle2,
  ChevronDown,
  Copy,
  Cpu,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  FileUp,
  Fingerprint,
  FolderArchive,
  Gift,
  HelpCircle,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  MessageSquareText,
  Palette,
  Play,
  PlugZap,
  Plus,
  RefreshCw,
  Sliders,
  Smartphone,
  Sparkles,
  Trash2,
  Upload,
  Wallet,
} from 'lucide-react';
import {
  Account,
  AiConfig,
  AiProviderId,
  AppSettings,
  Category,
  MerchantMapping,
  NativePermissionStatus,
  ParseRule,
  ThemeId,
} from '../types/ledger';
import { THEME_PRESETS } from '../themes/presets';
import { parseRawEventOffline } from '../services/parserEngine';
import {
  AI_PROVIDER_PRESETS,
  isZhipuApiKey,
  sanitizeApiKey,
  testAiConnection,
  ZHIPU_BASE_URL,
} from '../services/aiService';
import { SafeDeleteModal } from './SafeDeleteModal';
import {
  authenticateWithBiometric,
  CaptureDiagnosticsInfo,
  checkBiometricSupport,
  getCaptureDiagnosticsNative,
  nativeHttpGetText,
  openAppDetailsSettings,
  openNotificationSettings,
  openOverlaySettings,
  requestIgnoreBatteryOptimizations,
  requestMediaImagesPermission,
  requestSmsPermission,
  scanLatestScreenshotNow,
} from '../services/nativeBridge';

export type SettingsSectionKey = 'theme' | 'ai' | 'auto' | 'rules' | 'budget' | 'data' | 'about';

interface SettingsViewProps {
  isActive?: boolean;
  initialOpenSection?: SettingsSectionKey | null;
  initialOpenNonce?: number;
  settings: AppSettings;
  aiConfig: AiConfig;
  rules: ParseRule[];
  categories: Category[];
  accounts: Account[];
  merchantMappings: MerchantMapping[];
  permStatus: NativePermissionStatus;
  syncing: boolean;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onUpdateAiConfig: (patch: Partial<AiConfig>) => void;
  onRefreshPermissions: () => void;
  onScanRecentSms: (days: number) => void;
  onToggleRule: (ruleId: string) => void;
  onAddRule: (rule: Omit<ParseRule, 'id'>) => void;
  onDeleteRule: (ruleId: string) => void;
  onSimulateParsedCommit: (rawText: string, sender: string) => void;
  onImportCsvFile: (file: File) => void;
  onExportBackup: () => void;
  onImportBackup: (file: File) => void;
  onLoadDemoData: () => void;
  onClearAllTransactions: () => void;
  onOpenOnboarding?: () => void;
  onNotify: (msg: string) => void;
}

const QUICK_AMOUNT_WORDS = ['消费', '付款', '扣款', '充值', '支出', '收款', '入账', '到账', '工资', '退款'];

function escapeRegexLiteral(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

const APP_VERSION = '1.1.0';
const AUTHOR_FEEDBACK_EMAIL = '2019657820@qq.com';
// 仅用于后台检测是否有新版本，界面绝不展示仓库地址
const UPDATE_CHECK_ENDPOINT = 'https://api.github.com/repos/emmwdnmd/timebook/releases/latest';

function compareSemver(a: string, b: string): number {
  const pa = a.replace(/^v/i, '').split('.').map((n) => Number.parseInt(n, 10) || 0);
  const pb = b.replace(/^v/i, '').split('.').map((n) => Number.parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const da = pa[i] || 0;
    const db = pb[i] || 0;
    if (da !== db) return da > db ? 1 : -1;
  }
  return 0;
}

function getBrandKeepAliveTip(manufacturer?: string, brand?: string): {
  brandLabel: string;
  steps: string;
} {
  const m = `${manufacturer || ''} ${brand || ''}`.toLowerCase();
  if (m.includes('xiaomi') || m.includes('redmi') || m.includes('poco')) {
    return {
      brandLabel: '小米 / 红米手机',
      steps: '点「去开后台」→ 打开「自启动」和「后台弹出界面」，省电选「无限制」。',
    };
  }
  if (m.includes('huawei') || m.includes('honor')) {
    return {
      brandLabel: '华为 / 荣耀手机',
      steps: '手机设置 → 应用启动管理 → 关掉自动管理，勾选「允许自启动」和「允许后台活动」。',
    };
  }
  if (m.includes('oppo') || m.includes('oneplus') || m.includes('realme')) {
    return {
      brandLabel: 'OPPO / 一加 / 真我手机',
      steps: '点「去开后台」→ 耗电管理里打开「允许后台运行」和「允许自启动」。',
    };
  }
  if (m.includes('vivo') || m.includes('iqoo')) {
    return {
      brandLabel: 'vivo / iQOO 手机',
      steps: '点「去开后台」→ 电池选「允许后台高耗电」，权限打开「自启动」和「悬浮窗」。',
    };
  }
  if (m.includes('samsung')) {
    return {
      brandLabel: '三星手机',
      steps: '手机电池设置 → 将「时光记本」设为「不受限制」，防止后台被关掉。',
    };
  }
  return {
    brandLabel: '防止被手机后台关掉',
    steps: '把时光记本加入电池白名单；如果个别手机还是不弹，随时可以从相册点「分享 → 时光记本」直接记账。',
  };
}

const EMPTY_SECTIONS: Record<SettingsSectionKey, boolean> = {
  theme: false,
  ai: false,
  auto: false,
  rules: false,
  budget: false,
  data: false,
  about: false,
};

export const SettingsView: React.FC<SettingsViewProps> = ({
  isActive = true,
  initialOpenSection,
  initialOpenNonce = 0,
  settings,
  aiConfig,
  rules,
  categories,
  accounts,
  merchantMappings,
  permStatus,
  syncing,
  onUpdateSettings,
  onUpdateAiConfig,
  onRefreshPermissions,
  onScanRecentSms,
  onToggleRule,
  onAddRule,
  onDeleteRule,
  onSimulateParsedCommit,
  onImportCsvFile,
  onExportBackup,
  onImportBackup,
  onLoadDemoData,
  onClearAllTransactions,
  onOpenOnboarding,
  onNotify,
}) => {
  // 全部条目默认收起，手风琴互斥展开，切走再回来自动收起
  const [openSections, setOpenSections] = useState<Record<SettingsSectionKey, boolean>>(EMPTY_SECTIONS);

  // 从 AI 复盘或萌宠聊天跳转过来时，自动展开对应设置项（如 AI 模型配置）
  useEffect(() => {
    if (initialOpenSection && initialOpenNonce > 0) {
      setOpenSections({
        ...EMPTY_SECTIONS,
        [initialOpenSection]: true,
      });
    }
  }, [initialOpenSection, initialOpenNonce]);

  // AI 模型与免费钥匙配置状态（从 AI 复盘统一迁入设置页）
  const [showKey, setShowKey] = useState(false);
  const [showAiGuide, setShowAiGuide] = useState(!aiConfig.apiKey);
  const [showAiAdvanced, setShowAiAdvanced] = useState(aiConfig.provider === 'custom');
  const [testingAi, setTestingAi] = useState(false);
  const [aiErrorMsg, setAiErrorMsg] = useState<string | null>(null);

  // 版本检查更新 + 3 秒防呆删除弹窗状态
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [confirmClearTxModal, setConfirmClearTxModal] = useState(false);
  const [pendingDeleteRule, setPendingDeleteRule] = useState<ParseRule | null>(null);
  const [updateCheckResult, setUpdateCheckResult] = useState<{
    status: 'idle' | 'latest' | 'available' | 'offline';
    latestTag?: string;
    releaseUrl?: string;
    summary?: string;
  }>({ status: 'idle' });

  // 指纹安全锁状态
  const [bioStatusText, setBioStatusText] = useState<string>('');
  const [bioChecking, setBioChecking] = useState(false);

  // 后台监听自检（按需展开）
  const [diagOpen, setDiagOpen] = useState(false);
  const [diagInfo, setDiagInfo] = useState<CaptureDiagnosticsInfo | null>(null);

  // 规则测试与大白话新增
  const [simSender] = useState('95555');
  const [simText, setSimText] = useState(
    '【招商银行】您尾号8821储蓄卡12月24日18:15在瑞幸咖啡消费人民币19.90元，余额2560.10元。'
  );
  const [showAddRule, setShowAddRule] = useState(false);
  const [expertRegexMode, setExpertRegexMode] = useState(false);
  const [ruleName, setRuleName] = useState('');
  const [plainSenders, setPlainSenders] = useState('');
  const [plainKeywords, setPlainKeywords] = useState('消费 付款 扣款');
  const [ruleType, setRuleType] = useState<'expense' | 'income'>('expense');
  const [ruleCategoryId, setRuleCategoryId] = useState('');
  const [rawRegexSender, setRawRegexSender] = useState('.*');
  const [rawRegexPattern, setRawRegexPattern] = useState('消费[^\\d]{0,10}(\\d+(?:\\.\\d{1,2})?)元');

  const [scanDays, setScanDays] = useState(settings.defaultScanSmsDays || 14);
  const backupInputRef = useRef<HTMLInputElement | null>(null);
  const csvInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!isActive) {
      setOpenSections(EMPTY_SECTIONS);
      setDiagOpen(false);
      setShowAddRule(false);
      setConfirmClearTxModal(false);
      setPendingDeleteRule(null);
      setAiErrorMsg(null);
    }
  }, [isActive]);

  const toggleSection = (key: SettingsSectionKey) => {
    setOpenSections((prev) => ({
      ...EMPTY_SECTIONS,
      [key]: !prev[key],
    }));
  };

  const activeTheme =
    THEME_PRESETS.find((t) => t.id === settings.themeId) || THEME_PRESETS[0];
  const activeAiPreset =
    AI_PROVIDER_PRESETS.find((p) => p.id === aiConfig.provider) || AI_PROVIDER_PRESETS[0];
  const freeAiPresets = AI_PROVIDER_PRESETS.filter((p) => p.isFreeFriendly);
  const proAiPresets = AI_PROVIDER_PRESETS.filter((p) => !p.isFreeFriendly);

  const activeAutoCount = [
    permStatus.notificationListenerEnabled,
    permStatus.smsPermissionGranted,
    permStatus.mediaImagesPermissionGranted && settings.screenshotWatchEnabled,
  ].filter(Boolean).length;
  const enabledRulesCount = rules.filter((r) => r.enabled).length;

  const brandGuide = getBrandKeepAliveTip(
    permStatus.deviceManufacturer,
    permStatus.deviceBrand
  );

  const previewCandidate = parseRawEventOffline(
    {
      id: 'sim',
      source: 'sms',
      packageOrSender: simSender,
      content: simText,
      timestamp: Date.now(),
    },
    rules,
    merchantMappings,
    categories,
    accounts
  );

  const loadCaptureDiagnostics = async () => {
    const info = await getCaptureDiagnosticsNative();
    setDiagInfo(info);
  };

  // === AI 配置交互 ===
  const handleSelectAiProvider = (providerId: AiProviderId) => {
    const preset = AI_PROVIDER_PRESETS.find((p) => p.id === providerId);
    if (!preset) return;
    onUpdateAiConfig({
      provider: preset.id,
      baseUrl: preset.baseUrl,
      model: preset.defaultModel,
    });
    if (providerId === 'custom') setShowAiAdvanced(true);
    setShowAiGuide(true);
    setAiErrorMsg(null);
  };

  const handleCopyRegisterUrl = async (url: string) => {
    if (!url) return;
    try {
      await navigator.clipboard.writeText(url);
      onNotify('已复制官网地址，去浏览器粘贴打开就行');
    } catch {
      onNotify(`请去浏览器打开：${url}`);
    }
  };

  const handleApiKeyInput = (rawValue: string) => {
    const cleaned = sanitizeApiKey(rawValue);
    setAiErrorMsg(null);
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
        onNotify('已自动认出智谱免费钥匙并配好模型');
      }
      return;
    }
    onUpdateAiConfig({ apiKey: cleaned });
  };

  const handlePasteApiKey = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (!text || !text.trim()) {
        onNotify('剪贴板是空的，请先去复制 AI 钥匙');
        return;
      }
      handleApiKeyInput(text);
      onNotify('已粘贴，点右侧「测试」试一下能不能连上');
    } catch {
      onNotify('请长按输入框直接粘贴');
    }
  };

  const handleTestAiKey = async () => {
    setAiErrorMsg(null);
    if (!aiConfig.apiKey.trim()) {
      setAiErrorMsg('请先粘贴你的 AI 钥匙再测试');
      return;
    }
    setTestingAi(true);
    try {
      await testAiConnection(aiConfig);
      onNotify(`连接成功！现在可以去用 AI 复盘和萌宠聊天啦`);
    } catch (err) {
      setAiErrorMsg(err instanceof Error ? err.message : '没连上，请检查钥匙是不是复制完整了');
    } finally {
      setTestingAi(false);
    }
  };

  // === 版本检查与邮箱复制 ===
  const handleCheckUpdate = async () => {
    if (checkingUpdate) return;
    setCheckingUpdate(true);
    try {
      const res = await nativeHttpGetText(UPDATE_CHECK_ENDPOINT, 8000);
      if (res.status === 200 && res.body) {
        const data = JSON.parse(res.body) as {
          tag_name?: string;
          html_url?: string;
          name?: string;
        };
        const tag = (data.tag_name || '').trim();
        if (tag && compareSemver(tag, APP_VERSION) > 0) {
          setUpdateCheckResult({
            status: 'available',
            latestTag: tag,
            releaseUrl: data.html_url || '',
            summary: data.name || `发现新版本 ${tag}`,
          });
          onNotify(`发现新版本 ${tag}`);
        } else {
          setUpdateCheckResult({
            status: 'latest',
            latestTag: tag || `v${APP_VERSION}`,
            summary: `当前 v${APP_VERSION} 已经是最新版啦`,
          });
          onNotify(`当前 v${APP_VERSION} 已是最新版本`);
        }
      } else {
        setUpdateCheckResult({
          status: 'latest',
          latestTag: `v${APP_VERSION}`,
          summary: `当前 v${APP_VERSION} 已经是最新版啦`,
        });
        onNotify(`当前 v${APP_VERSION} 已是最新版本`);
      }
    } catch {
      setUpdateCheckResult({
        status: 'offline',
        summary: '当前没连网，联网后随时可以点这里查新版',
      });
      onNotify('当前离线，联网后再查');
    } finally {
      setCheckingUpdate(false);
    }
  };

  const handleCopyAuthorEmail = async () => {
    try {
      await navigator.clipboard.writeText(AUTHOR_FEEDBACK_EMAIL);
      onNotify(`已复制反馈邮箱 ${AUTHOR_FEEDBACK_EMAIL}`);
    } catch {
      onNotify(`反馈邮箱：${AUTHOR_FEEDBACK_EMAIL}`);
    }
  };

  const handleToggleBiometricLock = async () => {
    setBioChecking(true);
    try {
      const support = await checkBiometricSupport();
      setBioStatusText(support.statusText);

      if (settings.biometricLockEnabled) {
        if (support.available) {
          const auth = await authenticateWithBiometric('关闭指纹锁', '验一下本人指纹再关闭');
          if (!auth.authenticated) {
            onNotify(auth.error || '指纹没通过，没关闭');
            return;
          }
        }
        onUpdateSettings({ biometricLockEnabled: false });
        onNotify('已关闭指纹锁');
        return;
      }

      if (!support.available) {
        onNotify(support.statusText || '这部手机暂不支持指纹识别');
        return;
      }

      const auth = await authenticateWithBiometric('开启指纹锁', '验完指纹后，以后打开软件需要指纹进入');
      if (auth.authenticated) {
        onUpdateSettings({ biometricLockEnabled: true });
        onNotify('指纹锁已开启');
      } else {
        onNotify(auth.error || '指纹没通过');
      }
    } finally {
      setBioChecking(false);
    }
  };

  const handleCopyIosScheme = async () => {
    const sample =
      'neonledger://add?amount=28.5&type=expense&merchant=星巴克&account=微信支付&note=快捷指令';
    try {
      await navigator.clipboard.writeText(sample);
      onNotify('已复制苹果快捷指令链接');
    } catch {
      onNotify('复制失败，请手动长按复制');
    }
  };

  const handleAddKeywordChip = (word: string) => {
    const list = plainKeywords
      .split(/[\s,，、]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (list.includes(word)) return;
    setPlainKeywords([...list, word].join(' '));
  };

  const handleCreateRule = () => {
    const name = ruleName.trim();
    if (!name) {
      onNotify('先给这条规则起个名字吧（比如：农商银行扣款）');
      return;
    }

    let senderPattern = '.*';
    let contentPattern = '';

    if (expertRegexMode) {
      try {
        new RegExp(rawRegexSender);
        new RegExp(rawRegexPattern);
      } catch {
        onNotify('公式写错了，可以切回「大白话模式」自动生成');
        return;
      }
      senderPattern = rawRegexSender.trim() || '.*';
      contentPattern = rawRegexPattern.trim();
    } else {
      const senderWords = plainSenders
        .split(/[\s,，、]+/)
        .map((s) => s.trim())
        .filter(Boolean);
      senderPattern =
        senderWords.length > 0 ? senderWords.map(escapeRegexLiteral).join('|') : '.*';

      const kwWords = plainKeywords
        .split(/[\s,，、]+/)
        .map((s) => s.trim())
        .filter(Boolean);
      if (kwWords.length === 0) {
        onNotify('至少选一个金额前面的字（比如：消费、付款）');
        return;
      }
      const kwGroup = kwWords.map(escapeRegexLiteral).join('|');
      contentPattern = `(?:${kwGroup})[^\\d]{0,14}(?:人民币|RMB|￥|¥)?\\s*(\\d+(?:,\\d{3})*(?:\\.\\d{1,2})?)\\s*元?`;
    }

    onAddRule({
      name,
      enabled: true,
      sourceFilter: 'any',
      appOrSenderPattern: senderPattern,
      contentPattern,
      type: ruleType,
      defaultCategoryId: ruleCategoryId || undefined,
      isCustom: true,
    });

    setRuleName('');
    setPlainSenders('');
    setShowAddRule(false);
    onNotify(`已学会识别「${name}」`);
  };

  const renderSectionHeader = (
    key: SettingsSectionKey,
    icon: React.ReactNode,
    title: string,
    summary?: string
  ) => {
    const isOpen = openSections[key];
    return (
      <button
        type="button"
        onClick={() => toggleSection(key)}
        className="w-full p-3.5 flex items-center justify-between gap-3 text-left cursor-pointer"
      >
        <div className="flex items-center gap-3 min-w-0">
          <div
            className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
            style={{
              background: 'color-mix(in srgb, var(--neon-primary) 13%, transparent)',
              color: 'var(--neon-primary)',
            }}
          >
            {icon}
          </div>
          <div className="min-w-0">
            <div className="text-sm font-bold truncate" style={{ color: 'var(--text-primary)' }}>
              {title}
            </div>
            {summary && (
              <div className="text-[11px] truncate mt-0.5" style={{ color: 'var(--text-muted)' }}>
                {summary}
              </div>
            )}
          </div>
        </div>
        <div className="shrink-0" style={{ color: 'var(--text-muted)' }}>
          <ChevronDown
            size={17}
            className="transition-transform duration-200"
            style={{ transform: isOpen ? 'rotate(180deg)' : 'rotate(0deg)' }}
          />
        </div>
      </button>
    );
  };

  return (
    <div className="space-y-3">
      <div className="pt-1 flex items-center justify-between">
        <h1 className="text-xl font-bold tracking-tight" style={{ color: 'var(--text-primary)' }}>
          设置
        </h1>
        {onOpenOnboarding && (
          <button
            type="button"
            onClick={onOpenOnboarding}
            className="px-2.5 py-1 rounded-xl text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
            style={{
              background: 'color-mix(in srgb, var(--neon-primary) 12%, var(--bg-card))',
              color: 'var(--neon-primary)',
              border: '1px solid var(--border-subtle)',
            }}
          >
            <BookOpen size={12} />
            <span>新手指南</span>
          </button>
        )}
      </div>

      {/* 0. 指纹锁 */}
      <div className="neon-card-accent p-3.5 space-y-2.5">
        <div className="flex items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5 min-w-0 flex-1">
            <div
              className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
              style={{
                background: 'color-mix(in srgb, var(--neon-primary) 14%, transparent)',
                color: 'var(--neon-primary)',
              }}
            >
              <Fingerprint size={19} />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 flex-nowrap">
                <span className="text-sm font-bold whitespace-nowrap" style={{ color: 'var(--text-primary)' }}>
                  指纹锁
                </span>
                {settings.biometricLockEnabled && (
                  <span
                    className="px-2 py-0.5 rounded-full text-[10px] font-semibold whitespace-nowrap shrink-0"
                    style={{
                      background: 'color-mix(in srgb, var(--neon-income) 16%, transparent)',
                      color: 'var(--neon-income)',
                    }}
                  >
                    已开启
                  </span>
                )}
              </div>
              <div className="text-[11px] truncate mt-0.5" style={{ color: 'var(--text-muted)' }}>
                打开软件时验证本人指纹
              </div>
            </div>
          </div>

          <button
            type="button"
            disabled={bioChecking}
            onClick={handleToggleBiometricLock}
            className="px-3.5 py-1.5 rounded-xl text-xs font-bold shrink-0 whitespace-nowrap cursor-pointer disabled:opacity-60"
            style={{
              background: settings.biometricLockEnabled
                ? 'color-mix(in srgb, var(--neon-expense) 14%, transparent)'
                : 'var(--neon-primary)',
              color: settings.biometricLockEnabled
                ? 'var(--neon-expense)'
                : 'var(--on-neon-primary)',
            }}
          >
            {bioChecking ? '检测中' : settings.biometricLockEnabled ? '关闭' : '开启'}
          </button>
        </div>

        {settings.biometricLockEnabled && (
          <label
            className="flex items-center justify-between gap-2 text-xs pt-2 cursor-pointer"
            style={{ borderTop: '1px solid var(--border-subtle)' }}
          >
            <span className="flex items-center gap-1.5 min-w-0" style={{ color: 'var(--text-secondary)' }}>
              <Lock size={13} className="shrink-0" style={{ color: 'var(--neon-primary)' }} />
              <span className="truncate">切去别的软件再回来时重新验指纹</span>
            </span>
            <input
              type="checkbox"
              checked={settings.biometricLockOnResume}
              onChange={(e) => onUpdateSettings({ biometricLockOnResume: e.target.checked })}
              className="accent-indigo-500 cursor-pointer shrink-0"
            />
          </label>
        )}

        {bioStatusText && (
          <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
            {bioStatusText}
          </div>
        )}
      </div>

      {/* 1. 主题皮肤（暖杏纸白置顶默认 + 每套专属手绘贴片） */}
      <div className="neon-card overflow-hidden">
        {renderSectionHeader(
          'theme',
          <Palette size={17} />,
          '主题皮肤与手绘装饰',
          `当前：${activeTheme.name} · ${activeTheme.decorTag}`
        )}
        {openSections.theme && (
          <div className="motion-expand px-4 pb-4 space-y-3" style={{ borderTop: '1px solid var(--border-subtle)' }}>
            <div className="flex items-center justify-between pt-3 text-xs">
              <span style={{ color: 'var(--text-secondary)' }}>卡片柔光效果</span>
              <input
                type="checkbox"
                checked={settings.showNeonGlow}
                onChange={(e) => onUpdateSettings({ showNeonGlow: e.target.checked })}
                className="accent-indigo-500 cursor-pointer"
              />
            </div>

            {([
              { label: '浅色手账系（白天护眼）', list: THEME_PRESETS.filter((t) => !t.isDark) },
              { label: '暗色柔光系（晚上不刺眼）', list: THEME_PRESETS.filter((t) => t.isDark) },
            ]).map((group) => (
              <div key={group.label} className="space-y-1.5">
                <div className="text-[11px] font-semibold" style={{ color: 'var(--text-muted)' }}>
                  {group.label}
                </div>
                <div className="grid grid-cols-1 gap-1.5">
                  {group.list.map((theme) => {
                    const active = settings.themeId === theme.id;
                    return (
                      <button
                        key={theme.id}
                        type="button"
                        onClick={() => onUpdateSettings({ themeId: theme.id as ThemeId })}
                        className="p-2.5 rounded-2xl flex items-center justify-between text-left transition-all cursor-pointer"
                        style={{
                          background: active
                            ? 'color-mix(in srgb, var(--neon-primary) 12%, var(--bg-input))'
                            : 'var(--bg-input)',
                          border: `1.5px solid ${active ? 'var(--neon-primary)' : 'var(--border-subtle)'}`,
                        }}
                      >
                        <div className="min-w-0 pr-2">
                          <div className="text-xs font-bold flex items-center gap-1.5 flex-wrap" style={{ color: 'var(--text-primary)' }}>
                            <span className="truncate">{theme.name}</span>
                            <span
                              className="px-1.5 py-0.5 rounded-full text-[9.5px] font-medium"
                              style={{
                                background: 'var(--bg-card-solid)',
                                color: 'var(--text-secondary)',
                                border: '1px solid var(--border-subtle)',
                              }}
                            >
                              {theme.decorTag}
                            </span>
                            {active && <CheckCircle2 size={13} className="shrink-0" style={{ color: 'var(--neon-primary)' }} />}
                          </div>
                          <div className="text-[10.5px] truncate mt-0.5" style={{ color: 'var(--text-muted)' }}>
                            {theme.subtitle}
                          </div>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          {theme.previewColors.map((c, idx) => (
                            <span
                              key={idx}
                              className="w-4 h-4 rounded-full"
                              style={{
                                backgroundColor: c,
                                border: '1px solid rgba(128,128,128,0.28)',
                              }}
                            />
                          ))}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* 2. AI 模型与免费钥匙（从 AI 复盘统一搬迁至此！） */}
      <div className="neon-card overflow-hidden">
        {renderSectionHeader(
          'ai',
          <Bot size={17} />,
          'AI 模型与免费钥匙',
          aiConfig.apiKey.trim()
            ? `已连好：${activeAiPreset.name}`
            : '还没填钥匙 · 点此 1 分钟免费领'
        )}
        {openSections.ai && (
          <div className="motion-expand px-4 pb-4 pt-3 space-y-3.5" style={{ borderTop: '1px solid var(--border-subtle)' }}>
            {/* 免费小白专区 */}
            <div className="space-y-1.5">
              <div className="flex items-center gap-1.5 text-xs font-bold" style={{ color: 'var(--neon-income)' }}>
                <Gift size={14} />
                新手推荐 · 免费用（不用花钱）
              </div>
              <div className="grid grid-cols-1 gap-1.5">
                {freeAiPresets.map((p) => {
                  const active = aiConfig.provider === p.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => handleSelectAiProvider(p.id)}
                      className="px-3 py-2.5 rounded-xl flex items-center justify-between text-left transition-all cursor-pointer"
                      style={{
                        background: active
                          ? 'color-mix(in srgb, var(--neon-income) 12%, var(--bg-input))'
                          : 'var(--bg-input)',
                        border: `1.5px solid ${active ? 'var(--neon-income)' : 'var(--border-subtle)'}`,
                      }}
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
                          {p.name}
                        </div>
                        <div className="text-[10px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
                          已自动配好免费模型，拿钥匙填进来就能用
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

            {/* 其他主流大模型 */}
            <div className="space-y-1.5">
              <div className="text-[11px] font-medium" style={{ color: 'var(--text-secondary)' }}>
                其他大模型（有账号的直接选）
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {proAiPresets.map((p) => {
                  const active = aiConfig.provider === p.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => handleSelectAiProvider(p.id)}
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

            {/* 3 步领免费钥匙教程 */}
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
                  onClick={() => setShowAiGuide((v) => !v)}
                  className="text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                  style={{ color: 'var(--neon-primary)' }}
                >
                  <HelpCircle size={14} />
                  3 步免费领钥匙教程
                </button>
                {activeAiPreset.registerUrl && (
                  <button
                    type="button"
                    onClick={() => handleCopyRegisterUrl(activeAiPreset.registerUrl)}
                    className="px-2.5 py-1 rounded-lg text-[10px] font-semibold flex items-center gap-1 cursor-pointer shrink-0"
                    style={{
                      background: 'var(--neon-primary)',
                      color: 'var(--on-neon-primary)',
                    }}
                  >
                    <Copy size={11} />
                    复制网址
                  </button>
                )}
              </div>

              {showAiGuide && (
                <ol className="space-y-1.5 text-[11px] leading-relaxed pl-4 list-decimal" style={{ color: 'var(--text-secondary)' }}>
                  {activeAiPreset.setupSteps.map((step, idx) => (
                    <li key={idx}>{step}</li>
                  ))}
                </ol>
              )}
            </div>

            {/* 粘贴钥匙 + 测试连通 */}
            <div className="space-y-1.5">
              <div className="text-xs font-semibold flex items-center gap-1" style={{ color: 'var(--text-primary)' }}>
                <KeyRound size={13} style={{ color: 'var(--neon-primary)' }} />
                <span>粘贴你的 AI 钥匙（只存在你手机里）</span>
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
                    placeholder="把领到的那一串字符粘这里"
                    className="flex-1 bg-transparent text-xs outline-none font-mono min-w-0"
                    style={{ color: 'var(--text-primary)' }}
                  />
                  <button
                    type="button"
                    onClick={handlePasteApiKey}
                    className="px-1.5 py-0.5 rounded-md text-[10px] font-semibold cursor-pointer shrink-0"
                    style={{
                      background: 'color-mix(in srgb, var(--neon-primary) 12%, transparent)',
                      color: 'var(--neon-primary)',
                    }}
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
                  disabled={testingAi}
                  onClick={handleTestAiKey}
                  className="px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-1 cursor-pointer shrink-0 disabled:opacity-50"
                  style={{
                    background: 'var(--neon-primary)',
                    color: 'var(--on-neon-primary)',
                  }}
                >
                  {testingAi ? <Loader2 size={13} className="animate-spin" /> : <PlugZap size={13} />}
                  测试
                </button>
              </div>
              {aiErrorMsg && (
                <div className="text-[11px]" style={{ color: 'var(--neon-expense)' }}>
                  {aiErrorMsg}
                </div>
              )}
            </div>

            {/* 高级选项默认收起 */}
            <div>
              <button
                type="button"
                onClick={() => setShowAiAdvanced((v) => !v)}
                className="text-[11px] flex items-center gap-1 cursor-pointer"
                style={{ color: 'var(--text-muted)' }}
              >
                <Sliders size={12} />
                {showAiAdvanced ? '收起高级选项' : '高级选项（普通用户不用管）'}
              </button>

              {showAiAdvanced && (
                <div className="motion-expand mt-2 space-y-2.5 p-3 rounded-xl" style={{ background: 'var(--bg-input)' }}>
                  <div className="space-y-1.5">
                    <div className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                      模型名
                    </div>
                    {activeAiPreset.models.length > 0 && (
                      <div className="flex items-center gap-1.5 flex-wrap">
                        {activeAiPreset.models.map((m) => (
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
                      placeholder="模型 ID"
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
                      接口地址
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

      {/* 3. 自动记账与三指截屏 */}
      <div className="neon-card overflow-hidden">
        {renderSectionHeader(
          'auto',
          <Cpu size={17} />,
          '自动记账与三指截屏',
          permStatus.isNativeAndroid
            ? `已开 ${activeAutoCount}/3 项 · 截屏 / 通知 / 短信`
            : '截屏识图、通知栏与银行短信自动记账'
        )}
        {openSections.auto && (
          <div className="motion-expand px-4 pb-4 pt-3 space-y-2.5" style={{ borderTop: '1px solid var(--border-subtle)' }}>
            <div className="flex items-center justify-end text-[11px]">
              <button
                type="button"
                onClick={onRefreshPermissions}
                className="flex items-center gap-1 cursor-pointer font-semibold whitespace-nowrap"
                style={{ color: 'var(--neon-primary)' }}
              >
                <RefreshCw size={12} />
                刷新权限状态
              </button>
            </div>

            {permStatus.mediaImagesPartialOnly && (
              <div
                className="p-2.5 rounded-xl flex items-start justify-between gap-2 text-[11px]"
                style={{
                  background: 'color-mix(in srgb, var(--neon-warn) 14%, var(--bg-card-solid))',
                  border: '1px solid var(--neon-warn)',
                  color: 'var(--text-primary)',
                }}
              >
                <div className="flex items-start gap-1.5 min-w-0 leading-relaxed">
                  <AlertTriangle size={14} className="shrink-0 mt-0.5" style={{ color: 'var(--neon-warn)' }} />
                  <span>
                    相册权限选成了「仅部分照片」，新截屏读不到！点右侧去改成<strong>「始终全部允许」</strong>。
                  </span>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    if (permStatus.isNativeAndroid) await openAppDetailsSettings();
                  }}
                  className="px-2 py-1 rounded-lg text-[10px] font-bold shrink-0 whitespace-nowrap cursor-pointer"
                  style={{ background: 'var(--neon-warn)', color: '#FFFFFF' }}
                >
                  去修改
                </button>
              </div>
            )}

            {/* 三指截屏自动记账 */}
            <div
              className="p-3 rounded-2xl space-y-2.5"
              style={{
                background: 'color-mix(in srgb, var(--neon-primary) 8%, var(--bg-input))',
                border: '1px solid color-mix(in srgb, var(--neon-primary) 34%, transparent)',
              }}
            >
              <div className="flex items-start gap-2.5">
                <Camera size={16} className="shrink-0 mt-0.5" style={{ color: 'var(--neon-primary)' }} />
                <div className="min-w-0">
                  <div className="text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
                    三指截屏自动记账
                  </div>
                  <div className="text-[10.5px] leading-relaxed mt-0.5" style={{ color: 'var(--text-muted)' }}>
                    在微信、支付宝或外卖页三指截屏，自动认出金额和商家并在顶部弹出小框确认（聊天截图会自动跳过）
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={async () => {
                    if (!permStatus.isNativeAndroid) {
                      onNotify('装到安卓手机上后点这里开启相册权限');
                      return;
                    }
                    const ok = await requestMediaImagesPermission();
                    onRefreshPermissions();
                    onNotify(ok ? '相册权限已开好，去试试三指截屏吧！' : '还没开启相册权限');
                  }}
                  className="px-2.5 py-1.5 rounded-xl text-[11px] font-bold whitespace-nowrap cursor-pointer"
                  style={{
                    background: permStatus.mediaImagesPermissionGranted
                      ? 'color-mix(in srgb, var(--neon-income) 18%, transparent)'
                      : 'var(--neon-primary)',
                    color: permStatus.mediaImagesPermissionGranted
                      ? 'var(--neon-income)'
                      : 'var(--on-neon-primary)',
                  }}
                >
                  {permStatus.mediaImagesPermissionGranted ? '1. 读相册 ✓' : '1. 开启读相册'}
                </button>

                <button
                  type="button"
                  onClick={async () => {
                    if (!permStatus.isNativeAndroid) {
                      onNotify('装到安卓手机上后点这里开启弹窗权限');
                      return;
                    }
                    await openOverlaySettings();
                  }}
                  className="px-2.5 py-1.5 rounded-xl text-[11px] font-bold whitespace-nowrap cursor-pointer"
                  style={{
                    background: permStatus.overlayPermissionGranted
                      ? 'color-mix(in srgb, var(--neon-income) 18%, transparent)'
                      : 'var(--neon-primary)',
                    color: permStatus.overlayPermissionGranted
                      ? 'var(--neon-income)'
                      : 'var(--on-neon-primary)',
                  }}
                >
                  {permStatus.overlayPermissionGranted ? '2. 顶部弹窗 ✓' : '2. 开启顶部弹窗'}
                </button>

                {permStatus.mediaImagesPermissionGranted && (
                  <button
                    type="button"
                    onClick={() => {
                      const next = !settings.screenshotWatchEnabled;
                      onUpdateSettings({ screenshotWatchEnabled: next });
                      onNotify(next ? '三指截屏自动记账已开启' : '已暂停三指截屏监听');
                    }}
                    className="px-2.5 py-1.5 rounded-xl text-[11px] font-bold whitespace-nowrap cursor-pointer"
                    style={{
                      background: settings.screenshotWatchEnabled
                        ? 'color-mix(in srgb, var(--neon-income) 18%, transparent)'
                        : 'var(--bg-card-solid)',
                      color: settings.screenshotWatchEnabled
                        ? 'var(--neon-income)'
                        : 'var(--text-primary)',
                      border: '1px solid var(--border-subtle)',
                    }}
                  >
                    {settings.screenshotWatchEnabled ? '自动识别：开' : '自动识别：关'}
                  </button>
                )}

                {permStatus.mediaImagesPermissionGranted && (
                  <button
                    type="button"
                    onClick={async () => {
                      if (!permStatus.isNativeAndroid) return;
                      await scanLatestScreenshotNow();
                    }}
                    className="px-2.5 py-1.5 rounded-xl text-[11px] font-semibold whitespace-nowrap cursor-pointer"
                    style={{
                      background: 'var(--bg-card-solid)',
                      color: 'var(--neon-primary)',
                      border: '1px solid var(--border-strong)',
                    }}
                  >
                    测一下刚截的图
                  </button>
                )}

                {permStatus.isNativeAndroid && (
                  <button
                    type="button"
                    onClick={async () => {
                      const next = !diagOpen;
                      setDiagOpen(next);
                      if (next) await loadCaptureDiagnostics();
                    }}
                    className="px-2.5 py-1.5 rounded-xl text-[11px] font-semibold whitespace-nowrap cursor-pointer"
                    style={{
                      background: 'var(--bg-card-solid)',
                      color: 'var(--text-secondary)',
                      border: '1px solid var(--border-subtle)',
                    }}
                  >
                    {diagOpen ? '收起自检' : '查原因'}
                  </button>
                )}
              </div>

              {diagOpen && (
                <div
                  className="motion-expand p-2.5 rounded-xl text-[10.5px] space-y-1.5"
                  style={{
                    background: 'var(--bg-card-solid)',
                    border: '1px solid var(--border-subtle)',
                    color: 'var(--text-secondary)',
                  }}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-bold" style={{ color: 'var(--text-primary)' }}>
                      截屏监听状态
                    </span>
                    <button
                      type="button"
                      onClick={() => void loadCaptureDiagnostics()}
                      className="text-[10px] font-semibold cursor-pointer"
                      style={{ color: 'var(--neon-primary)' }}
                    >
                      刷新
                    </button>
                  </div>
                  {diagInfo ? (
                    <>
                      <div className="flex flex-wrap gap-x-3 gap-y-0.5 tabular-nums">
                        <span>后台运行：{diagInfo.serviceRunning ? '正常 ✓' : '未启动 ✗'}</span>
                        <span>相册监听：{diagInfo.mediaObserverActive ? '开 ✓' : '关 ✗'}</span>
                        <span>监控文件夹：{diagInfo.watchedDirsCount} 个</span>
                      </div>
                      {diagInfo.logs.length > 0 ? (
                        <div className="space-y-0.5 font-mono text-[10px] pt-1" style={{ borderTop: '1px solid var(--border-subtle)' }}>
                          {diagInfo.logs.slice().reverse().map((line, i) => (
                            <div key={i} className="break-all" style={{ color: 'var(--text-muted)' }}>
                              {line}
                            </div>
                          ))}
                        </div>
                      ) : (
                        <div style={{ color: 'var(--text-muted)' }}>还没有收到截屏记录</div>
                      )}
                    </>
                  ) : (
                    <div style={{ color: 'var(--text-muted)' }}>读取中…</div>
                  )}
                </div>
              )}

              <label
                className="flex items-center justify-between gap-2 text-[11px] pt-2 cursor-pointer"
                style={{ borderTop: '1px solid var(--border-subtle)' }}
              >
                <span style={{ color: 'var(--text-secondary)' }}>
                  记完账顺手帮我删掉这张截屏
                </span>
                <input
                  type="checkbox"
                  checked={settings.deleteScreenshotDefault}
                  onChange={(e) => onUpdateSettings({ deleteScreenshotDefault: e.target.checked })}
                  className="accent-indigo-500 cursor-pointer shrink-0"
                />
              </label>

              <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                💡 也可以在相册或微信里把账单图点「分享 → 时光记本」直接记账
              </div>
            </div>

            {/* 通知栏自动记账 */}
            <div
              className="p-3 rounded-2xl flex items-center justify-between gap-2"
              style={{ background: 'var(--bg-input)' }}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <BellRing size={16} className="shrink-0" style={{ color: 'var(--neon-primary)' }} />
                <div className="min-w-0">
                  <div className="text-xs font-semibold truncate" style={{ color: 'var(--text-primary)' }}>
                    收付款通知自动记账
                  </div>
                  <div className="text-[10px] truncate" style={{ color: 'var(--text-muted)' }}>
                    微信、支付宝或银行发消息时自动记下来
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={async () => {
                  if (!permStatus.isNativeAndroid) {
                    onNotify('装到安卓手机后点这里开启通知权限');
                    return;
                  }
                  await openNotificationSettings();
                }}
                className="px-3 py-1.5 rounded-xl text-[11px] font-bold shrink-0 whitespace-nowrap cursor-pointer"
                style={{
                  background: permStatus.notificationListenerEnabled
                    ? 'color-mix(in srgb, var(--neon-income) 18%, transparent)'
                    : 'var(--neon-primary)',
                  color: permStatus.notificationListenerEnabled
                    ? 'var(--neon-income)'
                    : 'var(--on-neon-primary)',
                }}
              >
                {permStatus.notificationListenerEnabled ? '已开启' : '去开启'}
              </button>
            </div>

            {/* 银行短信 */}
            <div
              className="p-3 rounded-2xl flex items-center justify-between gap-2"
              style={{ background: 'var(--bg-input)' }}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <MessageSquareText size={16} className="shrink-0" style={{ color: 'var(--neon-secondary)' }} />
                <div className="min-w-0">
                  <div className="text-xs font-semibold truncate" style={{ color: 'var(--text-primary)' }}>
                    银行短信自动记账
                  </div>
                  <div className="text-[10px] truncate" style={{ color: 'var(--text-muted)' }}>
                    自动读取银行卡和话费消费短信
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={async () => {
                  if (!permStatus.isNativeAndroid) {
                    onNotify('装到安卓手机后点这里开启短信权限');
                    return;
                  }
                  const ok = await requestSmsPermission();
                  onRefreshPermissions();
                  onNotify(ok ? '短信权限已开启' : '还没开启短信权限');
                }}
                className="px-3 py-1.5 rounded-xl text-[11px] font-bold shrink-0 whitespace-nowrap cursor-pointer"
                style={{
                  background: permStatus.smsPermissionGranted
                    ? 'color-mix(in srgb, var(--neon-income) 18%, transparent)'
                    : 'var(--neon-primary)',
                  color: permStatus.smsPermissionGranted
                    ? 'var(--neon-income)'
                    : 'var(--on-neon-primary)',
                }}
              >
                {permStatus.smsPermissionGranted ? '已开启' : '去开启'}
              </button>
            </div>

            {/* 防止后台被清理 */}
            <div
              className="p-3 rounded-2xl space-y-2"
              style={{ background: 'var(--bg-input)' }}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <BatteryCharging size={16} className="shrink-0" style={{ color: 'var(--neon-warn)' }} />
                  <div className="min-w-0">
                    <div className="text-xs font-semibold truncate" style={{ color: 'var(--text-primary)' }}>
                      防后台被手机清理
                    </div>
                    <div className="text-[10px] truncate" style={{ color: 'var(--text-muted)' }}>
                      {brandGuide.brandLabel}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={async () => {
                      if (!permStatus.isNativeAndroid) {
                        onNotify('装到安卓手机后可一键加电池白名单');
                        return;
                      }
                      await requestIgnoreBatteryOptimizations();
                    }}
                    className="px-2.5 py-1.5 rounded-xl text-[11px] font-bold whitespace-nowrap cursor-pointer"
                    style={{
                      background: permStatus.ignoringBatteryOptimizations
                        ? 'color-mix(in srgb, var(--neon-income) 18%, transparent)'
                        : 'var(--bg-card-solid)',
                      color: permStatus.ignoringBatteryOptimizations
                        ? 'var(--neon-income)'
                        : 'var(--text-primary)',
                      border: '1px solid var(--border-subtle)',
                    }}
                  >
                    {permStatus.ignoringBatteryOptimizations ? '白名单✓' : '白名单'}
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      if (!permStatus.isNativeAndroid) return;
                      await openAppDetailsSettings();
                    }}
                    className="px-2.5 py-1.5 rounded-xl text-[11px] font-bold whitespace-nowrap cursor-pointer"
                    style={{
                      background: 'var(--bg-card-solid)',
                      color: 'var(--neon-warn)',
                      border: '1px solid color-mix(in srgb, var(--neon-warn) 45%, transparent)',
                    }}
                  >
                    去开后台
                  </button>
                </div>
              </div>
              <div
                className="text-[10.5px] leading-relaxed px-2.5 py-1.5 rounded-xl"
                style={{
                  background: 'var(--bg-card-solid)',
                  color: 'var(--text-secondary)',
                  border: '1px dashed var(--border-subtle)',
                }}
              >
                💡 {brandGuide.steps}
              </div>
            </div>

            {/* 一键读最近短信 */}
            <div
              className="p-3 rounded-2xl flex items-center justify-between gap-2"
              style={{
                background: 'color-mix(in srgb, var(--neon-primary) 10%, transparent)',
                border: '1px solid var(--border-strong)',
              }}
            >
              <div className="flex items-center gap-1.5 text-xs">
                <span style={{ color: 'var(--text-primary)' }}>补读最近</span>
                <select
                  value={scanDays}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    setScanDays(v);
                    onUpdateSettings({ defaultScanSmsDays: v });
                  }}
                  className="px-2 py-1 rounded-lg text-xs font-semibold outline-none"
                  style={{
                    background: 'var(--bg-elevated)',
                    color: 'var(--neon-primary)',
                    border: '1px solid var(--border-strong)',
                  }}
                >
                  <option value={7}>7 天</option>
                  <option value={14}>14 天</option>
                  <option value={30}>30 天</option>
                  <option value={90}>90 天</option>
                </select>
                <span style={{ color: 'var(--text-primary)' }}>短信</span>
              </div>

              <button
                type="button"
                disabled={syncing}
                onClick={() => onScanRecentSms(scanDays)}
                className="px-3.5 py-1.5 rounded-xl text-xs font-bold cursor-pointer whitespace-nowrap"
                style={{ background: 'var(--neon-primary)', color: 'var(--on-neon-primary)' }}
              >
                {syncing ? '读取中...' : '立即补读'}
              </button>
            </div>
          </div>
        )}
      </div>

      {/* 4. 教它认识新短信 / 新通知 */}
      <div className="neon-card overflow-hidden">
        {renderSectionHeader(
          'rules',
          <Sparkles size={17} />,
          '教它认识新短信 / 通知',
          `已启用 ${enabledRulesCount} 条识别规则`
        )}
        {openSections.rules && (
          <div className="motion-expand px-4 pb-4 pt-3 space-y-3" style={{ borderTop: '1px solid var(--border-subtle)' }}>
            <div
              className="p-3 rounded-2xl space-y-2"
              style={{ background: 'var(--bg-input)', border: '1px solid var(--border-subtle)' }}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold" style={{ color: 'var(--text-secondary)' }}>
                  粘贴一条短信试试看认不认得
                </span>
                <button
                  type="button"
                  onClick={() => onSimulateParsedCommit(simText, simSender)}
                  className="px-2.5 py-1 rounded-xl text-[11px] font-bold flex items-center gap-1 cursor-pointer shrink-0 whitespace-nowrap"
                  style={{ background: 'var(--neon-primary)', color: 'var(--on-neon-primary)' }}
                >
                  <Play size={11} />
                  试记一笔
                </button>
              </div>
              <textarea
                rows={2}
                value={simText}
                onChange={(e) => setSimText(e.target.value)}
                placeholder="把银行/外卖/充值短信贴这里..."
                className="w-full p-2.5 rounded-xl text-xs outline-none resize-none"
                style={{
                  background: 'var(--bg-elevated)',
                  color: 'var(--text-primary)',
                  border: '1px solid var(--border-subtle)',
                }}
              />
              <div className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                {previewCandidate ? (
                  <span>
                    认出来了：{previewCandidate.type === 'expense' ? '支出' : '收入'}{' '}
                    <b style={{ color: 'var(--neon-income)' }}>
                      {settings.currencySymbol}
                      {previewCandidate.amount.toFixed(2)}
                    </b>{' '}
                    · {previewCandidate.merchant} ·{' '}
                    {categories.find((c) => c.id === previewCandidate.categoryId)?.name}
                  </span>
                ) : (
                  <span style={{ color: 'var(--neon-expense)' }}>
                    这条还不认识，点下面按钮教一下就行
                  </span>
                )}
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowAddRule((v) => !v)}
              className="w-full py-2.5 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
              style={{
                background: 'color-mix(in srgb, var(--neon-primary) 13%, transparent)',
                color: 'var(--neon-primary)',
                border: '1px solid var(--border-strong)',
              }}
            >
              <Plus size={14} />
              {showAddRule ? '收起' : '教它认识新短信（3 步就行）'}
            </button>

            {showAddRule && (
              <div
                className="motion-expand p-3.5 rounded-2xl space-y-2.5"
                style={{ background: 'var(--bg-input)', border: '1px solid var(--border-strong)' }}
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
                    {expertRegexMode ? '专业公式模式' : '简单大白话模式'}
                  </span>
                  <button
                    type="button"
                    onClick={() => setExpertRegexMode((v) => !v)}
                    className="text-[10.5px] flex items-center gap-1 cursor-pointer"
                    style={{ color: 'var(--neon-primary)' }}
                  >
                    <Sliders size={11} />
                    {expertRegexMode ? '切回大白话' : '换专业模式'}
                  </button>
                </div>

                <input
                  value={ruleName}
                  onChange={(e) => setRuleName(e.target.value)}
                  placeholder="1. 起个名字（如：农商银行扣款）"
                  className="w-full px-3 py-2 rounded-xl text-xs outline-none"
                  style={{
                    background: 'var(--bg-elevated)',
                    color: 'var(--text-primary)',
                    border: '1px solid var(--border-subtle)',
                  }}
                />

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setRuleType('expense')}
                    className="py-2 rounded-xl text-xs font-bold cursor-pointer"
                    style={{
                      background:
                        ruleType === 'expense'
                          ? 'color-mix(in srgb, var(--neon-expense) 18%, transparent)'
                          : 'var(--bg-elevated)',
                      color: ruleType === 'expense' ? 'var(--neon-expense)' : 'var(--text-secondary)',
                      border: `1px solid ${
                        ruleType === 'expense' ? 'var(--neon-expense)' : 'var(--border-subtle)'
                      }`,
                    }}
                  >
                    算「支出」
                  </button>
                  <button
                    type="button"
                    onClick={() => setRuleType('income')}
                    className="py-2 rounded-xl text-xs font-bold cursor-pointer"
                    style={{
                      background:
                        ruleType === 'income'
                          ? 'color-mix(in srgb, var(--neon-income) 18%, transparent)'
                          : 'var(--bg-elevated)',
                      color: ruleType === 'income' ? 'var(--neon-income)' : 'var(--text-secondary)',
                      border: `1px solid ${
                        ruleType === 'income' ? 'var(--neon-income)' : 'var(--border-subtle)'
                      }`,
                    }}
                  >
                    算「收入」
                  </button>
                </div>

                {!expertRegexMode ? (
                  <>
                    <div className="space-y-1">
                      <div className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                        2. 谁发来的？（可不填）
                      </div>
                      <input
                        value={plainSenders}
                        onChange={(e) => setPlainSenders(e.target.value)}
                        placeholder="例：农商银行 96668"
                        className="w-full px-3 py-2 rounded-xl text-xs outline-none"
                        style={{
                          background: 'var(--bg-elevated)',
                          color: 'var(--text-primary)',
                          border: '1px solid var(--border-subtle)',
                        }}
                      />
                    </div>

                    <div className="space-y-1.5">
                      <div className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                        3. 金额前面一般写着什么字？
                      </div>
                      <input
                        value={plainKeywords}
                        onChange={(e) => setPlainKeywords(e.target.value)}
                        placeholder="例：消费 扣款 付款"
                        className="w-full px-3 py-2 rounded-xl text-xs outline-none"
                        style={{
                          background: 'var(--bg-elevated)',
                          color: 'var(--text-primary)',
                          border: '1px solid var(--border-subtle)',
                        }}
                      />
                      <div className="flex items-center gap-1 flex-wrap">
                        {QUICK_AMOUNT_WORDS.map((w) => (
                          <button
                            key={w}
                            type="button"
                            onClick={() => handleAddKeywordChip(w)}
                            className="px-2 py-0.5 rounded-full text-[10px] cursor-pointer"
                            style={{
                              background: 'var(--bg-elevated)',
                              color: 'var(--text-secondary)',
                              border: '1px solid var(--border-subtle)',
                            }}
                          >
                            +{w}
                          </button>
                        ))}
                      </div>
                    </div>
                  </>
                ) : (
                  <div className="space-y-2">
                    <input
                      value={rawRegexSender}
                      onChange={(e) => setRawRegexSender(e.target.value)}
                      placeholder="发件人正则"
                      className="w-full px-3 py-2 rounded-xl text-xs font-mono outline-none"
                      style={{
                        background: 'var(--bg-elevated)',
                        color: 'var(--text-primary)',
                        border: '1px solid var(--border-subtle)',
                      }}
                    />
                    <input
                      value={rawRegexPattern}
                      onChange={(e) => setRawRegexPattern(e.target.value)}
                      placeholder="金额捕获正则"
                      className="w-full px-3 py-2 rounded-xl text-xs font-mono outline-none"
                      style={{
                        background: 'var(--bg-elevated)',
                        color: 'var(--text-primary)',
                        border: '1px solid var(--border-subtle)',
                      }}
                    />
                  </div>
                )}

                <select
                  value={ruleCategoryId}
                  onChange={(e) => setRuleCategoryId(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl text-xs outline-none"
                  style={{
                    background: 'var(--bg-elevated)',
                    color: 'var(--text-primary)',
                    border: '1px solid var(--border-subtle)',
                  }}
                >
                  <option value="">自动猜分类（推荐）</option>
                  {categories
                    .filter((c) => c.type === ruleType)
                    .map((c) => (
                      <option key={c.id} value={c.id}>
                        固定归到：{c.name}
                      </option>
                    ))}
                </select>

                <button
                  type="button"
                  onClick={handleCreateRule}
                  className="w-full py-2.5 rounded-xl text-xs font-bold cursor-pointer"
                  style={{ background: 'var(--neon-primary)', color: 'var(--on-neon-primary)' }}
                >
                  保存规则
                </button>
              </div>
            )}

            <div className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
              {rules.map((r) => (
                <div
                  key={r.id}
                  className="px-3 py-2 rounded-xl flex items-center justify-between gap-2 text-xs"
                  style={{ background: 'var(--bg-input)' }}
                >
                  <div className="min-w-0 flex items-center gap-2">
                    <span
                      className="px-1.5 py-0.5 rounded text-[9.5px] font-semibold shrink-0 whitespace-nowrap"
                      style={{
                        background:
                          r.type === 'income'
                            ? 'color-mix(in srgb, var(--neon-income) 16%, transparent)'
                            : r.type === 'expense'
                            ? 'color-mix(in srgb, var(--neon-expense) 14%, transparent)'
                            : 'color-mix(in srgb, var(--neon-primary) 14%, transparent)',
                        color:
                          r.type === 'income'
                            ? 'var(--neon-income)'
                            : r.type === 'expense'
                            ? 'var(--neon-expense)'
                            : 'var(--neon-primary)',
                      }}
                    >
                      {r.type === 'income' ? '收入' : r.type === 'expense' ? '支出' : '自动'}
                    </span>
                    <span className="font-medium truncate" style={{ color: 'var(--text-primary)' }}>
                      {r.name}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <input
                      type="checkbox"
                      checked={r.enabled}
                      onChange={() => onToggleRule(r.id)}
                      className="accent-indigo-500 cursor-pointer"
                    />
                    {r.isCustom && (
                      <button
                        type="button"
                        onClick={() => setPendingDeleteRule(r)}
                        className="p-1 cursor-pointer"
                        style={{ color: 'var(--neon-expense)' }}
                        title="删除规则"
                      >
                        <Trash2 size={13} />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* 5. 预算与防重复记账 */}
      <div className="neon-card overflow-hidden">
        {renderSectionHeader(
          'budget',
          <Wallet size={17} />,
          '预算与防重复记账',
          `月预算 ${settings.currencySymbol}${settings.monthlyBudget} · 日预算 ${settings.currencySymbol}${settings.dailyBudget}`
        )}
        {openSections.budget && (
          <div className="motion-expand px-4 pb-4 pt-3 space-y-3" style={{ borderTop: '1px solid var(--border-subtle)' }}>
            <div className="grid grid-cols-2 gap-3">
              <label className="space-y-1">
                <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  每月预算 ({settings.currencySymbol})
                </span>
                <input
                  type="number"
                  value={settings.monthlyBudget}
                  onChange={(e) =>
                    onUpdateSettings({ monthlyBudget: Math.max(0, Number(e.target.value) || 0) })
                  }
                  className="w-full px-3 py-2 rounded-xl text-xs tabular-nums outline-none"
                  style={{
                    background: 'var(--bg-input)',
                    color: 'var(--text-primary)',
                    border: '1px solid var(--border-subtle)',
                  }}
                />
              </label>
              <label className="space-y-1">
                <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  每天预算 ({settings.currencySymbol})
                </span>
                <input
                  type="number"
                  value={settings.dailyBudget}
                  onChange={(e) =>
                    onUpdateSettings({ dailyBudget: Math.max(0, Number(e.target.value) || 0) })
                  }
                  className="w-full px-3 py-2 rounded-xl text-xs tabular-nums outline-none"
                  style={{
                    background: 'var(--bg-input)',
                    color: 'var(--text-primary)',
                    border: '1px solid var(--border-subtle)',
                  }}
                />
              </label>
            </div>

            <label className="flex items-center justify-between gap-2 text-xs pt-1">
              <span style={{ color: 'var(--text-secondary)' }}>防重复记账（多少秒内相同金额合并成 1 笔）</span>
              <input
                type="number"
                min={10}
                max={600}
                value={settings.dedupWindowSeconds}
                onChange={(e) =>
                  onUpdateSettings({ dedupWindowSeconds: Math.max(10, Number(e.target.value) || 60) })
                }
                className="w-20 px-2.5 py-1.5 rounded-xl text-xs text-right tabular-nums outline-none shrink-0"
                style={{
                  background: 'var(--bg-input)',
                  color: 'var(--neon-primary)',
                  border: '1px solid var(--border-subtle)',
                }}
              />
            </label>
          </div>
        )}
      </div>

      {/* 6. 导入账单与本地备份 */}
      <div className="neon-card overflow-hidden">
        {renderSectionHeader(
          'data',
          <FolderArchive size={17} />,
          '账单导入与本地备份',
          '导入微信/支付宝账单 · 导出或恢复备份'
        )}
        {openSections.data && (
          <div className="motion-expand px-4 pb-4 pt-3 space-y-3" style={{ borderTop: '1px solid var(--border-subtle)' }}>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => csvInputRef.current?.click()}
                className="py-2.5 px-3 rounded-xl text-xs font-medium flex items-center justify-center gap-1.5 cursor-pointer"
                style={{
                  background: 'var(--bg-input)',
                  color: 'var(--text-primary)',
                  border: '1px solid var(--border-subtle)',
                }}
              >
                <FileUp size={14} style={{ color: 'var(--neon-primary)' }} />
                导入微信/支付宝账单
              </button>

              <button
                type="button"
                onClick={onExportBackup}
                className="py-2.5 px-3 rounded-xl text-xs font-medium flex items-center justify-center gap-1.5 cursor-pointer"
                style={{
                  background: 'var(--bg-input)',
                  color: 'var(--text-primary)',
                  border: '1px solid var(--border-subtle)',
                }}
              >
                <Download size={14} style={{ color: 'var(--neon-income)' }} />
                保存本地备份
              </button>

              <button
                type="button"
                onClick={() => backupInputRef.current?.click()}
                className="py-2.5 px-3 rounded-xl text-xs font-medium flex items-center justify-center gap-1.5 cursor-pointer"
                style={{
                  background: 'var(--bg-input)',
                  color: 'var(--text-primary)',
                  border: '1px solid var(--border-subtle)',
                }}
              >
                <Upload size={14} style={{ color: 'var(--neon-secondary)' }} />
                从备份恢复
              </button>

              <button
                type="button"
                onClick={onLoadDemoData}
                className="py-2.5 px-3 rounded-xl text-xs font-medium flex items-center justify-center gap-1.5 cursor-pointer"
                style={{
                  background: 'var(--bg-input)',
                  color: 'var(--text-secondary)',
                  border: '1px solid var(--border-subtle)',
                }}
              >
                <Sparkles size={14} />
                填几笔体验账单
              </button>
            </div>

            {/* 苹果手机快捷指令 */}
            <div
              className="p-3 rounded-2xl space-y-2"
              style={{ background: 'var(--bg-input)', border: '1px solid var(--border-subtle)' }}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
                  <Smartphone size={14} style={{ color: 'var(--neon-primary)' }} />
                  苹果手机快捷指令记账
                </div>
                <button
                  type="button"
                  onClick={handleCopyIosScheme}
                  className="px-2 py-1 rounded-lg text-[10px] font-semibold flex items-center gap-1 cursor-pointer shrink-0 whitespace-nowrap"
                  style={{
                    background: 'var(--bg-elevated)',
                    color: 'var(--neon-primary)',
                    border: '1px solid var(--border-subtle)',
                  }}
                >
                  <Copy size={11} />
                  复制
                </button>
              </div>
              <div
                className="p-2 rounded-lg text-[10px] font-mono break-all"
                style={{ background: 'var(--bg-elevated)', color: 'var(--neon-primary)' }}
              >
                neonledger://add?amount=28.5&type=expense&merchant=星巴克&account=微信支付
              </div>
            </div>

            <button
              type="button"
              onClick={() => setConfirmClearTxModal(true)}
              className="w-full py-2.5 rounded-xl text-xs font-semibold cursor-pointer transition-colors"
              style={{
                background: 'color-mix(in srgb, var(--neon-expense) 12%, transparent)',
                color: 'var(--neon-expense)',
                border: '1px solid color-mix(in srgb, var(--neon-expense) 38%, transparent)',
              }}
            >
              清空当前账本全部流水（保留日记和萌宠）
            </button>

            <input
              ref={csvInputRef}
              type="file"
              accept=".csv,text/csv"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) onImportCsvFile(f);
                e.target.value = '';
              }}
            />
            <input
              ref={backupInputRef}
              type="file"
              accept=".json,application/json"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) onImportBackup(f);
                e.target.value = '';
              }}
            />
          </div>
        )}
      </div>

      {/* 7. 版本更新、联系作者与新手引导（可折叠收起！） */}
      <div className="neon-card overflow-hidden">
        {renderSectionHeader(
          'about',
          <img
            src="./icon-512.png"
            alt="时光记本"
            className="w-7 h-7 rounded-lg object-cover"
          />,
          `关于时光记本 · v${APP_VERSION}`,
          '检查更新 · 联系作者 · 新手指南'
        )}
        {openSections.about && (
          <div className="motion-expand px-4 pb-4 pt-3 space-y-2.5" style={{ borderTop: '1px solid var(--border-subtle)' }}>
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                当前版本 <strong style={{ color: 'var(--text-primary)' }}>v{APP_VERSION}</strong>
              </div>
              <button
                type="button"
                disabled={checkingUpdate}
                onClick={handleCheckUpdate}
                className="px-3 py-1.5 rounded-xl text-[11px] font-bold flex items-center gap-1 cursor-pointer shrink-0 active:scale-95 transition-transform disabled:opacity-60"
                style={{
                  background: 'var(--neon-primary)',
                  color: 'var(--on-neon-primary)',
                }}
              >
                {checkingUpdate ? (
                  <Loader2 size={12} className="animate-spin" />
                ) : (
                  <RefreshCw size={12} />
                )}
                <span>{checkingUpdate ? '检测中' : '检查更新'}</span>
              </button>
            </div>

            {updateCheckResult.status !== 'idle' && (
              <div
                className="motion-expand px-3 py-2 rounded-xl flex items-center justify-between gap-2 text-[11px]"
                style={{
                  background:
                    updateCheckResult.status === 'available'
                      ? 'color-mix(in srgb, var(--neon-income) 12%, var(--bg-input))'
                      : 'var(--bg-input)',
                  border: `1px solid ${
                    updateCheckResult.status === 'available'
                      ? 'var(--neon-income)'
                      : 'var(--border-subtle)'
                  }`,
                }}
              >
                <span
                  className="min-w-0 leading-snug"
                  style={{
                    color:
                      updateCheckResult.status === 'available'
                        ? 'var(--neon-income)'
                        : 'var(--text-secondary)',
                  }}
                >
                  {updateCheckResult.summary}
                </span>
                {updateCheckResult.status === 'available' && updateCheckResult.releaseUrl && (
                  <a
                    href={updateCheckResult.releaseUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="px-2 py-1 rounded-lg text-[10px] font-semibold inline-flex items-center gap-0.5 shrink-0 whitespace-nowrap"
                    style={{
                      background: 'var(--bg-card-solid)',
                      color: 'var(--neon-primary)',
                      border: '1px solid var(--border-subtle)',
                    }}
                  >
                    <span>去下载</span>
                    <ExternalLink size={10} />
                  </a>
                )}
              </div>
            )}

            <div
              className="px-3 py-2.5 rounded-2xl flex items-center justify-between gap-2"
              style={{ background: 'var(--bg-input)' }}
            >
              <div className="flex items-center gap-2 min-w-0">
                <Mail size={15} className="shrink-0" style={{ color: 'var(--neon-primary)' }} />
                <div className="min-w-0">
                  <div className="text-[11px] font-bold" style={{ color: 'var(--text-primary)' }}>
                    联系作者
                  </div>
                  <div className="text-[10.5px] font-mono truncate" style={{ color: 'var(--text-secondary)' }}>
                    {AUTHOR_FEEDBACK_EMAIL}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={handleCopyAuthorEmail}
                className="px-2.5 py-1.5 rounded-xl text-[10.5px] font-bold inline-flex items-center gap-1 cursor-pointer shrink-0 whitespace-nowrap active:scale-95 transition-transform"
                style={{
                  background: 'var(--bg-card-solid)',
                  color: 'var(--neon-primary)',
                  border: '1px solid var(--border-strong)',
                }}
              >
                <Copy size={11} />
                <span>复制邮箱</span>
              </button>
            </div>

            {onOpenOnboarding && (
              <button
                type="button"
                onClick={onOpenOnboarding}
                className="w-full py-2 rounded-xl text-[11px] font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                style={{
                  background: 'var(--bg-input)',
                  color: 'var(--text-primary)',
                }}
              >
                <BookOpen size={12} />
                <span>打开新手功能指南</span>
              </button>
            )}
          </div>
        )}
      </div>

      {/* 3 秒冷静期防呆弹窗：清空当前账本全部流水 */}
      <SafeDeleteModal
        open={confirmClearTxModal}
        title="确定要清空当前账本全部流水吗？"
        targetSummary="当前账本的所有收支记录都会被清空"
        description="自定义分类、手绘日记和 3D 萌宠会保留。清空前建议先点「保存本地备份」。"
        confirmLabel="确认清空"
        onCancel={() => setConfirmClearTxModal(false)}
        onConfirm={() => {
          setConfirmClearTxModal(false);
          onClearAllTransactions();
        }}
      />

      {/* 3 秒冷静期防呆弹窗：删除自定义识别规则 */}
      <SafeDeleteModal
        open={Boolean(pendingDeleteRule)}
        title="确定要删除这条识别规则吗？"
        targetSummary={pendingDeleteRule ? `规则「${pendingDeleteRule.name}」` : undefined}
        description="删掉后这种短信就不会再按它自动识别了。"
        onCancel={() => setPendingDeleteRule(null)}
        onConfirm={() => {
          if (pendingDeleteRule) {
            onDeleteRule(pendingDeleteRule.id);
            onNotify(`已删除规则「${pendingDeleteRule.name}」`);
          }
          setPendingDeleteRule(null);
        }}
      />
    </div>
  );
};
