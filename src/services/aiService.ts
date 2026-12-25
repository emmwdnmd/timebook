import {
  Account,
  AiConfig,
  AiProviderId,
  AppSettings,
  Category,
  Transaction,
} from '../types/ledger';
import { formatDateKey, getMonthKey } from './reviewEngine';
import { getHolidayInfo } from '../data/holidays';
import { nativeHttpPostJson } from './nativeBridge';

export interface AiProviderPreset {
  id: AiProviderId;
  name: string;
  badge: string;
  isFreeFriendly: boolean;
  baseUrl: string;
  defaultModel: string;
  models: string[];
  keyPlaceholder: string;
  registerUrl: string;
  setupSteps: string[];
}

export const AI_PROVIDER_PRESETS: AiProviderPreset[] = [
  {
    id: 'zhipu',
    name: '智谱 GLM（免费推荐）',
    badge: '永久免费 · 国内直连',
    isFreeFriendly: true,
    baseUrl: 'https://open.bigmodel.cn/api/paas/v4/chat/completions',
    defaultModel: 'glm-4-flash',
    models: ['glm-4-flash', 'glm-4.5-flash', 'glm-4-flash-250414', 'glm-4-air'],
    keyPlaceholder: '粘贴智谱 API Key（格式如 xxxxx.xxxxx）',
    registerUrl: 'https://open.bigmodel.cn',
    setupSteps: [
      '用手机浏览器打开 open.bigmodel.cn，用手机号免费注册登录',
      '点击页面右上角「API Keys」→ 点击「添加新的 API Key」→ 随便起个名字保存',
      '点「复制」按钮，回到本页面粘贴到下方输入框即可永久免费使用 glm-4-flash',
    ],
  },
  {
    id: 'siliconflow',
    name: '硅基流动（免费模型）',
    badge: '免费可用 · 国内直连',
    isFreeFriendly: true,
    baseUrl: 'https://api.siliconflow.cn/v1/chat/completions',
    defaultModel: 'Qwen/Qwen2.5-7B-Instruct',
    models: [
      'Qwen/Qwen2.5-7B-Instruct',
      'THUDM/glm-4-9b-chat',
      'deepseek-ai/DeepSeek-V3',
    ],
    keyPlaceholder: '粘贴硅基流动 API Key（以 sk- 开头）',
    registerUrl: 'https://cloud.siliconflow.cn',
    setupSteps: [
      '用手机浏览器打开 cloud.siliconflow.cn，用手机号免费注册登录',
      '在左侧菜单找到「API 密钥」→ 点击「新建 API 密钥」并复制',
      '回到本页面粘贴即可（默认已选好免费开源模型 Qwen2.5-7B，无需充值）',
    ],
  },
  {
    id: 'gemini',
    name: 'Google Gemini',
    badge: '每日免费额度',
    isFreeFriendly: true,
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions',
    defaultModel: 'gemini-2.5-flash',
    models: ['gemini-2.5-flash', 'gemini-2.5-pro'],
    keyPlaceholder: '粘贴 Google AI Studio Key（AIza 开头）',
    registerUrl: 'https://aistudio.google.com/apikey',
    setupSteps: [
      '打开 aistudio.google.com/apikey 并登录 Google 账号（需可访问 Google 网络）',
      '点击「Create API Key」生成免费密钥并复制',
      '回到本页面粘贴到下方输入框，点击测试连接即可',
    ],
  },
  {
    id: 'deepseek',
    name: 'DeepSeek',
    badge: '高性价比 · 国内直连',
    isFreeFriendly: false,
    baseUrl: 'https://api.deepseek.com/v1/chat/completions',
    defaultModel: 'deepseek-chat',
    models: ['deepseek-chat', 'deepseek-reasoner'],
    keyPlaceholder: '粘贴 DeepSeek API Key（sk- 开头）',
    registerUrl: 'https://platform.deepseek.com/api_keys',
    setupSteps: [
      '打开 platform.deepseek.com 注册登录并充值少量余额（几块钱能复盘上千次）',
      '进入左侧「API keys」→「创建 API key」→ 立刻复制保存',
      '回到本页面粘贴即可使用深度复盘',
    ],
  },
  {
    id: 'qwen',
    name: '通义千问 Qwen',
    badge: '阿里云直连',
    isFreeFriendly: false,
    baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions',
    defaultModel: 'qwen-plus',
    models: ['qwen-plus', 'qwen-turbo', 'qwen-max'],
    keyPlaceholder: '粘贴阿里云百炼 API Key（sk- 开头）',
    registerUrl: 'https://bailian.console.aliyun.com',
    setupSteps: [
      '打开 bailian.console.aliyun.com 使用支付宝/阿里云登录（新用户常有免费体验包）',
      '右上角进入「API-KEY 管理」→ 创建并复制 Key',
      '回到本页面粘贴即可直连使用',
    ],
  },
  {
    id: 'kimi',
    name: 'Kimi (月之暗面)',
    badge: '国内直连',
    isFreeFriendly: false,
    baseUrl: 'https://api.moonshot.cn/v1/chat/completions',
    defaultModel: 'moonshot-v1-8k',
    models: ['moonshot-v1-8k', 'kimi-k2-0711-preview'],
    keyPlaceholder: '粘贴 Moonshot API Key（sk- 开头）',
    registerUrl: 'https://platform.moonshot.cn/console/api-keys',
    setupSteps: [
      '打开 platform.moonshot.cn 注册登录（新账号一般赠送体验金）',
      '在「API Key 管理」中新建密钥并复制',
      '回到本页面粘贴即可使用',
    ],
  },
  {
    id: 'openai',
    name: 'OpenAI GPT',
    badge: 'GPT-4o',
    isFreeFriendly: false,
    baseUrl: 'https://api.openai.com/v1/chat/completions',
    defaultModel: 'gpt-4o-mini',
    models: ['gpt-4o-mini', 'gpt-4o', 'gpt-4.1-mini'],
    keyPlaceholder: '粘贴 OpenAI Key（sk-proj- 开头）',
    registerUrl: 'https://platform.openai.com/api-keys',
    setupSteps: [
      '登录 platform.openai.com 进入 API Keys 页面创建密钥',
      '如使用第三方中转站，可展开下方「高级参数」修改接口地址',
      '粘贴 Key 后点击测试连通即可',
    ],
  },
  {
    id: 'custom',
    name: '自定义兼容接口',
    badge: '中转/豆包/Ollama',
    isFreeFriendly: false,
    baseUrl: 'https://api.siliconflow.cn/v1/chat/completions',
    defaultModel: 'deepseek-ai/DeepSeek-V3',
    models: [],
    keyPlaceholder: '填写对应平台的 API Key',
    registerUrl: '',
    setupSteps: [
      '展开下方「高级参数」，填入你的 /v1/chat/completions 完整接口地址与模型名',
      '填入对应的 API Key 并点击测试连接',
    ],
  },
];

