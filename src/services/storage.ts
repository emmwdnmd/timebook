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
  DiaryEntry,
  LedgerBackupData,
  LedgerBook,
  MerchantMapping,
  ParseRule,
  PetState,
  SavedAiReview,
  ScheduleItem,
  Transaction,
} from '../types/ledger';

const STORAGE_KEY = 'neon_ledger_offline_state_v1';
const DB_NAME = 'NeonLedgerOfflineDB';
const STORE_NAME = 'kv_store';
const STATE_RECORD_KEY = 'app_state_v1';
const CURRENT_SCHEMA_VERSION = 7;

export interface LedgerState {
  schemaVersion?: number;
  transactions: Transaction[];
  books: LedgerBook[];
  categories: Category[];
  accounts: Account[];
  dailyNotes: Record<string, DailyReviewNote>;
  diaryEntries: Record<string, DiaryEntry>;
  schedules: ScheduleItem[];
  aiReviews: Record<string, SavedAiReview>;
  aiConfig: AiConfig;
  pet: PetState;
  rules: ParseRule[];
  merchantMappings: MerchantMapping[];
  settings: AppSettings;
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
    aiReviews: {},
    aiConfig: DEFAULT_AI_CONFIG,
    pet: createDefaultPetState(),
    rules: DEFAULT_PARSE_RULES,
    merchantMappings: DEFAULT_MERCHANT_MAPPINGS,
    settings: {
      ...DEFAULT_SETTINGS,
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

function openDB(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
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
  };
}

export async function loadLedgerState(): Promise<LedgerState> {
  const db = await openDB();
  if (db) {
    try {
      const fromIdb = await new Promise<Partial<LedgerState> | null>((resolve) => {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const store = tx.objectStore(STORE_NAME);
        const req = store.get(STATE_RECORD_KEY);
        req.onsuccess = () => resolve((req.result as Partial<LedgerState>) || null);
        req.onerror = () => resolve(null);
      });
      if (fromIdb) {
        const merged = mergeWithDefaults(fromIdb);
        if (!fromIdb.schemaVersion || fromIdb.schemaVersion < CURRENT_SCHEMA_VERSION) {
          await saveLedgerState(merged);
        }
        return merged;
      }
    } catch {
      // fallback
    }
  }

  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<LedgerState>;
      const merged = mergeWithDefaults(parsed);
      if (!parsed.schemaVersion || parsed.schemaVersion < CURRENT_SCHEMA_VERSION) {
        await saveLedgerState(merged);
      }
      return merged;
    }
  } catch {
    // ignore
  }

  const initial = createInitialState();
  initial.transactions = generateDemoTransactions();
  await saveLedgerState(initial);
  return initial;
}

export async function saveLedgerState(state: LedgerState): Promise<void> {
  // 优先落盘到支持数百 MB 的 IndexedDB（完整无损保存手绘日记含本地照片）
  const db = await openDB();
  if (db) {
    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        tx.objectStore(STORE_NAME).put(state, STATE_RECORD_KEY);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
  }

  // localStorage 同步镜像：若因多张高分日记照片超出 5MB 配额，自动降级剥离照片 Base64 保持账单/文字镜像新鲜
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    try {
      const liteDiaryEntries: LedgerState['diaryEntries'] = {};
      Object.entries(state.diaryEntries || {}).forEach(([k, entry]) => {
        liteDiaryEntries[k] = { ...entry, images: [] };
      });
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ ...state, diaryEntries: liteDiaryEntries })
      );
    } catch {
      // ignore quota error
    }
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
  return mergeWithDefaults({
    ...parsed,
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
