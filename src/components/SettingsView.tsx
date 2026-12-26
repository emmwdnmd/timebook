import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  BatteryCharging,
  BellRing,
  BookOpen,
  Camera,
  CheckCircle2,
  ChevronDown,
  Copy,
  Cpu,
  Download,
  ExternalLink,
  FileUp,
  Fingerprint,
  FolderArchive,
  Loader2,
  Lock,
  Mail,
  MessageSquareText,
  Palette,
  Play,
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
  AppSettings,
  Category,
  MerchantMapping,
  NativePermissionStatus,
  ParseRule,
  ThemeId,
} from '../types/ledger';
import { THEME_PRESETS } from '../themes/presets';
import { parseRawEventOffline } from '../services/parserEngine';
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

interface SettingsViewProps {
  isActive?: boolean;
  settings: AppSettings;
  rules: ParseRule[];
  categories: Category[];
  accounts: Account[];
  merchantMappings: MerchantMapping[];
  permStatus: NativePermissionStatus;
  syncing: boolean;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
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

type SectionKey = 'theme' | 'auto' | 'rules' | 'budget' | 'data';

const QUICK_AMOUNT_WORDS = ['消费', '付款', '扣款', '充值', '支出', '收款', '入账', '到账', '工资', '退款'];

function escapeRegexLiteral(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

const APP_VERSION = '1.0.0';
const APP_BUILD_CODE = 52;
const AUTHOR_FEEDBACK_EMAIL = '2019657820@qq.com';
// 仅用于静默检测新版本发布，界面上绝不裸露展示仓库地址
const UPDATE_CHECK_ENDPOINT = 'https://api.github.com/repos/emmwdnmd/timebook/releases/latest';

function getBrandKeepAliveTip(manufacturer?: string, brand?: string): {
  brandLabel: string;
  steps: string;
} {
  const m = `${manufacturer || ''} ${brand || ''}`.toLowerCase();
  if (m.includes('xiaomi') || m.includes('redmi') || m.includes('poco')) {
    return {
      brandLabel: '小米 / Redmi（HyperOS / MIUI）',
      steps: '点右侧「应用保活」→ 开启「自启动」与「其他权限 → 后台弹出界面」，省电策略选「无限制」。',
    };
  }
  if (m.includes('huawei') || m.includes('honor')) {
    return {
      brandLabel: '华为 / 荣耀（HarmonyOS / MagicOS）',
      steps: '系统设置 → 应用启动管理 → 关闭「时光记本」自动管理，勾选「允许自启动 + 允许后台活动」。',
    };
  }
  if (m.includes('oppo') || m.includes('oneplus') || m.includes('realme')) {
    return {
      brandLabel: 'OPPO / 一加 / 真我（ColorOS）',
      steps: '点右侧「应用保活」→ 耗电管理开启「允许后台运行 + 允许自启动」，并在多任务界面下拉锁定。',
    };
  }
  if (m.includes('vivo') || m.includes('iqoo')) {
    return {
      brandLabel: 'vivo / iQOO（OriginOS）',
      steps: '点右侧「应用保活」→ 电池选「允许后台高耗电」，权限中开启「自启动」与「悬浮窗」。',
    };
  }
  if (m.includes('samsung')) {
    return {
      brandLabel: '三星（One UI）',
      steps: '电池 → 后台使用限制 → 将「时光记本」加入「不受限制 / 永不休眠应用」。',
    };
  }
  return {
    brandLabel: '全安卓通用保活建议',
    steps: '授予电池优化白名单 + 自启动权限；若个别系统后台受限，也可随时用「下拉快捷磁贴」或相册「分享 → 时光记本」秒识账单。',
  };
}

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

export const SettingsView: React.FC<SettingsViewProps> = ({
  isActive = true,
  settings,
  rules,
  categories,
  accounts,
  merchantMappings,
  permStatus,
  syncing,
  onUpdateSettings,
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
  // 手风琴折叠状态：默认全部收起，离开设置栏再返回时自动复位收起！
  const [openSections, setOpenSections] = useState<Record<SectionKey, boolean>>({
    theme: false,
    auto: false,
    rules: false,
    budget: false,
    data: false,
  });

  // 版本检查更新状态 + 3 秒冷静期防呆弹窗状态
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [confirmClearTxModal, setConfirmClearTxModal] = useState(false);
  const [pendingDeleteRule, setPendingDeleteRule] = useState<ParseRule | null>(null);
  const [updateCheckResult, setUpdateCheckResult] = useState<{
    status: 'idle' | 'latest' | 'available' | 'offline';
    latestTag?: string;
    releaseUrl?: string;
    summary?: string;
  }>({ status: 'idle' });

  useEffect(() => {
    if (!isActive) {
      setOpenSections({
        theme: false,
        auto: false,
        rules: false,
        budget: false,
        data: false,
      });
      setDiagOpen(false);
      setShowAddRule(false);
      setConfirmClearTxModal(false);
      setPendingDeleteRule(null);
    }
  }, [isActive]);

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
            summary: data.name || `发现新版本 ${tag}，建议更新体验`,
          });
          onNotify(`发现新版本 ${tag}`);
        } else {
          setUpdateCheckResult({
            status: 'latest',
            latestTag: tag || `v${APP_VERSION}`,
            summary: `当前 v${APP_VERSION} 已是最新版本`,
          });
          onNotify(`当前 v${APP_VERSION} 已是最新版本`);
        }
      } else {
        setUpdateCheckResult({
          status: 'latest',
          latestTag: `v${APP_VERSION}`,
          summary: `当前 v${APP_VERSION} 已是最新版本`,
        });
        onNotify(`当前 v${APP_VERSION} 已是最新版本`);
      }
    } catch {
      setUpdateCheckResult({
        status: 'offline',
        summary: '当前处于离线状态，联网后可随时检测新版本',
      });
      onNotify('当前离线，联网后可检查版本更新');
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

  const brandGuide = getBrandKeepAliveTip(
    permStatus.deviceManufacturer,
    permStatus.deviceBrand
  );

  const toggleSection = (key: SectionKey) => {
    // 手风琴互斥展开：打开一项时自动收起其他项，始终保持页面短小清爽不累手！
    setOpenSections((prev) => {
      const nextOpen = !prev[key];
      return {
        theme: false,
        auto: false,
        rules: false,
        budget: false,
        data: false,
        [key]: nextOpen,
      };
    });
  };

  // 指纹安全锁状态
  const [bioStatusText, setBioStatusText] = useState<string>('');
  const [bioChecking, setBioChecking] = useState(false);

  // 三指截屏后台监听自检日志（按需展开）
  const [diagOpen, setDiagOpen] = useState(false);
  const [diagInfo, setDiagInfo] = useState<CaptureDiagnosticsInfo | null>(null);

  const loadCaptureDiagnostics = async () => {
    const info = await getCaptureDiagnosticsNative();
    setDiagInfo(info);
  };

  // 规则测试模拟器
  const [simSender] = useState('95555');
  const [simText, setSimText] = useState(
    '【招商银行】您尾号8821储蓄卡12月24日18:15在瑞幸咖啡消费人民币19.90元，余额2560.10元。'
  );

  // 小白白话规则向导状态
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

  const activeTheme =
    THEME_PRESETS.find((t) => t.id === settings.themeId) || THEME_PRESETS[0];
  const activeAutoCount = [
    permStatus.notificationListenerEnabled,
    permStatus.smsPermissionGranted,
    permStatus.mediaImagesPermissionGranted && settings.screenshotWatchEnabled,
  ].filter(Boolean).length;
  const enabledRulesCount = rules.filter((r) => r.enabled).length;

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

  const handleToggleBiometricLock = async () => {
    setBioChecking(true);
    try {
      const support = await checkBiometricSupport();
      setBioStatusText(support.statusText);

      if (settings.biometricLockEnabled) {
        if (support.available) {
          const auth = await authenticateWithBiometric(
            '关闭指纹安全锁',
            '请验证本人指纹以关闭启动锁'
          );
          if (!auth.authenticated) {
            onNotify(auth.error || '指纹验证未通过，未关闭安全锁');
            return;
          }
        }
        onUpdateSettings({ biometricLockEnabled: false });
        onNotify('已关闭指纹识别启动锁');
        return;
      }

      if (!support.available) {
        onNotify(support.statusText || '当前设备未检测到可用指纹硬件');
        return;
      }

      const auth = await authenticateWithBiometric(
        '启用指纹安全锁',
        '验证本人指纹后，今后进入 APP 将需要指纹解锁'
      );
      if (auth.authenticated) {
        onUpdateSettings({ biometricLockEnabled: true });
        onNotify('指纹安全锁已开启，下次进入 APP 需验证本人身份');
      } else {
        onNotify(auth.error || '指纹验证未通过，未开启安全锁');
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
      onNotify('已复制 iOS 快捷指令 URL 模板');
    } catch {
      onNotify('复制失败，请手动选中复制');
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
      onNotify('请先给这条规则起个名字（例如：农商银行消费）');
      return;
    }

    let senderPattern = '.*';
    let contentPattern = '';

    if (expertRegexMode) {
      try {
        new RegExp(rawRegexSender);
        new RegExp(rawRegexPattern);
      } catch {
        onNotify('正则表达式语法有误，请检查或切回「小白简单模式」');
        return;
      }
      senderPattern = rawRegexSender.trim() || '.*';
      contentPattern = rawRegexPattern.trim();
    } else {
      // 小白白话自动编译为安全可靠的正则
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
        onNotify('请至少填写或点选一个金额前面的关键词（如：消费、付款）');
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
    onNotify(`已添加规则「${name}」，可在上方测试框直接验证效果`);
  };

  const renderSectionHeader = (
    key: SectionKey,
    icon: React.ReactNode,
    title: string,
    summary: string
  ) => {
    const isOpen = openSections[key];
    return (
      <button
        type="button"
        onClick={() => toggleSection(key)}
        className="w-full p-4 flex items-center justify-between gap-3 text-left cursor-pointer"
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
            <div className="text-[11px] truncate mt-0.5" style={{ color: 'var(--text-muted)' }}>
              {summary}
            </div>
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
    <div className="space-y-3.5">
      <div className="pt-1">
        <h1 className="text-xl font-bold tracking-tight" style={{ color: 'var(--text-primary)' }}>
          设置
        </h1>
        <p className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
          点击对应条目展开设置 · 清爽分组不累手
        </p>
      </div>

      {/* 0. 指纹安全锁（修复窄屏折行错位，紧凑单行不换行） */}
      <div className="neon-card-accent p-4 space-y-3">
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
                <span
                  className="text-sm font-bold whitespace-nowrap"
                  style={{ color: 'var(--text-primary)' }}
                >
                  指纹安全锁
                </span>
                {settings.biometricLockEnabled && (
                  <span
                    className="px-2 py-0.5 rounded-full text-[10px] font-semibold whitespace-nowrap shrink-0"
                    style={{
                      background: 'color-mix(in srgb, var(--neon-income) 16%, transparent)',
                      color: 'var(--neon-income)',
                    }}
                  >
                    已保护
                  </span>
                )}
              </div>
              <div className="text-[11px] truncate mt-0.5" style={{ color: 'var(--text-muted)' }}>
                进入 APP 验证本人指纹（支持锁屏兜底）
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
            className="flex items-center justify-between gap-2 text-xs pt-2.5 cursor-pointer"
            style={{ borderTop: '1px solid var(--border-subtle)' }}
          >
            <span className="flex items-center gap-1.5 min-w-0" style={{ color: 'var(--text-secondary)' }}>
              <Lock size={13} className="shrink-0" style={{ color: 'var(--neon-primary)' }} />
              <span className="truncate">切后台再返回时重新验证指纹</span>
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
            设备状态：{bioStatusText}
          </div>
        )}
      </div>

      {/* 1. 外观与预设风格（可折叠，浅色/暗黑清晰分组共 10 套） */}
      <div className="neon-card overflow-hidden">
        {renderSectionHeader(
          'theme',
          <Palette size={17} />,
          `外观与预设皮肤（${THEME_PRESETS.length}套）`,
          `当前：${activeTheme.name} · 霓虹发光${settings.showNeonGlow ? '开' : '关'}`
        )}
        {openSections.theme && (
          <div className="motion-expand px-4 pb-4 space-y-3" style={{ borderTop: '1px solid var(--border-subtle)' }}>
            <div className="flex items-center justify-between pt-3 text-xs">
              <span style={{ color: 'var(--text-secondary)' }}>启用霓虹微光特效</span>
              <input
                type="checkbox"
                checked={settings.showNeonGlow}
                onChange={(e) => onUpdateSettings({ showNeonGlow: e.target.checked })}
                className="accent-indigo-500 cursor-pointer"
              />
            </div>

            {([
              { label: '浅色极简系（日间护眼）', list: THEME_PRESETS.filter((t) => !t.isDark) },
              { label: '暗黑霓虹系（夜间/墨黑）', list: THEME_PRESETS.filter((t) => t.isDark) },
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
                          border: `1px solid ${active ? 'var(--neon-primary)' : 'var(--border-subtle)'}`,
                        }}
                      >
                        <div className="min-w-0 pr-2">
                          <div className="text-xs font-semibold flex items-center gap-1.5" style={{ color: 'var(--text-primary)' }}>
                            <span className="truncate">{theme.name}</span>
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

      {/* 2. Android 自动记账与三指截屏识账通道（可折叠，零无障碍） */}
      <div className="neon-card overflow-hidden">
        {renderSectionHeader(
          'auto',
          <Cpu size={17} />,
          '自动记账与三指截屏识账',
          permStatus.isNativeAndroid
            ? `已开启 ${activeAutoCount}/3 通道 · 默认回溯近 ${scanDays} 天短信`
            : '通知监听 / 银行短信回溯 / 三指截屏离线 OCR 识账'
        )}
        {openSections.auto && (
          <div className="motion-expand px-4 pb-4 pt-3 space-y-2.5" style={{ borderTop: '1px solid var(--border-subtle)' }}>
            <div className="flex items-center justify-between text-[11px]">
              <span style={{ color: 'var(--text-muted)' }}>全通道无需无障碍 · 适配主流安卓全机型</span>
              <button
                type="button"
                onClick={onRefreshPermissions}
                className="flex items-center gap-1 cursor-pointer font-semibold whitespace-nowrap"
                style={{ color: 'var(--neon-primary)' }}
              >
                <RefreshCw size={12} />
                刷新
              </button>
            </div>

            {/* Android 14+ 「仅允许部分照片」暗坑拦截警告 */}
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
                    当前仅授予了「部分照片」权限，新截屏无法自动识别！请在系统权限 → 照片和视频中改为<strong>「始终全部允许」</strong>。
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

            {/* 核心推荐：三指截屏自动识账（离线 OCR + 免费智谱视觉精识，完全无需无障碍） */}
            <div
              className="p-3 rounded-2xl space-y-2.5"
              style={{
                background: 'color-mix(in srgb, var(--neon-primary) 8%, var(--bg-input))',
                border: '1px solid color-mix(in srgb, var(--neon-primary) 34%, transparent)',
              }}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-start gap-2.5 min-w-0">
                  <Camera size={16} className="shrink-0 mt-0.5" style={{ color: 'var(--neon-primary)' }} />
                  <div className="min-w-0">
                    <div className="text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
                      三指截屏自动识账（双引擎 · 无需无障碍）
                    </div>
                    <div className="text-[10px] leading-relaxed mt-0.5" style={{ color: 'var(--text-muted)' }}>
                      在微信/支付宝/外卖任意页三指下滑截屏 → 离线 OCR 自动识别金额与商户，并智能猜测分类和“大概干了什么” → 顶部临时弹出审核窗（平时屏幕零悬浮条）
                    </div>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={async () => {
                    if (!permStatus.isNativeAndroid) {
                      onNotify('请在安卓真机安装 APK 后授予相册截屏读取权限');
                      return;
                    }
                    const ok = await requestMediaImagesPermission();
                    onRefreshPermissions();
                    onNotify(ok ? '已授予相册截屏权限，三指截屏即可自动识账！' : '未授予相册权限');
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
                  {permStatus.mediaImagesPermissionGranted ? '1. 相册权限 ✓' : '1. 授相册权限'}
                </button>

                <button
                  type="button"
                  onClick={async () => {
                    if (!permStatus.isNativeAndroid) {
                      onNotify('请在安卓真机安装 APK 后授予悬浮窗权限');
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
                  {permStatus.overlayPermissionGranted ? '2. 悬浮审核窗 ✓' : '2. 授悬浮窗'}
                </button>

                {permStatus.mediaImagesPermissionGranted && (
                  <button
                    type="button"
                    onClick={() => {
                      const next = !settings.screenshotWatchEnabled;
                      onUpdateSettings({ screenshotWatchEnabled: next });
                      onNotify(
                        next
                          ? '已开启三指截屏自动识账！普通聊天截图会自动忽略，只对账单弹窗'
                          : '已暂停三指截屏自动监听'
                      );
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
                    {settings.screenshotWatchEnabled ? '自动监听：开' : '自动监听：关'}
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
                    测试识别最近截屏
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
                    {diagOpen ? '收起自检' : '监听自检'}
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
                      后台监听自检状态
                    </span>
                    <button
                      type="button"
                      onClick={() => void loadCaptureDiagnostics()}
                      className="text-[10px] font-semibold cursor-pointer"
                      style={{ color: 'var(--neon-primary)' }}
                    >
                      刷新日志
                    </button>
                  </div>
                  {diagInfo ? (
                    <>
                      <div className="flex flex-wrap gap-x-3 gap-y-0.5 tabular-nums">
                        <span>服务：{diagInfo.serviceRunning ? '运行中 ✓' : '未运行 ✗'}</span>
                        <span>相册通道：{diagInfo.mediaObserverActive ? '开 ✓' : '关 ✗'}</span>
                        <span>直连目录：{diagInfo.watchedDirsCount} 个</span>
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
                        <div style={{ color: 'var(--text-muted)' }}>暂无截屏事件记录</div>
                      )}
                    </>
                  ) : (
                    <div style={{ color: 'var(--text-muted)' }}>正在读取原生监听状态…</div>
                  )}
                </div>
              )}

              <label
                className="flex items-center justify-between gap-2 text-[11px] pt-2 cursor-pointer"
                style={{ borderTop: '1px solid var(--border-subtle)' }}
              >
                <span style={{ color: 'var(--text-secondary)' }}>
                  审核弹窗默认勾选「入账后顺手删掉这张截图」
                </span>
                <input
                  type="checkbox"
                  checked={settings.deleteScreenshotDefault}
                  onChange={(e) => onUpdateSettings({ deleteScreenshotDefault: e.target.checked })}
                  className="accent-indigo-500 cursor-pointer shrink-0"
                />
              </label>

              <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                💡 也可在相册/微信里把任意账单图点「分享 → 时光记本」直接识图审核入账
              </div>
            </div>

            {/* 通知监听 */}
            <div
              className="p-3 rounded-2xl flex items-center justify-between gap-2"
              style={{ background: 'var(--bg-input)' }}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <BellRing size={16} className="shrink-0" style={{ color: 'var(--neon-primary)' }} />
                <div className="min-w-0">
                  <div className="text-xs font-semibold truncate" style={{ color: 'var(--text-primary)' }}>
                    通知栏实时监听（全自动）
                  </div>
                  <div className="text-[10px] truncate" style={{ color: 'var(--text-muted)' }}>
                    拦截微信、支付宝及银行动账推送自动记账
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={async () => {
                  if (!permStatus.isNativeAndroid) {
                    onNotify('请在安卓真机安装 APK 后点击开启通知使用权');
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
                {permStatus.notificationListenerEnabled ? '已开启' : '去授权'}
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
                    银行短信监听 + 历史扫描
                  </div>
                  <div className="text-[10px] truncate" style={{ color: 'var(--text-muted)' }}>
                    回溯最近 N 天银行卡与话费短信
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={async () => {
                  if (!permStatus.isNativeAndroid) {
                    onNotify('请在安卓真机安装 APK 后授予短信权限');
                    return;
                  }
                  const ok = await requestSmsPermission();
                  onRefreshPermissions();
                  onNotify(ok ? '短信权限已授予' : '短信权限未授予');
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
                {permStatus.smsPermissionGranted ? '已授权' : '去授权'}
              </button>
            </div>

            {/* 电池白名单 + 智能按机型展示保活引导 */}
            <div
              className="p-3 rounded-2xl space-y-2"
              style={{ background: 'var(--bg-input)' }}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <BatteryCharging size={16} className="shrink-0" style={{ color: 'var(--neon-warn)' }} />
                  <div className="min-w-0">
                    <div className="text-xs font-semibold truncate" style={{ color: 'var(--text-primary)' }}>
                      后台保活（防系统休眠杀进程）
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
                        onNotify('安装到安卓手机后可一键申请加入电池白名单');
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
                    应用保活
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

            {/* 一键扫描最近短信 */}
            <div
              className="p-3 rounded-2xl flex items-center justify-between gap-2"
              style={{
                background: 'color-mix(in srgb, var(--neon-primary) 10%, transparent)',
                border: '1px solid var(--border-strong)',
              }}
            >
              <div className="flex items-center gap-1.5 text-xs">
                <span style={{ color: 'var(--text-primary)' }}>扫描近</span>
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
                {syncing ? '扫描中...' : '立即读取'}
              </button>
            </div>
          </div>
        )}
      </div>

      {/* 3. 自定义识别规则与测试（小白白话向导，可折叠） */}
      <div className="neon-card overflow-hidden">
        {renderSectionHeader(
          'rules',
          <Sparkles size={17} />,
          '自动识别规则与测试',
          `已启 ${enabledRulesCount}/${rules.length} 条规则 · 支持大白话新增`
        )}
        {openSections.rules && (
          <div className="motion-expand px-4 pb-4 pt-3 space-y-3" style={{ borderTop: '1px solid var(--border-subtle)' }}>
            {/* 短信测试区 */}
            <div
              className="p-3 rounded-2xl space-y-2"
              style={{ background: 'var(--bg-input)', border: '1px solid var(--border-subtle)' }}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold" style={{ color: 'var(--text-secondary)' }}>
                  试试粘贴一条短信/通知看能不能识别
                </span>
                <button
                  type="button"
                  onClick={() => onSimulateParsedCommit(simText, simSender)}
                  className="px-2.5 py-1 rounded-xl text-[11px] font-bold flex items-center gap-1 cursor-pointer shrink-0 whitespace-nowrap"
                  style={{ background: 'var(--neon-primary)', color: 'var(--on-neon-primary)' }}
                >
                  <Play size={11} />
                  测试入账
                </button>
              </div>
              <textarea
                rows={2}
                value={simText}
                onChange={(e) => setSimText(e.target.value)}
                placeholder="在这里粘贴你的银行/外卖/充值短信..."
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
                    识别成功：{previewCandidate.type === 'expense' ? '支出' : '收入'}{' '}
                    <b style={{ color: 'var(--neon-income)' }}>
                      {settings.currencySymbol}
                      {previewCandidate.amount.toFixed(2)}
                    </b>{' '}
                    · {previewCandidate.merchant} ·{' '}
                    {categories.find((c) => c.id === previewCandidate.categoryId)?.name}
                  </span>
                ) : (
                  <span style={{ color: 'var(--neon-expense)' }}>
                    暂未识别到金额，点下面“教它认识新短信”3秒钟搞定
                  </span>
                )}
              </div>
            </div>

            {/* 教它认识新短信（大白话向导） */}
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
              {showAddRule ? '收起新增规则向导' : '教它认识新短信 / 新通知（不用懂代码）'}
            </button>

            {showAddRule && (
              <div
                className="motion-expand p-3.5 rounded-2xl space-y-2.5"
                style={{ background: 'var(--bg-input)', border: '1px solid var(--border-strong)' }}
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
                    {expertRegexMode ? '极客正则模式' : '大白话简单模式'}
                  </span>
                  <button
                    type="button"
                    onClick={() => setExpertRegexMode((v) => !v)}
                    className="text-[10.5px] flex items-center gap-1 cursor-pointer"
                    style={{ color: 'var(--neon-primary)' }}
                  >
                    <Sliders size={11} />
                    {expertRegexMode ? '切回大白话模式' : '切换高级正则'}
                  </button>
                </div>

                <input
                  value={ruleName}
                  onChange={(e) => setRuleName(e.target.value)}
                  placeholder="第1步：起个名字（例如：农商银行扣款、美团外卖）"
                  className="w-full px-3 py-2 rounded-xl text-xs outline-none"
                  style={{
                    background: 'var(--bg-elevated)',
                    color: 'var(--text-primary)',
                    border: '1px solid var(--border-subtle)',
                  }}
                />

                {/* 支出 / 收入大按钮 */}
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
                    记为「支出」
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
                    记为「收入」
                  </button>
                </div>

                {!expertRegexMode ? (
                  <>
                    <div className="space-y-1">
                      <div className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                        第2步：谁发的消息？（选填，多个词用空格隔开）
                      </div>
                      <input
                        value={plainSenders}
                        onChange={(e) => setPlainSenders(e.target.value)}
                        placeholder="例：农商银行 96668（不填则匹配全部来源）"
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
                        第3步：金额前面常出现什么字？（点下方常用词或自己打）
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
                      placeholder="发件人/包名正则"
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
                      placeholder="金额捕获正则（第1括号匹配金额）"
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
                  <option value="">自动智能分配分类（推荐）</option>
                  {categories
                    .filter((c) => c.type === ruleType)
                    .map((c) => (
                      <option key={c.id} value={c.id}>
                        固定归类到：{c.name}
                      </option>
                    ))}
                </select>

                <button
                  type="button"
                  onClick={handleCreateRule}
                  className="w-full py-2.5 rounded-xl text-xs font-bold cursor-pointer"
                  style={{ background: 'var(--neon-primary)', color: 'var(--on-neon-primary)' }}
                >
                  保存这条识别规则
                </button>
              </div>
            )}

            {/* 清爽的已启用规则列表（不展示吓人的正则源码） */}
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
                        title="删除自定义规则"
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

      {/* 4. 预算与防重参数（可折叠） */}
      <div className="neon-card overflow-hidden">
        {renderSectionHeader(
          'budget',
          <Wallet size={17} />,
          '预算与去重参数',
          `月预算 ${settings.currencySymbol}${settings.monthlyBudget} · 日预算 ${settings.currencySymbol}${settings.dailyBudget} · ${settings.dedupWindowSeconds}秒去重`
        )}
        {openSections.budget && (
          <div className="motion-expand px-4 pb-4 pt-3 space-y-3" style={{ borderTop: '1px solid var(--border-subtle)' }}>
            <div className="grid grid-cols-2 gap-3">
              <label className="space-y-1">
                <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  月度预算 ({settings.currencySymbol})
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
                  每日复盘预算 ({settings.currencySymbol})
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
              <span style={{ color: 'var(--text-secondary)' }}>多源去重窗口（同金额自动合并秒数）</span>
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

      {/* 5. 账单导入、本地离线备份与 iOS 快捷指令（可折叠） */}
      <div className="neon-card overflow-hidden">
        {renderSectionHeader(
          'data',
          <FolderArchive size={17} />,
          '数据导入、备份与 iOS 同步',
          '微信/支付宝 CSV · JSON 全量备份 · iOS 快捷指令'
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
                导入账单 CSV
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
                导出备份 JSON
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
                恢复备份文件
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
                加载演示账单
              </button>
            </div>

            {/* iOS 快捷指令 */}
            <div
              className="p-3 rounded-2xl space-y-2"
              style={{ background: 'var(--bg-input)', border: '1px solid var(--border-subtle)' }}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
                  <Smartphone size={14} style={{ color: 'var(--neon-primary)' }} />
                  iOS 快捷指令离线记账协议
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
              清空所有交易流水（保留自定义分类、日记与萌宠）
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

      {/* 6. 关于时光记本 · 当前版本检查更新与联系作者（隐藏仓库地址保护隐私） */}
      <div className="neon-card p-3.5 space-y-3">
        <div className="flex items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <img
              src="./icon-512.png"
              alt="时光记本"
              className="w-10 h-10 rounded-2xl object-cover shrink-0 shadow-sm"
              style={{ border: '1px solid var(--border-subtle)' }}
            />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
                  时光记本
                </span>
                <span
                  className="px-2 py-0.5 rounded-full text-[10px] font-bold tabular-nums"
                  style={{
                    background: 'color-mix(in srgb, var(--neon-primary) 14%, var(--bg-input))',
                    color: 'var(--neon-primary)',
                  }}
                >
                  v{APP_VERSION}
                </span>
                <span className="text-[10px] tabular-nums" style={{ color: 'var(--text-muted)' }}>
                  Build {APP_BUILD_CODE}
                </span>
              </div>
              <div className="text-[10.5px] mt-0.5 truncate" style={{ color: 'var(--text-muted)' }}>
                纯离线自动记账 · 手绘日记 · 3D 萌宠
              </div>
            </div>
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
                <span>获取新版</span>
                <ExternalLink size={10} />
              </a>
            )}
          </div>
        )}

        {/* 联系作者 · 问题反馈与功能引导 */}
        <div
          className="pt-2.5 space-y-2"
          style={{ borderTop: '1px solid var(--border-subtle)' }}
        >
          <div
            className="px-3 py-2.5 rounded-2xl flex items-center justify-between gap-2"
            style={{ background: 'var(--bg-input)' }}
          >
            <div className="flex items-center gap-2 min-w-0">
              <Mail size={15} className="shrink-0" style={{ color: 'var(--neon-primary)' }} />
              <div className="min-w-0">
                <div className="text-[11px] font-bold" style={{ color: 'var(--text-primary)' }}>
                  联系作者 · 问题反馈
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
              className="w-full py-1.5 rounded-xl text-[11px] font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              style={{
                background: 'var(--bg-input)',
                color: 'var(--text-secondary)',
              }}
            >
              <BookOpen size={12} />
              <span>查看新手功能引导</span>
            </button>
          )}
        </div>
      </div>

      {/* 3 秒冷静期防呆弹窗：清空当前账本全部流水 */}
      <SafeDeleteModal
        open={confirmClearTxModal}
        title="确定要清空当前账本全部流水吗？"
        targetSummary="当前账本的所有收支交易记录将被永久清空"
        description="自定义分类、手绘日记与 3D 萌宠数据将会保留。强烈建议清空前先「导出备份 JSON」。"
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
        description="删除后该自定义短信/通知识别规则将立即失效，需手动重新创建。"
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
