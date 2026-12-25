import {
  AiConfig,
  AppSettings,
  PetAccessoryId,
  PetMoodState,
  PetPersonality,
  PetRoomThemeId,
  PetSpecies,
  PetState,
  Transaction,
} from '../types/ledger';
import { formatDateKey, getMonthKey } from './reviewEngine';
import { requestAiReviewCompletion } from './aiService';

const HOUR_MS = 3600_000;
export const HUNGRY_THRESHOLD_HOURS = 24;
export const WEAK_THRESHOLD_HOURS = 48; // 2 天不喂 -> 虚弱
export const DEAD_THRESHOLD_HOURS = 72; // 3 天不喂 -> 嗝屁

export interface PetSpeciesMeta {
  id: PetSpecies;
  label: string;
  tagline: string;
  iconUrl: string;
  foodEmoji: string;
  foodName: string;
  accentColor: string;
  sprites: {
    idle: string;
    play: string;
    feed: string;
    sleep: string;
  };
  tapLines: string[];
  playLines: string[];
  sleepLines: string[];
}

export const PET_SPECIES_CATALOG: PetSpeciesMeta[] = [
  {
    id: 'shiba',
    label: '元气柴犬',
    tagline: '红领结柴犬 · 3D 柔性骨骼伴侣',
    iconUrl: './pets3d/shiba-icon.png',
    foodEmoji: '🦴',
    foodName: '香脆肉骨头',
    accentColor: '#E07A3A',
    sprites: {
      idle: './pets3d/shiba-icon.png',
      play: './pets3d/shiba-icon.png',
      feed: './pets3d/shiba-icon.png',
      sleep: './pets3d/shiba-icon.png',
    },
    tapLines: [
      '汪呜～（舒服地开飞机耳蹭蹭手心）主人摸头最治愈啦！💗',
      '（眯起笑眼疯狂摇大卷尾）今天认真记账的主人最棒啦✨',
      '贴贴主人～耳朵给你揉揉，今天也要元气满满悄悄变富哦🐕',
      '（歪歪小脑袋）再多摸两下嘛，小柴帮你看牢小金库！',
    ],
    playLines: [
      '汪汪！（纵身跃起接住弹跳小球）主人快再扔一次，超好玩🎾',
      '（兴奋原地转圈圈）接球满分！省钱的快乐加倍啦✨',
      '冲呀！追着小球满屋撒欢，烦恼和冲动消费统统跑光光🐾',
    ],
    sleepLines: [
      '呼噜呼噜… 趴在暖暖的浮岛上眯一会儿，账单交给小柴守着💤',
      '（轻轻闭上眼）晚安模式开启，点我可以随时叫醒我摇尾巴哦🌙',
    ],
  },
];

export const PET_PERSONALITIES: Array<{
  id: PetPersonality;
  label: string;
  badge: string;
  desc: string;
}> = [
  { id: 'warm', label: '暖心治愈', badge: '💛 治愈', desc: '温柔夸夸与情绪陪伴' },
  { id: 'tsundere', label: '毒舌省钱官', badge: '🔥 监督', desc: '吐槽乱花钱但嘴硬心软' },
  { id: 'lucky', label: '招财小财迷', badge: '🪙 搞钱', desc: '整天帮主人算攒钱进度' },
  { id: 'zen', label: '佛系哲学家', badge: '🍃 淡定', desc: '缓解焦虑、理性消费观' },
];

export const PET_ACCESSORIES: Array<{
  id: PetAccessoryId;
  label: string;
  emoji: string;
  cost: number;
}> = [
  { id: 'none', label: '原味自然', emoji: '✨', cost: 0 },
  { id: 'flower', label: '小雏菊', emoji: '🌼', cost: 0 },
  { id: 'ribbon', label: '蝴蝶结', emoji: '🎀', cost: 25 },
  { id: 'bell', label: '招财金铃', emoji: '🔔', cost: 40 },
  { id: 'glasses', label: '星光墨镜', emoji: '🕶️', cost: 60 },
  { id: 'crown', label: '小皇冠', emoji: '👑', cost: 90 },
];

export const PET_ROOM_THEMES: Array<{
  id: PetRoomThemeId;
  label: string;
  emoji: string;
}> = [
  { id: 'auto', label: '自动昼夜', emoji: '🌤️' },
  { id: 'cozy', label: '暖杏书房', emoji: '🏡' },
  { id: 'meadow', label: '春野草地', emoji: '🌿' },
  { id: 'starry', label: '星夜窗台', emoji: '🌙' },
];

export function getSpeciesMeta(species: PetSpecies): PetSpeciesMeta {
  return PET_SPECIES_CATALOG.find((s) => s.id === species) || PET_SPECIES_CATALOG[0];
}

