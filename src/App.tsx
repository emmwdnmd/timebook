import React, { startTransition, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Activity,
  CalendarDays,
  Cat,
  Plus,
  Settings,
  WalletCards,
} from 'lucide-react';
import {
  Account,
  AiConfig,
  AppSettings,
  Category,
  CurrencyCode,
  DailyReviewNote,
  DiaryChapter,
  DiaryEntry,
  LedgerBook,
  NativePermissionStatus,
  ParseRule,
  PetState,
  RawCapturedEvent,
  RecurringRule,
  SavedAiReview,
  ScheduleItem,
  Transaction,
} from './types/ledger';
import { PERSONAL_BOOK_ID } from './data/defaults';
import { applyTheme } from './themes/presets';
import {
  buildBackupPayload,
  createInitialState,
  downloadTextFile,
  generateDemoDailyNotes,
  generateDemoDiaryEntries,
  generateDemoSchedules,
  generateDemoTransactions,
  LedgerState,
  loadLedgerState,
  parseBackupPayload,
  saveLedgerState,
} from './services/storage';
import {
  matchAccountOffline,
  matchCategoryOffline,
  mergeTransactionsWithDedup,
  ParsedCandidate,
  parseRawEventOffline,
} from './services/parserEngine';
import { parseMultiFormatBillFile } from './services/importExportService';
import {
  buildForeignToPrimarySettlementPair,
  fetchLiveInternationalRates,
  getCurrencyMeta,
  partitionTransactionsByCurrency,
} from './services/currencyEngine';
import { materializeDueRecurringTransactions } from './services/recurringEngine';
import {
  authenticateMultiUserAccount,
  DEFAULT_PROFILE_ID,
  isVaultLockRequired,
  loadPrivacyVault,
  PrivacyAccountProfile,
  PrivacyVaultConfig,
  updatePrivacyProfileInfo,
  verifySinglePasscode,
} from './services/privacyVault';
import {
  DailyBackupSummary,
  getLatestDailyBackupSummary,
  loadLatestDailyBackupRecord,
  performRollingDailyBackup,
  purgeProfileDailyBackup,
  removeBookFromDailyBackup,
  shouldTriggerAutoDailyBackup,
} from './services/dailyBackupService';
import {
  LanSyncExchangePayload,
  mergeSharedBookTransactions,
} from './services/lanSyncEngine';
import { formatDateKey } from './services/reviewEngine';
import {
  computePetVitals,
  grantDailyFoodOrReviveCheckIn,
  REVIVE_REQUIRED_DAYS,
} from './services/petEngine';
import { isZhipuApiKey, sanitizeApiKey } from './services/aiService';
import {
  authenticateWithBiometric,
  bindNativeEventEnqueuedListener,
  bindNativeLifecycleListeners,
  cancelReminderNative,
  computeScheduleTriggerAtMs,
  consumeNativeLanIncomingSync,
  consumePendingNativeEvents,
  getNativePermissionStatus,
  isAndroidNative,
  isIOSNative,
  isNativeMobile,
  requestPostNotificationPermissionNative,
  scanLatestScreenshotNow,
  scanRecentSmsNative,
  scanSmsInRangeNative,
  scheduleReminderNative,
  ShortcutActionPayload,
  ShortcutTransactionPayload,
  stopNativeLanServer,
  syncCaptureConfig,
} from './services/nativeBridge';
import {
  getSavedBootLanguage,
  I18nProvider,
  persistBootLanguage,
  translate,
} from './i18n';
import { HomeView } from './components/HomeView';
import { StatsView } from './components/StatsView';
import { ReviewSubMode, ReviewView } from './components/ReviewView';
import { PetView } from './components/PetView';
import { SettingsSectionKey, SettingsView } from './components/SettingsView';
import { QuickAddSheet } from './components/QuickAddSheet';
import { SharedBookModal } from './components/SharedBookModal';
import { BiometricLockScreen } from './components/BiometricLockScreen';
import { LiquidBottomNav } from './components/LiquidBottomNav';
import { GuideJumpTarget, OnboardingModal } from './components/OnboardingModal';
import { ThemeDecorOverlay } from './components/ThemeDecorOverlay';
import { RecurringBillsModal } from './components/RecurringBillsModal';
import { ExportBillsModal } from './components/ExportBillsModal';
import { PrivacyAccountModal } from './components/PrivacyAccountModal';
import { FxLiveStatus } from './components/CurrencyPickerModal';
import { LaunchSplash } from './components/LaunchSplash';
import { hapticLight, hapticSuccess } from './services/haptics';

const ONBOARDING_STORAGE_KEY = 'timebook_guide_v2_0';

type TabId = 'home' | 'stats' | 'review' | 'pet' | 'settings';

