import {
  createDefaultPersonalBook,
  createDefaultPetState,
  DEFAULT_ACCOUNTS,
  DEFAULT_AI_CONFIG,
  DEFAULT_CATEGORIES,
  DEFAULT_MERCHANT_MAPPINGS,
  DEFAULT_PARSE_RULES,
  DEFAULT_SETTINGS,
  generateRandomToken,
  PERSONAL_BOOK_ID,
} from '../data/defaults';
import {
  Account,
  AiConfig,
  AppSettings,
  Category,
  DailyReviewNote,
  DemoBackupSnapshot,
  DiaryEntry,
  LedgerBackupData,
  LedgerBook,
  MerchantMapping,
  ParseRule,
  PetState,
  RecurringRule,
  SavedAiReview,
  ScheduleItem,
  Transaction,
} from '../types/ledger';
import { DEFAULT_PROFILE_ID } from './privacyVault';

const STORAGE_KEY = 'neon_ledger_offline_state_v1';
const DB_NAME = 'NeonLedgerOfflineDB';
const STORE_NAME = 'kv_store';
const STATE_RECORD_KEY = 'app_state_v1';
const CURRENT_SCHEMA_VERSION = 8;

function resolveStorageKeys(profileId = DEFAULT_PROFILE_ID): {
  idbKey: string;
  lsKey: string;
} {
  if (!profileId || profileId === DEFAULT_PROFILE_ID) {
    return { idbKey: STATE_RECORD_KEY, lsKey: STORAGE_KEY };
  }
  return {
    idbKey: `app_state_profile_${profileId}`,
    lsKey: `${STORAGE_KEY}_profile_${profileId}`,
  };
}

export interface LedgerState {
  schemaVersion?: number;
  transactions: Transaction[];
  books: LedgerBook[];
  categories: Category[];
  accounts: Account[];
  dailyNotes: Record<string, DailyReviewNote>;
  diaryEntries: Record<string, DiaryEntry>;
  schedules: ScheduleItem[];
  recurringRules: RecurringRule[];
  aiReviews: Record<string, SavedAiReview>;
  aiConfig: AiConfig;
  pet: PetState;
  rules: ParseRule[];
  merchantMappings: MerchantMapping[];
  settings: AppSettings;
  demoBackupSnapshot?: DemoBackupSnapshot | null;
}

export function createInitialState(): LedgerState {
  const devId = `dev_${generateRandomToken(12)}`;
  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    transactions: [],
    books: [createDefaultPersonalBook(devId, '我')],
    categories: DEFAULT_CATEGORIES,
    accounts: DEFAULT_ACCOUNTS,
    dailyNotes: {},
    diaryEntries: {},
    schedules: [],
    recurringRules: [],
    aiReviews: {},
    aiConfig: DEFAULT_AI_CONFIG,
    pet: createDefaultPetState(),
    rules: DEFAULT_PARSE_RULES,
    merchantMappings: DEFAULT_MERCHANT_MAPPINGS,
    settings: {
      ...DEFAULT_SETTINGS,
      primaryCurrency: 'CNY',
      deviceId: devId,
      activeBookId: PERSONAL_BOOK_ID,
    },
  };
}

/**
 * 生成近 10 天仿真示例数据（涵盖水电、门店收入、股票收益等丰富分类）
 */
