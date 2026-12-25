import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  BookOpenCheck,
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
  DailyReviewNote,
  LedgerBook,
  NativePermissionStatus,
  ParseRule,
  PetState,
  RawCapturedEvent,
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
  parseBillCsvFile,
  ParsedCandidate,
  parseRawEventOffline,
} from './services/parserEngine';
import {
  LanSyncExchangePayload,
  mergeSharedBookTransactions,
} from './services/lanSyncEngine';
import { formatDateKey } from './services/reviewEngine';
import { computePetVitals } from './services/petEngine';
import { isZhipuApiKey, sanitizeApiKey } from './services/aiService';
import {
  authenticateWithBiometric,
  bindNativeLifecycleListeners,
  cancelReminderNative,
  computeScheduleTriggerAtMs,
  consumeNativeLanIncomingSync,
  consumePendingNativeEvents,
  getNativePermissionStatus,
  isAndroidNative,
  requestPostNotificationPermissionNative,
  scanRecentSmsNative,
  scheduleReminderNative,
  ShortcutTransactionPayload,
  syncCaptureConfig,
} from './services/nativeBridge';
import { HomeView } from './components/HomeView';
import { StatsView } from './components/StatsView';
import { ReviewSubMode, ReviewView } from './components/ReviewView';
import { PetView } from './components/PetView';
import { SettingsView } from './components/SettingsView';
import { QuickAddSheet } from './components/QuickAddSheet';
import { SharedBookModal } from './components/SharedBookModal';
import { BiometricLockScreen } from './components/BiometricLockScreen';
import { LiquidBottomNav } from './components/LiquidBottomNav';
import { hapticLight, hapticSuccess } from './services/haptics';

type TabId = 'home' | 'stats' | 'review' | 'pet' | 'settings';