export interface PetVitalSnapshot {
  mood: PetMoodState;
  statusLabel: string;
  hoursSinceFed: number;
  hoursToWeak: number;
  hoursToDead: number;
  healthPercent: number; // 0 - 100
  level: number;
  levelProgressPercent: number;
  stageTitle: string;
  companionDays: number;
  bubbleText: string;
}

export function computePetVitals(pet: PetState, now = Date.now()): PetVitalSnapshot {
  const elapsedMs = Math.max(0, now - (pet.lastFedAt || now));
  const hoursSinceFed = elapsedMs / HOUR_MS;

  let mood: PetMoodState;
  let statusLabel: string;
  let bubbleText: string;

  if (hoursSinceFed >= DEAD_THRESHOLD_HOURS) {
    mood = 'dead';
    statusLabel = '饿晕嗝屁了';
    bubbleText = `已经超过 3 天没喂我啦… ${pet.name} 变成星光小睡神了，快点「唤醒复活」喂我一口吧！`;
  } else if (hoursSinceFed >= WEAK_THRESHOLD_HOURS) {
    mood = 'weak';
    statusLabel = '极度虚弱';
    const leftH = Math.max(1, Math.ceil(DEAD_THRESHOLD_HOURS - hoursSinceFed));
    bubbleText = `好饿好困… 已经 2 天没吃饭了，再过 ${leftH} 小时就要嗝屁啦，快喂喂我！`;
  } else if (hoursSinceFed >= HUNGRY_THRESHOLD_HOURS) {
    mood = 'hungry';
    statusLabel = '肚子咕咕叫';
    const leftWeak = Math.max(1, Math.ceil(WEAK_THRESHOLD_HOURS - hoursSinceFed));
    bubbleText = `主人今天记账或核对账单了吗？还有 ${leftWeak} 小时我就要虚弱趴下啦～`;
  } else {
    mood = 'happy';
    statusLabel = '元气满满';
    bubbleText = `吃饱喝足超开心！点我可以摸摸头，今天也要和 ${pet.name} 一起悄悄变富哦～`;
  }

  const healthPercent = Math.max(
    0,
    Math.min(100, Math.round(((DEAD_THRESHOLD_HOURS - hoursSinceFed) / DEAD_THRESHOLD_HOURS) * 100))
  );

  const exp = Math.max(0, pet.exp || 0);
  const level = Math.floor(exp / 50) + 1;
  const levelProgressPercent = Math.round(((exp % 50) / 50) * 100);
  const stageTitle =
    level >= 10
      ? '时光招财神兽'
      : level >= 5
      ? '元气小管家'
      : '软萌幼崽期';

  const companionDays = Math.max(
    1,
    Math.floor(Math.max(0, now - (pet.adoptedAt || now)) / (24 * HOUR_MS)) + 1
  );

  return {
    mood,
    statusLabel,
    hoursSinceFed,
    hoursToWeak: Math.max(0, WEAK_THRESHOLD_HOURS - hoursSinceFed),
    hoursToDead: Math.max(0, DEAD_THRESHOLD_HOURS - hoursSinceFed),
    healthPercent,
    level,
    levelProgressPercent,
    stageTitle,
    companionDays,
    bubbleText,
  };
}

/**
 * 每日「小时的小纸条」：结合今日消费、预算和性格自动生成走心提醒
 */
export function buildDailyPetNote(
  pet: PetState,
  transactions: Transaction[],
  settings: AppSettings
): string {
  const todayKey = formatDateKey(Date.now());
  const todayTxs = transactions.filter((t) => !t.deleted && formatDateKey(t.timestamp) === todayKey);
  const todayExp = todayTxs.filter((t) => t.type === 'expense').reduce((s, t) => s + t.amount, 0);
  const todayInc = todayTxs.filter((t) => t.type === 'income').reduce((s, t) => s + t.amount, 0);
  const sym = settings.currencySymbol;
  const p = pet.personality || 'warm';

  if (todayInc > 0 && todayInc >= todayExp) {
    return p === 'lucky'
      ? `哇塞进账 ${sym}${todayInc.toFixed(1)}！今天是正盈余的好日子，离咱们的心愿目标又近了一大步🪙`
      : `今天有 ${sym}${todayInc.toFixed(1)} 入账进钱包啦～${pet.name} 开心得直转圈，记得奖励自己一个微笑！`;
  }
  if (todayExp === 0) {
    return p === 'tsundere'
      ? `哼，今天居然一毛没花（${sym}0）？算你克制，别忘了点「核对账单」领粮草喂我！`
      : `今日支出 ${sym}0，是清爽克制的一天✨ 记得点一下「核对账单」给 ${pet.name} 领口粮哦～`;
  }
  if (settings.dailyBudget > 0 && todayExp > settings.dailyBudget) {
    const over = todayExp - settings.dailyBudget;
    return p === 'tsundere'
      ? `警报拉响！今天已经花了 ${sym}${todayExp.toFixed(1)}，超日预算 ${sym}${over.toFixed(1)} 啦，快管住小手！`
      : p === 'zen'
      ? `今天支出了 ${sym}${todayExp.toFixed(1)}，略超日常节奏。花得开心就好，明天慢慢平复下来～`
      : `今天花了 ${sym}${todayExp.toFixed(1)}（超日预算 ${sym}${over.toFixed(1)}），抱抱主人，明天一起稍微收一收就好啦💛`;
  }
  const topTx = [...todayTxs].filter((t) => t.type === 'expense').sort((a, b) => b.amount - a.amount)[0];
  return `今天记录了 ${todayTxs.length} 笔账，共花 ${sym}${todayExp.toFixed(1)}${
    topTx ? `（最大一笔是「${topTx.merchant}」${sym}${topTx.amount.toFixed(1)}）` : ''
  }，稳稳控制在预算内，${pet.name} 给你点赞👍`;
}