export function generateDemoTransactions(): Transaction[] {
  const now = Date.now();
  const day = 86400_000;
  const at = (daysAgo: number, hour: number, minute: number) => {
    const d = new Date(now - daysAgo * day);
    d.setHours(hour, minute, 0, 0);
    return d.getTime();
  };

  const items: Array<Omit<Transaction, 'id' | 'createdAt' | 'updatedAt'>> = [
    {
      type: 'income',
      amount: 12800,
      categoryId: 'inc_salary',
      accountId: 'acc_bank',
      merchant: '公司薪资代发',
      note: '月度工资入账',
      timestamp: at(9, 10, 15),
      source: 'sms',
      rawText: '【招商银行】您尾号6688储蓄卡10:15代发工资收入人民币12800.00元',
    },
    {
      type: 'expense',
      amount: 145.6,
      categoryId: 'exp_utilities',
      accountId: 'acc_alipay',
      merchant: '国家电网',
      note: '本月电费缴纳',
      timestamp: at(7, 9, 40),
      source: 'notification',
    },
    {
      type: 'income',
      amount: 860,
      categoryId: 'inc_store',
      accountId: 'acc_store',
      merchant: '门店日结收款',
      note: '周中门店营业额',
      timestamp: at(6, 21, 30),
      source: 'notification',
    },
    {
      type: 'expense',
      amount: 19.9,
      categoryId: 'exp_drink',
      accountId: 'acc_wechat',
      merchant: '瑞幸咖啡',
      note: '生椰拿铁',
      timestamp: at(6, 9, 12),
      source: 'notification',
      rawText: '微信支付：你向瑞幸咖啡付款19.90元',
    },
    {
      type: 'expense',
      amount: 38.5,
      categoryId: 'exp_food',
      accountId: 'acc_alipay',
      merchant: '美团外卖',
      note: '工作日午餐',
      timestamp: at(5, 12, 20),
      source: 'accessibility',
    },
    {
      type: 'income',
      amount: 420.5,
      categoryId: 'inc_stock',
      accountId: 'acc_stock',
      merchant: 'A股波段止盈',
      note: '证券账户银证转出',
      timestamp: at(4, 15, 10),
      source: 'manual',
    },
    {
      type: 'expense',
      amount: 128,
      categoryId: 'exp_shopping',
      accountId: 'acc_credit',
      merchant: '京东商城',
      note: '日用品采购',
      timestamp: at(4, 21, 5),
      source: 'sms',
    },
    {
      type: 'expense',
      amount: 186,
      categoryId: 'exp_food',
      accountId: 'acc_wechat',
      merchant: '海底捞火锅',
      note: '朋友聚餐 AA',
      timestamp: at(3, 19, 35),
      source: 'notification',
    },
    {
      type: 'expense',
      amount: 68,
      categoryId: 'exp_digital',
      accountId: 'acc_alipay',
      merchant: '中国移动',
      note: '月度话费充值',
      timestamp: at(2, 11, 5),
      source: 'sms',
    },
    {
      type: 'expense',
      amount: 42.8,
      categoryId: 'exp_food',
      accountId: 'acc_wechat',
      merchant: '盒马鲜生',
      note: '晚饭食材与水果',
      timestamp: at(1, 18, 45),
      source: 'notification',
    },
    {
      type: 'expense',
      amount: 26.5,
      categoryId: 'exp_food',
      accountId: 'acc_wechat',
      merchant: '老王牛肉面馆',
      note: '午餐加蛋',
      timestamp: at(0, 12, 10),
      source: 'notification',
    },
    {
      type: 'expense',
      amount: 9.9,
      categoryId: 'exp_drink',
      accountId: 'acc_alipay',
      merchant: '库迪咖啡',
      note: '下午提神美式',
      timestamp: at(0, 14, 30),
      source: 'manual',
    },
    {
      type: 'income',
      amount: 88,
      categoryId: 'inc_refund',
      accountId: 'acc_alipay',
      merchant: '淘宝退款到账',
      note: '闲置配件退货',
      timestamp: at(0, 15, 50),
      source: 'notification',
    },
  ];

  return items.map((item, idx) => ({
    ...item,
    id: `demo_${now}_${idx}`,
    createdAt: item.timestamp,
    updatedAt: item.timestamp,
  }));
}

