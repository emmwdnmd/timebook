import React, { memo, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  BatteryCharging,
  BellRing,
  BookOpen,
  Bot,
  Camera,
  Check,
  CheckCircle2,
  CheckSquare,
  ChevronDown,
  ChevronRight,
  Copy,
  Cpu,
  Download,
  Edit3,
  Eye,
  EyeOff,
  FileUp,
  Fingerprint,
  FolderArchive,
  Gift,
  Globe,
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
  RotateCcw,
  ShieldCheck,
  Sliders,
  Smartphone,
  Sparkles,
  Tablet,
  Trash2,
  Upload,
  Wallet,
} from 'lucide-react';
import {
  Account,
  AiConfig,
  AiProviderId,
  AppLanguage,
  AppSettings,
  Category,
  CurrencyCode,
  CustomThemePreset,
  MerchantMapping,
  NativePermissionStatus,
  ParseRule,
  ThemeId,
} from '../types/ledger';
import { THEME_PRESETS } from '../themes/presets';
import { getLanguageMeta, LANGUAGE_OPTIONS, useI18n } from '../i18n';
import {
  formatRateNumber,
  getCurrencyMeta,
  getExchangeRate,
} from '../services/currencyEngine';
import { PrivacyVaultConfig } from '../services/privacyVault';
import { DailyBackupSummary } from '../services/dailyBackupService';
import { UserProfileCard } from './UserProfileCard';
import { parseRawEventOffline } from '../services/parserEngine';
import {
  AI_PROVIDER_PRESETS,
  isZhipuApiKey,
  sanitizeApiKey,
  testAiConnection,
  ZHIPU_BASE_URL,
} from '../services/aiService';
import { SafeDeleteModal } from './SafeDeleteModal';
import { CurrencyPickerModal, FxLiveStatus } from './CurrencyPickerModal';
import { AppUpdateModal } from './AppUpdateModal';
import {
  checkLatestUpdate,
  CURRENT_APP_VERSION,
  UpdateCheckResult,
} from '../services/updateService';
import {
  CustomThemeEditorModal,
  CustomThemeLibraryModal,
  getDecorLabel,
} from './CustomThemeModals';
import {
  authenticateWithBiometric,
  CaptureDiagnosticsInfo,
  checkBiometricSupport,
  getCaptureDiagnosticsNative,
  openAppDetailsSettings,
  openNotificationSettings,
  openOverlaySettings,
  requestIgnoreBatteryOptimizations,
  requestMediaImagesPermission,
  requestSmsPermission,
  scanLatestScreenshotNow,
} from '../services/nativeBridge';

export type SettingsSectionKey =
  | 'language'
  | 'theme'
  | 'ai'
  | 'auto'
  | 'rules'
  | 'budget'
  | 'data'
  | 'about';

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
  hasDemoBackup?: boolean;
  demoBackupSummary?: string;
  onRestoreDemoBackup?: () => void;
  onClearAllTransactions: (alsoClearDailyBackup?: boolean) => void;
  dailyBackupSummary?: DailyBackupSummary | null;
  onRunDailyBackupNow?: () => void;
  onExportDailyBackup?: () => void;
  onRestoreDailyBackup?: () => void;
  onClearDailyBackup?: () => void;
  onOpenOnboarding?: () => void;
  privacyVault?: PrivacyVaultConfig;
  onOpenPrivacyModal?: () => void;
  onLockAndSwitchAccount?: () => void;
  onOpenExportModal?: () => void;
  txCount?: number;
  diaryCount?: number;
  petDays?: number;
  onUpdateUserProfile?: (patch: {
    userNickname: string;
    userAvatar: string;
    userBio: string;
  }) => void;
  fxLiveStatus?: FxLiveStatus;
  onNotify: (msg: string) => void;
}

const QUICK_AMOUNT_WORDS = ['消费', '付款', '扣款', '充值', '支出', '收款', '入账', '到账', '工资', '退款'];

function escapeRegexLiteral(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

const APP_VERSION = CURRENT_APP_VERSION;
const AUTHOR_FEEDBACK_EMAIL = '2019657820@qq.com';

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
  language: false,
  theme: false,
  ai: false,
  auto: false,
  rules: false,
  budget: false,
  data: false,
  about: false,
};

