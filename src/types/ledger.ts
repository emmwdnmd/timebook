export type TransactionType = 'expense' | 'income';

export type TransactionSource =
  | 'manual'
  | 'notification'
  | 'sms'
  | 'accessibility'
  | 'overlay_verified'
  | 'csv_import'
  | 'shortcut'
  | 'lan_sync';

export interface Transaction {
  id: string;
  bookId?: string; // 所属账本/多人分组 ID（默认 'book_personal'）
  type: TransactionType;
  amount: number;
  categoryId: string;
  accountId: string;
  merchant: string;
  note: string;
  timestamp: number; // 毫秒时间戳
  source: TransactionSource;
  authorDeviceId?: string; // 记账人设备 ID（多人分组用）
  authorName?: string; // 记账人昵称（如：我、老婆、爸爸）
  rawText?: string;
  smsSender?: string; // 短信发件号码（如 95555、10086，用于一键跳转系统原短信）
  smsThreadId?: string; // Android 系统短信会话 thread_id
  dedupKey?: string;
  tags?: string[];
  deleted?: boolean; // 软删除标记（局域网双向同步时防已删记录复活）
  createdAt: number;
  updatedAt: number;
}

export type BookPresetKind =
  | 'personal'
  | 'couple'
  | 'family'
  | 'roommate'
  | 'travel'
  | 'custom';

export interface BookMember {
  deviceId: string;
  nickname: string;
  role: 'admin' | 'member';
  joinedAt: number;
}

export interface LedgerBook {
  id: string;
  name: string;
  presetKind: BookPresetKind;
  isShared: boolean;
  role: 'admin' | 'member';
  adminDeviceId: string;
  groupSecret: string; // 管理员签发的群组加密密钥
  members: BookMember[];
  createdAt: number;
}

export interface Category {
  id: string;
  name: string;
  type: TransactionType;
  icon: string;
  color: string;
  isCustom?: boolean;
}

export interface Account {
  id: string;
  name: string;
  icon: string;
  color: string;
  initialBalance: number;
  isCustom?: boolean;
}

export type DiaryWeather = 'sunny' | 'cloudy' | 'rainy' | 'snowy' | 'night';

export interface DailyReviewNote {
  dateKey: string; // YYYY-MM-DD
  mood: 'great' | 'steady' | 'caution' | 'overspend';
  reflection: string; // 消费反思/日记正文（兼容旧数据）
  diaryTitle?: string; // 当日日记标题
  weather?: DiaryWeather; // 当日天气
  updatedAt: number;
}

export type ScheduleRemindMode = 'none' | 'notify' | 'alarm';
export type ScheduleCategory = 'life' | 'work' | 'health' | 'finance' | 'travel';

export interface ScheduleItem {
  id: string;
  dateKey: string; // YYYY-MM-DD
  timeStr: string; // HH:mm，例如 "09:30"
  title: string;
  note?: string;
  category: ScheduleCategory;
  completed: boolean;
  remindMode: ScheduleRemindMode; // 未来行程支持：none 不提醒 / notify 系统通知 / alarm 响铃闹钟
  remindBeforeMinutes: number; // 提前提醒分钟数（0 / 10 / 30 / 60）
  createdAt: number;
  updatedAt: number;
}

export type AiProviderId =
  | 'zhipu'
  | 'siliconflow'
  | 'deepseek'
  | 'openai'
  | 'gemini'
  | 'qwen'
  | 'kimi'
  | 'custom';

export interface AiConfig {
  provider: AiProviderId;
  apiKey: string;
  baseUrl: string;
  model: string;
  customSystemPrompt?: string;
}

export interface SavedAiReview {
  id: string;
  dateKey: string; // YYYY-MM-DD（日复盘）或 YYYY-MM（月复盘）
  scope: 'daily' | 'monthly';
  provider: AiProviderId;
  model: string;
  content: string;
  holidayName?: string;
  expenseTotal: number;
  incomeTotal: number;
  createdAt: number;
}

export type PetSpecies = 'cat' | 'shiba' | 'bunny' | 'dragon';

export type PetMoodState = 'happy' | 'hungry' | 'weak' | 'dead';

export type PetPersonality = 'warm' | 'tsundere' | 'lucky' | 'zen';

export type PetAccessoryId = 'none' | 'crown' | 'bell' | 'flower' | 'glasses' | 'ribbon';

export type PetRoomThemeId = 'auto' | 'cozy' | 'meadow' | 'starry';

export interface PetWishGoal {
  title: string;
  targetAmount: number;
  savedAmount: number;
}

