import {
  Account,
  AiConfig,
  AppSettings,
  Category,
  LedgerBook,
  MerchantMapping,
  ParseRule,
  PetState,
} from '../types/ledger';

export const DEFAULT_CATEGORIES: Category[] = [
  // ========== 支出分类（生活 + 经营 + 投资全覆盖） ==========
  { id: 'exp_food', name: '餐饮美食', type: 'expense', icon: 'Utensils', color: '#FF5E7E' },
  { id: 'exp_drink', name: '咖啡饮品', type: 'expense', icon: 'Coffee', color: '#FF9E2C' },
  { id: 'exp_utilities', name: '水电燃气', type: 'expense', icon: 'Droplets', color: '#06B6D4' },
  { id: 'exp_housing', name: '房租物业', type: 'expense', icon: 'Home', color: '#38BDF8' },
  { id: 'exp_transport', name: '交通出行', type: 'expense', icon: 'Car', color: '#3B82F6' },
  { id: 'exp_shopping', name: '日用购物', type: 'expense', icon: 'ShoppingBag', color: '#A855F7' },
  { id: 'exp_clothes', name: '服饰美妆', type: 'expense', icon: 'Shirt', color: '#EC4899' },
  { id: 'exp_digital', name: '数码通讯', type: 'expense', icon: 'Cpu', color: '#6366F1' },
  { id: 'exp_fun', name: '休闲娱乐', type: 'expense', icon: 'Gamepad2', color: '#F472B6' },
  { id: 'exp_fitness', name: '运动健身', type: 'expense', icon: 'Dumbbell', color: '#10B981' },
  { id: 'exp_health', name: '医疗健康', type: 'expense', icon: 'HeartPulse', color: '#14B8A6' },
  { id: 'exp_study', name: '学习成长', type: 'expense', icon: 'BookOpen', color: '#EAB308' },
  { id: 'exp_social', name: '人情社交', type: 'expense', icon: 'Gift', color: '#FB7185' },
  { id: 'exp_pet', name: '宠物萌宠', type: 'expense', icon: 'PawPrint', color: '#F59E0B' },
  { id: 'exp_travel', name: '旅行度假', type: 'expense', icon: 'Plane', color: '#0EA5E9' },
  { id: 'exp_store_cost', name: '门店进货/成本', type: 'expense', icon: 'Store', color: '#F97316' },
  { id: 'exp_stock_loss', name: '股票/投资投入', type: 'expense', icon: 'CandlestickChart', color: '#EF4444' },
  { id: 'exp_other', name: '其他支出', type: 'expense', icon: 'Layers', color: '#94A3B8' },

  // ========== 收入分类（职场 + 经营 + 金融资产全覆盖） ==========
  { id: 'inc_salary', name: '工资薪水', type: 'income', icon: 'Briefcase', color: '#059669' },
  { id: 'inc_store', name: '门店收入', type: 'income', icon: 'Store', color: '#10B981' },
  { id: 'inc_stock', name: '股票收益', type: 'income', icon: 'CandlestickChart', color: '#F59E0B' },
  { id: 'inc_invest', name: '基金/理财', type: 'income', icon: 'TrendingUp', color: '#06B6D4' },
  { id: 'inc_bonus', name: '奖金绩效', type: 'income', icon: 'Sparkles', color: '#3B82F6' },
  { id: 'inc_side', name: '副业兼职', type: 'income', icon: 'Zap', color: '#8B5CF6' },
  { id: 'inc_rent', name: '房租/分红', type: 'income', icon: 'Building2', color: '#0EA5E9' },
  { id: 'inc_reimburse', name: '报销入账', type: 'income', icon: 'Receipt', color: '#14B8A6' },
  { id: 'inc_refund', name: '退款返现', type: 'income', icon: 'RotateCcw', color: '#2DD4BF' },
  { id: 'inc_gift', name: '红包转账', type: 'income', icon: 'Gift', color: '#EC4899' },
  { id: 'inc_other', name: '其他收入', type: 'income', icon: 'PlusCircle', color: '#94A3B8' },
];