export function buildReviewPrompt(params: {
  scope: 'daily' | 'monthly';
  dateKey: string;
  transactions: Transaction[];
  categories: Category[];
  accounts: Account[];
  settings: AppSettings;
  userFocus?: string;
}): {
  prompt: string;
  expenseTotal: number;
  incomeTotal: number;
  holidayName?: string;
  count: number;
} {
  const { scope, dateKey, transactions, categories, accounts, settings, userFocus } = params;
  const scoped = transactions
    .filter((tx) =>
      scope === 'daily'
        ? formatDateKey(tx.timestamp) === dateKey
        : getMonthKey(tx.timestamp) === dateKey
    )
    .sort((a, b) => a.timestamp - b.timestamp);

  let expenseTotal = 0;
  let incomeTotal = 0;
  const catExpenseMap = new Map<string, number>();
  const catIncomeMap = new Map<string, number>();

  scoped.forEach((tx) => {
    const catName = categories.find((c) => c.id === tx.categoryId)?.name || '其他';
    if (tx.type === 'expense') {
      expenseTotal += tx.amount;
      catExpenseMap.set(catName, (catExpenseMap.get(catName) || 0) + tx.amount);
    } else {
      incomeTotal += tx.amount;
      catIncomeMap.set(catName, (catIncomeMap.get(catName) || 0) + tx.amount);
    }
  });

  const holiday = scope === 'daily' ? getHolidayInfo(dateKey) : null;
  const sym = settings.currencySymbol;

  const lines = scoped.slice(0, 80).map((tx) => {
    const cat = categories.find((c) => c.id === tx.categoryId)?.name || '其他';
    const acc = accounts.find((a) => a.id === tx.accountId)?.name || '默认';
    const dt = new Date(tx.timestamp);
    const timeStr =
      scope === 'daily'
        ? dt.toTimeString().slice(0, 5)
        : `${dt.getMonth() + 1}/${dt.getDate()}`;
    return `- [${timeStr}] ${tx.type === 'expense' ? '支出' : '收入'} ${sym}${tx.amount.toFixed(2)} | 分类:${cat} | 对象:${tx.merchant} | 账户:${acc}${tx.note ? ` | 备注:${tx.note}` : ''}`;
  });

  const expSummary = [...catExpenseMap.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([k, v]) => `${k}: ${sym}${v.toFixed(2)}`)
    .join('，');
  const incSummary = [...catIncomeMap.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([k, v]) => `${k}: ${sym}${v.toFixed(2)}`)
    .join('，');

  const budgetLine =
    scope === 'daily'
      ? `每日预算：${sym}${settings.dailyBudget}`
      : `月度预算：${sym}${settings.monthlyBudget}`;

  const prompt = [
    `请帮我做一份${scope === 'daily' ? '每日' : '月度'}个人财务复盘报告。`,
    `复盘周期：${dateKey}${holiday ? `（当天是：${holiday.fullName}）` : ''}`,
    `总支出：${sym}${expenseTotal.toFixed(2)} | 总收入：${sym}${incomeTotal.toFixed(2)} | 净盈亏：${incomeTotal - expenseTotal >= 0 ? '+' : ''}${sym}${(incomeTotal - expenseTotal).toFixed(2)}`,
    budgetLine,
    expSummary ? `支出分类分布：${expSummary}` : '支出分类分布：无支出',
    incSummary ? `收入来源分布：${incSummary}` : '收入来源分布：无收入',
    `交易明细（共 ${scoped.length} 笔）：`,
    lines.length > 0 ? lines.join('\n') : '（该周期无交易流水）',
    userFocus?.trim() ? `我额外想重点关注：${userFocus.trim()}` : '',
    '',
    '请用简洁、克制、实用的中文输出（不要使用过多 Markdown 复杂表格），按以下 4 点结构给出：',
    '1. 核心结论与理性评分（满分 10 分，结合节日/预算/盈亏点评）',
    '2. 收支亮点与潜在浪费点',
    '3. 可执行的下一步优化建议（2~3条具体动作）',
    '4. 一句话复盘寄语',
  ]
    .filter(Boolean)
    .join('\n');

  return {
    prompt,
    expenseTotal,
    incomeTotal,
    holidayName: holiday?.fullName,
    count: scoped.length,
  };
}