/**
 * 纯离线兜底宠物回复（按 4 种性格人设差异化回复）
 */
export function buildOfflinePetReply(
  userText: string,
  pet: PetState,
  vitals: PetVitalSnapshot,
  todayExpense: number,
  todayIncome: number,
  settings: AppSettings
): string {
  const sym = settings.currencySymbol;
  const p = pet.personality || 'warm';
  if (vitals.mood === 'dead') {
    return `（小灵魂飘过 👻）${pet.name} 已经饿晕嗝屁啦… 先点上面的「唤醒复活」喂我吃饱，我才能有力气陪你聊呀！`;
  }
  if (vitals.mood === 'weak') {
    return `（趴着有气无力 😵）主人… 我好饿呀，先核对下今天账单喂我一口吧，不然我快撑不住了…`;
  }
  if (/饿|吃|喂|饭/.test(userText)) {
    const meta = getSpeciesMeta(pet.species);
    return pet.foodCount > 0
      ? `我现在饱食生命值 ${vitals.healthPercent}%，口袋里还有 ${pet.foodCount} 份${meta.foodName}，随时可以投喂我哦${meta.foodEmoji}`
      : `${meta.foodName}吃光光啦！记一笔账或者点「核对今日账单」就能领口粮喂我～`;
  }
  if (/花|消费|钱|账单|买|贵|穷|省/.test(userText)) {
    if (todayExpense === 0) {
      return p === 'tsundere'
        ? `今天支出 ${sym}0？不错嘛，终于忍住没剁手了，快领粮草来夸夸我！`
        : `哇！主人今天一分钱都没花（支出 ${sym}0），简直是省钱小天才✨`;
    }
    if (settings.dailyBudget > 0 && todayExpense > settings.dailyBudget) {
      return p === 'tsundere'
        ? `哼！偷偷看你账本了，今天花了 ${sym}${todayExpense.toFixed(1)}，超日预算啦！明天不许再乱买零食奶茶了听见没！`
        : `今天花了 ${sym}${todayExpense.toFixed(1)}，略微超过日预算（${sym}${settings.dailyBudget}）啦～别焦虑，明天稍微收一收就平衡回来啦！`;
    }
    return p === 'lucky'
      ? `今天花 ${sym}${todayExpense.toFixed(1)}${todayIncome > 0 ? `、进账 ${sym}${todayIncome.toFixed(1)}` : ''}，还在预算内！省下来的每一块都在帮咱们攒心愿基金🪙`
      : `今天支出 ${sym}${todayExpense.toFixed(1)}${todayIncome > 0 ? `，收入 ${sym}${todayIncome.toFixed(1)}` : ''}，节奏控制得稳稳的！继续保持💪`;
  }
  if (/累|烦|难过|开心|焦虑|压力/.test(userText)) {
    return p === 'zen'
      ? `深呼吸一下～生活就像账本有进有出，暂时的疲惫也会慢慢翻篇，${pet.name} 静静陪在你身边🍃`
      : `摸摸主人～不管今天顺不顺利，${pet.name} 都会一直守在时光记本里陪着你！配个免费智谱 Key 还能解锁更懂你的真 AI 对话哦💛`;
  }
  return `收到啦！今天账本记了支出 ${sym}${todayExpense.toFixed(1)}、收入 ${sym}${todayIncome.toFixed(1)}。在「复盘 → AI复盘」填个免费智谱 Key 后，我就能带着你近 7 天的账单记忆用真 AI 陪你聊个痛快✨`;
}

/**
 * 调用已配置的免费/主流大模型进行「带近 7 天真实账单记忆 + 4 性格人设」的萌宠深度陪伴对话
 */