const SettingsViewImpl: React.FC<SettingsViewProps> = ({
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
  hasDemoBackup = false,
  demoBackupSummary,
  onRestoreDemoBackup,
  onClearAllTransactions,
  dailyBackupSummary = null,
  onRunDailyBackupNow,
  onExportDailyBackup,
  onRestoreDailyBackup,
  onClearDailyBackup,
  onOpenOnboarding,
  privacyVault,
  onOpenPrivacyModal,
  onLockAndSwitchAccount,
  onOpenExportModal,
  txCount = 0,
  diaryCount = 0,
  petDays = 1,
  onUpdateUserProfile,
  fxLiveStatus = 'live',
  onNotify,
}) => {
  const { t, lang } = useI18n();
  const activeLangMeta = getLanguageMeta(settings.language || lang);
  const [viewportWidth, setViewportWidth] = useState<number>(() =>
    typeof window !== 'undefined' ? window.innerWidth : 390
  );

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onResize = () => setViewportWidth(window.innerWidth);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const deviceFormLabel =
    viewportWidth >= 1024
      ? `平板宽屏工作台 (${viewportWidth}px · 双栏自适应)`
      : viewportWidth >= 700
      ? `折叠屏 / 小平板宽幅模式 (${viewportWidth}px · 双栏自适应)`
      : viewportWidth <= 375
      ? `紧凑小屏手机模式 (${viewportWidth}px · 防拥挤排版)`
      : `标准手机单栏模式 (${viewportWidth}px)`;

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

  // 版本检查更新 + 3 秒防呆删除弹窗 + 自定义风格多选批量删除 + 主题货币弹窗状态
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [confirmClearTxModal, setConfirmClearTxModal] = useState(false);
  const [confirmRestoreDailyModal, setConfirmRestoreDailyModal] = useState(false);
  const [confirmClearDailyModal, setConfirmClearDailyModal] = useState(false);
  const [pendingDeleteRule, setPendingDeleteRule] = useState<ParseRule | null>(null);
  const [customEditorOpen, setCustomEditorOpen] = useState(false);
  const [editingCustomTheme, setEditingCustomTheme] = useState<CustomThemePreset | null>(null);
  const [customLibraryOpen, setCustomLibraryOpen] = useState(false);
  const [pendingDeleteCustomTheme, setPendingDeleteCustomTheme] = useState<CustomThemePreset | null>(null);
  const [themeBatchMode, setThemeBatchMode] = useState(false);
  const [selectedThemeIds, setSelectedThemeIds] = useState<string[]>([]);
  const [confirmBatchDeleteThemes, setConfirmBatchDeleteThemes] = useState(false);
  const [currencyPickerOpen, setCurrencyPickerOpen] = useState(false);
  const [updateModalOpen, setUpdateModalOpen] = useState(false);
  const [latestUpdateInfo, setLatestUpdateInfo] = useState<UpdateCheckResult | null>(null);
  const [updateCheckResult, setUpdateCheckResult] = useState<{
    status: 'idle' | 'latest' | 'available' | 'offline';
    latestTag?: string;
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
      setCustomEditorOpen(false);
      setCustomLibraryOpen(false);
      setPendingDeleteCustomTheme(null);
      setThemeBatchMode(false);
      setSelectedThemeIds([]);
      setConfirmBatchDeleteThemes(false);
      setCurrencyPickerOpen(false);
      setAiErrorMsg(null);
    }
  }, [isActive]);

  const toggleSection = (key: SettingsSectionKey) => {
    setOpenSections((prev) => ({
      ...EMPTY_SECTIONS,
      [key]: !prev[key],
    }));
  };

  const customThemes = settings.customThemes || [];
  const activeCustomTheme = settings.activeCustomThemeId
    ? customThemes.find((t) => t.id === settings.activeCustomThemeId) || null
    : null;
  // 设置页最多展示 3 个自定义预设（若当前激活的排在 3 个以外，优先置顶展示）
  const previewCustomThemes = (() => {
    if (customThemes.length <= 3) return customThemes;
    if (activeCustomTheme && !customThemes.slice(0, 3).some((t) => t.id === activeCustomTheme.id)) {
      return [activeCustomTheme, ...customThemes.filter((t) => t.id !== activeCustomTheme.id).slice(0, 2)];
    }
    return customThemes.slice(0, 3);
  })();

  const activeTheme =
    THEME_PRESETS.find((t) => t.id === settings.themeId) || THEME_PRESETS[0];
  const currentThemeSummary = activeCustomTheme
    ? `当前：${activeCustomTheme.name}（自定义 · ${getDecorLabel(activeCustomTheme.decorStyle)}）`
    : `当前：${activeTheme.name} · ${activeTheme.decorTag}`;

  const handleSaveCustomTheme = (preset: CustomThemePreset, applyNow: boolean) => {
    const exists = customThemes.some((t) => t.id === preset.id);
    const nextList = exists
      ? customThemes.map((t) => (t.id === preset.id ? preset : t))
      : [preset, ...customThemes];
    onUpdateSettings({
      customThemes: nextList,
      ...(applyNow ? { activeCustomThemeId: preset.id } : {}),
    });
    setCustomEditorOpen(false);
    setEditingCustomTheme(null);
    onNotify(exists ? `已更新自定义风格「${preset.name}」` : `已保存并启用「${preset.name}」`);
  };

  const handleDeleteCustomTheme = (presetId: string) => {
    const target = customThemes.find((t) => t.id === presetId);
    const nextList = customThemes.filter((t) => t.id !== presetId);
    onUpdateSettings({
      customThemes: nextList,
      ...(settings.activeCustomThemeId === presetId ? { activeCustomThemeId: null } : {}),
    });
    if (target) onNotify(`已删除自定义风格「${target.name}」`);
  };

  const handleDeleteManyCustomThemes = (presetIds: string[]) => {
    if (presetIds.length === 0) return;
    const idSet = new Set(presetIds);
    const removedCount = customThemes.filter((t) => idSet.has(t.id)).length;
    if (removedCount === 0) return;
    const nextList = customThemes.filter((t) => !idSet.has(t.id));
    const activeWasDeleted =
      Boolean(settings.activeCustomThemeId) && idSet.has(settings.activeCustomThemeId!);
    onUpdateSettings({
      customThemes: nextList,
      ...(activeWasDeleted ? { activeCustomThemeId: null } : {}),
    });
    setThemeBatchMode(false);
    setSelectedThemeIds([]);
    onNotify(`已批量删除 ${removedCount} 个自定义风格`);
  };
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

  // === 中国大陆多源高速检查更新 + 应用内直下并安装 ===
  const handleCheckUpdate = async () => {
    if (checkingUpdate) return;
    setCheckingUpdate(true);
    try {
      const res = await checkLatestUpdate(APP_VERSION);
      if (res.status === 'available') {
        setLatestUpdateInfo(res);
        setUpdateCheckResult({
          status: 'available',
          latestTag: `v${res.latestVersion}`,
          summary: `发现新版 v${res.latestVersion}（支持软件内高速下载并安装）`,
        });
        setUpdateModalOpen(true);
        onNotify(`发现新版本 v${res.latestVersion}`);
      } else if (res.status === 'latest') {
        setLatestUpdateInfo(res);
        setUpdateCheckResult({
          status: 'latest',
          latestTag: `v${res.latestVersion}`,
          summary: `当前 v${APP_VERSION} 已经是最新版啦${res.checkedVia ? ` · ${res.checkedVia}` : ''}`,
        });
        onNotify(`当前 v${APP_VERSION} 已是最新版本`);
      } else {
        setUpdateCheckResult({
          status: 'offline',
          summary: res.errorMessage || '当前网络无法连接更新节点，请稍后再试',
        });
        onNotify(res.errorMessage || '当前无法连接更新节点，请稍后再试');
      }
    } catch {
      setUpdateCheckResult({
        status: 'offline',
        summary: '当前网络无法连接更新节点，请稍后再试',
      });
      onNotify('当前无法连接更新节点，请稍后再试');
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
    const bioLabel = permStatus.isNativeIOS ? '面容 ID / 触控 ID' : '指纹';
    try {
      const support = await checkBiometricSupport();
      setBioStatusText(support.statusText);

      if (settings.biometricLockEnabled) {
        if (support.available) {
          const auth = await authenticateWithBiometric(`关闭${bioLabel}锁`, `验一下${bioLabel}再关闭`);
          if (!auth.authenticated) {
            onNotify(auth.error || `${bioLabel}没通过，没关闭`);
            return;
          }
        }
        onUpdateSettings({ biometricLockEnabled: false });
        onNotify(`已关闭${bioLabel}锁`);
        return;
      }

      if (!support.available) {
        onNotify(support.statusText || `这部手机暂不支持${bioLabel}识别`);
        return;
      }

      const auth = await authenticateWithBiometric(`开启${bioLabel}锁`, `验完${bioLabel}后，以后打开软件需要验证进入`);
      if (auth.authenticated) {
        onUpdateSettings({ biometricLockEnabled: true });
        onNotify(`${bioLabel}锁已开启`);
      } else {
        onNotify(auth.error || `${bioLabel}没通过`);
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
      onNotify('已复制苹果快捷指令记账链接');
    } catch {
      onNotify('复制失败，请手动长按复制');
    }
  };

  const handleCopyIosScanScheme = async () => {
    const sample = 'neonledger://scan-latest';
    try {
      await navigator.clipboard.writeText(sample);
      onNotify('已复制「一键识最新截屏」快捷指令链接！配到敲击背面两下即可 1 秒记账');
    } catch {
      onNotify('复制失败，请手动复制：neonledger://scan-latest');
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
          {t('settings.title')}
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
            <span>{t('settings.guide')}</span>
          </button>
        )}
      </div>

      {/* 顶部双核心卡：平板/折叠屏宽幅自动左右并排，手机单栏垂直堆叠 */}
      <div className="tb-tablet-split">
        {/* 0. 我的个人名片与头像卡（随家庭多账号空间独立隔离，点击即可更换头像、改昵称、写签名或快速切换家人空间） */}
        <UserProfileCard
          nickname={settings.userNickname}
          avatar={settings.userAvatar}
          bio={settings.userBio}
          txCount={txCount}
          diaryCount={diaryCount}
          petDays={petDays}
          privacyVault={privacyVault}
          onUpdateProfile={(patch) => {
            if (onUpdateUserProfile) {
              onUpdateUserProfile(patch);
            } else {
              onUpdateSettings(patch);
              onNotify('个人资料已保存');
            }
          }}
          onOpenPrivacyModal={onOpenPrivacyModal}
          onLockAndSwitchAccount={onLockAndSwitchAccount}
          onNotify={onNotify}
        />

        {/* 1. 指纹与密码安全锁 */}
        <div className="neon-card p-3.5 space-y-2.5">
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
                    {permStatus.isNativeIOS ? '面容 ID / 触控 ID 解锁' : t('settings.fingerprint')}
                  </span>
                  {settings.biometricLockEnabled && (
                    <span
                      className="px-2 py-0.5 rounded-full text-[10px] font-semibold whitespace-nowrap shrink-0"
                      style={{
                        background: 'color-mix(in srgb, var(--neon-income) 16%, transparent)',
                        color: 'var(--neon-income)',
                      }}
                    >
                      {permStatus.isNativeIOS ? '已开启' : t('settings.fpBadge')}
                    </span>
                  )}
                </div>
                <div className="text-[11px] truncate mt-0.5" style={{ color: 'var(--text-muted)' }}>
                  {permStatus.isNativeIOS
                    ? '进入应用验证面容 ID / 触控 ID，守护隐私账本与手绘日记'
                    : t('settings.fingerprintDesc')}
                </div>
              </div>
            </div>

            <button
              type="button"
              disabled={bioChecking}
              onClick={handleToggleBiometricLock}
              className="px-3 py-1.5 rounded-xl text-xs font-bold shrink-0 whitespace-nowrap cursor-pointer disabled:opacity-60"
              style={{
                background: settings.biometricLockEnabled
                  ? 'color-mix(in srgb, var(--neon-expense) 14%, transparent)'
                  : 'var(--neon-primary)',
                color: settings.biometricLockEnabled
                  ? 'var(--neon-expense)'
                  : 'var(--on-neon-primary)',
              }}
            >
              {bioChecking ? '...' : settings.biometricLockEnabled ? t('settings.fpOn') : t('settings.fpOff')}
            </button>
          </div>

          {settings.biometricLockEnabled && (
            <label
              className="flex items-center justify-between gap-2 text-xs pt-2 cursor-pointer"
              style={{ borderTop: '1px solid var(--border-subtle)' }}
            >
              <span className="flex items-center gap-1.5 min-w-0" style={{ color: 'var(--text-secondary)' }}>
                <Lock size={13} className="shrink-0" style={{ color: 'var(--neon-primary)' }} />
                <span className="truncate">
                  {permStatus.isNativeIOS
                    ? '切去别的软件再回来时重新验证面容 ID'
                    : '切去别的软件再回来时重新验指纹'}
                </span>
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

          {/* 零串账安全状态条（直观看见多账户 × 局域网 × 账本物理隔离状态） */}
          <div
            className="pt-2 flex items-center gap-1.5 text-[10.5px]"
            style={{ borderTop: '1px solid var(--border-subtle)', color: 'var(--neon-income)' }}
          >
            <ShieldCheck size={13} className="shrink-0" />
            <span className="truncate">
              5 重零串账防线已启用：空间分库 + 局域网双密钥校验 + 跨账本 ID 隔离
            </span>
          </div>
        </div>
      </div>

      {/* 1.5 语言与多设备显示适配（5 种主流语言纯离线即时切换 + 平板/折叠屏大屏状态） */}
      <div className="neon-card overflow-hidden">
        {renderSectionHeader(
          'language',
          <Globe size={17} />,
          t('settings.languageTitle'),
          `${activeLangMeta.nativeLabel} · ${viewportWidth >= 700 ? '宽屏双栏已启用' : '多机型自适应'}`
        )}
        {openSections.language && (
          <div
            className="motion-expand px-4 pb-4 pt-3 space-y-3"
            style={{ borderTop: '1px solid var(--border-subtle)' }}
          >
            <div className="text-[11px] leading-relaxed" style={{ color: 'var(--text-muted)' }}>
              {t('settings.languageDesc')}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {LANGUAGE_OPTIONS.map((opt) => {
                const selected = (settings.language || 'zh-CN') === opt.code;
                return (
                  <button
                    key={opt.code}
                    type="button"
                    onClick={() => {
                      onUpdateSettings({ language: opt.code as AppLanguage });
                      onNotify(`已切换显示语言：${opt.nativeLabel}`);
                    }}
                    className="p-2.5 rounded-xl flex items-center gap-2 text-left cursor-pointer transition-all active:scale-95"
                    style={{
                      background: selected
                        ? 'color-mix(in srgb, var(--neon-primary) 14%, var(--bg-card-solid))'
                        : 'var(--bg-input)',
                      border: selected
                        ? '1.5px solid var(--neon-primary)'
                        : '1px solid var(--border-subtle)',
                    }}
                  >
                    <span
                      className="w-7 h-7 rounded-lg flex items-center justify-center text-xs font-extrabold shrink-0"
                      style={{
                        background: selected ? 'var(--neon-primary)' : 'var(--bg-card-solid)',
                        color: selected ? 'var(--on-neon-primary)' : 'var(--neon-primary)',
                      }}
                    >
                      {opt.badge}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div
                        className="text-xs font-bold truncate"
                        style={{ color: 'var(--text-primary)' }}
                      >
                        {opt.nativeLabel}
                      </div>
                      <div className="text-[9.5px] truncate" style={{ color: 'var(--text-muted)' }}>
                        {opt.englishLabel}
                      </div>
                    </div>
                    {selected && <Check size={14} style={{ color: 'var(--neon-primary)' }} className="shrink-0" />}
                  </button>
                );
              })}
            </div>

            <div
              className="p-2.5 rounded-xl flex items-center gap-2 text-[11px]"
              style={{
                background: 'var(--bg-input)',
                border: '1px solid var(--border-subtle)',
                color: 'var(--text-secondary)',
              }}
            >
              <Tablet size={15} className="shrink-0" style={{ color: 'var(--neon-primary)' }} />
              <div className="min-w-0">
                <div className="font-semibold truncate" style={{ color: 'var(--text-primary)' }}>
                  当前屏幕适配：{deviceFormLabel}
                </div>
                <div className="text-[10px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
                  已全面兼容小屏手机、全面屏挖孔、折叠屏展开与横竖屏平板，每个隐私账号语言独立保存。
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* 2. 主题皮肤（暖杏纸白默认 + 柔雾暗光系 + 自定义 5 色预设） */}
      <div className="neon-card overflow-hidden">
        {renderSectionHeader(
          'theme',
          <Palette size={17} />,
          t('settings.themeTitle'),
          currentThemeSummary
        )}
        {openSections.theme && (
          <div className="motion-expand px-4 pb-4 space-y-3.5" style={{ borderTop: '1px solid var(--border-subtle)' }}>
            <div className="flex items-center justify-between pt-3 text-xs">
              <span style={{ color: 'var(--text-secondary)' }}>卡片柔光效果</span>
              <input
                type="checkbox"
                checked={settings.showNeonGlow}
                onChange={(e) => onUpdateSettings({ showNeonGlow: e.target.checked })}
                className="accent-indigo-500 cursor-pointer"
              />
            </div>

            {/* 自定义 5 色风格预设区（最多展示 3 个，支持多选批量删除，超出点「详细」带搜索全量管理） */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="text-[11px] font-bold flex items-center gap-1" style={{ color: 'var(--neon-primary)' }}>
                  <Sparkles size={12} />
                  <span>我的自定义风格{customThemes.length > 0 ? ` (${customThemes.length})` : ''}</span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {customThemes.length >= 2 && (
                    <button
                      type="button"
                      onClick={() => {
                        setThemeBatchMode((v) => !v);
                        setSelectedThemeIds([]);
                      }}
                      className="px-2 py-1 rounded-full text-[10.5px] font-bold inline-flex items-center gap-0.5 cursor-pointer"
                      style={{
                        background: themeBatchMode
                          ? 'color-mix(in srgb, var(--neon-expense) 14%, var(--bg-input))'
                          : 'var(--bg-input)',
                        color: themeBatchMode ? 'var(--neon-expense)' : 'var(--text-secondary)',
                        border: `1px solid ${themeBatchMode ? 'var(--neon-expense)' : 'var(--border-subtle)'}`,
                      }}
                    >
                      <CheckSquare size={10} />
                      <span>{themeBatchMode ? '退出' : '多选'}</span>
                    </button>
                  )}
                  {customThemes.length > 3 && !themeBatchMode && (
                    <button
                      type="button"
                      onClick={() => setCustomLibraryOpen(true)}
                      className="px-2 py-1 rounded-full text-[10.5px] font-bold inline-flex items-center gap-0.5 cursor-pointer"
                      style={{
                        background: 'color-mix(in srgb, var(--neon-primary) 12%, var(--bg-input))',
                        color: 'var(--neon-primary)',
                        border: '1px solid var(--border-strong)',
                      }}
                    >
                      <span>详细</span>
                      <ChevronRight size={11} />
                    </button>
                  )}
                  {!themeBatchMode && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingCustomTheme(null);
                        setCustomEditorOpen(true);
                      }}
                      className="px-2.5 py-1 rounded-full text-[10.5px] font-bold inline-flex items-center gap-0.5 cursor-pointer"
                      style={{
                        background: 'var(--neon-primary)',
                        color: 'var(--on-neon-primary)',
                      }}
                    >
                      <Plus size={11} />
                      <span>调一个新风格</span>
                    </button>
                  )}
                </div>
              </div>

              {themeBatchMode && customThemes.length > 0 && (
                <div
                  className="motion-expand px-3 py-2 rounded-2xl flex items-center justify-between gap-2"
                  style={{
                    background: 'color-mix(in srgb, var(--neon-expense) 10%, var(--bg-input))',
                    border: '1px solid color-mix(in srgb, var(--neon-expense) 38%, transparent)',
                  }}
                >
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        if (selectedThemeIds.length === previewCustomThemes.length) {
                          setSelectedThemeIds([]);
                        } else {
                          setSelectedThemeIds(previewCustomThemes.map((t) => t.id));
                        }
                      }}
                      className="px-2 py-0.5 rounded-lg text-[10.5px] font-bold cursor-pointer"
                      style={{
                        background: 'var(--bg-card-solid)',
                        color: 'var(--neon-primary)',
                        border: '1px solid var(--border-strong)',
                      }}
                    >
                      {selectedThemeIds.length === previewCustomThemes.length ? '取消全选' : '全选本页'}
                    </button>
                    <span className="text-[11px] font-semibold" style={{ color: 'var(--text-primary)' }}>
                      已选 {selectedThemeIds.length} 个
                    </span>
                  </div>
                  <button
                    type="button"
                    disabled={selectedThemeIds.length === 0}
                    onClick={() => setConfirmBatchDeleteThemes(true)}
                    className="px-2.5 py-1 rounded-xl text-[10.5px] font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-40"
                    style={{
                      background: 'var(--neon-expense)',
                      color: '#FFFFFF',
                    }}
                  >
                    <Trash2 size={11} />
                    <span>删除所选({selectedThemeIds.length})</span>
                  </button>
                </div>
              )}

              {previewCustomThemes.length === 0 ? (
                <button
                  type="button"
                  onClick={() => {
                    setEditingCustomTheme(null);
                    setCustomEditorOpen(true);
                  }}
                  className="w-full p-3 rounded-2xl text-left flex items-center justify-between gap-2 cursor-pointer"
                  style={{
                    background: 'var(--bg-input)',
                    border: '1px dashed var(--border-strong)',
                  }}
                >
                  <div className="min-w-0">
                    <div className="text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
                      自由搭配色彩 1 ~ 5，保存专属预设
                    </div>
                    <div className="text-[10.5px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
                      背景、卡片、按钮、点缀与文字分色定制，可起名如预设一、预设二
                    </div>
                  </div>
                  <ChevronRight size={15} className="shrink-0" style={{ color: 'var(--neon-primary)' }} />
                </button>
              ) : (
                <div className="grid grid-cols-1 gap-1.5">
                  {previewCustomThemes.map((preset) => {
                    const active = settings.activeCustomThemeId === preset.id;
                    const checked = themeBatchMode && selectedThemeIds.includes(preset.id);
                    const dots = [
                      preset.palette.bgBase,
                      preset.palette.bgCard,
                      preset.palette.primary,
                      preset.palette.secondary,
                      preset.palette.textColor,
                    ];
                    return (
                      <div
                        key={preset.id}
                        onClick={() => {
                          if (themeBatchMode) {
                            setSelectedThemeIds((prev) =>
                              prev.includes(preset.id)
                                ? prev.filter((id) => id !== preset.id)
                                : [...prev, preset.id]
                            );
                          } else {
                            onUpdateSettings({
                              activeCustomThemeId: preset.id,
                            });
                          }
                        }}
                        className="p-2.5 rounded-2xl flex items-center justify-between gap-2 text-left transition-all cursor-pointer"
                        style={{
                          background: checked
                            ? 'color-mix(in srgb, var(--neon-expense) 11%, var(--bg-input))'
                            : active
                            ? 'color-mix(in srgb, var(--neon-primary) 12%, var(--bg-input))'
                            : 'var(--bg-input)',
                          border: `1.5px solid ${
                            checked
                              ? 'var(--neon-expense)'
                              : active
                              ? 'var(--neon-primary)'
                              : 'var(--border-subtle)'
                          }`,
                        }}
                      >
                        {themeBatchMode && (
                          <div
                            className="w-5 h-5 rounded-full flex items-center justify-center shrink-0"
                            style={{
                              background: checked ? 'var(--neon-expense)' : 'var(--bg-card-solid)',
                              border: checked ? 'none' : '1.5px solid var(--border-strong)',
                              color: '#FFFFFF',
                            }}
                          >
                            {checked && <Check size={12} strokeWidth={3} />}
                          </div>
                        )}
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="text-xs font-bold flex items-center gap-1.5 flex-wrap" style={{ color: 'var(--text-primary)' }}>
                            <span className="truncate">{preset.name}</span>
                            <span
                              className="px-1.5 py-0.5 rounded-full text-[9.5px] font-medium"
                              style={{
                                background: 'var(--bg-card-solid)',
                                color: 'var(--text-secondary)',
                                border: '1px solid var(--border-subtle)',
                              }}
                            >
                              {getDecorLabel(preset.decorStyle)}
                            </span>
                            {active && <CheckCircle2 size={13} className="shrink-0" style={{ color: 'var(--neon-primary)' }} />}
                          </div>
                          <div className="flex items-center gap-1">
                            {dots.map((c, idx) => (
                              <span
                                key={idx}
                                className="w-3.5 h-3.5 rounded-full"
                                style={{
                                  backgroundColor: c,
                                  border: '1px solid rgba(128,128,128,0.32)',
                                }}
                              />
                            ))}
                          </div>
                        </div>

                        {!themeBatchMode && (
                          <div className="flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingCustomTheme(preset);
                                setCustomEditorOpen(true);
                              }}
                              className="p-1.5 rounded-xl cursor-pointer"
                              style={{
                                background: 'var(--bg-card-solid)',
                                color: 'var(--text-secondary)',
                                border: '1px solid var(--border-subtle)',
                              }}
                              title="修改名字或配色"
                            >
                              <Edit3 size={12} />
                            </button>
                            <button
                              type="button"
                              onClick={() => setPendingDeleteCustomTheme(preset)}
                              className="p-1.5 rounded-xl cursor-pointer"
                              style={{
                                background: 'color-mix(in srgb, var(--neon-expense) 11%, var(--bg-card-solid))',
                                color: 'var(--neon-expense)',
                              }}
                              title="删除预设"
                            >
                              <Trash2 size={12} />
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}

                  {customThemes.length > 3 && (
                    <button
                      type="button"
                      onClick={() => setCustomLibraryOpen(true)}
                      className="w-full py-2 rounded-xl text-[11px] font-bold flex items-center justify-center gap-1 cursor-pointer"
                      style={{
                        background: 'var(--bg-input)',
                        color: 'var(--neon-primary)',
                        border: '1px solid var(--border-subtle)',
                      }}
                    >
                      <span>查看全部 {customThemes.length} 个预设（搜索 / 批量删）</span>
                      <ChevronRight size={13} />
                    </button>
                  )}
                </div>
              )}
            </div>

            {([
              { label: '浅色手账系（白天护眼）', list: THEME_PRESETS.filter((t) => !t.isDark) },
              { label: '暗色柔光系（低饱和护眼不刺眼）', list: THEME_PRESETS.filter((t) => t.isDark) },
            ]).map((group) => (
              <div key={group.label} className="space-y-1.5">
                <div className="text-[11px] font-semibold" style={{ color: 'var(--text-muted)' }}>
                  {group.label}
                </div>
                <div className="grid grid-cols-1 gap-1.5">
                  {group.list.map((theme) => {
                    const active = !settings.activeCustomThemeId && settings.themeId === theme.id;
                    return (
                      <button
                        key={theme.id}
                        type="button"
                        onClick={() =>
                          onUpdateSettings({
                            themeId: theme.id as ThemeId,
                            activeCustomThemeId: null,
                          })
                        }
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
          t('settings.aiTitle'),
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

      {/* 3. 自动记账与截屏识图（自动区分 iOS 与 Android 原生能力） */}
      <div className="neon-card overflow-hidden">
        {renderSectionHeader(
          'auto',
          <Cpu size={17} />,
          permStatus.isNativeIOS ? 'iPhone 快捷识图与自动记账' : t('settings.autoTitle'),
          permStatus.isNativeAndroid
            ? `已开 ${activeAutoCount}/3 项 · 截屏 / 通知 / 短信`
            : permStatus.isNativeIOS
            ? `${permStatus.mediaImagesPermissionGranted ? '相册已开启' : '未开相册'} · Apple Vision 离线识屏 & 快捷指令`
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
                    相册权限选成了「仅部分照片」，新截屏读不到！点右侧去改成<strong>「完全访问 / 始终全部允许」</strong>。
                  </span>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    if (permStatus.isNativeAndroid || permStatus.isNativeIOS) {
                      await openAppDetailsSettings();
                    }
                  }}
                  className="px-2 py-1 rounded-lg text-[10px] font-bold shrink-0 whitespace-nowrap cursor-pointer"
                  style={{ background: 'var(--neon-warn)', color: '#FFFFFF' }}
                >
                  去修改
                </button>
              </div>
            )}

            {/* ===== iOS 专属：Apple Vision 离线截屏识账 + 敲击背面两下 3 步无感记账 ===== */}
            {permStatus.isNativeIOS ? (
              <>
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
                        Apple Vision 纯离线截屏识账
                      </div>
                      <div className="text-[10.5px] leading-relaxed mt-0.5" style={{ color: 'var(--text-muted)' }}>
                        直接调用 iPhone 原生 Vision 引擎在本地识别刚截的微信/支付宝/银行账单图（0 上传云端、0 第三方流量）
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={async () => {
                        const ok = await requestMediaImagesPermission();
                        onRefreshPermissions();
                        onNotify(ok ? '相册权限已开好，点旁边即可测试离线识账！' : '还没开启相册权限');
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

                    {(permStatus.mediaImagesPermissionGranted || permStatus.mediaImagesPartialOnly) && (
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await scanLatestScreenshotNow();
                            onNotify('正在离线识别最新截屏，识别成功后将自动入账');
                          } catch (err) {
                            onNotify(err instanceof Error ? err.message : '未识别到账单截屏');
                          }
                        }}
                        className="px-2.5 py-1.5 rounded-xl text-[11px] font-semibold whitespace-nowrap cursor-pointer"
                        style={{
                          background: 'var(--bg-card-solid)',
                          color: 'var(--neon-primary)',
                          border: '1px solid var(--border-strong)',
                        }}
                      >
                        2. 测一下刚截的图
                      </button>
                    )}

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
                      {diagOpen ? '收起日志' : '识别日志'}
                    </button>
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
                          Vision 离线引擎状态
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
                            <span>引擎就绪：{diagInfo.serviceRunning ? '正常 ✓' : '未就绪 ✗'}</span>
                            <span>相册权限：{diagInfo.hasMediaPermission ? '已授 ✓' : '未授 ✗'}</span>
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
                            <div style={{ color: 'var(--text-muted)' }}>暂无识别记录</div>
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
                      识别入账后顺手删掉这张截屏（系统会弹窗确认）
                    </span>
                    <input
                      type="checkbox"
                      checked={settings.deleteScreenshotDefault}
                      onChange={(e) => onUpdateSettings({ deleteScreenshotDefault: e.target.checked })}
                      className="accent-indigo-500 cursor-pointer shrink-0"
                    />
                  </label>
                </div>

                {/* 敲击背面两下 / 操作按钮 1 秒快捷指令教程 */}
                <div
                  className="p-3 rounded-2xl space-y-2"
                  style={{ background: 'var(--bg-input)', border: '1px solid var(--border-subtle)' }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
                      <Smartphone size={14} style={{ color: 'var(--neon-primary)' }} />
                      敲击背面两下 · 1 秒无感截屏记账
                    </div>
                    <button
                      type="button"
                      onClick={handleCopyIosScanScheme}
                      className="px-2.5 py-1 rounded-lg text-[10.5px] font-bold flex items-center gap-1 cursor-pointer shrink-0 whitespace-nowrap"
                      style={{
                        background: 'var(--neon-primary)',
                        color: 'var(--on-neon-primary)',
                      }}
                    >
                      <Copy size={11} />
                      复制指令链接
                    </button>
                  </div>
                  <ol className="text-[10.5px] leading-relaxed space-y-1 pl-4 list-decimal" style={{ color: 'var(--text-secondary)' }}>
                    <li>打开系统「快捷指令」App → 点右上角 + 新建指令</li>
                    <li>依次添加「截屏」→「存储到相簿」→「打开 URL」，粘贴 <code className="font-mono font-semibold" style={{ color: 'var(--neon-primary)' }}>neonledger://scan-latest</code></li>
                    <li>在 iPhone「设置 → 辅助功能 → 触控 → 轻点背面 → 轻点两下」（或操作按钮）选中刚建的指令即可！</li>
                  </ol>
                </div>
              </>
            ) : (
              <>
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
              </>
            )}
          </div>
        )}
      </div>

      {/* 4. 教它认识新短信 / 新通知 */}
      <div className="neon-card overflow-hidden">
        {renderSectionHeader(
          'rules',
          <Sparkles size={17} />,
          t('settings.rulesTitle'),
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
          t('settings.budgetTitle'),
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

            {/* 本国主货币与实时国际汇率（主题弹窗切换 + 实时牌价速览，无需手动刷新！） */}
            <div
              className="p-3 rounded-2xl space-y-2.5"
              style={{ background: 'var(--bg-input)', border: '1px solid var(--border-subtle)' }}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold flex items-center gap-1.5" style={{ color: 'var(--text-primary)' }}>
                  <Globe size={14} style={{ color: 'var(--neon-primary)' }} />
                  本国主货币（与外币分开核算）
                </span>
                <span
                  className="px-2 py-0.5 rounded-full text-[9.5px] font-bold inline-flex items-center gap-1 whitespace-nowrap"
                  style={{
                    background:
                      fxLiveStatus === 'live'
                        ? 'color-mix(in srgb, var(--neon-income) 15%, transparent)'
                        : 'var(--bg-card-solid)',
                    color:
                      fxLiveStatus === 'live'
                        ? 'var(--neon-income)'
                        : fxLiveStatus === 'syncing'
                        ? 'var(--neon-primary)'
                        : 'var(--text-muted)',
                  }}
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${fxLiveStatus !== 'offline' ? 'animate-pulse' : ''}`}
                    style={{
                      backgroundColor:
                        fxLiveStatus === 'live'
                          ? 'var(--neon-income)'
                          : fxLiveStatus === 'syncing'
                          ? 'var(--neon-primary)'
                          : 'var(--text-muted)',
                    }}
                  />
                  {fxLiveStatus === 'syncing'
                    ? '实时同步中'
                    : fxLiveStatus === 'live'
                    ? '实时汇率'
                    : '离线参考'}
                </span>
              </div>

              {(() => {
                const curPrimaryCode: CurrencyCode = settings.primaryCurrency || 'CNY';
                const pMeta = getCurrencyMeta(curPrimaryCode);
                const sampleCodes: CurrencyCode[] = (['USD', 'HKD', 'JPY', 'EUR'] as CurrencyCode[])
                  .filter((c) => c !== curPrimaryCode)
                  .slice(0, 3);
                return (
                  <>
                    <button
                      type="button"
                      onClick={() => setCurrencyPickerOpen(true)}
                      className="w-full px-3 py-2.5 rounded-xl flex items-center justify-between gap-2 cursor-pointer text-left active:scale-[0.99]"
                      style={{
                        background: 'var(--bg-card-solid)',
                        border: '1px solid var(--border-strong)',
                      }}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="text-lg leading-none">{pMeta.flag}</span>
                        <div className="min-w-0">
                          <div className="text-xs font-bold truncate" style={{ color: 'var(--text-primary)' }}>
                            {pMeta.name} · {pMeta.region}
                          </div>
                          <div className="text-[10px] font-mono" style={{ color: 'var(--text-muted)' }}>
                            {pMeta.code} · {pMeta.symbol}
                          </div>
                        </div>
                      </div>
                      <span
                        className="px-2 py-1 rounded-lg text-[10.5px] font-bold inline-flex items-center gap-0.5 shrink-0"
                        style={{
                          background: 'color-mix(in srgb, var(--neon-primary) 12%, transparent)',
                          color: 'var(--neon-primary)',
                        }}
                      >
                        <span>切换</span>
                        <ChevronRight size={12} />
                      </span>
                    </button>

                    <div className="flex items-center gap-1.5 flex-wrap text-[10px] tabular-nums" style={{ color: 'var(--text-secondary)' }}>
                      {sampleCodes.map((code) => {
                        const r = getExchangeRate(code, curPrimaryCode, settings.fxRatesToUsd);
                        const unit100 = r < 0.1;
                        return (
                          <span
                            key={code}
                            className="px-2 py-0.5 rounded-lg"
                            style={{ background: 'var(--bg-card-solid)' }}
                          >
                            {unit100 ? '100' : '1'} {code} ≈ {pMeta.symbol}
                            {formatRateNumber(unit100 ? r * 100 : r)}
                          </span>
                        );
                      })}
                    </div>
                  </>
                );
              })()}
            </div>
          </div>
        )}
      </div>

      {/* 6. 多格式导入导出与本地备份 */}
      <div className="neon-card overflow-hidden">
        {renderSectionHeader(
          'data',
          <FolderArchive size={17} />,
          t('settings.dataTitle'),
          settings.dailyBackupEnabled !== false
            ? `每晚 ${settings.dailyBackupHour ?? 21}:00 自动滚动备份 · 多平台导入导出`
            : '自动备份已暂停 · 微信/支付宝导入 · 5 格式导出'
        )}
        {openSections.data && (
          <div className="motion-expand px-4 pb-4 pt-3 space-y-3" style={{ borderTop: '1px solid var(--border-subtle)' }}>
            {/* 每晚自动滚动备份面板（先备今晚再清昨晚，永远只占 1 份空间，删账本/删账号可选择一块清） */}
            <div
              className="p-3.5 rounded-2xl space-y-2.5"
              style={{
                background: 'color-mix(in srgb, var(--neon-primary) 7%, var(--bg-input))',
                border: '1px solid var(--border-strong)',
              }}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-xs font-bold flex items-center gap-1.5" style={{ color: 'var(--text-primary)' }}>
                    <RefreshCw size={13} style={{ color: 'var(--neon-primary)' }} />
                    <span>每晚自动滚动备份</span>
                    <span
                      className="px-1.5 py-0.5 rounded-full text-[9.5px] font-bold"
                      style={{
                        background:
                          settings.dailyBackupEnabled !== false
                            ? 'color-mix(in srgb, var(--neon-income) 16%, transparent)'
                            : 'var(--bg-card-solid)',
                        color:
                          settings.dailyBackupEnabled !== false
                            ? 'var(--neon-income)'
                            : 'var(--text-muted)',
                      }}
                    >
                      {settings.dailyBackupEnabled !== false ? '已开启' : '已关闭'}
                    </span>
                  </div>
                  <div className="text-[10.5px] mt-0.5 leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                    每晚自动备份当天最新内容，新备份校验无误后自动清理前一晚旧备份，只留最新 1 份不占空间。
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateSettings({
                      dailyBackupEnabled: settings.dailyBackupEnabled === false,
                    })
                  }
                  className="px-2.5 py-1.5 rounded-xl text-[11px] font-bold shrink-0 cursor-pointer"
                  style={{
                    background:
                      settings.dailyBackupEnabled !== false
                        ? 'var(--bg-card-solid)'
                        : 'var(--neon-primary)',
                    color:
                      settings.dailyBackupEnabled !== false
                        ? 'var(--text-secondary)'
                        : 'var(--on-neon-primary)',
                    border: '1px solid var(--border-subtle)',
                  }}
                >
                  {settings.dailyBackupEnabled !== false ? '暂停' : '开启'}
                </button>
              </div>

              {/* 夜间触发时刻快捷选择 */}
              {settings.dailyBackupEnabled !== false && (
                <div className="flex items-center justify-between gap-2 text-[10.5px]">
                  <span style={{ color: 'var(--text-muted)' }}>每晚触发时刻（错过次日自动补备）</span>
                  <div className="flex items-center gap-1">
                    {[20, 21, 22, 23].map((hr) => {
                      const active = (settings.dailyBackupHour ?? 21) === hr;
                      return (
                        <button
                          key={hr}
                          type="button"
                          onClick={() => onUpdateSettings({ dailyBackupHour: hr })}
                          className="px-2 py-0.5 rounded-lg font-bold tabular-nums cursor-pointer"
                          style={{
                            background: active ? 'var(--neon-primary)' : 'var(--bg-card-solid)',
                            color: active ? 'var(--on-neon-primary)' : 'var(--text-secondary)',
                          }}
                        >
                          {hr}:00
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* 当前最新一份备份摘要卡 */}
              <div
                className="p-2.5 rounded-xl flex items-center justify-between gap-2 text-[10.5px]"
                style={{ background: 'var(--bg-card-solid)', border: '1px solid var(--border-subtle)' }}
              >
                {dailyBackupSummary ? (
                  <div className="min-w-0 space-y-0.5">
                    <div className="font-bold truncate" style={{ color: 'var(--text-primary)' }}>
                      最新备份：{dailyBackupSummary.backupDateKey}（
                      {new Date(dailyBackupSummary.createdAt).toLocaleTimeString('zh-CN', {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                      ）
                    </div>
                    <div className="tabular-nums truncate" style={{ color: 'var(--text-muted)' }}>
                      {dailyBackupSummary.txCount} 笔账单 · {dailyBackupSummary.diaryCount} 篇日记 ·{' '}
                      {Math.max(1, Math.round((dailyBackupSummary.sizeBytes || 0) / 1024))} KB
                      {dailyBackupSummary.replacedPreviousDateKey
                        ? ` · 已清 ${dailyBackupSummary.replacedPreviousDateKey} 旧备份`
                        : ''}
                    </div>
                  </div>
                ) : (
                  <div style={{ color: 'var(--text-muted)' }}>
                    本账号空间尚未生成每日备份（今晚到点自动备份，或点下方立刻备一份）
                  </div>
                )}
              </div>

              {/* 操作按钮组 */}
              <div className="grid grid-cols-3 gap-1.5">
                {onRunDailyBackupNow && (
                  <button
                    type="button"
                    onClick={onRunDailyBackupNow}
                    className="py-2 rounded-xl text-[11px] font-bold cursor-pointer"
                    style={{
                      background: 'var(--neon-primary)',
                      color: 'var(--on-neon-primary)',
                    }}
                  >
                    立即备份
                  </button>
                )}
                {onExportDailyBackup && (
                  <button
                    type="button"
                    disabled={!dailyBackupSummary}
                    onClick={onExportDailyBackup}
                    className="py-2 rounded-xl text-[11px] font-semibold cursor-pointer disabled:opacity-40"
                    style={{
                      background: 'var(--bg-card-solid)',
                      color: 'var(--text-primary)',
                      border: '1px solid var(--border-subtle)',
                    }}
                  >
                    导出此备份
                  </button>
                )}
                {onRestoreDailyBackup && (
                  <button
                    type="button"
                    disabled={!dailyBackupSummary}
                    onClick={() => setConfirmRestoreDailyModal(true)}
                    className="py-2 rounded-xl text-[11px] font-semibold cursor-pointer disabled:opacity-40"
                    style={{
                      background: 'var(--bg-card-solid)',
                      color: 'var(--neon-income)',
                      border: '1px solid var(--border-subtle)',
                    }}
                  >
                    从此恢复
                  </button>
                )}
              </div>

              {dailyBackupSummary && onClearDailyBackup && (
                <button
                  type="button"
                  onClick={() => setConfirmClearDailyModal(true)}
                  className="w-full py-1.5 rounded-xl text-[10.5px] font-semibold cursor-pointer"
                  style={{ color: 'var(--text-muted)' }}
                >
                  手动清除当前这份每日备份
                </button>
              )}
            </div>

            {onOpenExportModal && (
              <button
                type="button"
                onClick={onOpenExportModal}
                className="w-full py-2.5 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                style={{
                  background: 'var(--neon-primary)',
                  color: 'var(--on-neon-primary)',
                }}
              >
                <FileUp size={14} />
                打开多格式账单导入 & 导出中心（CSV / Excel / MD / JSON / TXT）
              </button>
            )}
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
                快速导入旧账单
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
                <Sparkles size={14} style={{ color: 'var(--neon-warn)' }} />
                填体验账单+日记
              </button>
            </div>

            {/* 体验模式保护：一键撤销体验并 100% 恢复自己的原始数据 */}
            {hasDemoBackup && onRestoreDemoBackup && (
              <div
                className="p-3 rounded-2xl flex items-center justify-between gap-2.5 motion-expand"
                style={{
                  background: 'color-mix(in srgb, var(--neon-income) 11%, var(--bg-input))',
                  border: '1.5px solid color-mix(in srgb, var(--neon-income) 45%, transparent)',
                }}
              >
                <div className="min-w-0">
                  <div className="text-xs font-bold" style={{ color: 'var(--neon-income)' }}>
                    当前正在体验演示数据（含图文日记）
                  </div>
                  <div className="text-[10.5px] mt-0.5 truncate" style={{ color: 'var(--text-secondary)' }}>
                    {demoBackupSummary || '你的原始账单与日记已安全备份'}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onRestoreDemoBackup}
                  className="px-3 py-1.5 rounded-xl text-[11px] font-bold inline-flex items-center gap-1 shrink-0 cursor-pointer active:scale-95"
                  style={{
                    background: 'var(--neon-income)',
                    color: '#FFFFFF',
                  }}
                >
                  <RotateCcw size={12} />
                  <span>撤销并恢复</span>
                </button>
              </div>
            )}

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
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={handleCopyIosScanScheme}
                    className="px-2 py-1 rounded-lg text-[10px] font-semibold flex items-center gap-1 cursor-pointer whitespace-nowrap"
                    style={{
                      background: 'var(--neon-primary)',
                      color: 'var(--on-neon-primary)',
                    }}
                  >
                    <Copy size={11} />
                    识截屏指令
                  </button>
                  <button
                    type="button"
                    onClick={handleCopyIosScheme}
                    className="px-2 py-1 rounded-lg text-[10px] font-semibold flex items-center gap-1 cursor-pointer whitespace-nowrap"
                    style={{
                      background: 'var(--bg-elevated)',
                      color: 'var(--neon-primary)',
                      border: '1px solid var(--border-subtle)',
                    }}
                  >
                    <Copy size={11} />
                    传参直记
                  </button>
                </div>
              </div>
              <div
                className="p-2 rounded-lg text-[10px] font-mono break-all space-y-1"
                style={{ background: 'var(--bg-elevated)', color: 'var(--neon-primary)' }}
              >
                <div>neonledger://scan-latest</div>
                <div style={{ color: 'var(--text-muted)' }}>
                  neonledger://add?amount=28.5&amp;type=expense&amp;merchant=星巴克&amp;account=微信支付
                </div>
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
              accept=".csv,.xlsx,.tsv,.json,.txt"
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
          `${t('settings.aboutTitle')} · v${APP_VERSION}`,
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
                {updateCheckResult.status === 'available' && latestUpdateInfo && (
                  <button
                    type="button"
                    onClick={() => setUpdateModalOpen(true)}
                    className="px-2.5 py-1 rounded-lg text-[10px] font-bold inline-flex items-center gap-0.5 shrink-0 whitespace-nowrap cursor-pointer"
                    style={{
                      background: 'var(--neon-income)',
                      color: '#FFFFFF',
                    }}
                  >
                    <Download size={10} />
                    <span>软件内更新</span>
                  </button>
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

      {/* 3 秒冷静期防呆弹窗：清空当前账本全部流水（可选是否连同每日备份一块清） */}
      <SafeDeleteModal
        open={confirmClearTxModal}
        title="确定要清空当前账本全部流水吗？"
        targetSummary="当前账本的所有收支记录都会被清空"
        description="自定义分类、手绘日记和 3D 萌宠会保留。你可以勾选决定是否同时从每日自动备份中抹除该账本流水。"
        confirmLabel="确认清空"
        extraCheckbox={{
          label: '同时从每日自动备份中清空当前账本流水',
          hint: '不勾选则保留昨晚备份供后悔恢复；勾选后将连同每日备份里当前账本的流水一并清除。',
          defaultChecked: false,
        }}
        onCancel={() => setConfirmClearTxModal(false)}
        onConfirm={(alsoClearBackup) => {
          setConfirmClearTxModal(false);
          onClearAllTransactions(Boolean(alsoClearBackup));
        }}
      />

      {/* 3 秒防呆确认：从最新每日自动备份恢复 */}
      <SafeDeleteModal
        open={confirmRestoreDailyModal}
        title="确定要恢复这份每日自动备份吗？"
        targetSummary={
          dailyBackupSummary
            ? `${dailyBackupSummary.backupDateKey} 备份（${dailyBackupSummary.txCount} 笔账单 · ${dailyBackupSummary.diaryCount} 篇日记）`
            : undefined
        }
        description="恢复后将用这份每日备份覆盖当前空间的数据，请确认你需要的记录都在这份备份里。"
        confirmLabel="确认恢复"
        onCancel={() => setConfirmRestoreDailyModal(false)}
        onConfirm={() => {
          setConfirmRestoreDailyModal(false);
          onRestoreDailyBackup?.();
        }}
      />

      {/* 3 秒防呆确认：手动清除本空间每日自动备份 */}
      <SafeDeleteModal
        open={confirmClearDailyModal}
        title="清除当前账号的每日自动备份？"
        targetSummary={
          dailyBackupSummary ? `${dailyBackupSummary.backupDateKey} 每日备份快照` : undefined
        }
        description="不会影响你正在使用的当前账单和日记，只是删掉已保存的这份自动备份快照。"
        confirmLabel="确认清除"
        onCancel={() => setConfirmClearDailyModal(false)}
        onConfirm={() => {
          setConfirmClearDailyModal(false);
          onClearDailyBackup?.();
        }}
      />

      {/* 自定义 5 色风格编辑器弹窗 */}
      <CustomThemeEditorModal
        open={customEditorOpen}
        editingPreset={editingCustomTheme}
        existingPresets={customThemes}
        onClose={() => {
          setCustomEditorOpen(false);
          setEditingCustomTheme(null);
        }}
        onSave={handleSaveCustomTheme}
      />

      {/* 全部自定义风格「详细」弹窗（带顶部搜索 + 不限数量） */}
      <CustomThemeLibraryModal
        open={customLibraryOpen}
        presets={customThemes}
        activeCustomThemeId={settings.activeCustomThemeId}
        onClose={() => setCustomLibraryOpen(false)}
        onApply={(presetId) => {
          onUpdateSettings({ activeCustomThemeId: presetId });
        }}
        onCreateNew={() => {
          setEditingCustomTheme(null);
          setCustomEditorOpen(true);
        }}
        onEdit={(preset) => {
          setEditingCustomTheme(preset);
          setCustomEditorOpen(true);
        }}
        onDelete={handleDeleteCustomTheme}
        onDeleteMany={handleDeleteManyCustomThemes}
      />

      {/* 主题风格国家/主货币选择弹窗 */}
      <CurrencyPickerModal
        open={currencyPickerOpen}
        title="切换本国主货币"
        subtitle="主货币用于账本核心统计，其余国家货币自动归入外币独立资产舱"
        selectedCurrency={settings.primaryCurrency || 'CNY'}
        primaryCurrency={settings.primaryCurrency || 'CNY'}
        fxRatesToUsd={settings.fxRatesToUsd}
        fxUpdatedAt={settings.fxUpdatedAt}
        fxLiveStatus={fxLiveStatus}
        onSelect={(nextCode) => {
          const meta = getCurrencyMeta(nextCode);
          onUpdateSettings({
            primaryCurrency: nextCode,
            currencySymbol: meta.symbol,
          });
          onNotify(`主货币已切换为 ${meta.name} (${meta.code})`);
        }}
        onClose={() => setCurrencyPickerOpen(false)}
      />

      {/* 3 秒冷静期防呆弹窗：批量删除自定义风格 */}
      <SafeDeleteModal
        open={confirmBatchDeleteThemes && selectedThemeIds.length > 0}
        title={`确定要批量删除这 ${selectedThemeIds.length} 个自定义风格吗？`}
        targetSummary={`将移除 ${selectedThemeIds.length} 个自定义皮肤预设`}
        description="若包含当前正在使用的皮肤，会自动安全切回默认的暖杏纸白。"
        confirmLabel={`确认删除 (${selectedThemeIds.length})`}
        onCancel={() => setConfirmBatchDeleteThemes(false)}
        onConfirm={() => {
          setConfirmBatchDeleteThemes(false);
          handleDeleteManyCustomThemes(selectedThemeIds);
        }}
      />

      {/* 3 秒冷静期防呆弹窗：删除自定义风格 */}
      <SafeDeleteModal
        open={Boolean(pendingDeleteCustomTheme)}
        title="确定要删除这个自定义风格吗？"
        targetSummary={pendingDeleteCustomTheme ? `风格「${pendingDeleteCustomTheme.name}」` : undefined}
        description="删除后若正在使用该风格，会自动切回默认主题。"
        onCancel={() => setPendingDeleteCustomTheme(null)}
        onConfirm={() => {
          if (pendingDeleteCustomTheme) {
            handleDeleteCustomTheme(pendingDeleteCustomTheme.id);
          }
          setPendingDeleteCustomTheme(null);
        }}
      />

      {/* 应用内高速下载 + SHA-256 校验 + 一键系统安装弹窗 */}
      <AppUpdateModal
        open={updateModalOpen}
        updateInfo={latestUpdateInfo}
        onClose={() => setUpdateModalOpen(false)}
        onNotify={onNotify}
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

export const SettingsView = memo(
  SettingsViewImpl,
  (prev, next) =>
    !prev.isActive &&
    !next.isActive &&
    prev.initialOpenNonce === next.initialOpenNonce
);