export const App: React.FC = () => {
  const [state, setState] = useState<LedgerState>(() => createInitialState());
  const [hydrated, setHydrated] = useState(false);
  const [splashVisible, setSplashVisible] = useState(true);
  const [splashReady, setSplashReady] = useState(false);
  const [splashProgress, setSplashProgress] = useState(18);
  const [splashStatusText, setSplashStatusText] = useState(() =>
    translate(getSavedBootLanguage(), 'splash.boot')
  );
  const pendingBiometricAfterSplashRef = useRef(false);
  const pendingOnboardingAfterSplashRef = useRef(false);
  const [activeTab, setActiveTab] = useState<TabId>('home');
  const [todayDateKey, setTodayDateKey] = useState<string>(() => formatDateKey(Date.now()));
  // 懒挂载 + Keep-Alive 缓存已访问的主 Tab：切栏位零重建、3D萌宠免重复加载、水滴动画全程零掉帧！
  const [mountedTabs, setMountedTabs] = useState<Record<TabId, boolean>>({
    home: true,
    stats: false,
    review: false,
    pet: false,
    settings: false,
  });
  const [reviewSubTarget, setReviewSubTarget] = useState<{
    mode: ReviewSubMode;
    dateKey?: string;
    scope?: 'daily' | 'monthly';
    nonce: number;
  } | null>(null);
  const [settingsOpenTarget, setSettingsOpenTarget] = useState<{
    section: SettingsSectionKey;
    nonce: number;
  } | null>(null);
  const [reviewActiveSubMode, setReviewActiveSubMode] = useState<ReviewSubMode>('overview');
  const [sheetOpen, setSheetOpen] = useState(false);
  const [bookModalOpen, setBookModalOpen] = useState(false);
  const [recurringModalOpen, setRecurringModalOpen] = useState(false);
  const [exportModalOpen, setExportModalOpen] = useState(false);
  const [privacyModalOpen, setPrivacyModalOpen] = useState(false);
  const [fxLiveStatus, setFxLiveStatus] = useState<FxLiveStatus>('syncing');
  const lastFxSyncAtRef = useRef(0);
  const fxSyncInFlightRef = useRef(false);
  const lastCaptureConfigSigRef = useRef('');
  const [privacyVault, setPrivacyVault] = useState<PrivacyVaultConfig>(() => loadPrivacyVault());
  const [activeProfileId, setActiveProfileId] = useState<string>(
    () => loadPrivacyVault().activeProfileId || DEFAULT_PROFILE_ID
  );
  const [onboardingOpen, setOnboardingOpen] = useState(false);
  const [editingTx, setEditingTx] = useState<Transaction | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [dailyBackupSummary, setDailyBackupSummary] = useState<DailyBackupSummary | null>(null);
  const dailyBackupRunningRef = useRef(false);
  const [syncing, setSyncing] = useState(false);
  const [isLocked, setIsLocked] = useState(false);
  const [bioVerifying, setBioVerifying] = useState(false);
  const [bioError, setBioError] = useState<string | null>(null);
  const isAuthenticatingRef = useRef(false);
  const lastUnlockedAtRef = useRef(0);
  const isLockedRef = useRef(false);
  isLockedRef.current = isLocked;
  const switchingProfileRef = useRef(false);
  const saveDebounceTimerRef = useRef<number | null>(null);

  const stateRef = useRef<LedgerState>(state);
  stateRef.current = state;
  const activeProfileIdRef = useRef<string>(activeProfileId);
  activeProfileIdRef.current = activeProfileId;
  const privacyVaultRef = useRef<PrivacyVaultConfig>(privacyVault);
  privacyVaultRef.current = privacyVault;
  const toastTimerRef = useRef<number | null>(null);
  const mainScrollRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    // 切换底部任意主栏位时自动回到页面顶部，保证 3D 萌宠与各页标题始终在视野首位
    if (mainScrollRef.current) {
      mainScrollRef.current.scrollTop = 0;
    }
  }, [activeTab]);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 3200);
  }, []);

  const switchTab = useCallback((next: TabId) => {
    setMountedTabs((prev) => (prev[next] ? prev : { ...prev, [next]: true }));
    startTransition(() => {
      setActiveTab(next);
    });
  }, []);

  const [permStatus, setPermStatus] = useState<NativePermissionStatus>({
    isNativeAndroid: false,
    isNativeIOS: false,
    notificationListenerEnabled: false,
    smsPermissionGranted: false,
    mediaImagesPermissionGranted: false,
    ignoringBatteryOptimizations: false,
    overlayPermissionGranted: false,
  });

  const activeBook = useMemo(
    () =>
      state.books.find((b) => b.id === state.settings.activeBookId) ||
      state.books[0],
    [state.books, state.settings.activeBookId]
  );

  // 按当前选中账本隔离流水（同时过滤掉已软删除记录）
  const activeBookTransactions = useMemo(
    () =>
      state.transactions.filter(
        (t) =>
          !t.deleted &&
          (t.bookId || PERSONAL_BOOK_ID) === (activeBook?.id || PERSONAL_BOOK_ID)
      ),
    [state.transactions, activeBook?.id]
  );

  const triggerBiometricUnlock = useCallback(async () => {
    if (isAuthenticatingRef.current) return;
    isAuthenticatingRef.current = true;
    setBioVerifying(true);
    setBioError(null);
    const bioName = isIOSNative() ? '面容 ID / 触控 ID' : '本人指纹';
    try {
      const res = await authenticateWithBiometric(
        '时光记本身份验证',
        `请验证${bioName}以查看您的账单`
      );
      if (res.authenticated) {
        lastUnlockedAtRef.current = Date.now();
        setIsLocked(false);
        setBioError(null);
      } else {
        setBioError(res.error || `${bioName}验证未通过，请重试`);
      }
    } finally {
      setBioVerifying(false);
      window.setTimeout(() => {
        isAuthenticatingRef.current = false;
      }, 800);
    }
  }, []);

  const primaryCurrency: CurrencyCode = state.settings.primaryCurrency || 'CNY';

  // 将当前账本流水拆分为「本国主货币账单」与「各外币独立资产舱」（绝不混加失真！）
  const {
    primaryTransactions: activeBookPrimaryTransactions,
    foreignBuckets: activeBookForeignBuckets,
  } = useMemo(
    () =>
      partitionTransactionsByCurrency(
        activeBookTransactions,
        primaryCurrency,
        state.settings.fxRatesToUsd
      ),
    [activeBookTransactions, primaryCurrency, state.settings.fxRatesToUsd]
  );

  const runRecurringMaterialization = useCallback(
    (sourceState: LedgerState): LedgerState => {
      if (!sourceState.recurringRules || sourceState.recurringRules.length === 0) {
        return sourceState;
      }
      const res = materializeDueRecurringTransactions({
        rules: sourceState.recurringRules,
        existingTransactions: sourceState.transactions,
        primaryCurrency: sourceState.settings.primaryCurrency || 'CNY',
        authorName: sourceState.settings.userNickname || '我',
        authorDeviceId: sourceState.settings.deviceId,
      });
      if (res.newTransactions.length === 0) return sourceState;
      showToast(`已自动记入 ${res.newTransactions.length} 笔到期定期账单`);
      return {
        ...sourceState,
        recurringRules: res.updatedRules,
        transactions: [...res.newTransactions, ...sourceState.transactions].sort(
          (a, b) => b.timestamp - a.timestamp
        ),
      };
    },
    [showToast]
  );

  const loadAndActivateProfile = useCallback(
    async (profileId: string, checkLock = false, profileMeta?: PrivacyAccountProfile) => {
      const loaded = await loadLedgerState(profileId);
      let materialized = runRecurringMaterialization(loaded);

      // 若是家庭多账号成员首次进入或缺少个性化昵称/头像，自动同步账号创建时设置的昵称、头像与签名
      const curVaultForMeta = loadPrivacyVault();
      const matchedProfile =
        profileMeta || curVaultForMeta.profiles.find((p) => p.id === profileId) || null;
      if (matchedProfile) {
        const curNick = (materialized.settings.userNickname || '').trim();
        const needsNickSync = !curNick || curNick === '我' || curNick === '时光旅人';
        const needsAvatarSync = !materialized.settings.userAvatar && Boolean(matchedProfile.avatar);
        const needsBioSync = !materialized.settings.userBio && Boolean(matchedProfile.bio);
        if (needsNickSync || needsAvatarSync || needsBioSync) {
          const nextNick = needsNickSync ? matchedProfile.displayName : curNick;
          materialized = {
            ...materialized,
            settings: {
              ...materialized.settings,
              userNickname: nextNick,
              userAvatar:
                materialized.settings.userAvatar || matchedProfile.avatar || 'preset:shiba',
              userBio:
                materialized.settings.userBio ||
                matchedProfile.bio ||
                '认真记录每一天的小确幸 ✨',
            },
          };
          await saveLedgerState(materialized, profileId, true);
        }
      }

      setActiveProfileId(profileId);
      activeProfileIdRef.current = profileId;
      setState(materialized);
      const loadedCustom = materialized.settings.activeCustomThemeId
        ? (materialized.settings.customThemes || []).find(
            (t) => t.id === materialized.settings.activeCustomThemeId
          ) || null
        : null;
      applyTheme(materialized.settings.themeId, materialized.settings.showNeonGlow, loadedCustom);
      // 同步加载该隐私空间专属的每日自动备份摘要
      const latestBak = await getLatestDailyBackupSummary(profileId);
      setDailyBackupSummary(latestBak);
      setHydrated(true);

      if (checkLock) {
        const curVault = loadPrivacyVault();
        setPrivacyVault(curVault);
        const needBiometric = materialized.settings.biometricLockEnabled && isNativeMobile();
        if (isVaultLockRequired(curVault, needBiometric)) {
          setIsLocked(true);
          if (curVault.mode !== 'multi_user' && needBiometric) {
            // 等开屏动画丝滑退场后再弹出系统生物识别验证，避免开屏被系统窗突然打断
            pendingBiometricAfterSplashRef.current = true;
          }
        }
      }
    },
    [runRecurringMaterialization]
  );

  useEffect(() => {
    let alive = true;
    const bootStartedAt = Date.now();
    const initVault = loadPrivacyVault();
    setPrivacyVault(initVault);
    const startProfile = initVault.activeProfileId || DEFAULT_PROFILE_ID;

    const preloadImage = (url: string) =>
      new Promise<void>((resolve) => {
        if (typeof Image === 'undefined') {
          resolve();
          return;
        }
        const img = new Image();
        img.onload = () => resolve();
        img.onerror = () => resolve();
        img.src = url;
      });

    const withTimeout = <T,>(p: Promise<T>, ms: number): Promise<void> =>
      new Promise((resolve) => {
        let settled = false;
        const t = window.setTimeout(() => {
          if (!settled) {
            settled = true;
            resolve();
          }
        }, ms);
        p.finally(() => {
          if (!settled) {
            settled = true;
            window.clearTimeout(t);
            resolve();
          }
        });
      });

    // 兜底硬超时：极端慢机或 WebView 字体阻塞时绝不卡死在开屏
    const bootLang = getSavedBootLanguage();
    const hardTimeout = window.setTimeout(() => {
      if (!alive) return;
      setSplashProgress(100);
      setSplashStatusText(translate(bootLang, 'splash.ready'));
      setSplashReady(true);
    }, 2800);

    (async () => {
      try {
        setSplashProgress(28);
        setSplashStatusText(translate(bootLang, 'splash.read'));
        await loadAndActivateProfile(startProfile, true);
        if (!alive) return;
        const resolvedLang = stateRef.current.settings.language || bootLang;

        try {
          const seen = localStorage.getItem(ONBOARDING_STORAGE_KEY) === '1';
          if (!seen) {
            pendingOnboardingAfterSplashRef.current = true;
          }
        } catch {
          // ignore storage access issues
        }

        setSplashProgress(64);
        setSplashStatusText(translate(resolvedLang, 'splash.warmup'));

        // 并发预热：字体就绪 + 核心图标/萌宠头像 + 原生权限状态探测（单步限时，断网零阻塞）
        const warmupTasks: Promise<unknown>[] = [
          withTimeout(preloadImage('./icon-512.png'), 900),
          withTimeout(preloadImage('./pets3d/shiba-icon.png'), 900),
          withTimeout(
            typeof document !== 'undefined' && document.fonts?.ready
              ? document.fonts.ready.then(() => undefined)
              : Promise.resolve(),
            900
          ),
        ];
        if (isNativeMobile()) {
          warmupTasks.push(
            withTimeout(
              getNativePermissionStatus().then((st) => {
                if (alive) setPermStatus(st);
              }),
              850
            )
          );
        }
        await Promise.all(warmupTasks);
        if (!alive) return;

        setSplashProgress(90);
        setSplashStatusText(translate(resolvedLang, 'splash.render'));

        // 等待两帧浏览器绘制确保首屏 DOM 与主题样式已彻底挂载完成，且开屏动画至少优雅呈现 1050ms
        await new Promise<void>((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
        );
        const elapsed = Date.now() - bootStartedAt;
        const minSplashMs = 1050;
        if (elapsed < minSplashMs) {
          await new Promise<void>((resolve) => window.setTimeout(resolve, minSplashMs - elapsed));
        }
        if (!alive) return;

        window.clearTimeout(hardTimeout);
        setSplashProgress(100);
        setSplashStatusText(translate(resolvedLang, 'splash.ready'));
        setSplashReady(true);
      } catch {
        if (!alive) return;
        window.clearTimeout(hardTimeout);
        setSplashProgress(100);
        setSplashReady(true);
      }
    })();

    return () => {
      alive = false;
      window.clearTimeout(hardTimeout);
    };
  }, [loadAndActivateProfile]);

  const handleSplashExited = useCallback(() => {
    setSplashVisible(false);
    if (pendingOnboardingAfterSplashRef.current) {
      pendingOnboardingAfterSplashRef.current = false;
      setOnboardingOpen(true);
    }
    if (pendingBiometricAfterSplashRef.current) {
      pendingBiometricAfterSplashRef.current = false;
      window.setTimeout(() => {
        triggerBiometricUnlock();
      }, 120);
    }
  }, [triggerBiometricUnlock]);

  const activeLanguage = hydrated
    ? state.settings.language || 'zh-CN'
    : getSavedBootLanguage();

  useEffect(() => {
    persistBootLanguage(activeLanguage);
  }, [activeLanguage]);

  const activeCustomTheme = useMemo(
    () =>
      state.settings.activeCustomThemeId
        ? (state.settings.customThemes || []).find(
            (t) => t.id === state.settings.activeCustomThemeId
          ) || null
        : null,
    [state.settings.activeCustomThemeId, state.settings.customThemes]
  );

  useEffect(() => {
    applyTheme(state.settings.themeId, state.settings.showNeonGlow, activeCustomTheme);
  }, [state.settings.themeId, state.settings.showNeonGlow, activeCustomTheme]);

  // 跨天时自动检查有没有新的到期定期账单
  useEffect(() => {
    if (!hydrated) return;
    setState((prev) => runRecurringMaterialization(prev));
  }, [todayDateKey, hydrated, runRecurringMaterialization]);

  // 防抖异步持久化（按当前隐私账号空间 profileId 独立落盘，切空间期间严禁串写！）
  useEffect(() => {
    if (!hydrated || switchingProfileRef.current) return;
    const capturedProfileId = activeProfileIdRef.current;
    if (saveDebounceTimerRef.current) {
      window.clearTimeout(saveDebounceTimerRef.current);
    }
    saveDebounceTimerRef.current = window.setTimeout(() => {
      saveDebounceTimerRef.current = null;
      if (switchingProfileRef.current || activeProfileIdRef.current !== capturedProfileId) return;
      saveLedgerState(stateRef.current, capturedProfileId, false);
    }, 450);
    return () => {
      if (saveDebounceTimerRef.current) {
        window.clearTimeout(saveDebounceTimerRef.current);
        saveDebounceTimerRef.current = null;
      }
    };
  }, [state, hydrated]);

  useEffect(() => {
    if (!hydrated) return;
    const flushNow = () => {
      if (switchingProfileRef.current) return;
      saveLedgerState(stateRef.current, activeProfileIdRef.current, true);
    };
    const onVis = () => {
      if (document.visibilityState === 'hidden') flushNow();
    };
    window.addEventListener('pagehide', flushNow);
    document.addEventListener('visibilitychange', onVis);
    return () => {
      window.removeEventListener('pagehide', flushNow);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [hydrated]);

  // 防抖 + 签名去重同步原生截屏配置与常用分类，配置/分类未变动时完全跳过 JNI 跨桥
  useEffect(() => {
    if (!hydrated) return;
    const timer = window.setTimeout(() => {
      const cur = stateRef.current;
      const cutoff = Date.now() - 90 * 86400_000;
      const freqMap = new Map<string, number>();
      cur.transactions.forEach((tx) => {
        if (!tx.deleted && tx.timestamp >= cutoff) {
          freqMap.set(tx.categoryId, (freqMap.get(tx.categoryId) || 0) + 1);
        }
      });
      const sortNames = (type: 'expense' | 'income') => {
        const list = cur.categories.filter((c) => c.type === type);
        return [...list]
          .sort((a, b) => (freqMap.get(b.id) || 0) - (freqMap.get(a.id) || 0))
          .map((c) => c.name);
      };

      const zhipuKey =
        cur.aiConfig.provider === 'zhipu' || isZhipuApiKey(cur.aiConfig.apiKey)
          ? sanitizeApiKey(cur.aiConfig.apiKey)
          : '';
      const expJson = JSON.stringify(sortNames('expense'));
      const incJson = JSON.stringify(sortNames('income'));
      const sig = `${cur.settings.screenshotWatchEnabled}|${cur.settings.deleteScreenshotDefault}|${zhipuKey}|${expJson}|${incJson}`;
      if (sig === lastCaptureConfigSigRef.current) return;
      lastCaptureConfigSigRef.current = sig;

      syncCaptureConfig({
        floatingEnabled: false,
        screenshotWatchEnabled: cur.settings.screenshotWatchEnabled,
        deleteScreenshotDefault: cur.settings.deleteScreenshotDefault,
        zhipuApiKey: zhipuKey,
        expenseCategoriesJson: expJson,
        incomeCategoriesJson: incJson,
      });
    }, 900);
    return () => window.clearTimeout(timer);
  }, [
    hydrated,
    state.settings.screenshotWatchEnabled,
    state.settings.deleteScreenshotDefault,
    state.aiConfig.provider,
    state.aiConfig.apiKey,
    state.categories,
    state.transactions.length,
  ]);

  const petVitals = useMemo(() => computePetVitals(state.pet), [state.pet]);
  const petNeedsAlert = petVitals.mood === 'weak' || petVitals.mood === 'dead';

  // 合并来自局域网伙伴的账单与成员信息（严苛校验：目标账本必须属于当前隐私空间、必须为共享账本、且 groupSecret 完全一致，彻底杜绝跨账号或伪造包串账！）
  const handleMergeSyncedTransactions = useCallback(
    (
      bookId: string,
      remoteTxs: Transaction[],
      peerNickname?: string,
      peerDeviceId?: string,
      groupSecret?: string
    ) => {
      if (isLockedRef.current || switchingProfileRef.current) return;
      if (!bookId || !Array.isArray(remoteTxs) || remoteTxs.length === 0) return;
      setState((prev) => {
        const targetBook = prev.books.find((b) => b.id === bookId && b.isShared);
        if (!targetBook) {
          // 当前隐私空间不存在该共享账本（例如属于另一个家庭账号的账本），直接拒收！
          return prev;
        }
        if (groupSecret !== undefined && targetBook.groupSecret !== groupSecret) {
          // 密钥不匹配，拒收防伪造/错绑串账！
          return prev;
        }
        const { merged, added, updated } = mergeSharedBookTransactions(
          prev.transactions,
          remoteTxs,
          bookId
        );
        let nextBooks = prev.books;
        if (peerDeviceId && peerNickname) {
          nextBooks = prev.books.map((b) => {
            if (b.id !== bookId) return b;
            if (b.members.some((m) => m.deviceId === peerDeviceId)) return b;
            return {
              ...b,
              members: [
                ...b.members,
                {
                  deviceId: peerDeviceId,
                  nickname: peerNickname,
                  role: 'member',
                  joinedAt: Date.now(),
                },
              ],
            };
          });
        }
        if (added > 0 || updated > 0) {
          showToast(`局域网同步完成：新增 ${added} 笔，更新 ${updated} 笔`);
        }
        return { ...prev, transactions: merged, books: nextBooks };
      });
    },
    [showToast]
  );

  // 批量离线解析原生捕获事件并去重入库（归入当前激活账本）
  const ingestRawEvents = useCallback(
    (events: RawCapturedEvent[], silentIfEmpty = true) => {
      if (events.length === 0) {
        if (!silentIfEmpty) showToast('暂未发现新的可解析交易记录');
        return;
      }
      const cur = stateRef.current;
      // 若用户在截屏悬浮窗「更多」里新建了自定义分类，自动永久加入分类库
      const newlyCreatedCats: Category[] = [];
      const workingCategories: Category[] = [...cur.categories];
      for (const ev of events) {
        if (ev.source === 'overlay_verified' && ev.verifiedCategoryName) {
          const catName = ev.verifiedCategoryName.trim();
          const txType = ev.verifiedType === 'income' ? 'income' : 'expense';
          if (
            catName &&
            !workingCategories.some((c) => c.type === txType && c.name === catName)
          ) {
            const newCat: Category = {
              id: `cat_custom_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
              name: catName,
              type: txType,
              icon: txType === 'income' ? 'Sparkles' : 'Tag',
              color: txType === 'income' ? '#10B981' : '#6366F1',
              isCustom: true,
            };
            workingCategories.push(newCat);
            newlyCreatedCats.push(newCat);
          }
        }
      }

      const candidates: ParsedCandidate[] = [];
      for (const ev of events) {
        const parsed = parseRawEventOffline(
          ev,
          cur.rules,
          cur.merchantMappings,
          workingCategories,
          cur.accounts
        );
        if (parsed) candidates.push(parsed);
      }

      if (candidates.length === 0) {
        if (!silentIfEmpty) showToast(`已扫描 ${events.length} 条消息，未发现新增动账记录`);
        return;
      }

      const now = Date.now();
      setState((prev) => {
        const currentBookId = prev.settings.activeBookId || PERSONAL_BOOK_ID;
        const mergedCats =
          newlyCreatedCats.length > 0
            ? [
                ...prev.categories,
                ...newlyCreatedCats.filter(
                  (nc) => !prev.categories.some((c) => c.type === nc.type && c.name === nc.name)
                ),
              ]
            : prev.categories;
        const { merged, addedCount, dedupedCount } = mergeTransactionsWithDedup(
          prev.transactions,
          candidates,
          prev.settings.dedupWindowSeconds,
          currentBookId
        );
        // 为新入库的交易打上当前账本与记账人标记
        const tagged = merged.map((tx) =>
          tx.bookId
            ? tx
            : {
                ...tx,
                bookId: currentBookId,
                authorDeviceId: prev.settings.deviceId,
                authorName: prev.settings.userNickname || '我',
              }
        );

        let nextPet = prev.pet;
        let bonusHint = '';
        if (addedCount > 0) {
          const petRes = grantDailyFoodOrReviveCheckIn(prev.pet, 'tx', now);
          nextPet = petRes.nextPet;
          if (petRes.mode === 'revive' && !petRes.alreadyDoneToday) {
            bonusHint = ` · 星石 ${petRes.reviveStreak}/${REVIVE_REQUIRED_DAYS}`;
          } else if (petRes.foodAdded > 0) {
            bonusHint = ` · ${prev.pet.name}+1粮`;
          }
        }
        if (addedCount > 0) {
          showToast(
            `自动入账 ${addedCount} 笔${dedupedCount > 0 ? `（去重 ${dedupedCount} 笔）` : ''}${bonusHint}`
          );
        } else if (!silentIfEmpty) {
          showToast(`发现 ${dedupedCount} 笔重复交易，已自动跳过`);
        }
        return { ...prev, categories: mergedCats, transactions: tagged, pet: nextPet };
      });
    },
    [showToast]
  );

  const ingestShortcutPayload = useCallback(
    (payload: ShortcutTransactionPayload) => {
      const cur = stateRef.current;
      const preferredCat = payload.categoryName
        ? cur.categories.find(
            (c) => c.type === payload.type && c.name.includes(payload.categoryName!)
          )?.id
        : undefined;
      const categoryId = matchCategoryOffline(
        `${payload.merchant} ${payload.note || ''}`,
        payload.type,
        cur.merchantMappings,
        cur.categories,
        preferredCat
      );
      const accountId = matchAccountOffline(
        payload.accountName || '',
        payload.accountName || '',
        cur.accounts,
        payload.accountName
      );

      const candidate: ParsedCandidate = {
        type: payload.type,
        amount: payload.amount,
        merchant: payload.merchant,
        categoryId,
        accountId,
        timestamp: payload.timestamp,
        source: 'shortcut',
        rawText: `URL Scheme: ${payload.merchant} ${payload.amount}`,
        matchedRuleName: '快捷指令',
      };

      const now = Date.now();
      setState((prev) => {
        const currentBookId = prev.settings.activeBookId || PERSONAL_BOOK_ID;
        const { merged, addedCount } = mergeTransactionsWithDedup(
          prev.transactions,
          [candidate],
          prev.settings.dedupWindowSeconds,
          currentBookId
        );
        const tagged = merged.map((tx) =>
          tx.bookId
            ? tx
            : {
                ...tx,
                bookId: currentBookId,
                authorDeviceId: prev.settings.deviceId,
                authorName: prev.settings.userNickname || '我',
              }
        );
        let nextPet = prev.pet;
        if (addedCount > 0) {
          nextPet = grantDailyFoodOrReviveCheckIn(prev.pet, 'tx', now).nextPet;
          showToast(
            `快捷指令已记账：${payload.merchant} ${
              payload.type === 'expense' ? '-' : '+'
            }${prev.settings.currencySymbol}${payload.amount.toFixed(2)}`
          );
        }
        return { ...prev, transactions: tagged, pet: nextPet };
      });
    },
    [showToast]
  );

  const refreshPermissions = useCallback(async () => {
    const status = await getNativePermissionStatus();
    setPermStatus(status);
  }, []);

  const syncPendingNative = useCallback(
    async (silentIfEmpty = false) => {
      // 锁屏期间或非主管理员的家人独立空间，暂停把机主手机的后台通知/短信写入当前账本，彻底防止隐私串号！
      if (isLockedRef.current || switchingProfileRef.current) return;
      if (
        privacyVaultRef.current.mode === 'multi_user' &&
        privacyVaultRef.current.profiles.length > 0 &&
        activeProfileIdRef.current !== DEFAULT_PROFILE_ID
      ) {
        return;
      }
      setSyncing(true);
      try {
        await refreshPermissions();
        const events = await consumePendingNativeEvents();
        ingestRawEvents(events, silentIfEmpty);

        // 同时消费局域网后台收到的增量同步数据（透传 groupSecret 供严苛校验，跨空间/伪造包一律拒收）
        const lanBatches = await consumeNativeLanIncomingSync();
        lanBatches.forEach((b) => {
          try {
            const parsed = JSON.parse(b.payloadJson) as LanSyncExchangePayload;
            if (parsed?.groupId && parsed?.groupSecret && Array.isArray(parsed.transactions)) {
              handleMergeSyncedTransactions(
                parsed.groupId,
                parsed.transactions,
                parsed.senderNickname,
                parsed.senderDeviceId,
                parsed.groupSecret
              );
            }
          } catch {
            // ignore
          }
        });
      } finally {
        setSyncing(false);
      }
    },
    [refreshPermissions, ingestRawEvents, handleMergeSyncedTransactions]
  );

  const handleScanRecentSms = useCallback(
    async (days?: number) => {
      const targetDays = days ?? stateRef.current.settings.defaultScanSmsDays;
      if (!permStatus.isNativeAndroid) {
        showToast('提示：在安卓真机安装 APK 后可直接扫描手机历史短信');
        switchTab('settings');
        return;
      }
      setSyncing(true);
      try {
        const pending = await consumePendingNativeEvents();
        const smsEvents = await scanRecentSmsNative(targetDays);
        ingestRawEvents([...pending, ...smsEvents], false);
      } catch {
        showToast('读取短信失败，请先在设置中授予短信读取权限');
      } finally {
        setSyncing(false);
      }
    },
    [permStatus.isNativeAndroid, ingestRawEvents, showToast, switchTab]
  );

  // iPhone 原生 Apple Vision 离线识别相册最新一张支付截屏并自动入账
  const handleScanLatestScreenshotIOS = useCallback(async () => {
    if (!isNativeMobile()) {
      showToast('请在 iPhone 或安卓手机上使用离线截屏识账');
      return;
    }
    setSyncing(true);
    try {
      await scanLatestScreenshotNow();
      const events = await consumePendingNativeEvents();
      ingestRawEvents(events, false);
    } catch (err) {
      showToast(err instanceof Error ? err.message : '未识别到有效账单截屏，请确认已授予相册读取权限');
    } finally {
      setSyncing(false);
    }
  }, [ingestRawEvents, showToast]);

  // 响应 iOS 快捷指令（Shortcuts）扩展动作：敲击背面两下截屏识账 & 快捷指令传 OCR 文本直记
  const handleShortcutAction = useCallback(
    (action: ShortcutActionPayload) => {
      if (action.kind === 'scan_latest') {
        void handleScanLatestScreenshotIOS();
        return;
      }
      if (action.kind === 'ocr_text') {
        const rawEv: RawCapturedEvent = {
          id: `ios_shortcut_ocr_${Date.now()}`,
          source: 'notification',
          packageOrSender: action.sourceLabel || 'iOS快捷指令OCR',
          title: '快捷指令离线识账',
          content: action.text,
          timestamp: Date.now(),
        };
        ingestRawEvents([rawEv], false);
      }
    },
    [handleScanLatestScreenshotIOS, ingestRawEvents]
  );

  const handleScanSmsInRange = useCallback(
    async (startDateKey: string, endDateKey: string) => {
      if (!permStatus.isNativeAndroid) {
        await syncPendingNative(false);
        return;
      }
      setSyncing(true);
      try {
        const pending = await consumePendingNativeEvents();
        const smsEvents = await scanSmsInRangeNative(startDateKey, endDateKey);
        const rangeLabel =
          startDateKey === endDateKey ? startDateKey : `${startDateKey} ~ ${endDateKey}`;
        if (pending.length === 0 && smsEvents.length === 0) {
          showToast(`${rangeLabel} 期间暂无可识别的动账短信`);
          return;
        }
        ingestRawEvents([...pending, ...smsEvents], false);
      } catch {
        showToast('读取该时段短信失败，请先在设置中授予短信读取权限');
      } finally {
        setSyncing(false);
      }
    },
    [permStatus.isNativeAndroid, syncPendingNative, ingestRawEvents, showToast]
  );

  // === 全自动国际实时汇率静默同步（启动、回前台、定时自动实时拉取，告别手动刷新！） ===
  const syncLiveRatesSilently = useCallback(async (force = false) => {
    if (fxSyncInFlightRef.current) return;
    const now = Date.now();
    if (!force && now - lastFxSyncAtRef.current < 55_000) return;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      setFxLiveStatus('offline');
      return;
    }
    fxSyncInFlightRef.current = true;
    setFxLiveStatus((prev) => (prev === 'live' ? 'live' : 'syncing'));
    try {
      const { rates, updatedAt } = await fetchLiveInternationalRates();
      lastFxSyncAtRef.current = updatedAt;
      setFxLiveStatus('live');
      setState((prev) => ({
        ...prev,
        settings: {
          ...prev.settings,
          fxRatesToUsd: { ...(prev.settings.fxRatesToUsd || {}), ...rates },
          fxUpdatedAt: updatedAt,
        },
      }));
    } catch {
      setFxLiveStatus('offline');
    } finally {
      fxSyncInFlightRef.current = false;
    }
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    void syncLiveRatesSilently(true);
    const fxTimer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void syncLiveRatesSilently(false);
      }
    }, 120_000);
    const onOnline = () => {
      void syncLiveRatesSilently(true);
    };
    window.addEventListener('online', onOnline);
    return () => {
      window.clearInterval(fxTimer);
      window.removeEventListener('online', onOnline);
    };
  }, [hydrated, syncLiveRatesSilently]);

  useEffect(() => {
    if (!hydrated) return;
    refreshPermissions();
    syncPendingNative(true);

    const dispose = bindNativeLifecycleListeners({
      onResume: () => {
        const latestDay = formatDateKey(Date.now());
        setTodayDateKey((prev) => (prev === latestDay ? prev : latestDay));
        refreshPermissions();
        void syncLiveRatesSilently(false);
        if (stateRef.current.settings.autoSyncOnResume) {
          syncPendingNative(true);
        }
        const s = stateRef.current.settings;
        const v = privacyVaultRef.current;
        const needResumeLock =
          (v.mode === 'multi_user' && v.profiles.length > 0) ||
          (v.mode === 'passcode' && Boolean(v.singlePasswordHash)) ||
          (s.biometricLockEnabled && s.biometricLockOnResume && isNativeMobile());
        if (
          needResumeLock &&
          !isAuthenticatingRef.current &&
          Date.now() - lastUnlockedAtRef.current > 3000
        ) {
          setIsLocked(true);
          if (v.mode !== 'multi_user' && s.biometricLockEnabled && isNativeMobile()) {
            window.setTimeout(() => {
              triggerBiometricUnlock();
            }, 200);
          }
        }
      },
      onShortcutPayload: ingestShortcutPayload,
      onShortcutAction: handleShortcutAction,
    });

    // 原生悬浮窗确认入账 / 短信 / 通知入队时实时拉取，前台零延迟可见
    const disposeEnqueued = bindNativeEventEnqueuedListener(() => {
      syncPendingNative(true);
    });

    // 每分钟检查一次跨午夜自然日变化，保证 Keep-Alive 保活后「今日」自动刷新
    const dayCheckTimer = window.setInterval(() => {
      const latestDay = formatDateKey(Date.now());
      setTodayDateKey((prev) => (prev === latestDay ? prev : latestDay));
    }, 60_000);

    return () => {
      dispose();
      disposeEnqueued();
      window.clearInterval(dayCheckTimer);
    };
  }, [
    hydrated,
    refreshPermissions,
    syncPendingNative,
    ingestShortcutPayload,
    handleShortcutAction,
    triggerBiometricUnlock,
    syncLiveRatesSilently,
  ]);

  const handleSaveTransaction = (
    payload: Omit<Transaction, 'id' | 'createdAt' | 'updatedAt'>,
    editingId?: string
  ) => {
    const now = Date.now();
    let toastSuffix = '';

    setState((prev) => {
      const currentBookId = prev.settings.activeBookId || PERSONAL_BOOK_ID;
      let nextTransactions: Transaction[];
      if (editingId) {
        nextTransactions = prev.transactions
          .map((t) =>
            t.id === editingId ? { ...t, ...payload, updatedAt: now } : t
          )
          .sort((a, b) => b.timestamp - a.timestamp);
      } else {
        const created: Transaction = {
          ...payload,
          id: `tx_${now}_${Math.random().toString(36).slice(2, 8)}`,
          bookId: currentBookId,
          authorDeviceId: prev.settings.deviceId,
          authorName: prev.settings.userNickname || '我',
          createdAt: now,
          updatedAt: now,
        };
        nextTransactions = [created, ...prev.transactions].sort(
          (a, b) => b.timestamp - a.timestamp
        );
      }

      let nextMappings = prev.merchantMappings;
      const mKey = payload.merchant.trim();
      if (
        prev.settings.autoLearnMerchant &&
        mKey.length >= 2 &&
        !/^(日常支出|日常收入|微信交易|支付宝交易|自动捕获交易)$/.test(mKey)
      ) {
        nextMappings = [
          ...prev.merchantMappings.filter(
            (m) => !(m.keyword.toLowerCase() === mKey.toLowerCase() && m.type === payload.type)
          ),
          { keyword: mKey, categoryId: payload.categoryId, type: payload.type },
        ];
      }

      let nextPet = prev.pet;
      // 每日记账首笔（或嗝屁后连续 5 天星石打卡）统一走硬核养成引擎
      if (!editingId) {
        const petRes = grantDailyFoodOrReviveCheckIn(prev.pet, 'tx', now);
        nextPet = petRes.nextPet;
        if (petRes.mode === 'revive' && !petRes.alreadyDoneToday) {
          toastSuffix = petRes.reviveCanUnlock
            ? ` · ✨ 5/5 唤醒星石已集齐！快去唤醒「${prev.pet.name}」`
            : ` · ⭐ 唤醒星石 ${petRes.reviveStreak}/${REVIVE_REQUIRED_DAYS} 天已点亮`;
        } else if (petRes.foodAdded > 0) {
          toastSuffix = ` · 今日首记奖励 +1 份口粮 🦴`;
        } else if (petRes.bagFull) {
          toastSuffix = ` · 口粮背包已满(2/2)，改赠 +10 时光币`;
        }
      }

      return {
        ...prev,
        transactions: nextTransactions,
        merchantMappings: nextMappings,
        pet: nextPet,
      };
    });

    hapticSuccess();
    showToast(editingId ? '交易记录已更新' : `已离线保存记账${toastSuffix}`);
  };

  const handleDeleteTransaction = (id: string) => {
    const now = Date.now();
    setState((prev) => {
      const target = prev.transactions.find((t) => t.id === id);
      const isSharedTx = target && (target.bookId || PERSONAL_BOOK_ID) !== PERSONAL_BOOK_ID;
      // 多人账本采用软删除以便局域网双向同步把删除同步给家人；个人账本直接物理删除
      const nextTransactions = isSharedTx
        ? prev.transactions.map((t) =>
            t.id === id ? { ...t, deleted: true, updatedAt: now } : t
          )
        : prev.transactions.filter((t) => t.id !== id);
      return { ...prev, transactions: nextTransactions };
    });
    showToast('已删除该笔记录');
  };

  const handleBatchDeleteTransactions = useCallback(
    (ids: string[]) => {
      if (ids.length === 0) return;
      const idSet = new Set(ids);
      const now = Date.now();
      let deletedCount = 0;
      setState((prev) => {
        const nextTransactions: Transaction[] = [];
        for (const t of prev.transactions) {
          if (!idSet.has(t.id)) {
            nextTransactions.push(t);
            continue;
          }
          deletedCount += 1;
          const isSharedTx = (t.bookId || PERSONAL_BOOK_ID) !== PERSONAL_BOOK_ID;
          if (isSharedTx) {
            nextTransactions.push({ ...t, deleted: true, updatedAt: now });
          }
        }
        return { ...prev, transactions: nextTransactions };
      });
      hapticSuccess();
      showToast(`已批量删除 ${deletedCount || ids.length} 笔账单`);
    },
    [showToast]
  );

  const handleAddCategory = (cat: Omit<Category, 'id'>): Category => {
    const created: Category = {
      ...cat,
      id: `cat_custom_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    };
    setState((prev) => ({
      ...prev,
      categories: [...prev.categories, created],
    }));
    return created;
  };

  const handleAddAccount = (acc: Omit<Account, 'id'>): Account => {
    const created: Account = {
      ...acc,
      id: `acc_custom_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    };
    setState((prev) => ({
      ...prev,
      accounts: [...prev.accounts, created],
    }));
    return created;
  };

  const handleSaveDailyNote = (note: DailyReviewNote) => {
    setState((prev) => ({
      ...prev,
      dailyNotes: {
        ...prev.dailyNotes,
        [note.dateKey]: note,
      },
    }));
  };

  const handleDeleteDailyNote = (dateKey: string) => {
    setState((prev) => {
      const next = { ...prev.dailyNotes };
      delete next[dateKey];
      return {
        ...prev,
        dailyNotes: next,
      };
    });
  };

  const handleSaveDiaryEntry = (entry: DiaryEntry) => {
    setState((prev) => ({
      ...prev,
      diaryEntries: {
        ...prev.diaryEntries,
        [entry.dateKey]: entry,
      },
    }));
  };

  const handleDeleteDiaryEntry = (dateKey: string) => {
    setState((prev) => {
      const next = { ...prev.diaryEntries };
      delete next[dateKey];
      return {
        ...prev,
        diaryEntries: next,
      };
    });
  };

  const handleAddSchedule = async (
    draft: Omit<ScheduleItem, 'id' | 'createdAt' | 'updatedAt'>
  ) => {
    const now = Date.now();
    const created: ScheduleItem = {
      ...draft,
      id: `sch_${now}_${Math.random().toString(36).slice(2, 7)}`,
      createdAt: now,
      updatedAt: now,
    };

    setState((prev) => ({
      ...prev,
      schedules: [...prev.schedules, created],
    }));

    if (created.remindMode !== 'none') {
      const triggerAtMs = computeScheduleTriggerAtMs(
        created.dateKey,
        created.timeStr,
        created.remindBeforeMinutes
      );
      if (triggerAtMs <= Date.now() + 1000) {
        showToast('行程已保存（所选提醒时刻早于当前时间，未设定闹钟）');
        return;
      }

      const granted = await requestPostNotificationPermissionNative();
      if (!granted) {
        showToast('行程已保存，请在手机设置中开启「通知权限」以准时提醒');
        return;
      }

      const isAlarm = created.remindMode === 'alarm';
      const leadLabel =
        created.remindBeforeMinutes > 0
          ? `提前 ${created.remindBeforeMinutes} 分钟`
          : '准点';
      const bodyParts = [`${created.dateKey} ${created.timeStr}`];
      if (created.note) bodyParts.push(created.note);

      const ok = await scheduleReminderNative({
        id: created.id,
        title: created.title,
        body: bodyParts.join(' · '),
        triggerAtMs,
        isAlarm,
      });

      if (ok) {
        showToast(
          isAlarm
            ? `已添加行程并设定响铃闹钟（${leadLabel}）`
            : `已添加行程并设定通知提醒（${leadLabel}）`
        );
      } else {
        showToast('行程已保存，但系统提醒注册失败，请检查闹钟权限');
      }
    } else {
      showToast('已记录到时光日历');
    }
  };

  const handleToggleSchedule = async (id: string) => {
    const target = stateRef.current.schedules.find((s) => s.id === id);
    if (!target) return;
    const nextCompleted = !target.completed;

    setState((prev) => ({
      ...prev,
      schedules: prev.schedules.map((s) =>
        s.id === id ? { ...s, completed: nextCompleted, updatedAt: Date.now() } : s
      ),
    }));

    if (nextCompleted) {
      await cancelReminderNative(id);
    } else if (target.remindMode !== 'none') {
      const triggerAtMs = computeScheduleTriggerAtMs(
        target.dateKey,
        target.timeStr,
        target.remindBeforeMinutes
      );
      if (triggerAtMs > Date.now() + 1000) {
        const isAlarm = target.remindMode === 'alarm';
        const bodyParts = [`${target.dateKey} ${target.timeStr}`];
        if (target.note) bodyParts.push(target.note);
        await scheduleReminderNative({
          id: target.id,
          title: target.title,
          body: bodyParts.join(' · '),
          triggerAtMs,
          isAlarm,
        });
      }
    }
  };

  const handleDeleteSchedule = async (id: string) => {
    await cancelReminderNative(id);
    setState((prev) => ({
      ...prev,
      schedules: prev.schedules.filter((s) => s.id !== id),
    }));
    showToast('已删除该条行程并取消提醒');
  };

  const handleUpdateAiConfig = (patch: Partial<AiConfig>) => {
    setState((prev) => ({
      ...prev,
      aiConfig: { ...prev.aiConfig, ...patch },
    }));
  };

  const handleSaveAiReview = (review: SavedAiReview) => {
    const todayKey = formatDateKey(Date.now());
    setState((prev) => {
      const alreadyHadForDate = Boolean(prev.aiReviews[review.dateKey]);
      const rewardCoins = !alreadyHadForDate && review.dateKey === todayKey ? 6 : 0;
      return {
        ...prev,
        aiReviews: {
          ...prev.aiReviews,
          [review.dateKey]: review,
        },
        pet:
          rewardCoins > 0
            ? {
                ...prev.pet,
                coins: (prev.pet.coins ?? 40) + rewardCoins,
                exp: (prev.pet.exp || 0) + 10,
              }
            : prev.pet,
      };
    });
  };

  const handleDeleteAiReview = (dateKey: string) => {
    setState((prev) => {
      const next = { ...prev.aiReviews };
      delete next[dateKey];
      return { ...prev, aiReviews: next };
    });
  };

  const handleUpdatePet = (updater: (prev: PetState) => PetState) => {
    setState((prev) => ({
      ...prev,
      pet: updater(prev.pet),
    }));
  };

  const handleUpdateSettings = (patch: Partial<AppSettings>) => {
    setState((prev) => ({
      ...prev,
      settings: { ...prev.settings, ...patch },
    }));
  };

  const handleImportCsvFile = async (file: File) => {
    try {
      const cur = stateRef.current;
      const res = await parseMultiFormatBillFile(
        file,
        cur.merchantMappings,
        cur.categories,
        cur.accounts,
        cur.settings.primaryCurrency || 'CNY'
      );
      if (res.candidates.length === 0) {
        showToast('文件中未解析到有效收支记录，请核对表头或换 CSV/Excel 格式');
        return;
      }
      setState((prev) => {
        const currentBookId = prev.settings.activeBookId || PERSONAL_BOOK_ID;
        const { merged, addedCount, dedupedCount } = mergeTransactionsWithDedup(
          prev.transactions,
          res.candidates,
          prev.settings.dedupWindowSeconds,
          currentBookId
        );
        const tagged = merged.map((tx) =>
          tx.bookId
            ? tx
            : {
                ...tx,
                bookId: currentBookId,
                authorDeviceId: prev.settings.deviceId,
                authorName: prev.settings.userNickname || '我',
              }
        );
        showToast(
          `已识别「${res.detectedSource}」：新增 ${addedCount} 笔${dedupedCount > 0 ? `，自动去重 ${dedupedCount} 笔` : ''}`
        );
        return { ...prev, transactions: tagged };
      });
    } catch (err) {
      showToast(err instanceof Error ? err.message : '账单导入失败');
    }
  };

  // === 外币结汇转入本币账户 ===
  const handleSettleForeignToPrimary = useCallback(
    (params: {
      fromCurrency: CurrencyCode;
      fromAmount: number;
      rate: number;
      targetAccountId: string;
      note?: string;
    }) => {
      const cur = stateRef.current;
      const toCurrency: CurrencyCode = cur.settings.primaryCurrency || 'CNY';
      const targetAcc =
        cur.accounts.find((a) => a.id === params.targetAccountId) || cur.accounts[0];
      const expCat =
        cur.categories.find((c) => c.type === 'expense' && c.id === 'exp_other') ||
        cur.categories.find((c) => c.type === 'expense');
      const incCat =
        cur.categories.find((c) => c.type === 'income' && c.id === 'inc_invest') ||
        cur.categories.find((c) => c.type === 'income');

      const { outTx, inTx, convertedAmount } = buildForeignToPrimarySettlementPair({
        bookId: cur.settings.activeBookId || PERSONAL_BOOK_ID,
        fromCurrency: params.fromCurrency,
        fromAmount: params.fromAmount,
        toCurrency,
        rate: params.rate,
        targetAccountId: targetAcc?.id || 'acc_bank',
        targetAccountName: targetAcc?.name || '储蓄卡',
        expenseCategoryId: expCat?.id || 'exp_other',
        incomeCategoryId: incCat?.id || 'inc_other',
        authorName: cur.settings.userNickname || '我',
        authorDeviceId: cur.settings.deviceId,
        note: params.note,
      });

      setState((prev) => ({
        ...prev,
        transactions: [inTx, outTx, ...prev.transactions].sort(
          (a, b) => b.timestamp - a.timestamp
        ),
      }));

      const fromMeta = getCurrencyMeta(params.fromCurrency);
      const toMeta = getCurrencyMeta(toCurrency);
      showToast(
        `结汇成功：${fromMeta.symbol}${params.fromAmount.toFixed(2)} 已转入「${targetAcc?.name || '本币账户'}」+${toMeta.symbol}${convertedAmount.toFixed(2)}`
      );
    },
    [showToast]
  );

  // === 定期账单管理回调 ===
  const handleSaveRecurringRule = useCallback(
    (ruleData: Omit<RecurringRule, 'id' | 'createdAt' | 'updatedAt'>, editingId?: string) => {
      const now = Date.now();
      setState((prev) => {
        const nextRules = editingId
          ? prev.recurringRules.map((r) =>
              r.id === editingId ? { ...r, ...ruleData, updatedAt: now } : r
            )
          : [
              {
                ...ruleData,
                id: `rec_${now}_${Math.random().toString(36).slice(2, 6)}`,
                createdAt: now,
                updatedAt: now,
              },
              ...prev.recurringRules,
            ];
        return runRecurringMaterialization({ ...prev, recurringRules: nextRules });
      });
      showToast(`已保存定期账单「${ruleData.name}」`);
    },
    [runRecurringMaterialization, showToast]
  );

  const handleToggleRecurringRule = useCallback((ruleId: string) => {
    setState((prev) => ({
      ...prev,
      recurringRules: prev.recurringRules.map((r) =>
        r.id === ruleId ? { ...r, enabled: !r.enabled, updatedAt: Date.now() } : r
      ),
    }));
  }, []);

  const handleDeleteRecurringRule = useCallback(
    (ruleId: string) => {
      setState((prev) => ({
        ...prev,
        recurringRules: prev.recurringRules.filter((r) => r.id !== ruleId),
      }));
      showToast('已删除定期账单');
    },
    [showToast]
  );

  const handleTriggerRecurringNow = useCallback(
    (rule: RecurringRule) => {
      const now = Date.now();
      const created: Transaction = {
        id: `rec_manual_${now}_${Math.random().toString(36).slice(2, 6)}`,
        bookId: rule.bookId,
        type: rule.type,
        amount: rule.amount,
        currency: rule.currency || stateRef.current.settings.primaryCurrency || 'CNY',
        categoryId: rule.categoryId,
        accountId: rule.accountId,
        merchant: rule.merchant || rule.name,
        note: rule.note ? `[定期手动] ${rule.note}` : `[定期手动] ${rule.name}`,
        timestamp: now,
        source: 'recurring',
        authorName: stateRef.current.settings.userNickname || '我',
        authorDeviceId: stateRef.current.settings.deviceId,
        createdAt: now,
        updatedAt: now,
      };
      setState((prev) => ({
        ...prev,
        transactions: [created, ...prev.transactions].sort((a, b) => b.timestamp - a.timestamp),
      }));
      const sym = getCurrencyMeta(created.currency).symbol;
      showToast(
        `已立即记入「${rule.name}」${rule.type === 'expense' ? '-' : '+'}${sym}${rule.amount.toFixed(2)}`
      );
    },
    [showToast]
  );

  // === 原子安全切换隐私空间事务：立即落盘旧空间 + 阻断串写 + 重置全部页面内存态 ===
  const performAtomicProfileSwitch = useCallback(
    async (targetProfileId: string, profileMeta?: PrivacyAccountProfile) => {
      switchingProfileRef.current = true;
      if (saveDebounceTimerRef.current) {
        window.clearTimeout(saveDebounceTimerRef.current);
        saveDebounceTimerRef.current = null;
      }
      try {
        // 切换隐私空间前强制关闭原生局域网广播/同步服务，防止旧账号在后台继续广播或接收同步包
        void stopNativeLanServer();
        // 先将旧空间强制同步落盘（IDB + localStorage 镜像），彻底防串号
        await saveLedgerState(stateRef.current, activeProfileIdRef.current, true);
        // 关闭全部打开的业务弹窗并复位 Tab，防止前一个家人的草稿或搜索残留
        setSheetOpen(false);
        setBookModalOpen(false);
        setRecurringModalOpen(false);
        setExportModalOpen(false);
        setPrivacyModalOpen(false);
        setEditingTx(null);
        setActiveTab('home');
        setMountedTabs({
          home: true,
          stats: false,
          review: false,
          pet: false,
          settings: false,
        });
        await loadAndActivateProfile(targetProfileId, false, profileMeta);
      } finally {
        switchingProfileRef.current = false;
      }
    },
    [loadAndActivateProfile]
  );

  // === 自定义密码 & 家庭多账号独立空间解锁回调 ===
  const handleUnlockSinglePassword = useCallback(async (password: string) => {
    const res = await verifySinglePasscode(privacyVaultRef.current, password);
    setPrivacyVault(res.vault);
    if (res.ok) {
      lastUnlockedAtRef.current = Date.now();
      setIsLocked(false);
      setBioError(null);
    } else {
      setBioError(res.error || '密码不正确');
    }
  }, []);

  const handleUnlockMultiUser = useCallback(
    async (username: string, password: string) => {
      const res = await authenticateMultiUserAccount(privacyVaultRef.current, username, password);
      setPrivacyVault(res.vault);
      if (res.ok && res.profile) {
        await performAtomicProfileSwitch(res.profile.id, res.profile);
        lastUnlockedAtRef.current = Date.now();
        setIsLocked(false);
        setBioError(null);
        showToast(`欢迎回来，${res.profile.displayName}（已进入专属隐私空间）`);
      } else {
        setBioError(res.error || '账号名或密码不正确');
      }
    },
    [performAtomicProfileSwitch, showToast]
  );

  const handleSwitchToProfileDirect = useCallback(
    async (profile: PrivacyAccountProfile, nextVault: PrivacyVaultConfig) => {
      setPrivacyVault(nextVault);
      await performAtomicProfileSwitch(profile.id, profile);
      lastUnlockedAtRef.current = Date.now();
      showToast(`已切换至「${profile.displayName}」的独立隐私空间`);
    },
    [performAtomicProfileSwitch, showToast]
  );

  const handleDisableMultiUserAndRestorePrimary = useCallback(
    async (nextVault: PrivacyVaultConfig) => {
      setPrivacyVault(nextVault);
      if (activeProfileIdRef.current !== DEFAULT_PROFILE_ID) {
        await performAtomicProfileSwitch(DEFAULT_PROFILE_ID);
      }
    },
    [performAtomicProfileSwitch]
  );

  const handleLockAndSwitchAccount = useCallback(async () => {
    void stopNativeLanServer();
    if (saveDebounceTimerRef.current) {
      window.clearTimeout(saveDebounceTimerRef.current);
      saveDebounceTimerRef.current = null;
    }
    await saveLedgerState(stateRef.current, activeProfileIdRef.current, true);
    setSheetOpen(false);
    setBookModalOpen(false);
    setRecurringModalOpen(false);
    setExportModalOpen(false);
    setPrivacyModalOpen(false);
    setBioError(null);
    setIsLocked(true);
  }, []);

  // === 设置顶栏「个人名片（头像/昵称/签名）」保存：同步当前空间、多人账本称呼及多账号 Profile ===
  const handleUpdateUserProfile = useCallback(
    (patch: { userNickname: string; userAvatar: string; userBio: string }) => {
      setState((prev) => ({
        ...prev,
        settings: {
          ...prev.settings,
          userNickname: patch.userNickname,
          userAvatar: patch.userAvatar,
          userBio: patch.userBio,
        },
        books: prev.books.map((b) => ({
          ...b,
          members: b.members.map((m) =>
            m.deviceId === prev.settings.deviceId
              ? { ...m, nickname: patch.userNickname }
              : m
          ),
        })),
      }));
      const curVault = privacyVaultRef.current;
      if (curVault.profiles.some((p) => p.id === activeProfileIdRef.current)) {
        const nextVault = updatePrivacyProfileInfo(curVault, activeProfileIdRef.current, {
          displayName: patch.userNickname,
          avatar: patch.userAvatar,
          bio: patch.userBio,
        });
        setPrivacyVault(nextVault);
      }
      showToast('个人名片与头像已保存 ✨');
    },
    [showToast]
  );

  const openSettingsSection = useCallback(
    (section: SettingsSectionKey) => {
      setSettingsOpenTarget({ section, nonce: Date.now() });
      switchTab('settings');
    },
    [switchTab]
  );

  // === 互动新手指南「立刻去试试」直达路由 ===
  const handleGuideJump = useCallback(
    (target: GuideJumpTarget) => {
      if (target === 'auto') {
        openSettingsSection('auto');
      } else if (target === 'language') {
        openSettingsSection('language');
      } else if (target === 'theme') {
        openSettingsSection('theme');
      } else if (target === 'privacy') {
        switchTab('settings');
        setPrivacyModalOpen(true);
      } else if (target === 'recurring') {
        switchTab('home');
        setRecurringModalOpen(true);
      } else if (target === 'stats') {
        switchTab('home');
        setEditingTx(null);
        setSheetOpen(true);
      } else if (target === 'diary') {
        setReviewSubTarget({ mode: 'diary', nonce: Date.now() });
        switchTab('review');
      } else if (target === 'pet') {
        switchTab('pet');
      }
    },
    [openSettingsSection, switchTab]
  );

  // === 每晚自动滚动备份：先写当晚新备份并验真，成功后再自动清理前一晚旧备份 ===
  const checkAndRunAutoDailyBackup = useCallback(async () => {
    if (!hydrated || isLockedRef.current || switchingProfileRef.current || dailyBackupRunningRef.current) {
      return;
    }
    const curState = stateRef.current;
    const pid = activeProfileIdRef.current;
    const hasData =
      curState.transactions.some((t) => !t.deleted) ||
      Object.keys(curState.diaryEntries || {}).length > 0 ||
      Object.keys(curState.dailyNotes || {}).length > 0 ||
      curState.schedules.length > 0;
    const latest = await getLatestDailyBackupSummary(pid);
    const check = shouldTriggerAutoDailyBackup({
      enabled: curState.settings.dailyBackupEnabled !== false,
      triggerHour: curState.settings.dailyBackupHour ?? 21,
      latestSummary: latest,
      hasAnyUserData: hasData,
    });
    if (!check.shouldRun) {
      setDailyBackupSummary(latest);
      return;
    }
    dailyBackupRunningRef.current = true;
    try {
      const res = await performRollingDailyBackup({
        state: curState,
        profileId: pid,
        targetDateKey: check.targetDateKey,
      });
      if (res.ok && res.summary && activeProfileIdRef.current === pid) {
        setDailyBackupSummary(res.summary);
      }
    } finally {
      dailyBackupRunningRef.current = false;
    }
  }, [hydrated]);

  useEffect(() => {
    if (!hydrated) return;
    const initTimer = window.setTimeout(() => {
      void checkAndRunAutoDailyBackup();
    }, 2500);
    const interval = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void checkAndRunAutoDailyBackup();
      }
    }, 15 * 60_000);
    const onVisCheck = () => {
      if (document.visibilityState === 'visible') {
        void checkAndRunAutoDailyBackup();
      }
    };
    document.addEventListener('visibilitychange', onVisCheck);
    return () => {
      window.clearTimeout(initTimer);
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisCheck);
    };
  }, [hydrated, activeProfileId, checkAndRunAutoDailyBackup]);

  const handleRunDailyBackupNow = useCallback(async () => {
    const pid = activeProfileIdRef.current;
    const res = await performRollingDailyBackup({
      state: stateRef.current,
      profileId: pid,
      targetDateKey: formatDateKey(Date.now()),
    });
    if (res.ok && res.summary) {
      setDailyBackupSummary(res.summary);
      showToast(
        res.clearedOldDateKey
          ? `已完成今日备份（${res.summary.txCount} 笔账单），并自动清理了 ${res.clearedOldDateKey} 旧备份`
          : `已完成今日滚动备份（${res.summary.txCount} 笔账单 · ${res.summary.diaryCount} 篇日记）`
      );
    } else {
      showToast('备份写入失败，请检查手机剩余存储空间');
    }
  }, [showToast]);

  const handleExportDailyBackup = useCallback(async () => {
    const record = await loadLatestDailyBackupRecord(activeProfileIdRef.current);
    if (!record?.payload) {
      showToast('当前空间还没有已保存的每日备份');
      return;
    }
    const filename = `timebook-daily-backup-${record.backupDateKey}.json`;
    downloadTextFile(filename, JSON.stringify(record.payload, null, 2));
    showToast(`已导出 ${record.backupDateKey} 每日备份文件`);
  }, [showToast]);

  const handleRestoreDailyBackup = useCallback(async () => {
    const record = await loadLatestDailyBackupRecord(activeProfileIdRef.current);
    if (!record?.payload) {
      showToast('未找到可恢复的每日备份');
      return;
    }
    try {
      const restored = parseBackupPayload(JSON.stringify(record.payload));
      setState(restored);
      await saveLedgerState(restored, activeProfileIdRef.current, true);
      showToast(
        `已恢复 ${record.backupDateKey} 每日备份（${restored.transactions.length} 笔账单 · ${Object.keys(restored.diaryEntries || {}).length} 篇日记）`
      );
    } catch {
      showToast('每日备份解析失败');
    }
  }, [showToast]);

  const handleClearDailyBackup = useCallback(async () => {
    await purgeProfileDailyBackup(activeProfileIdRef.current);
    setDailyBackupSummary(null);
    showToast('已清除当前账号的每日自动备份');
  }, [showToast]);

  const handleExportBackup = () => {
    const payload = buildBackupPayload(stateRef.current);
    const filename = `neon-ledger-backup-${new Date().toISOString().slice(0, 10)}.json`;
    downloadTextFile(filename, JSON.stringify(payload, null, 2));
    showToast('已导出全量离线备份文件');
  };

  const handleImportBackup = async (file: File) => {
    try {
      const text = await file.text();
      const restored = parseBackupPayload(text);
      setState(restored);
      showToast(`已恢复备份，共 ${restored.transactions.length} 笔流水`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : '备份文件解析失败');
    }
  };

  const handleSimulateParsedCommit = (rawText: string, sender: string) => {
    ingestRawEvents(
      [
        {
          id: `sim_${Date.now()}`,
          source: 'sms',
          packageOrSender: sender,
          content: rawText,
          timestamp: Date.now(),
        },
      ],
      false
    );
  };

  const navItems = useMemo<
    Array<{
      id: TabId;
      label: string;
      icon: React.ComponentType<{ size?: number }>;
      alertDot?: boolean;
    }>
  >(
    () => [
      { id: 'home', label: translate(activeLanguage, 'nav.home'), icon: WalletCards },
      { id: 'stats', label: translate(activeLanguage, 'nav.stats'), icon: Activity },
      { id: 'review', label: translate(activeLanguage, 'nav.review'), icon: CalendarDays },
      { id: 'pet', label: translate(activeLanguage, 'nav.pet'), icon: Cat, alertDot: petNeedsAlert },
      { id: 'settings', label: translate(activeLanguage, 'nav.settings'), icon: Settings },
    ],
    [petNeedsAlert, activeLanguage]
  );

  const handleLoadDemoData = useCallback(() => {
    const bookId = stateRef.current.settings.activeBookId || PERSONAL_BOOK_ID;
    const demoTxs = generateDemoTransactions();
    const demoDiaries = generateDemoDiaryEntries();
    const demoNotes = generateDemoDailyNotes();
    const demoScheds = generateDemoSchedules();
    const hadBackup = Boolean(stateRef.current.demoBackupSnapshot);

    setState((prev) => {
      // 若尚未处于体验模式，先将用户真实原数据完整拍快照，支持随时 100% 无损撤销恢复！
      const backupSnapshot = prev.demoBackupSnapshot || {
        savedAt: Date.now(),
        bookId,
        transactions: prev.transactions.filter((t) => (t.bookId || PERSONAL_BOOK_ID) === bookId),
        diaryEntries: { ...prev.diaryEntries },
        dailyNotes: { ...prev.dailyNotes },
        schedules: [...prev.schedules],
      };

      return {
        ...prev,
        demoBackupSnapshot: backupSnapshot,
        transactions: [
          ...prev.transactions.filter((t) => (t.bookId || PERSONAL_BOOK_ID) !== bookId),
          ...demoTxs.map((t) => ({
            ...t,
            bookId,
            authorName: prev.settings.userNickname || '我',
            authorDeviceId: prev.settings.deviceId,
          })),
        ],
        diaryEntries: {
          ...prev.diaryEntries,
          ...demoDiaries,
        },
        dailyNotes: {
          ...prev.dailyNotes,
          ...demoNotes,
        },
        schedules: [
          ...demoScheds,
          ...prev.schedules.filter((s) => !s.id.startsWith('demo_sched_')),
        ],
      };
    });

    showToast(
      hadBackup
        ? '已刷新体验账单与 4 篇图文手绘日记（原数据备份仍在）'
        : '已填入体验账单和 4 篇图文日记（已备份原数据，随时可一键撤销恢复）'
    );
  }, [showToast]);

  const handleRestoreDemoBackup = useCallback(() => {
    const snap = stateRef.current.demoBackupSnapshot;
    if (!snap) {
      showToast('当前没有可撤销的体验备份');
      return;
    }
    setState((prev) => {
      const targetBookId = snap.bookId || PERSONAL_BOOK_ID;
      return {
        ...prev,
        demoBackupSnapshot: null,
        transactions: [
          ...prev.transactions.filter((t) => (t.bookId || PERSONAL_BOOK_ID) !== targetBookId),
          ...snap.transactions,
        ],
        diaryEntries: { ...snap.diaryEntries },
        dailyNotes: { ...snap.dailyNotes },
        schedules: [...snap.schedules],
      };
    });
    showToast('已撤销体验数据，完整恢复你原来的账单与日记 ✨');
  }, [showToast]);

  const demoBackupSummary = useMemo(() => {
    const snap = state.demoBackupSnapshot;
    if (!snap) return undefined;
    const txCount = snap.transactions.filter((t) => !t.deleted).length;
    const diaryCount = Object.keys(snap.diaryEntries || {}).length;
    return `已安全备份你原来的 ${txCount} 笔账单和 ${diaryCount} 篇日记`;
  }, [state.demoBackupSnapshot]);

  return (
    <I18nProvider lang={activeLanguage}>
    <div className="app-shell">
      <ThemeDecorOverlay
        themeId={activeCustomTheme ? activeCustomTheme.decorStyle : state.settings.themeId}
      />
      {toast &&
        (typeof document !== 'undefined'
          ? createPortal(<div className="toast-banner">{toast}</div>, document.body)
          : <div className="toast-banner">{toast}</div>)}

      {/* 挂 key={activeProfileId}：每次切换家庭成员空间彻底重建所有视图内存态，锁屏期间隐藏底层 DOM 防止泄露或穿透 */}
      <main
        key={activeProfileId}
        ref={mainScrollRef}
        className="scroll-container"
        aria-hidden={isLocked}
        style={isLocked ? { visibility: 'hidden', pointerEvents: 'none' } : undefined}
      >
        {mountedTabs.home && activeBook && (
          <div className={activeTab === 'home' ? 'tab-pane-active' : 'tab-pane-hidden'}>
            <HomeView
              isActive={activeTab === 'home'}
              todayDateKey={todayDateKey}
              transactions={activeBookTransactions}
              activeBook={activeBook}
              categories={state.categories}
              accounts={state.accounts}
              dailyNotes={state.dailyNotes}
              schedules={state.schedules}
              recurringRules={state.recurringRules}
              aiReviews={state.aiReviews}
              settings={state.settings}
              permStatus={permStatus}
              syncing={syncing}
              onScanSmsRange={handleScanSmsInRange}
              onSyncPendingEvents={() => syncPendingNative(false)}
              onScanLatestScreenshotIOS={handleScanLatestScreenshotIOS}
              onImportCsvFile={handleImportCsvFile}
              onEditTransaction={(tx) => {
                setEditingTx(tx);
                setSheetOpen(true);
              }}
              onBatchDeleteTransactions={handleBatchDeleteTransactions}
              onOpenAutoSettings={() => openSettingsSection('auto')}
              onOpenBookModal={() => setBookModalOpen(true)}
              onOpenGuide={() => setOnboardingOpen(true)}
              hasDemoBackup={Boolean(state.demoBackupSnapshot)}
              onRestoreDemoBackup={handleRestoreDemoBackup}
              foreignBuckets={activeBookForeignBuckets}
              fxLiveStatus={fxLiveStatus}
              onSettleForeignToPrimary={handleSettleForeignToPrimary}
              recurringCount={
                state.recurringRules.filter(
                  (r) => r.enabled && r.bookId === (activeBook?.id || PERSONAL_BOOK_ID)
                ).length
              }
              onOpenRecurringModal={() => setRecurringModalOpen(true)}
              onTriggerRecurringNow={handleTriggerRecurringNow}
              onOpenExportModal={() => setExportModalOpen(true)}
            />
          </div>
        )}

        {mountedTabs.stats && (
          <div className={activeTab === 'stats' ? 'tab-pane-active' : 'tab-pane-hidden'}>
            <StatsView
              isActive={activeTab === 'stats'}
              transactions={activeBookPrimaryTransactions}
              categories={state.categories}
              accounts={state.accounts}
              dailyNotes={state.dailyNotes}
              schedules={state.schedules}
              aiReviews={state.aiReviews}
              settings={state.settings}
              onEditTransaction={(tx) => {
                setEditingTx(tx);
                setSheetOpen(true);
              }}
            />
          </div>
        )}

        {mountedTabs.review && (
          <div className={activeTab === 'review' ? 'tab-pane-active' : 'tab-pane-hidden'}>
            <ReviewView
              isActive={activeTab === 'review'}
              transactions={activeBookPrimaryTransactions}
              categories={state.categories}
              accounts={state.accounts}
              dailyNotes={state.dailyNotes}
              diaryEntries={state.diaryEntries}
              schedules={state.schedules}
              aiReviews={state.aiReviews}
              aiConfig={state.aiConfig}
              settings={state.settings}
              initialSubMode={reviewSubTarget?.mode}
              initialSubNonce={reviewSubTarget?.nonce}
              initialAiDateKey={reviewSubTarget?.dateKey}
              initialAiScope={reviewSubTarget?.scope}
              onSaveDailyNote={handleSaveDailyNote}
              onDeleteDailyNote={handleDeleteDailyNote}
              onSaveDiaryEntry={handleSaveDiaryEntry}
              onDeleteDiaryEntry={handleDeleteDiaryEntry}
              onUpdateDiaryFont={(fontId) => handleUpdateSettings({ diaryFontId: fontId })}
              onAddCustomDiaryTag={(tag) =>
                setState((prev) => {
                  const cur = prev.settings.customDiaryTags || [];
                  if (cur.includes(tag)) return prev;
                  return {
                    ...prev,
                    settings: {
                      ...prev.settings,
                      customDiaryTags: [tag, ...cur],
                    },
                  };
                })
              }
              onRemoveCustomDiaryTag={(tag) =>
                setState((prev) => ({
                  ...prev,
                  settings: {
                    ...prev.settings,
                    customDiaryTags: (prev.settings.customDiaryTags || []).filter((t) => t !== tag),
                  },
                }))
              }
              onUpdateDiaryChapters={(chapters: DiaryChapter[]) =>
                handleUpdateSettings({ diaryChapters: chapters })
              }
              onSubModeChange={setReviewActiveSubMode}
              onAddSchedule={handleAddSchedule}
              onToggleSchedule={handleToggleSchedule}
              onDeleteSchedule={handleDeleteSchedule}
              onOpenAiSettings={() => openSettingsSection('ai')}
              onSaveAiReview={handleSaveAiReview}
              onDeleteAiReview={handleDeleteAiReview}
              onEditTransaction={(tx) => {
                setEditingTx(tx);
                setSheetOpen(true);
              }}
              onNotify={showToast}
            />
          </div>
        )}

        {mountedTabs.pet && (
          <div className={activeTab === 'pet' ? 'tab-pane-active' : 'tab-pane-hidden'}>
            <PetView
              isActive={activeTab === 'pet'}
              pet={state.pet}
              transactions={activeBookTransactions}
              settings={state.settings}
              aiConfig={state.aiConfig}
              onUpdatePet={handleUpdatePet}
              onOpenQuickAdd={() => {
                setEditingTx(null);
                setSheetOpen(true);
              }}
              onOpenAiSetup={() => openSettingsSection('ai')}
              onNotify={showToast}
            />
          </div>
        )}

        {mountedTabs.settings && (
          <div className={activeTab === 'settings' ? 'tab-pane-active' : 'tab-pane-hidden'}>
            <SettingsView
              isActive={activeTab === 'settings'}
              initialOpenSection={settingsOpenTarget?.section}
              initialOpenNonce={settingsOpenTarget?.nonce}
              settings={state.settings}
              aiConfig={state.aiConfig}
              rules={state.rules}
              categories={state.categories}
              accounts={state.accounts}
              merchantMappings={state.merchantMappings}
              permStatus={permStatus}
              syncing={syncing}
              onUpdateSettings={handleUpdateSettings}
              onUpdateAiConfig={handleUpdateAiConfig}
              onRefreshPermissions={refreshPermissions}
              onScanRecentSms={(days) => handleScanRecentSms(days)}
              onToggleRule={(ruleId) =>
                setState((prev) => ({
                  ...prev,
                  rules: prev.rules.map((r) =>
                    r.id === ruleId ? { ...r, enabled: !r.enabled } : r
                  ),
                }))
              }
              onAddRule={(rule: Omit<ParseRule, 'id'>) =>
                setState((prev) => ({
                  ...prev,
                  rules: [
                    { ...rule, id: `rule_custom_${Date.now()}` },
                    ...prev.rules,
                  ],
                }))
              }
              onDeleteRule={(ruleId) =>
                setState((prev) => ({
                  ...prev,
                  rules: prev.rules.filter((r) => r.id !== ruleId),
                }))
              }
              onSimulateParsedCommit={handleSimulateParsedCommit}
              onImportCsvFile={handleImportCsvFile}
              onExportBackup={handleExportBackup}
              onImportBackup={handleImportBackup}
              onLoadDemoData={handleLoadDemoData}
              hasDemoBackup={Boolean(state.demoBackupSnapshot)}
              demoBackupSummary={demoBackupSummary}
              onRestoreDemoBackup={handleRestoreDemoBackup}
              onClearAllTransactions={(alsoClearDailyBackup) => {
                const bookId = stateRef.current.settings.activeBookId || PERSONAL_BOOK_ID;
                setState((prev) => ({
                  ...prev,
                  transactions: prev.transactions.filter(
                    (t) => (t.bookId || PERSONAL_BOOK_ID) !== bookId
                  ),
                }));
                if (alsoClearDailyBackup) {
                  void removeBookFromDailyBackup(activeProfileIdRef.current, bookId, false).then(
                    (nextSum) => {
                      if (nextSum) setDailyBackupSummary(nextSum);
                    }
                  );
                  showToast('已清空当前账本流水，并同步清理了每日备份中该账本记录');
                } else {
                  showToast('已清空当前账本交易流水（昨晚每日备份仍保留）');
                }
              }}
              dailyBackupSummary={dailyBackupSummary}
              onRunDailyBackupNow={handleRunDailyBackupNow}
              onExportDailyBackup={handleExportDailyBackup}
              onRestoreDailyBackup={handleRestoreDailyBackup}
              onClearDailyBackup={handleClearDailyBackup}
              onOpenOnboarding={() => setOnboardingOpen(true)}
              privacyVault={privacyVault}
              onOpenPrivacyModal={() => setPrivacyModalOpen(true)}
              onLockAndSwitchAccount={handleLockAndSwitchAccount}
              onOpenExportModal={() => setExportModalOpen(true)}
              txCount={activeBookTransactions.length}
              diaryCount={Object.keys(state.diaryEntries || {}).length}
              petDays={Math.max(
                1,
                Math.floor((Date.now() - (state.pet.adoptedAt || Date.now())) / 86400_000) + 1
              )}
              onUpdateUserProfile={handleUpdateUserProfile}
              fxLiveStatus={fxLiveStatus}
              onNotify={showToast}
            />
          </div>
        )}
      </main>

      {/* 仅在流水、曲线与日历首页显示快记「+」液态悬浮球，在萌宠、设置、AI复盘与手绘日记书写台自动隐藏避免遮挡按钮 */}
      {(activeTab === 'home' ||
        activeTab === 'stats' ||
        (activeTab === 'review' && reviewActiveSubMode === 'overview')) && (
        <button
          type="button"
          onClick={() => {
            hapticLight();
            setEditingTx(null);
            setSheetOpen(true);
          }}
          className="floating-add-btn"
          aria-label="自定义添加收支"
        >
          <span
            className="absolute top-[11px] left-[13px] w-1.5 h-1.5 rounded-full pointer-events-none"
            style={{ background: 'rgba(255,255,255,0.82)' }}
          />
          <Plus size={24} strokeWidth={2.6} />
        </button>
      )}

      {/* 底部 5 栏真实液态水滴粘连拉丝导航（支持点击与左右滑动拖拽切换） */}
      <LiquidBottomNav
        items={navItems}
        activeId={activeTab}
        onSelect={switchTab}
      />

      {/* 自定义添加/编辑弹窗（支持主题化国家货币弹窗 + 实时汇率换算预览） */}
      <QuickAddSheet
        open={sheetOpen}
        editingTx={editingTx}
        categories={state.categories}
        accounts={state.accounts}
        currencySymbol={state.settings.currencySymbol}
        primaryCurrency={primaryCurrency}
        fxRatesToUsd={state.settings.fxRatesToUsd}
        fxUpdatedAt={state.settings.fxUpdatedAt}
        fxLiveStatus={fxLiveStatus}
        onClose={() => setSheetOpen(false)}
        onSave={handleSaveTransaction}
        onDelete={handleDeleteTransaction}
        onAddCategory={handleAddCategory}
        onAddAccount={handleAddAccount}
      />

      {/* 定期固定账单弹窗 */}
      <RecurringBillsModal
        open={recurringModalOpen}
        bookId={activeBook?.id || PERSONAL_BOOK_ID}
        primaryCurrency={primaryCurrency}
        fxRatesToUsd={state.settings.fxRatesToUsd}
        fxUpdatedAt={state.settings.fxUpdatedAt}
        fxLiveStatus={fxLiveStatus}
        rules={state.recurringRules}
        categories={state.categories}
        accounts={state.accounts}
        onClose={() => setRecurringModalOpen(false)}
        onSaveRule={handleSaveRecurringRule}
        onToggleRule={handleToggleRecurringRule}
        onDeleteRule={handleDeleteRecurringRule}
        onTriggerNow={handleTriggerRecurringNow}
        onNotify={showToast}
      />

      {/* 多格式账单导入 & 导出弹窗 */}
      <ExportBillsModal
        open={exportModalOpen}
        bookName={activeBook?.name || '独享小金库'}
        transactions={activeBookTransactions}
        categories={state.categories}
        accounts={state.accounts}
        primaryCurrency={primaryCurrency}
        onClose={() => setExportModalOpen(false)}
        onImportMultiFormatFile={handleImportCsvFile}
        onExportFullJsonBackup={handleExportBackup}
        onNotify={showToast}
      />

      {/* 密码锁 & 家庭多账号独立隐私空间管理弹窗 */}
      <PrivacyAccountModal
        open={privacyModalOpen}
        vault={privacyVault}
        currentNickname={state.settings.userNickname}
        currentAvatar={state.settings.userAvatar}
        currentBio={state.settings.userBio}
        onClose={() => setPrivacyModalOpen(false)}
        onVaultChanged={(next) => setPrivacyVault(next)}
        onPrimaryProfileCreated={(profile) => {
          setState((prev) => ({
            ...prev,
            settings: {
              ...prev.settings,
              userNickname: profile.displayName || prev.settings.userNickname,
              userAvatar: profile.avatar || prev.settings.userAvatar,
            },
          }));
        }}
        onSwitchToProfileDirect={handleSwitchToProfileDirect}
        onDisableMultiUserAndRestorePrimary={handleDisableMultiUserAndRestorePrimary}
        onLockAndSwitchAccount={handleLockAndSwitchAccount}
        onNotify={showToast}
      />

      {/* 多人账本、管理员邀请与局域网双向同步弹窗 */}
      <SharedBookModal
        open={bookModalOpen}
        books={state.books}
        activeBookId={state.settings.activeBookId}
        transactions={state.transactions}
        settings={state.settings}
        onClose={() => setBookModalOpen(false)}
        onSelectBook={(bookId) => handleUpdateSettings({ activeBookId: bookId })}
        onCreateBook={(created: LedgerBook) => {
          setState((prev) => ({
            ...prev,
            books: [...prev.books, created],
            settings: { ...prev.settings, activeBookId: created.id },
          }));
        }}
        onJoinBook={(joined: LedgerBook) => {
          setState((prev) => {
            const exists = prev.books.some((b) => b.id === joined.id);
            const nextBooks = exists
              ? prev.books.map((b) => (b.id === joined.id ? { ...b, ...joined } : b))
              : [...prev.books, joined];
            return {
              ...prev,
              books: nextBooks,
              settings: { ...prev.settings, activeBookId: joined.id },
            };
          });
        }}
        onDeleteBook={(bookId, alsoDeleteFromBackup) => {
          if (bookId === PERSONAL_BOOK_ID) return;
          setState((prev) => ({
            ...prev,
            books: prev.books.filter((b) => b.id !== bookId),
            transactions: prev.transactions.filter((t) => (t.bookId || PERSONAL_BOOK_ID) !== bookId),
            recurringRules: prev.recurringRules.filter((r) => r.bookId !== bookId),
            settings: {
              ...prev.settings,
              activeBookId:
                prev.settings.activeBookId === bookId
                  ? PERSONAL_BOOK_ID
                  : prev.settings.activeBookId,
            },
          }));
          if (alsoDeleteFromBackup) {
            void removeBookFromDailyBackup(activeProfileIdRef.current, bookId, true).then(
              (nextSum) => {
                if (nextSum) setDailyBackupSummary(nextSum);
              }
            );
            showToast('已移除该多人账本，并一并从每日自动备份中清除了相关记录');
          } else {
            showToast('已移除该多人分组（每日备份中仍保留其历史记录）');
          }
        }}
        onUpdateNickname={(nickname) => {
          setState((prev) => ({
            ...prev,
            settings: { ...prev.settings, userNickname: nickname },
            books: prev.books.map((b) => ({
              ...b,
              members: b.members.map((m) =>
                m.deviceId === prev.settings.deviceId ? { ...m, nickname } : m
              ),
            })),
          }));
          showToast(`称呼已更新为「${nickname}」`);
        }}
        onMergeSyncedTransactions={handleMergeSyncedTransactions}
        onNotify={showToast}
      />

      {/* 面容 ID / 指纹 + 自定义密码 + 家庭多账号独立隐私空间锁屏 */}
      {isLocked && (
        <BiometricLockScreen
          vault={privacyVault}
          biometricEnabled={state.settings.biometricLockEnabled && isNativeMobile()}
          verifying={bioVerifying}
          errorMsg={bioError}
          onUnlockBiometric={triggerBiometricUnlock}
          onUnlockSinglePassword={handleUnlockSinglePassword}
          onUnlockMultiUser={handleUnlockMultiUser}
        />
      )}

      {/* 8 页强交互多语言新手指南（开屏退场后呈现，支持在指南内切换语言试玩） */}
      <OnboardingModal
        open={onboardingOpen && !isLocked && !splashVisible}
        onJumpToFeature={handleGuideJump}
        onSelectLanguage={(langCode) => handleUpdateSettings({ language: langCode })}
        onFinish={() => {
          setOnboardingOpen(false);
          try {
            localStorage.setItem(ONBOARDING_STORAGE_KEY, '1');
          } catch {
            // ignore
          }
        }}
      />

      {/* 首次进入品牌流金开屏动画：后台全量加载就绪后再丝滑羽化退场 */}
      {splashVisible && (
        <LaunchSplash
          progress={splashProgress}
          statusText={splashStatusText}
          ready={splashReady}
          onExited={handleSplashExited}
        />
      )}
    </div>
    </I18nProvider>
  );
};

export default App;