function dateKeyDaysAgo(daysAgo: number): string {
  const d = new Date(Date.now() - daysAgo * 86400_000);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/**
 * 生成 4 篇附带离线手绘治愈插图的体验手绘日记（覆盖晴/雨/晚霞/星夜与 1图/2图拍立得配文）
 */
export function generateDemoDiaryEntries(): Record<string, DiaryEntry> {
  const now = Date.now();
  const list: DiaryEntry[] = [
    {
      id: `demo_diary_0`,
      dateKey: dateKeyDaysAgo(0),
      title: '阳光拿铁与早起的小确幸',
      content:
        '早上比平时多留了二十分钟，坐在窗边慢慢喝完一杯热拿铁，顺手翻了翻这周的记账曲线。\n原来生活里那些小小的好心情，大多藏在不慌不忙的早晨和热乎乎的羊角包里。今天也在认真攒钱，加油呀！',
      weather: 'sunny',
      paperStyle: 'sunny',
      customPaperLocked: false,
      fontStyle: 'pencil',
      mood: 'great',
      tags: ['小确幸', '咖啡奶茶', '早起'],
      images: [
        {
          id: 'demo_pic_coffee',
          dataUrl: './demo-photos/morning-coffee.jpg',
          caption: '阳光正好，拿铁半糖刚刚好',
        },
      ],
      createdAt: now - 3600_000,
      updatedAt: now - 3600_000,
    },
    {
      id: `demo_diary_2`,
      dateKey: dateKeyDaysAgo(2),
      title: '听雨喝茶的慢节奏傍晚',
      content:
        '傍晚下起一阵细细的小雨，街灯在湿漉漉的窗玻璃外面晕开一圈圈暖黄。\n泡了一杯热茶坐在小台灯边，把零碎的花销顺手归类整理好。不赶时间、不刷手机的安静半小时，比什么都治愈。',
      weather: 'rainy',
      paperStyle: 'rainy',
      customPaperLocked: false,
      fontStyle: 'pencil',
      mood: 'cozy',
      tags: ['治愈瞬间', '雨天', '独处'],
      images: [
        {
          id: 'demo_pic_rainy',
          dataUrl: './demo-photos/rainy-window.jpg',
          caption: '窗外细雨，窗内一盏暖黄小灯',
        },
      ],
      createdAt: now - 2 * 86400_000,
      updatedAt: now - 2 * 86400_000,
    },
    {
      id: `demo_diary_4`,
      dateKey: dateKeyDaysAgo(4),
      title: '和小时一起追一场橘子海日落',
      content:
        '下班绕路去了河边步道，刚好赶上整片天空被染成橘子汽水一样的晚霞。\n风轻轻吹过草坪上的小白花，回家还给小柴「小时」喂了肉骨头，觉得普通的一天也闪闪发光起来。',
      weather: 'cloudy',
      paperStyle: 'sunset',
      customPaperLocked: true,
      fontStyle: 'pencil',
      mood: 'healing',
      tags: ['治愈瞬间', '散步', '小确幸'],
      images: [
        {
          id: 'demo_pic_sunset',
          dataUrl: './demo-photos/sunset-shiba.jpg',
          caption: '橘子海晚霞和小柴都是满分温柔',
        },
      ],
      createdAt: now - 4 * 86400_000,
      updatedAt: now - 4 * 86400_000,
    },
    {
      id: `demo_diary_6`,
      dateKey: dateKeyDaysAgo(6),
      title: '一周复盘：把日子过得有条有理',
      content:
        '把这周零散的咖啡、外卖和电费都梳理了一遍，发现少点两次冲动下单竟然多省出一百多块！\n把省下来的钱放进心愿单，顺便贴两张这周最喜欢的画留个纪念，点右上角彩印试试看还能印出精装封面和目录呢。',
      weather: 'night',
      paperStyle: 'night',
      customPaperLocked: false,
      fontStyle: 'pencil',
      mood: 'night_muse',
      tags: ['攒钱', '自律', '复盘'],
      images: [
        {
          id: 'demo_pic_pair_1',
          dataUrl: './demo-photos/morning-coffee.jpg',
          caption: '认真记账的每个清晨',
        },
        {
          id: 'demo_pic_pair_2',
          dataUrl: './demo-photos/sunset-shiba.jpg',
          caption: '努力生活，也别忘看日落',
        },
      ],
      createdAt: now - 6 * 86400_000,
      updatedAt: now - 6 * 86400_000,
    },
  ];
  const map: Record<string, DiaryEntry> = {};
  list.forEach((e) => {
    map[e.dateKey] = e;
  });
  return map;
}

export function generateDemoDailyNotes(): Record<string, DailyReviewNote> {
  const now = Date.now();
  const d0 = dateKeyDaysAgo(0);
  const d1 = dateKeyDaysAgo(1);
  return {
    [d0]: {
      dateKey: d0,
      mood: 'great',
      reflection: '今天午餐和下午茶都控制在预算内，还收到一笔退款，开心！',
      updatedAt: now,
    },
    [d1]: {
      dateKey: d1,
      mood: 'steady',
      reflection: '盒马买了新鲜水果和青菜自己做饭，省钱又健康。',
      updatedAt: now - 86400_000,
    },
  };
}

export function generateDemoSchedules(): ScheduleItem[] {
  const now = Date.now();
  const today = dateKeyDaysAgo(0);
  const tomorrow = dateKeyDaysAgo(-1);
  return [
    {
      id: `demo_sched_1_${now}`,
      dateKey: today,
      timeStr: '20:30',
      title: '核对今日账单并喂小柴「小时」',
      note: '顺手记录一页手绘日记',
      category: 'finance',
      completed: false,
      remindMode: 'notify',
      remindBeforeMinutes: 10,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: `demo_sched_2_${now}`,
      dateKey: tomorrow,
      timeStr: '09:30',
      title: '检查本月水电燃气账单',
      note: '提醒提前缴费避免滞纳金',
      category: 'life',
      completed: false,
      remindMode: 'none',
      remindBeforeMinutes: 0,
      createdAt: now,
      updatedAt: now,
    },
  ];
}

let cachedDbPromise: Promise<IDBDatabase | null> | null = null;
let liteMirrorTimer: number | null = null;
let lastLiteMirrorAt = 0;

function openDB(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  if (cachedDbPromise) return cachedDbPromise;
  cachedDbPromise = new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME);
        }
      };
      req.onsuccess = () => {
        const db = req.result;
        db.onclose = () => {
          cachedDbPromise = null;
        };
        resolve(db);
      };
      req.onerror = () => {
        cachedDbPromise = null;
        resolve(null);
      };
    } catch {
      cachedDbPromise = null;
      resolve(null);
    }
  });
  return cachedDbPromise;
}