export const App: React.FC = () => {
  const [state, setState] = useState<LedgerState>(() => createInitialState());
  const [hydrated, setHydrated] = useState(false);
  const [activeTab, setActiveTab] = useState<TabId>('home');
  const [reviewSubTarget, setReviewSubTarget] = useState<{
    mode: ReviewSubMode;
    nonce: number;
  } | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [bookModalOpen, setBookModalOpen] = useState(false);
  const [editingTx, setEditingTx] = useState<Transaction | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [isLocked, setIsLocked] = useState(false);
  const [bioVerifying, setBioVerifying] = useState(false);
  const [bioError, setBioError] = useState<string | null>(null);
  const isAuthenticatingRef = useRef(false);
  const lastUnlockedAtRef = useRef(0);

  const stateRef = useRef<LedgerState>(state);
  stateRef.current = state;
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 3200);
  }, []);

  const switchTab = useCallback((next: TabId) => {
    setActiveTab(next);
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
    try {
      const res = await authenticateWithBiometric(
        '时光记本身份验证',
        '请验证本人指纹以查看您的账单'
      );
      if (res.authenticated) {
        lastUnlockedAtRef.current = Date.now();
        setIsLocked(false);
        setBioError(null);
      } else {
        setBioError(res.error || '指纹验证未通过，请重试');
      }
    } finally {
      setBioVerifying(false);
      window.setTimeout(() => {
        isAuthenticatingRef.current = false;
      }, 800);
    }
  }, []);

  useEffect(() => {
    let alive = true;
    loadLedgerState().then((loaded) => {
      if (!alive) return;
      setState(loaded);
      applyTheme(loaded.settings.themeId, loaded.settings.showNeonGlow);
      setHydrated(true);
      if (loaded.settings.biometricLockEnabled && isAndroidNative()) {
        setIsLocked(true);
        window.setTimeout(() => {
          triggerBiometricUnlock();
        }, 250);
      }
    });
    return () => {
      alive = false;
    };
  }, [triggerBiometricUnlock]);

  useEffect(() => {
    applyTheme(state.settings.themeId, state.settings.showNeonGlow);
  }, [state.settings.themeId, state.settings.showNeonGlow]);

  // 防抖异步持久化（320ms），彻底消除打字/点击/切换时频繁 JSON.stringify 同步阻塞造成的掉帧延迟；
  // 页面切后台或关闭前立刻 flush，确保数据 100% 零丢失
  useEffect(() => {
    if (!hydrated) return;
    const timer = window.setTimeout(() => {
      saveLedgerState(stateRef.current);
    }, 320);
    return () => window.clearTimeout(timer);
  }, [state, hydrated]);

  useEffect(() => {
    if (!hydrated) return;
    const flushNow = () => {
      saveLedgerState(stateRef.current);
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

  // 防抖同步原生截屏配置与常用分类，避免每次记账/编辑频繁跨 JNI 桥卡顿 UI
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

      syncCaptureConfig({
        floatingEnabled: false,
        screenshotWatchEnabled: cur.settings.screenshotWatchEnabled,
        deleteScreenshotDefault: cur.settings.deleteScreenshotDefault,
        zhipuApiKey:
          cur.aiConfig.provider === 'zhipu' || isZhipuApiKey(cur.aiConfig.apiKey)
            ? sanitizeApiKey(cur.aiConfig.apiKey)
            : '',
        expenseCategoriesJson: JSON.stringify(sortNames('expense')),
        incomeCategoriesJson: JSON.stringify(sortNames('income')),
      });
    }, 450);
    return () => window.clearTimeout(timer);
  }, [
    hydrated,
    state.settings.screenshotWatchEnabled,
    state.settings.deleteScreenshotDefault,
    state.aiConfig.provider,
    state.aiConfig.apiKey,
    state.categories,
    state.transactions,
  ]);

  const petVitals = useMemo(() => computePetVitals(state.pet), [state.pet]);
  const petNeedsAlert = petVitals.mood === 'weak' || petVitals.mood === 'dead';

  // 合并来自局域网伙伴的账单与成员信息
  const handleMergeSyncedTransactions = useCallback(
    (
      bookId: string,
      remoteTxs: Transaction[],
      peerNickname?: string,
      peerDeviceId?: string
    ) => {
      setState((prev) => {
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

      const todayKey = formatDateKey(Date.now());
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
          prev.settings.dedupWindowSeconds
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
        if (addedCount > 0 && prev.pet.lastTxRewardDateKey !== todayKey) {
          nextPet = {
            ...prev.pet,
            foodCount: prev.pet.foodCount + 2,
            lastTxRewardDateKey: todayKey,
          };
          bonusHint = ' · 小时+2粮';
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

      setState((prev) => {
        const currentBookId = prev.settings.activeBookId || PERSONAL_BOOK_ID;
        const { merged, addedCount } = mergeTransactionsWithDedup(
          prev.transactions,
          [candidate],
          prev.settings.dedupWindowSeconds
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
        if (addedCount > 0) {
          showToast(
            `快捷指令已记账：${payload.merchant} ${
              payload.type === 'expense' ? '-' : '+'
            }${prev.settings.currencySymbol}${payload.amount.toFixed(2)}`
          );
        }
        return { ...prev, transactions: tagged };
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
      setSyncing(true);
      try {
        await refreshPermissions();
        const events = await consumePendingNativeEvents();
        ingestRawEvents(events, silentIfEmpty);

        // 同时消费局域网后台收到的增量同步数据
        const lanBatches = await consumeNativeLanIncomingSync();
        lanBatches.forEach((b) => {
          try {
            const parsed = JSON.parse(b.payloadJson) as LanSyncExchangePayload;
            if (parsed?.groupId && Array.isArray(parsed.transactions)) {
              handleMergeSyncedTransactions(
                parsed.groupId,
                parsed.transactions,
                parsed.senderNickname,
                parsed.senderDeviceId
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

  useEffect(() => {
    if (!hydrated) return;
    refreshPermissions();
    syncPendingNative(true);

    const dispose = bindNativeLifecycleListeners({
      onResume: () => {
        refreshPermissions();
        if (stateRef.current.settings.autoSyncOnResume) {
          syncPendingNative(true);
        }
        const s = stateRef.current.settings;
        if (
          s.biometricLockEnabled &&
          s.biometricLockOnResume &&
          isAndroidNative() &&
          !isAuthenticatingRef.current &&
          Date.now() - lastUnlockedAtRef.current > 3000
        ) {
          setIsLocked(true);
          window.setTimeout(() => {
            triggerBiometricUnlock();
          }, 200);
        }
      },
      onShortcutPayload: ingestShortcutPayload,
    });
    return dispose;
  }, [hydrated, refreshPermissions, syncPendingNative, ingestShortcutPayload, triggerBiometricUnlock]);

  const handleSaveTransaction = (
    payload: Omit<Transaction, 'id' | 'createdAt' | 'updatedAt'>,
    editingId?: string
  ) => {
    const now = Date.now();
    const todayKey = formatDateKey(now);
    let earnedFood = false;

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
      // 仅当日首次记账才奖励口粮，当日后续再记账不再重复加粮
      if (!editingId && prev.pet.lastTxRewardDateKey !== todayKey) {
        earnedFood = true;
        nextPet = {
          ...prev.pet,
          foodCount: prev.pet.foodCount + 2,
          lastTxRewardDateKey: todayKey,
        };
      }

      return {
        ...prev,
        transactions: nextTransactions,
        merchantMappings: nextMappings,
        pet: nextPet,
      };
    });

    hapticSuccess();
    showToast(
      editingId
        ? '交易记录已更新'
        : earnedFood
        ? '今日首记成功！奖励萌宠 +2 份口粮 🦴'
        : '已离线保存记账'
    );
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
        title: `${isAlarm ? '⏰ ' : '🔔 '}${created.title}`,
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
          title: `${isAlarm ? '⏰ ' : '🔔 '}${target.title}`,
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
      const rewardFood = !alreadyHadForDate && review.dateKey === todayKey ? 1 : 0;
      return {
        ...prev,
        aiReviews: {
          ...prev.aiReviews,
          [review.dateKey]: review,
        },
        pet: rewardFood > 0
          ? { ...prev.pet, foodCount: prev.pet.foodCount + rewardFood }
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
      const candidates = await parseBillCsvFile(
        file,
        cur.merchantMappings,
        cur.categories,
        cur.accounts
      );
      if (candidates.length === 0) {
        showToast('账单文件中未解析到有效收支记录');
        return;
      }
      setState((prev) => {
        const currentBookId = prev.settings.activeBookId || PERSONAL_BOOK_ID;
        const { merged, addedCount, dedupedCount } = mergeTransactionsWithDedup(
          prev.transactions,
          candidates,
          prev.settings.dedupWindowSeconds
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
        showToast(`账单导入完成：新增 ${addedCount} 笔，自动去重 ${dedupedCount} 笔`);
        return { ...prev, transactions: tagged };
      });
    } catch (err) {
      showToast(err instanceof Error ? err.message : '账单导入失败');
    }
  };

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

  const navItems: Array<{
    id: TabId;
    label: string;
    icon: React.ComponentType<{ size?: number }>;
    alertDot?: boolean;
  }> = [
    { id: 'home', label: '流水', icon: WalletCards },
    { id: 'stats', label: '曲线', icon: Activity },
    { id: 'review', label: '复盘', icon: BookOpenCheck },
    { id: 'pet', label: '萌宠', icon: Cat, alertDot: petNeedsAlert },
    { id: 'settings', label: '设置', icon: Settings },
  ];

  const activeIndex = Math.max(0, navItems.findIndex((item) => item.id === activeTab));

  return (
    <div className="app-shell">
      {toast && <div className="toast-banner">{toast}</div>}

      <main className="scroll-container">
        <div key={activeTab} className="tab-stage-enter">
          {activeTab === 'home' && activeBook && (
            <HomeView
              transactions={activeBookTransactions}
              activeBook={activeBook}
              categories={state.categories}
              accounts={state.accounts}
              dailyNotes={state.dailyNotes}
              schedules={state.schedules}
              aiReviews={state.aiReviews}
              settings={state.settings}
              permStatus={permStatus}
              syncing={syncing}
              onScanRecentSms={() => handleScanRecentSms()}
              onSyncPendingEvents={() => syncPendingNative(false)}
              onImportCsvFile={handleImportCsvFile}
              onEditTransaction={(tx) => {
                setEditingTx(tx);
                setSheetOpen(true);
              }}
              onOpenAutoSettings={() => switchTab('settings')}
              onOpenBookModal={() => setBookModalOpen(true)}
            />
          )}

          {activeTab === 'stats' && (
            <StatsView
              transactions={activeBookTransactions}
              categories={state.categories}
              accounts={state.accounts}
              settings={state.settings}
            />
          )}

          {activeTab === 'review' && (
            <ReviewView
              transactions={activeBookTransactions}
              categories={state.categories}
              accounts={state.accounts}
              dailyNotes={state.dailyNotes}
              schedules={state.schedules}
              aiReviews={state.aiReviews}
              aiConfig={state.aiConfig}
              settings={state.settings}
              initialSubMode={reviewSubTarget?.mode}
              initialSubNonce={reviewSubTarget?.nonce}
              onSaveDailyNote={handleSaveDailyNote}
              onAddSchedule={handleAddSchedule}
              onToggleSchedule={handleToggleSchedule}
              onDeleteSchedule={handleDeleteSchedule}
              onEditTransaction={(tx) => {
                setEditingTx(tx);
                setSheetOpen(true);
              }}
              onUpdateAiConfig={handleUpdateAiConfig}
              onSaveAiReview={handleSaveAiReview}
              onDeleteAiReview={handleDeleteAiReview}
              onNotify={showToast}
            />
          )}

          {activeTab === 'pet' && (
            <PetView
              pet={state.pet}
              transactions={activeBookTransactions}
              settings={state.settings}
              aiConfig={state.aiConfig}
              onUpdatePet={handleUpdatePet}
              onOpenQuickAdd={() => {
                setEditingTx(null);
                setSheetOpen(true);
              }}
              onOpenAiSetup={() => {
                setReviewSubTarget({ mode: 'ai', nonce: Date.now() });
                switchTab('review');
              }}
              onNotify={showToast}
            />
          )}

          {activeTab === 'settings' && (
            <SettingsView
              settings={state.settings}
              rules={state.rules}
              categories={state.categories}
              accounts={state.accounts}
              merchantMappings={state.merchantMappings}
              permStatus={permStatus}
              syncing={syncing}
              onUpdateSettings={handleUpdateSettings}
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
              onLoadDemoData={() => {
                const bookId = stateRef.current.settings.activeBookId || PERSONAL_BOOK_ID;
                setState((prev) => ({
                  ...prev,
                  transactions: [
                    ...prev.transactions.filter((t) => (t.bookId || PERSONAL_BOOK_ID) !== bookId),
                    ...generateDemoTransactions().map((t) => ({
                      ...t,
                      bookId,
                      authorName: prev.settings.userNickname || '我',
                      authorDeviceId: prev.settings.deviceId,
                    })),
                  ],
                }));
                showToast('已为当前账本加载 10 天演示收支数据');
              }}
              onClearAllTransactions={() => {
                const bookId = stateRef.current.settings.activeBookId || PERSONAL_BOOK_ID;
                setState((prev) => ({
                  ...prev,
                  transactions: prev.transactions.filter(
                    (t) => (t.bookId || PERSONAL_BOOK_ID) !== bookId
                  ),
                }));
                showToast('已清空当前账本交易流水');
              }}
              onNotify={showToast}
            />
          )}
        </div>
      </main>

      {activeTab !== 'pet' && (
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
          <Plus size={24} strokeWidth={2.7} />
        </button>
      )}

      {/* 底部 5 栏真实液态水滴粘连拉丝导航（支持点击与左右滑动拖拽切换） */}
      <LiquidBottomNav
        items={navItems}
        activeId={activeTab}
        onSelect={switchTab}
      />

      {/* 自定义添加/编辑弹窗 */}
      <QuickAddSheet
        open={sheetOpen}
        editingTx={editingTx}
        categories={state.categories}
        accounts={state.accounts}
        currencySymbol={state.settings.currencySymbol}
        onClose={() => setSheetOpen(false)}
        onSave={handleSaveTransaction}
        onDelete={handleDeleteTransaction}
        onAddCategory={handleAddCategory}
        onAddAccount={handleAddAccount}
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
        onDeleteBook={(bookId) => {
          if (bookId === PERSONAL_BOOK_ID) return;
          setState((prev) => ({
            ...prev,
            books: prev.books.filter((b) => b.id !== bookId),
            settings: {
              ...prev.settings,
              activeBookId:
                prev.settings.activeBookId === bookId
                  ? PERSONAL_BOOK_ID
                  : prev.settings.activeBookId,
            },
          }));
          showToast('已移除该多人分组');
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

      {/* 指纹安全锁屏覆盖层 */}
      {isLocked && (
        <BiometricLockScreen
          verifying={bioVerifying}
          errorMsg={bioError}
          onUnlockClick={triggerBiometricUnlock}
        />
      )}
    </div>
  );
};

export default App;