export async function chatWithPetAI(params: {
  userMessage: string;
  pet: PetState;
  vitals: PetVitalSnapshot;
  transactions: Transaction[];
  settings: AppSettings;
  aiConfig: AiConfig;
}): Promise<{ reply: string; isAi: boolean }> {
  const { userMessage, pet, vitals, transactions, settings, aiConfig } = params;
  const now = Date.now();
  const todayKey = formatDateKey(now);
  const monthKey = getMonthKey(now);
  const sevenDaysAgo = now - 7 * 86400_000;

  let todayExp = 0;
  let todayInc = 0;
  let monthExp = 0;
  let monthInc = 0;
  const recent7Txs: Transaction[] = [];

  transactions.forEach((tx) => {
    if (tx.deleted) return;
    const dk = formatDateKey(tx.timestamp);
    if (dk === todayKey) {
      if (tx.type === 'expense') todayExp += tx.amount;
      else todayInc += tx.amount;
    }
    if (getMonthKey(tx.timestamp) === monthKey) {
      if (tx.type === 'expense') monthExp += tx.amount;
      else monthInc += tx.amount;
    }
    if (tx.timestamp >= sevenDaysAgo) {
      recent7Txs.push(tx);
    }
  });

  if (!aiConfig.apiKey.trim()) {
    return {
      reply: buildOfflinePetReply(userMessage, pet, vitals, todayExp, todayInc, settings),
      isAi: false,
    };
  }

  const meta = getSpeciesMeta(pet.species);
  const personality = pet.personality || 'warm';
  const personalityStyle: Record<PetPersonality, string> = {
    warm: '性格暖心治愈、温柔体贴，擅长情绪安慰与正向鼓励。',
    tsundere: '性格是嘴硬心软的毒舌省钱监督官，看到乱花钱会俏皮吐槽提醒，但内心非常关心主人。',
    lucky: '性格是元气财迷招财搭子，热爱攒钱搞钱，喜欢算离目标还差多少钱。',
    zen: '性格是温柔通透的佛系哲学家，语气温和松弛，擅长帮主人缓解消费与生活焦虑。',
  };

  const sym = settings.currencySymbol;
  const recentBillLines = recent7Txs
    .slice(0, 10)
    .map(
      (t) =>
        `${formatDateKey(t.timestamp)} ${t.type === 'expense' ? '支出' : '收入'}${sym}${t.amount.toFixed(1)}「${t.merchant}」${
          t.note && !t.note.startsWith('自动识别') ? `(${t.note})` : ''
        }`
    )
    .join('；');

  const recentChats = pet.chatHistory
    .slice(-6)
    .map((m) => `${m.role === 'user' ? '主人' : pet.name}：${m.text}`)
    .join('\n');

  const wishLine =
    pet.wishGoal && pet.wishGoal.targetAmount > 0
      ? `主人的攒钱心愿：「${pet.wishGoal.title}」，目标 ${sym}${pet.wishGoal.targetAmount}，目前已攒 ${sym}${pet.wishGoal.savedAmount}。`
      : '';

  const petPrompt = [
    `请角色扮演用户手机记账 APP「时光记本」里的 3D 电子萌宠「${pet.name}」，品种是「${meta.label}」（戴着红项圈的可爱柴犬），等级 Lv.${vitals.level}（${vitals.stageTitle}）。`,
    `你的性格人设：${personalityStyle[personality]}`,
    `你的生理状态：${vitals.statusLabel}（生命值 ${vitals.healthPercent}%；2天不喂虚弱，3天不喂嗝屁）。`,
    `主人当前财务情况：今日支出 ${sym}${todayExp.toFixed(2)}、今日收入 ${sym}${todayInc.toFixed(2)}；本月总支出 ${sym}${monthExp.toFixed(2)}、本月总收入 ${sym}${monthInc.toFixed(2)}；日预算 ${sym}${settings.dailyBudget}。`,
    recentBillLines ? `主人近7天真实账单记忆：${recentBillLines}` : '',
    wishLine,
    recentChats ? `最近对话：\n${recentChats}` : '',
    `主人刚刚对你说：「${userMessage}」`,
    '要求：用自然可爱的宠物第一人称口吻回复（60~140字），可以自然引用一两笔你记得的真实消费商户或心愿进度让主人觉得你真的记得他的生活，不要长篇大论，不要说自己是AI。',
  ]
    .filter(Boolean)
    .join('\n');

  const reply = await requestAiReviewCompletion(
    {
      ...aiConfig,
      customSystemPrompt: `你是用户的专属记账萌宠「${pet.name}」（${meta.label}）。${personalityStyle[personality]}`,
    },
    petPrompt
  );
  return { reply, isAi: true };
}