export const ZHIPU_BASE_URL = 'https://open.bigmodel.cn/api/paas/v4/chat/completions';
const ZHIPU_KEY_PATTERN = /([a-fA-F0-9]{20,64})\.([A-Za-z0-9_-]{8,64})/;
const ZHIPU_FREE_FALLBACK_MODELS = ['glm-4-flash', 'glm-4-flash-250414', 'glm-4.5-flash'];

/**
 * 清洗用户从网页/微信复制过来的 API Key（去除空格、换行、Bearer 前缀或夹杂提示文字），
 * 若包含标准智谱 id.secret 格式（如 32位hex.16位密钥）则直接精准提取！
 */
export function sanitizeApiKey(raw: string): string {
  if (!raw) return '';
  const trimmed = raw
    .replace(/[\u200B-\u200D\uFEFF\r\n\t]/g, '')
    .replace(/^Bearer\s+/i, '')
    .replace(/。/g, '.')
    .trim();
  const zhipuMatch = trimmed.match(ZHIPU_KEY_PATTERN);
  if (zhipuMatch) {
    return `${zhipuMatch[1]}.${zhipuMatch[2]}`;
  }
  return trimmed.replace(/\s+/g, '');
}

/**
 * 检测是否为智谱官方开放平台 API Key 格式（id.secret 两段式）
 */
export function isZhipuApiKey(raw: string): boolean {
  const clean = sanitizeApiKey(raw);
  return /^[a-fA-F0-9]{20,64}\.[A-Za-z0-9_-]{8,64}$/.test(clean);
}