export interface PetChatMessage {
  id: string;
  role: 'user' | 'pet';
  text: string;
  timestamp: number;
  isAi?: boolean;
}

export interface PetState {
  name: string;
  species: PetSpecies;
  foodCount: number; // 当前拥有的粮草数量
  coins?: number; // 记账/核对赚取的零氪时光币（用于解锁换装配饰与小屋）
  exp: number; // 亲密度经验值
  lastFedAt: number; // 上次喂食时间戳（决定 48h 虚弱 / 72h 嗝屁）
  lastCheckedDateKey: string; // 上次核对账单领粮日期 YYYY-MM-DD
  lastTxRewardDateKey: string; // 上次记账领粮日期 YYYY-MM-DD
  streakDays: number; // 连续喂食天数
  adoptedAt: number; // 本代领养时间
  reviveCount: number; // 历史复活/重启次数
  personality?: PetPersonality; // 性格人设
  accessory?: PetAccessoryId; // 当前佩戴配饰
  unlockedAccessories?: PetAccessoryId[]; // 已解锁配饰
  roomTheme?: PetRoomThemeId; // 小屋场景氛围
  wishGoal?: PetWishGoal; // 攒钱心愿单
  chatHistory: PetChatMessage[];
}

export interface ParseRule {
  id: string;
  name: string;
  enabled: boolean;
  sourceFilter: 'any' | 'sms' | 'notification' | 'accessibility';
  appOrSenderPattern: string;
  contentPattern: string;
  type: TransactionType | 'auto';
  defaultAccountName?: string;
  defaultCategoryId?: string;
  isCustom?: boolean;
}

export interface MerchantMapping {
  keyword: string;
  categoryId: string;
  type: TransactionType;
}

export type ThemeId =
  | 'minimal-frost'
  | 'mist-gray'
  | 'celadon-light'
  | 'warm-latte'
  | 'sakura-mist'
  | 'obsidian-ink'
  | 'cyber-neon'
  | 'aurora-pulse'
  | 'sunset-vapor'
  | 'matrix-mono';

export interface AppSettings {
  themeId: ThemeId;
  monthlyBudget: number;
  dailyBudget: number;
  dedupWindowSeconds: number;
  autoSyncOnResume: boolean;
  autoLearnMerchant: boolean;
  defaultScanSmsDays: number;
  currencySymbol: string;
  showNeonGlow: boolean;
  biometricLockEnabled: boolean; // 指纹/生物识别启动锁
  biometricLockOnResume: boolean; // 切回前台时是否重新验证指纹
  floatingCaptureEnabled: boolean; // 侧边快捷悬浮条总开关
  floatingOnlyInPayApps?: boolean; // 历史兼容字段（已废弃）
  screenshotWatchEnabled: boolean; // 三指截屏自动离线 OCR 识账开关
  deleteScreenshotDefault: boolean; // 审核确认入账后是否默认勾选顺手删掉截图
  deviceId: string; // 本机唯一匿名 ID（用于多人账本管理员鉴权）
  userNickname: string; // 我在多人账本中的称呼（如：我、老公、老婆、爸爸）
  activeBookId: string; // 当前选中的账本 ID
}

export interface LedgerBackupData {
  version: number;
  exportedAt: number;
  transactions: Transaction[];
  books: LedgerBook[];
  categories: Category[];
  accounts: Account[];
  dailyNotes: Record<string, DailyReviewNote>;
  schedules?: ScheduleItem[];
  aiReviews: Record<string, SavedAiReview>;
  aiConfig: AiConfig;
  pet: PetState;
  rules: ParseRule[];
  merchantMappings: MerchantMapping[];
  settings: AppSettings;
}

export interface RawCapturedEvent {
  id: string;
  source: 'notification' | 'sms' | 'accessibility' | 'overlay_verified';
  packageOrSender: string;
  title?: string;
  content: string;
  timestamp: number;
  threadId?: string;
  // 悬浮审核窗已由用户人工确认的结构化字段
  verifiedType?: TransactionType;
  verifiedAmount?: number;
  verifiedMerchant?: string;
  verifiedCategoryName?: string;
  verifiedNote?: string;
}

export interface NativePermissionStatus {
  isNativeAndroid: boolean;
  isNativeIOS: boolean;
  notificationListenerEnabled: boolean;
  smsPermissionGranted: boolean;
  mediaImagesPermissionGranted: boolean;
  ignoringBatteryOptimizations: boolean;
  overlayPermissionGranted: boolean;
}

export interface LanPeerDevice {
  serviceName: string;
  deviceName: string;
  host: string;
  port: number;
  mode: 'sync' | 'invite';
  groupId: string;
}