export const DEFAULT_ACCOUNTS: Account[] = [
  { id: 'acc_wechat', name: '微信支付', icon: 'MessageCircle', color: '#07C160', initialBalance: 0 },
  { id: 'acc_alipay', name: '支付宝', icon: 'Wallet', color: '#1677FF', initialBalance: 0 },
  { id: 'acc_bank', name: '储蓄卡', icon: 'Landmark', color: '#0EA5E9', initialBalance: 0 },
  { id: 'acc_credit', name: '信用卡', icon: 'CreditCard', color: '#8B5CF6', initialBalance: 0 },
  { id: 'acc_stock', name: '证券账户', icon: 'CandlestickChart', color: '#F59E0B', initialBalance: 0 },
  { id: 'acc_store', name: '门店收款码', icon: 'Store', color: '#10B981', initialBalance: 0 },
  { id: 'acc_cash', name: '现金/其他', icon: 'Banknote', color: '#64748B', initialBalance: 0 },
];

export const PERSONAL_BOOK_ID = 'book_personal';

export function generateRandomToken(len = 24): string {
  const chars = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  let out = '';
  for (let i = 0; i < len; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

export function createDefaultPersonalBook(deviceId: string, nickname = '我'): LedgerBook {
  const now = Date.now();
  return {
    id: PERSONAL_BOOK_ID,
    name: '独享小金库',
    presetKind: 'personal',
    isShared: false,
    role: 'admin',
    adminDeviceId: deviceId,
    groupSecret: '',
    members: [
      {
        deviceId,
        nickname,
        role: 'admin',
        joinedAt: now,
      },
    ],
    createdAt: now,
  };
}

export const SHARED_BOOK_PRESETS: Array<{
  kind: LedgerBook['presetKind'];
  name: string;
  subtitle: string;
  suggestedNickname: string;
}> = [
  { kind: 'couple', name: '双人小窝', subtitle: '情侣日常开销与甜蜜共账', suggestedNickname: '我' },
  { kind: 'family', name: '暖心家账', subtitle: '家庭买菜水电与共同储蓄', suggestedNickname: '家人' },
  { kind: 'roommate', name: '同檐AA账', subtitle: '合租水电网费清晰分摊', suggestedNickname: '室友' },
  { kind: 'travel', name: '结伴同行账', subtitle: '出游聚会实时同步记录', suggestedNickname: '旅伴' },
];

export const DEFAULT_SETTINGS: AppSettings = {
  themeId: 'warm-latte', // 默认使用护眼暖杏纸白预设风格
  monthlyBudget: 4000,
  dailyBudget: 150,
  dedupWindowSeconds: 60,
  autoSyncOnResume: true,
  autoLearnMerchant: true,
  defaultScanSmsDays: 14,
  currencySymbol: '¥',
  showNeonGlow: true,
  biometricLockEnabled: false,
  biometricLockOnResume: true,
  floatingCaptureEnabled: false,
  floatingOnlyInPayApps: false,
  screenshotWatchEnabled: true, // 授完相册权限后自动生效：三指下滑截屏秒识账单
  deleteScreenshotDefault: false, // 审核弹窗中提供「入账后顺手删掉这张截图」勾选框
  deviceId: '',
  userNickname: '时光旅人',
  userAvatar: 'preset:shiba',
  userBio: '认真记录每一天的小确幸 ✨',
  activeBookId: PERSONAL_BOOK_ID,
  dailyBackupEnabled: true,
  dailyBackupHour: 21,
  language: 'zh-CN',
};

export const DEFAULT_AI_CONFIG: AiConfig = {
  provider: 'zhipu',
  apiKey: '',
  baseUrl: 'https://open.bigmodel.cn/api/paas/v4/chat/completions',
  model: 'glm-4-flash',
  customSystemPrompt: '',
};

export function createDefaultPetState(now = Date.now()): PetState {
  return {
    name: '小时',
    species: 'shiba',
    foodCount: 1, // 新手赠送 1 份香脆肉骨头（背包上限 2 份）
    coins: 40, // 赠送 40 时光币可直接体验换装
    exp: 10,
    lastFedAt: now,
    fullnessBase: 100,
    lastFoodEarnedDateKey: '',
    lastCheckedDateKey: '',
    lastTxRewardDateKey: '',
    reviveStreakDates: [],
    streakDays: 1,
    adoptedAt: now,
    reviveCount: 0,
    personality: 'warm',
    accessory: 'none',
    unlockedAccessories: ['none', 'flower'],
    roomTheme: 'auto',
    wishGoal: {
      title: '攒一笔小惊喜基金',
      targetAmount: 1000,
      savedAmount: 0,
    },
    chatHistory: [
      {
        id: 'pet_welcome',
        role: 'pet',
        text: '汪呜～主人你好呀！我是你在时光记本里的 3D 元气小柴「小时」🐕 每天记账或无消费核对只能领 1 份肉骨头（最多囤 2 份），每 24 小时我会掉 50% 饱食度，满 48 小时不喂就会直接饿晕哦！如果不小心饿晕了，需要主人连续记账 5 天点亮星石才能唤醒我，我们一起坚持每天记账吧✨',
        timestamp: now,
      },
    ],
  };
}

/**
 * 内置离线自动记账解析规则库（支持用户在 APP 内自由新增、编辑、启停）
 */
export const DEFAULT_PARSE_RULES: ParseRule[] = [
  // 0. 运营商话费/流量充值（支出），优先匹配防止被末尾“至高加享88元”广告干扰
  {
    id: 'rule_telecom_recharge',
    name: '运营商-话费/流量充值支出',
    enabled: true,
    sourceFilter: 'any',
    appOrSenderPattern: '10086|10010|10000|中国移动|中国联通|中国电信|充值提醒',
    contentPattern:
      '(?:成功充值|充值|缴费|交费)[^\\d]{0,12}(?:人民币|RMB|￥|¥)?\\s*(\\d+(?:,\\d{3})*(?:\\.\\d{1,2})?)\\s*元',
    type: 'expense',
    defaultAccountName: '微信支付',
    defaultCategoryId: 'exp_digital',
  },
  // 1. 收入规则优先于支出规则，避免通知标题含“微信支付”把收款/退款误判为支出
  {
    id: 'rule_wechat_pay_in',
    name: '微信支付-收款/红包入账',
    enabled: true,
    sourceFilter: 'any',
    appOrSenderPattern: 'tencent\\.mm|微信',
    contentPattern:
      '(?:收款|已存入零钱|收到转账|退款到账|赞赏码收款)[^\\d]{0,14}(?:人民币|RMB|￥|¥)?\\s*(\\d+(?:,\\d{3})*(?:\\.\\d{1,2})?)\\s*元?',
    type: 'income',
    defaultAccountName: '微信支付',
  },
  {
    id: 'rule_wechat_pay_out',
    name: '微信支付-支出通知',
    enabled: true,
    sourceFilter: 'any',
    appOrSenderPattern: 'tencent\\.mm|微信',
    contentPattern:
      '(?:已付款|付款|支付成功|扣款|消费)[^\\d]{0,12}(?:人民币|RMB|￥|¥)?\\s*(\\d+(?:,\\d{3})*(?:\\.\\d{1,2})?)\\s*元?',
    type: 'expense',
    defaultAccountName: '微信支付',
  },
  {
    id: 'rule_alipay_in',
    name: '支付宝-收款/退款入账',
    enabled: true,
    sourceFilter: 'any',
    appOrSenderPattern: 'AlipayGphone|支付宝',
    contentPattern:
      '(?:向你付款|已收款|收款|到账|转入|退款成功)[^\\d]{0,14}(?:人民币|RMB|￥|¥)?\\s*(\\d+(?:,\\d{3})*(?:\\.\\d{1,2})?)\\s*元?',
    type: 'income',
    defaultAccountName: '支付宝',
  },
  {
    id: 'rule_alipay_out',
    name: '支付宝-付款/花呗支出',
    enabled: true,
    sourceFilter: 'any',
    appOrSenderPattern: 'AlipayGphone|支付宝',
    contentPattern:
      '(?:成功付款|已付款|支出|消费|扣款|花呗)[^\\d]{0,14}(?:人民币|RMB|￥|¥)?\\s*(\\d+(?:,\\d{3})*(?:\\.\\d{1,2})?)\\s*元?',
    type: 'expense',
    defaultAccountName: '支付宝',
  },
  {
    id: 'rule_bank_sms_in',
    name: '主流银行-收入/工资入账',
    enabled: true,
    sourceFilter: 'any',
    appOrSenderPattern:
      '955\\d{2}|951\\d{2}|银行|unionpay|云闪付|招商|工商|建设|农业|中国银行|交通|平安|中信|浦发|光大|广发|兴业|邮储',
    contentPattern:
      '(?:收入|转入|入账|工资|代发|退款|到账|存入)[^\\d]{0,16}(?:人民币|RMB|CNY|￥|¥)?\\s*(\\d+(?:,\\d{3})*(?:\\.\\d{1,2})?)\\s*元?',
    type: 'income',
    defaultAccountName: '储蓄卡',
  },
  {
    id: 'rule_bank_sms_out',
    name: '主流银行-支出短信/通知',
    enabled: true,
    sourceFilter: 'any',
    appOrSenderPattern:
      '955\\d{2}|951\\d{2}|银行|unionpay|云闪付|招商|工商|建设|农业|中国银行|交通|平安|中信|浦发|光大|广发|兴业|邮储',
    contentPattern:
      '(?:消费|支出|扣款|支付|转出|网上支付|快捷支付|刷卡)[^\\d]{0,16}(?:人民币|RMB|CNY|￥|¥)?\\s*(\\d+(?:,\\d{3})*(?:\\.\\d{1,2})?)\\s*元?',
    type: 'expense',
    defaultAccountName: '储蓄卡',
  },
  {
    id: 'rule_generic_amount',
    name: '通用动账兜底识别',
    enabled: true,
    sourceFilter: 'any',
    appOrSenderPattern: '.*',
    contentPattern:
      '(?:支出|消费|付款|扣款|收入|入账|到账|收款)[^\\d]{0,10}(?:人民币|RMB|￥|¥)?\\s*(\\d+(?:,\\d{3})*(?:\\.\\d{1,2})?)\\s*元',
    type: 'auto',
  },
];

export const DEFAULT_MERCHANT_MAPPINGS: MerchantMapping[] = [
  // 餐饮
  { keyword: '美团外卖', categoryId: 'exp_food', type: 'expense' },
  { keyword: '饿了么', categoryId: 'exp_food', type: 'expense' },
  { keyword: '肯德基', categoryId: 'exp_food', type: 'expense' },
  { keyword: '麦当劳', categoryId: 'exp_food', type: 'expense' },
  { keyword: '海底捞', categoryId: 'exp_food', type: 'expense' },
  { keyword: '面馆', categoryId: 'exp_food', type: 'expense' },
  { keyword: '餐厅', categoryId: 'exp_food', type: 'expense' },
  { keyword: '烧烤', categoryId: 'exp_food', type: 'expense' },
  { keyword: '火锅', categoryId: 'exp_food', type: 'expense' },
  { keyword: '食堂', categoryId: 'exp_food', type: 'expense' },
  { keyword: '餐饮', categoryId: 'exp_food', type: 'expense' },
  // 饮品
  { keyword: '瑞幸', categoryId: 'exp_drink', type: 'expense' },
  { keyword: '星巴克', categoryId: 'exp_drink', type: 'expense' },
  { keyword: '霸王茶姬', categoryId: 'exp_drink', type: 'expense' },
  { keyword: '喜茶', categoryId: 'exp_drink', type: 'expense' },
  { keyword: '蜜雪冰城', categoryId: 'exp_drink', type: 'expense' },
  { keyword: '库迪', categoryId: 'exp_drink', type: 'expense' },
  { keyword: '咖啡', categoryId: 'exp_drink', type: 'expense' },
  { keyword: '奶茶', categoryId: 'exp_drink', type: 'expense' },
  // 水电燃气 & 居住
  { keyword: '国家电网', categoryId: 'exp_utilities', type: 'expense' },
  { keyword: '南方电网', categoryId: 'exp_utilities', type: 'expense' },
  { keyword: '电费', categoryId: 'exp_utilities', type: 'expense' },
  { keyword: '水费', categoryId: 'exp_utilities', type: 'expense' },
  { keyword: '燃气', categoryId: 'exp_utilities', type: 'expense' },
  { keyword: '物业', categoryId: 'exp_housing', type: 'expense' },
  { keyword: '房租', categoryId: 'exp_housing', type: 'expense' },
  // 交通
  { keyword: '滴滴', categoryId: 'exp_transport', type: 'expense' },
  { keyword: '高德打车', categoryId: 'exp_transport', type: 'expense' },
  { keyword: '地铁', categoryId: 'exp_transport', type: 'expense' },
  { keyword: '公交', categoryId: 'exp_transport', type: 'expense' },
  { keyword: '12306', categoryId: 'exp_transport', type: 'expense' },
  { keyword: '中石化', categoryId: 'exp_transport', type: 'expense' },
  { keyword: '中石油', categoryId: 'exp_transport', type: 'expense' },
  { keyword: '加油', categoryId: 'exp_transport', type: 'expense' },
  { keyword: '停车', categoryId: 'exp_transport', type: 'expense' },
  // 购物 & 服饰
  { keyword: '淘宝', categoryId: 'exp_shopping', type: 'expense' },
  { keyword: '天猫', categoryId: 'exp_shopping', type: 'expense' },
  { keyword: '京东', categoryId: 'exp_shopping', type: 'expense' },
  { keyword: '拼多多', categoryId: 'exp_shopping', type: 'expense' },
  { keyword: '盒马', categoryId: 'exp_shopping', type: 'expense' },
  { keyword: '山姆', categoryId: 'exp_shopping', type: 'expense' },
  { keyword: '便利店', categoryId: 'exp_shopping', type: 'expense' },
  { keyword: '优衣库', categoryId: 'exp_clothes', type: 'expense' },
  // 数码通讯 & 娱乐 & 健身 & 医疗
  { keyword: '中国移动', categoryId: 'exp_digital', type: 'expense' },
  { keyword: '中国联通', categoryId: 'exp_digital', type: 'expense' },
  { keyword: '中国电信', categoryId: 'exp_digital', type: 'expense' },
  { keyword: '话费', categoryId: 'exp_digital', type: 'expense' },
  { keyword: '健身', categoryId: 'exp_fitness', type: 'expense' },
  { keyword: '电影', categoryId: 'exp_fun', type: 'expense' },
  { keyword: '医院', categoryId: 'exp_health', type: 'expense' },
  { keyword: '药房', categoryId: 'exp_health', type: 'expense' },
  // 投资与经营
  { keyword: '证券', categoryId: 'exp_stock_loss', type: 'expense' },
  { keyword: '进货', categoryId: 'exp_store_cost', type: 'expense' },
  // 收入关键词
  { keyword: '工资', categoryId: 'inc_salary', type: 'income' },
  { keyword: '代发', categoryId: 'inc_salary', type: 'income' },
  { keyword: '门店', categoryId: 'inc_store', type: 'income' },
  { keyword: '收款码', categoryId: 'inc_store', type: 'income' },
  { keyword: '营业', categoryId: 'inc_store', type: 'income' },
  { keyword: '股票', categoryId: 'inc_stock', type: 'income' },
  { keyword: '证券', categoryId: 'inc_stock', type: 'income' },
  { keyword: '银证转账', categoryId: 'inc_stock', type: 'income' },
  { keyword: '基金', categoryId: 'inc_invest', type: 'income' },
  { keyword: '收益', categoryId: 'inc_invest', type: 'income' },
  { keyword: '分红', categoryId: 'inc_rent', type: 'income' },
  { keyword: '报销', categoryId: 'inc_reimburse', type: 'income' },
  { keyword: '奖金', categoryId: 'inc_bonus', type: 'income' },
  { keyword: '退款', categoryId: 'inc_refund', type: 'income' },
  { keyword: '红包', categoryId: 'inc_gift', type: 'income' },
];