function base64UrlEncodeBytes(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function base64UrlEncodeStr(str: string): string {
  return base64UrlEncodeBytes(new TextEncoder().encode(str));
}

/**
 * 按智谱开放平台官方规范生成 HS256 JWT Token（Header 含 sign_type: "SIGN"）
 * 用于直传 Bearer id.secret 遇兼容问题时的自动无缝鉴权兜底
 */
export async function generateZhipuJwt(apiKey: string, ttlMs = 3600_000): Promise<string | null> {
  const clean = sanitizeApiKey(apiKey);
  const dot = clean.indexOf('.');
  if (dot <= 0 || dot >= clean.length - 1) return null;
  const id = clean.slice(0, dot);
  const secret = clean.slice(dot + 1);
  if (typeof crypto === 'undefined' || !crypto.subtle) return null;

  const now = Date.now();
  const headerB64 = base64UrlEncodeStr(JSON.stringify({ alg: 'HS256', sign_type: 'SIGN' }));
  const payloadB64 = base64UrlEncodeStr(
    JSON.stringify({
      api_key: id,
      exp: now + ttlMs,
      timestamp: now,
    })
  );
  const signingInput = `${headerB64}.${payloadB64}`;

  try {
    const keyObj = await crypto.subtle.importKey(
      'raw',
      new TextEncoder().encode(secret),
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['sign']
    );
    const sigBuf = await crypto.subtle.sign(
      'HMAC',
      keyObj,
      new TextEncoder().encode(signingInput)
    );
    return `${signingInput}.${base64UrlEncodeBytes(new Uint8Array(sigBuf))}`;
  } catch {
    return null;
  }
}

export async function requestAiReviewCompletion(
  config: AiConfig,
  userPrompt: string
): Promise<string> {
  const cleanKey = sanitizeApiKey(config.apiKey);
  if (!cleanKey) {
    throw new Error('请先填写 API Key（不会配置？点上方“免费推荐”看 3 步教程）');
  }

  // 自动识别智谱 id.secret 格式：即使用户此前选了其他厂商或留错模型名，也自动纠正到智谱接口与免费模型！
  const looksLikeZhipu = isZhipuApiKey(cleanKey);
  const isZhipu =
    config.provider === 'zhipu' ||
    looksLikeZhipu ||
    config.baseUrl.includes('bigmodel.cn');

  const effectiveBaseUrl =
    isZhipu && !config.baseUrl.includes('bigmodel.cn')
      ? ZHIPU_BASE_URL
      : config.baseUrl.trim() || (isZhipu ? ZHIPU_BASE_URL : '');

  if (!effectiveBaseUrl) {
    throw new Error('请填写有效的 API 接口地址');
  }

  let effectiveModel = config.model.trim();
  if (isZhipu && (!effectiveModel || !/^glm-/i.test(effectiveModel))) {
    effectiveModel = 'glm-4-flash';
  }
  if (!effectiveModel) {
    throw new Error('请填写要调用的模型名称');
  }

  const systemPrompt =
    config.customSystemPrompt?.trim() ||
    '你是一位理性、犀利但温和的个人财务复盘顾问。你擅长根据用户的真实收支流水、投资/经营收支、节日背景与预算情况，给出直击要害、可落地的复盘总结。回复保持简洁清晰，适合手机屏幕阅读。';

  const sendOnce = async (authToken: string, modelName: string) =>
    nativeHttpPostJson(
      effectiveBaseUrl,
      {
        Authorization: `Bearer ${authToken}`,
      },
      {
        model: modelName,
        temperature: 0.65,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
      },
      45_000
    );

  // 1) 首选直传 Key（智谱 V4 标准）；若智谱返回 401/403，自动切换官方 HS256 JWT 签名重试！
  let res = await sendOnce(cleanKey, effectiveModel);
  let activeAuth = cleanKey;

  if (isZhipu && (res.status === 401 || res.status === 403)) {
    const jwt = await generateZhipuJwt(cleanKey);
    if (jwt) {
      const jwtRes = await sendOnce(jwt, effectiveModel);
      if (jwtRes.status >= 200 && jwtRes.status < 300) {
        res = jwtRes;
        activeAuth = jwt;
      } else {
        res = jwtRes;
        activeAuth = jwt;
      }
    }
  }

  // 2) 若智谱主免费模型遇到 400（模型名变更/下线）或 429（单模型拥挤），自动平滑降级尝试其他官方免费 Flash 模型
  if (isZhipu && (res.status === 400 || res.status === 404 || res.status === 429)) {
    for (const fallbackModel of ZHIPU_FREE_FALLBACK_MODELS) {
      if (fallbackModel === effectiveModel) continue;
      const retryRes = await sendOnce(activeAuth, fallbackModel);
      if (retryRes.status >= 200 && retryRes.status < 300) {
        res = retryRes;
        break;
      }
    }
  }

  const { status, body } = res;

  if (status < 200 || status >= 300) {
    let errDetail = `HTTP ${status}`;
    try {
      const errJson = JSON.parse(body);
      errDetail = errJson?.error?.message || errJson?.message || errDetail;
    } catch {
      if (body && body.length < 180) errDetail = `${errDetail}: ${body}`;
    }
    if (status === 401) {
      throw new Error(
        `API Key 鉴权失败（401），请确认已完整复制智谱 id.secret 格式 Key 且未在控制台禁用：${errDetail}`
      );
    }
    if (status === 429) {
      throw new Error(`请求过于频繁或额度不足（429）：${errDetail}`);
    }
    throw new Error(`大模型请求失败：${errDetail}`);
  }

  let data: { choices?: Array<{ message?: { content?: string } }> };
  try {
    data = JSON.parse(body);
  } catch {
    throw new Error('模型返回非 JSON 内容，请检查接口地址是否正确');
  }
  const content = data?.choices?.[0]?.message?.content;
  if (!content || typeof content !== 'string') {
    throw new Error('模型返回格式异常，未解析到复盘内容');
  }
  return content.trim();
}

export async function testAiConnection(config: AiConfig): Promise<void> {
  await requestAiReviewCompletion(config, '请只回复两个字：连通');
}
