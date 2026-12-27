export type TransactionType = 'expense' | 'income';

export type CurrencyCode =
  | 'CNY'
  | 'USD'
  | 'HKD'
  | 'JPY'
  | 'KRW'
  | 'EUR'
  | 'GBP'
  | 'SGD'
  | 'AUD'
  | 'CAD';

export interface CurrencyExchangeMeta {
  fromCurrency: CurrencyCode;
  fromAmount: number;
  rate: number;
  toCurrency: CurrencyCode;
  toAmount: number;
  settledAt: number;
}

export type TransactionSource =
  | 'manual'
  | 'notification'
  | 'sms'
  | 'accessibility'
  | 'overlay_verified'
  | 'csv_import'
  | 'shortcut'
  | 'lan_sync'
  | 'recurring'
  | 'fx_exchange';

export interface Transaction {
  id: string;
  bookId?: string; // 所属账本/多人分组 ID（默认 'book_personal'）
  type: TransactionType;
  amount: number;
  currency?: CurrencyCode; // 交易币种（缺省即当前主货币，外币与主币独立分开统计）
  exchangeMeta?: CurrencyExchangeMeta; // 外币结汇转入本币账户的汇率与溯源记录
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

export type DiaryPaperId =
  | DiaryWeather
  | 'sakura'
  | 'sunset'
  | 'forest'
  | 'cafe'
  | 'ocean'
  | 'amber'
  | 'lavender';

// 12 种细腻心情（保留原有 4 种 ID 完全向后兼容，精准 1 对 1 联动 12 款手绘水彩纸）
export type DiaryMood =
  | 'great'
  | 'sweet'
  | 'healing'
  | 'steady'
  | 'cozy'
  | 'inspired'
  | 'cloudy_calm'
  | 'caution'
  | 'emo'
  | 'snow_quiet'
  | 'overspend'
  | 'night_muse';

export interface DailyReviewNote {
  dateKey: string; // YYYY-MM-DD
  mood: DiaryMood;
  reflection: string; // 消费反思/随记正文（兼容旧数据）
  diaryTitle?: string; // 当日随记标题（兼容旧数据）
  weather?: DiaryWeather; // 当日天气（兼容旧数据）
  diaryTags?: string[]; // 生活/情绪标签（兼容旧数据）
  updatedAt: number;
}

export interface DiaryPhoto {
  id: string;
  dataUrl: string; // 离线压缩后的图片 DataURL（存入 IndexedDB）
  caption?: string; // 拍立得白色底边手写风一句话配文
}

// 5 款手绘日记字体（默认铅笔手写体离线内置，同时支持霞鹜文楷、文艺宋体、软萌圆体、标准黑体自定义切换）
export type DiaryFontId = 'pencil' | 'wenkai' | 'song' | 'rounded' | 'standard';

export interface DiaryChapter {
  id: string;
  title: string;
  subtitle?: string;
  color: string;
  entryDateKeys: string[]; // 归属该章节的日记日期列表
  createdAt: number;
}

export type RecurringFrequency = 'monthly' | 'weekly' | 'daily' | 'yearly';

export interface RecurringRule {
  id: string;
  bookId: string;
  name: string;
  type: TransactionType;
  amount: number;
  currency?: CurrencyCode;
  categoryId: string;
  accountId: string;
  merchant: string;
  note?: string;
  frequency: RecurringFrequency;
  dayOfMonth?: number; // 1-31（每月几号，月末自动对齐）
  dayOfWeek?: number; // 0(周日)-6(周六)
  monthOfYear?: number; // 1-12（每年几月）
  startDateKey: string; // YYYY-MM-DD
  enabled: boolean;
  lastGeneratedDateKey?: string;
  createdAt: number;
  updatedAt: number;
}

export interface DiaryEntry {
  id: string;
  dateKey: string; // YYYY-MM-DD（一天一页手绘绘本）
  title: string;
  content: string;
  weather: DiaryWeather;
  paperStyle?: DiaryPaperId; // 当前使用的手绘水彩纸（默认随天气切换）
  customPaperLocked?: boolean; // 是否由用户手动自定义锁定画纸（锁定后切换天气不再覆盖）
  fontStyle?: DiaryFontId; // 手绘日记正文字体（缺省为铅笔手写体 pencil）
  mood: DiaryMood;
  tags: string[];
  images: DiaryPhoto[];
  createdAt: number;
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
  foodCount: number; // 当前拥有的粮草数量（背包上限 2 份）
  coins?: number; // 记账/核对赚取的零氪时光币（用于解锁换装配饰与小屋）
  exp: number; // 亲密度经验值
  lastFedAt: number; // 上次喂食时间戳（48h 饱食衰减基准）
  fullnessBase?: number; // 上次喂食后的饱食度 (0-100)，旧存档缺省按 100 计算
  lastFoodEarnedDateKey?: string; // 当日统一领粮日期（记账与 0 消费核对共享每日 1 份上限）
  lastCheckedDateKey: string; // 上次核对账单领粮日期 YYYY-MM-DD
  lastTxRewardDateKey: string; // 上次记账领粮日期 YYYY-MM-DD
  reviveStreakDates?: string[]; // 嗝屁后连续记账/核对的日期列表（满 5 天解锁复活，断签清零）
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

export type AppLanguage = 'zh-CN' | 'zh-TW' | 'en' | 'ja' | 'ko';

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

export interface CustomThemePalette {
  bgBase: string; // 色彩 1：页面大底色
  bgCard: string; // 色彩 2：卡片与面板底色
  primary: string; // 色彩 3：主强调色（按钮 / 选中态）
  secondary: string; // 色彩 4：辅助点缀色（渐变 / 徽章 / 装饰）
  textColor: string; // 色彩 5：主文字色
}

export interface CustomThemePreset {
  id: string;
  name: string;
  palette: CustomThemePalette;
  decorStyle: ThemeId | 'none';
  createdAt: number;
  updatedAt: number;
}

export interface DemoBackupSnapshot {
  savedAt: number;
  bookId: string;
  transactions: Transaction[];
  diaryEntries: Record<string, DiaryEntry>;
  dailyNotes: Record<string, DailyReviewNote>;
  schedules: ScheduleItem[];
}

export interface AppSettings {
  themeId: ThemeId;
  activeCustomThemeId?: string | null; // 激活中的自定义风格预设 ID（为空时使用内置 themeId）
  customThemes?: CustomThemePreset[]; // 用户自定义色彩预设列表（不限数量）
  primaryCurrency?: CurrencyCode; // 本国主货币（默认 CNY，与其他外币分开独立统计）
  fxRatesToUsd?: Partial<Record<CurrencyCode, number>>; // 1 USD 对应各币种汇率缓存（支持实时刷新与手调）
  fxUpdatedAt?: number; // 汇率最后刷新时间戳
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
  userNickname: string; // 我的昵称（显示于设置个人名片与多人账本称呼）
  userAvatar?: string; // 个人头像（内置 'preset:xxx' 或相册裁剪压缩后的 data:image/jpeg Base64）
  userBio?: string; // 个性签名 / 记账座右铭
  activeBookId: string; // 当前选中的账本 ID
  diaryFontId?: DiaryFontId; // 默认手绘日记正文字体偏好（缺省 'pencil' 铅笔手写体）
  customDiaryTags?: string[]; // 用户自定义加入的日记主题库（离线永久保存）
  diaryChapters?: DiaryChapter[]; // 手绘日记本自定义章节目录
  dailyBackupEnabled?: boolean; // 每晚自动滚动备份开关（默认开启：新备份成功后自动清理前一晚旧备份）
  dailyBackupHour?: number; // 每晚自动备份触发小时（20~23，默认 21 点）
  language?: AppLanguage; // 界面语言（支持 简体中文 / 繁體中文 / English / 日本語 / 한국어）
}

export interface LedgerBackupData {
  version: number;
  exportedAt: number;
  transactions: Transaction[];
  books: LedgerBook[];
  categories: Category[];
  accounts: Account[];
  dailyNotes: Record<string, DailyReviewNote>;
  diaryEntries?: Record<string, DiaryEntry>;
  schedules?: ScheduleItem[];
  recurringRules?: RecurringRule[];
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
  mediaImagesPartialOnly?: boolean; // Android 14+ 仅选了「部分允许照片」时为 true，需提醒改为「全部允许」
  ignoringBatteryOptimizations: boolean;
  overlayPermissionGranted: boolean;
  deviceManufacturer?: string; // 如 vivo / xiaomi / huawei / honor / oppo / samsung
  deviceBrand?: string;
  sdkInt?: number;
}

export interface LanPeerDevice {
  serviceName: string;
  deviceName: string;
  host: string;
  port: number;
  mode: 'sync' | 'invite';
  groupId: string;
}