export async function idbReadRecord<T>(key: string): Promise<T | null> {
  const db = await openDB();
  if (!db) return null;
  return new Promise<T | null>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(key);
      req.onsuccess = () => resolve((req.result as T) ?? null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function idbWriteRecord<T>(key: string, value: T): Promise<boolean> {
  const db = await openDB();
  if (!db) return false;
  return new Promise<boolean>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(value, key);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
}

export async function idbDeleteRecord(key: string): Promise<void> {
  const db = await openDB();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

function writeLiteLocalStorageMirror(lsKey: string, state: LedgerState): void {
  try {
    // 始终剥离高分辨率日记图片 Base64，彻底避免主线程同步序列化数 MB JSON 引发掉帧卡顿！
    const liteDiaryEntries: LedgerState['diaryEntries'] = {};
    Object.entries(state.diaryEntries || {}).forEach(([k, entry]) => {
      liteDiaryEntries[k] = entry.images?.length
        ? {
            ...entry,
            images: entry.images.map((img) => ({
              ...img,
              dataUrl: img.dataUrl.startsWith('data:') ? '' : img.dataUrl,
            })),
          }
        : entry;
    });
    const liteSnapshot = {
      ...state,
      diaryEntries: liteDiaryEntries,
      demoBackupSnapshot: null,
    };
    localStorage.setItem(lsKey, JSON.stringify(liteSnapshot));
    lastLiteMirrorAt = Date.now();
  } catch {
    // ignore quota error (IndexedDB 已完整落盘)
  }
}

function mergeListById<T extends { id: string }>(existing: T[] | undefined, defaults: T[]): T[] {
  if (!Array.isArray(existing) || existing.length === 0) return defaults;
  const existIds = new Set(existing.map((i) => i.id));
  const extras = defaults.filter((d) => !existIds.has(d.id));
  return [...existing, ...extras];
}

function mergeWithDefaults(partial: Partial<LedgerState> | null): LedgerState {
  const base = createInitialState();
  if (!partial) return base;

  const isLegacyV1 = !partial.schemaVersion || partial.schemaVersion < 2;
  const isLegacyRules = !partial.schemaVersion || partial.schemaVersion < 4;
  const isLegacyFloat = !partial.schemaVersion || partial.schemaVersion < 7;
  const resolvedDeviceId =
    partial.settings?.deviceId && partial.settings.deviceId.trim()
      ? partial.settings.deviceId
      : base.settings.deviceId;
  const resolvedNickname = partial.settings?.userNickname || '我';

  const existingBooks =
    Array.isArray(partial.books) && partial.books.length > 0
      ? partial.books
      : [createDefaultPersonalBook(resolvedDeviceId, resolvedNickname)];

  const hasPersonal = existingBooks.some((b) => b.id === PERSONAL_BOOK_ID);
  const mergedBooks = hasPersonal
    ? existingBooks
    : [createDefaultPersonalBook(resolvedDeviceId, resolvedNickname), ...existingBooks];

  const activeBookId =
    partial.settings?.activeBookId &&
    mergedBooks.some((b) => b.id === partial.settings!.activeBookId)
      ? partial.settings.activeBookId
      : PERSONAL_BOOK_ID;

  const mergedSettings: AppSettings = {
    ...base.settings,
    ...(partial.settings || {}),
    deviceId: resolvedDeviceId,
    userNickname: resolvedNickname,
    activeBookId,
    floatingCaptureEnabled: false,
    ...(isLegacyV1 ? { themeId: 'minimal-frost' } : {}),
    ...(isLegacyFloat ? { floatingOnlyInPayApps: false } : {}),
  };

  // v4+ 升级：使用修复后的内置规则顺序（运营商充值优先 + 收入优先），同时保留用户的自定义规则
  const customRules = Array.isArray(partial.rules)
    ? partial.rules.filter((r) => r.isCustom)
    : [];
  const mergedRules = isLegacyRules
    ? [...customRules, ...base.rules]
    : mergeListById(partial.rules, base.rules);

  const mergedTxs = (Array.isArray(partial.transactions) ? partial.transactions : base.transactions).map(
    (tx) => ({
      ...tx,
      bookId: tx.bookId || PERSONAL_BOOK_ID,
    })
  );

  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    transactions: mergedTxs,
    books: mergedBooks,
    categories: mergeListById(partial.categories, base.categories),
    accounts: mergeListById(partial.accounts, base.accounts),
    dailyNotes: partial.dailyNotes && typeof partial.dailyNotes === 'object' ? partial.dailyNotes : {},
    diaryEntries:
      partial.diaryEntries && typeof partial.diaryEntries === 'object' ? partial.diaryEntries : {},
    schedules: Array.isArray(partial.schedules) ? partial.schedules : [],
    recurringRules: Array.isArray(partial.recurringRules) ? partial.recurringRules : [],
    aiReviews: partial.aiReviews && typeof partial.aiReviews === 'object' ? partial.aiReviews : {},
    aiConfig: {
      ...base.aiConfig,
      ...(partial.aiConfig || {}),
    },
    pet: partial.pet
      ? {
          ...base.pet,
          ...partial.pet,
          species: 'shiba',
          name: partial.pet.name === '小时光' ? '小时' : partial.pet.name,
          coins: typeof partial.pet.coins === 'number' ? partial.pet.coins : base.pet.coins,
          personality: partial.pet.personality || base.pet.personality,
          accessory: partial.pet.accessory || base.pet.accessory,
          unlockedAccessories: Array.isArray(partial.pet.unlockedAccessories)
            ? partial.pet.unlockedAccessories
            : base.pet.unlockedAccessories,
          roomTheme: partial.pet.roomTheme || base.pet.roomTheme,
          wishGoal: partial.pet.wishGoal || base.pet.wishGoal,
          chatHistory: Array.isArray(partial.pet.chatHistory)
            ? partial.pet.chatHistory
            : base.pet.chatHistory,
        }
      : base.pet,
    rules: mergedRules,
    merchantMappings:
      Array.isArray(partial.merchantMappings) && partial.merchantMappings.length > 0
        ? partial.merchantMappings
        : base.merchantMappings,
    settings: mergedSettings,
    demoBackupSnapshot: partial.demoBackupSnapshot || null,
  };
}

export async function loadLedgerState(profileId = DEFAULT_PROFILE_ID): Promise<LedgerState> {
  const { idbKey, lsKey } = resolveStorageKeys(profileId);
  const db = await openDB();
  if (db) {
    try {
      const fromIdb = await new Promise<Partial<LedgerState> | null>((resolve) => {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const store = tx.objectStore(STORE_NAME);
        const req = store.get(idbKey);
        req.onsuccess = () => resolve((req.result as Partial<LedgerState>) || null);
        req.onerror = () => resolve(null);
      });
      if (fromIdb) {
        const merged = mergeWithDefaults(fromIdb);
        if (!fromIdb.schemaVersion || fromIdb.schemaVersion < CURRENT_SCHEMA_VERSION) {
          await saveLedgerState(merged, profileId);
        }
        return merged;
      }
    } catch {
      // fallback
    }
  }

  try {
    const raw = localStorage.getItem(lsKey);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<LedgerState>;
      const merged = mergeWithDefaults(parsed);
      if (!parsed.schemaVersion || parsed.schemaVersion < CURRENT_SCHEMA_VERSION) {
        await saveLedgerState(merged, profileId);
      }
      return merged;
    }
  } catch {
    // ignore
  }

  const initial = createInitialState();
  // 仅首次冷启动默认空间时填充体验流水；新建家庭独立账号空间直接给干净空白账本！
  if (profileId === DEFAULT_PROFILE_ID) {
    initial.transactions = generateDemoTransactions();
  }
  await saveLedgerState(initial, profileId);
  return initial;
}

export async function saveLedgerState(
  state: LedgerState,
  profileId = DEFAULT_PROFILE_ID,
  flushSync = false
): Promise<void> {
  const { idbKey, lsKey } = resolveStorageKeys(profileId);
  // 优先异步落盘到支持数百 MB 的 IndexedDB（完整无损保存手绘日记含本地照片，零阻塞主线程渲染！）
  const db = await openDB();
  if (db) {
    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        tx.objectStore(STORE_NAME).put(state, idbKey);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
  }

  // localStorage 仅作轻量降级镜像：切后台 flush 时立即写，日常交互在空闲时每 5 秒最多写一次且剥离图片 Base64，根治主线程偶发卡顿！
  if (flushSync || !db) {
    if (liteMirrorTimer) {
      window.clearTimeout(liteMirrorTimer);
      liteMirrorTimer = null;
    }
    writeLiteLocalStorageMirror(lsKey, state);
    return;
  }

  const now = Date.now();
  if (now - lastLiteMirrorAt >= 5000) {
    if (liteMirrorTimer) window.clearTimeout(liteMirrorTimer);
    liteMirrorTimer = window.setTimeout(() => {
      liteMirrorTimer = null;
      const run = () => writeLiteLocalStorageMirror(lsKey, state);
      const ric = (window as unknown as { requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => void }).requestIdleCallback;
      if (typeof ric === 'function') {
        ric(run, { timeout: 1500 });
      } else {
        run();
      }
    }, 800);
  }
}

export async function purgeProfileLedgerState(profileId: string): Promise<void> {
  if (!profileId || profileId === DEFAULT_PROFILE_ID) return;
  const { idbKey, lsKey } = resolveStorageKeys(profileId);
  const db = await openDB();
  if (db) {
    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        tx.objectStore(STORE_NAME).delete(idbKey);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
  }
  try {
    localStorage.removeItem(lsKey);
  } catch {
    // ignore
  }
}

export function buildBackupPayload(state: LedgerState): LedgerBackupData {
  return {
    version: CURRENT_SCHEMA_VERSION,
    exportedAt: Date.now(),
    transactions: state.transactions,
    books: state.books,
    categories: state.categories,
    accounts: state.accounts,
    dailyNotes: state.dailyNotes,
    diaryEntries: state.diaryEntries,
    schedules: state.schedules,
    recurringRules: state.recurringRules,
    aiReviews: state.aiReviews,
    aiConfig: state.aiConfig,
    pet: state.pet,
    rules: state.rules,
    merchantMappings: state.merchantMappings,
    settings: state.settings,
  };
}

export function parseBackupPayload(jsonText: string): LedgerState {
  const parsed = JSON.parse(jsonText) as Partial<LedgerBackupData>;
  if (!parsed || !Array.isArray(parsed.transactions)) {
    throw new Error('备份文件格式无效，缺少 transactions 字段');
  }
  // 导入安全清洗：严格要求 amount 为有限非负数值（防止 JSON null/NaN/Infinity 畸形记录污染本地账本）
  const cleanTransactions = parsed.transactions.filter(
    (t) =>
      t &&
      typeof t.id === 'string' &&
      t.id.length > 0 &&
      (t.type === 'expense' || t.type === 'income') &&
      typeof t.amount === 'number' &&
      Number.isFinite(t.amount) &&
      t.amount >= 0 &&
      t.amount <= 1e12
  );
  return mergeWithDefaults({
    ...parsed,
    transactions: cleanTransactions,
    schemaVersion: CURRENT_SCHEMA_VERSION,
  });
}

export function downloadTextFile(filename: string, content: string, mime = 'application/json') {
  const blob = new Blob([content], { type: `${mime};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
