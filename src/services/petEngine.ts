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
const DAY_MS = 24 * HOUR_MS;

// ===== 硬核平衡数值（卡得刚刚好：少管一天就拉响警报，满 48h 必饿晕，连续记账 5 天唤醒） =====
export const HUNGRY_THRESHOLD_HOURS = 24; // 满饱食过 24h（剩 50%）开始肚子咕咕叫
export const WEAK_THRESHOLD_HOURS = 36; // 满饱食过 36h（剩 25%）极度虚弱濒危报警
export const DEAD_THRESHOLD_HOURS = 48; // 满饱食过 48h（归零 0%）直接饿晕嗝屁
export const FULLNESS_DECAY_PER_HOUR = 100 / DEAD_THRESHOLD_HOURS; // 2.0833%/h（24h 恰好掉 50%）
export const FEED_RESTORE_PERCENT = 60; // 每次投喂恢复 +60% 饱食度（上限 100%）
export const MAX_FOOD_BAG = 2; // 背包上限仅 2 份，杜绝囤粮摆烂
export const DAILY_FOOD_REWARD = 1; // 每日记账或 0 消费核对共享 1 份上限
export const REVIVE_REQUIRED_DAYS = 5; // 嗝屁后必须连续记账/核对 5 天解锁复活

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
      '汪呜～（舒服地开飞机耳踩踩小爪）主人摸头最治愈啦！💗',
      '（眯起笑眼疯狂摇大卷尾）今天认真记账的主人最棒啦✨',
      '贴贴主人～耳朵给你揉揉，今天也要元气满满悄悄变富哦🐕',
      '（抬起小前爪招招手）再多摸两下嘛，小柴帮你看牢小金库！',
    ],
    playLines: [
      '汪汪！（纵身跃起双爪扑球）主人快再扔一次，超好玩🎾',
      '（兴奋在草地上蹦蹦跳跳）接球满分！省钱的快乐加倍啦✨',
      '冲呀！追着小球满草坪撒欢，烦恼和冲动消费统统跑光光🐾',
    ],
    sleepLines: [
      '呼噜呼噜… 趴在绿油油的草地上眯一会儿，账单交给小柴守着💤',
      '（前爪垫着下巴闭上眼）晚安模式开启，点我可以随时叫醒我摇尾巴哦🌙',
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
  { id: 'meadow', label: '春野草地', emoji: '🌿' },
  { id: 'cozy', label: '暖阳草坡', emoji: '☀️' },
  { id: 'starry', label: '星夜萤火', emoji: '🌙' },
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
  healthPercent: number; // 0 - 100 精确实时饱食度
  exactFullness: number; // 未四舍五入浮点饱食度（供喂食增量防误差）
  level: number;
  levelProgressPercent: number;
  stageTitle: string;
  companionDays: number;
  bubbleText: string;
}

export interface PetReviveProgress {
  streakCount: number;
  requiredDays: number;
  checkedToday: boolean;
  canRevive: boolean;
  brokenRecently: boolean; // 若用户之前打过卡但中间断签超过 1 天，给出明确提醒
  activeDates: string[];
}

function getPreviousDateKey(dateKey: string): string {
  const [y, m, d] = dateKey.split('-').map((n) => Number.parseInt(n, 10));
  if (!y || !m || !d) return '';
  const dt = new Date(y, m - 1, d, 12, 0, 0, 0);
  dt.setDate(dt.getDate() - 1);
  return formatDateKey(dt.getTime());
}

/**
 * 严格计算「连续记账 5 天」唤醒复活进度：
 * - 日期列表必须连续且最新一天为今天或昨天；
 * - 中途哪怕漏签 1 天，连续天数直接清零重算！
 */
export function computeReviveProgress(pet: PetState, now = Date.now()): PetReviveProgress {
  const todayKey = formatDateKey(now);
  const yesterdayKey = getPreviousDateKey(todayKey);
  const raw = Array.from(new Set((pet.reviveStreakDates || []).filter(Boolean))).sort();

  if (raw.length === 0) {
    return {
      streakCount: 0,
      requiredDays: REVIVE_REQUIRED_DAYS,
      checkedToday: false,
      canRevive: false,
      brokenRecently: false,
      activeDates: [],
    };
  }

  const latest = raw[raw.length - 1];
  const checkedToday = latest === todayKey;
  if (!checkedToday && latest !== yesterdayKey) {
    // 断签了！最新一次打卡早于昨天，连续计数清零
    return {
      streakCount: 0,
      requiredDays: REVIVE_REQUIRED_DAYS,
      checkedToday: false,
      canRevive: false,
      brokenRecently: true,
      activeDates: [],
    };
  }

  // 从最新打卡日向前数严格连续自然日
  const activeDates: string[] = [latest];
  let cursor = latest;
  for (let i = raw.length - 2; i >= 0; i--) {
    const expectedPrev = getPreviousDateKey(cursor);
    if (raw[i] === expectedPrev) {
      activeDates.unshift(raw[i]);
      cursor = raw[i];
    } else {
      break;
    }
  }

  const streakCount = Math.min(REVIVE_REQUIRED_DAYS, activeDates.length);
  return {
    streakCount,
    requiredDays: REVIVE_REQUIRED_DAYS,
    checkedToday,
    canRevive: streakCount >= REVIVE_REQUIRED_DAYS,
    brokenRecently: false,
    activeDates: activeDates.slice(-REVIVE_REQUIRED_DAYS),
  };
}

export function hasEarnedDailyFoodToday(pet: PetState, todayKey: string): boolean {
  return (
    pet.lastFoodEarnedDateKey === todayKey ||
    pet.lastTxRewardDateKey === todayKey ||
    pet.lastCheckedDateKey === todayKey
  );
}

/**
 * 统一入口：记账首笔或「今日无消费核对」触发：
 * - 若萌宠已饿晕嗝屁：自动点亮今天 1 颗唤醒星石（连续 5 天解锁复活，断签清零）；
 * - 若萌宠存活：每日记账与核对共享 1 份口粮上限，且背包最多囤 2 份！
 */
export function grantDailyFoodOrReviveCheckIn(
  pet: PetState,
  source: 'tx' | 'check',
  now = Date.now()
): {
  nextPet: PetState;
  mode: 'revive' | 'food';
  foodAdded: number;
  bagFull: boolean;
  alreadyDoneToday: boolean;
  reviveStreak: number;
  reviveCanUnlock: boolean;
  reviveBrokenReset: boolean;
} {
  const todayKey = formatDateKey(now);
  const vitals = computePetVitals(pet, now);

  if (vitals.mood === 'dead') {
    const prog = computeReviveProgress(pet, now);
    if (prog.checkedToday) {
      return {
        nextPet: pet,
        mode: 'revive',
        foodAdded: 0,
        bagFull: false,
        alreadyDoneToday: true,
        reviveStreak: prog.streakCount,
        reviveCanUnlock: prog.canRevive,
        reviveBrokenReset: false,
      };
    }

    const nextDates = [...prog.activeDates, todayKey].slice(-REVIVE_REQUIRED_DAYS);
    const nextStreak = Math.min(REVIVE_REQUIRED_DAYS, nextDates.length);
    const nextPet: PetState = {
      ...pet,
      reviveStreakDates: nextDates,
      lastCheckedDateKey: source === 'check' ? todayKey : pet.lastCheckedDateKey,
      lastTxRewardDateKey: source === 'tx' ? todayKey : pet.lastTxRewardDateKey,
      coins: (pet.coins ?? 40) + 10,
      exp: (pet.exp || 0) + 8,
    };

    return {
      nextPet,
      mode: 'revive',
      foodAdded: 0,
      bagFull: false,
      alreadyDoneToday: false,
      reviveStreak: nextStreak,
      reviveCanUnlock: nextStreak >= REVIVE_REQUIRED_DAYS,
      reviveBrokenReset: prog.brokenRecently,
    };
  }

  // 存活状态：每日最多领 1 份口粮，且背包上限 2 份
  if (hasEarnedDailyFoodToday(pet, todayKey)) {
    return {
      nextPet: pet,
      mode: 'food',
      foodAdded: 0,
      bagFull: false,
      alreadyDoneToday: true,
      reviveStreak: 0,
      reviveCanUnlock: false,
      reviveBrokenReset: false,
    };
  }

  const curBag = Math.max(0, pet.foodCount || 0);
  const nextBag = Math.min(MAX_FOOD_BAG, curBag + DAILY_FOOD_REWARD);
  const foodAdded = Math.max(0, nextBag - curBag);
  const bagFull = foodAdded === 0 && curBag >= MAX_FOOD_BAG;

  const nextPet: PetState = {
    ...pet,
    foodCount: nextBag,
    coins: (pet.coins ?? 40) + (source === 'check' ? 12 : 10),
    exp: (pet.exp || 0) + 10,
    lastFoodEarnedDateKey: todayKey,
    lastCheckedDateKey: source === 'check' ? todayKey : pet.lastCheckedDateKey,
    lastTxRewardDateKey: source === 'tx' ? todayKey : pet.lastTxRewardDateKey,
  };

  return {
    nextPet,
    mode: 'food',
    foodAdded,
    bagFull,
    alreadyDoneToday: false,
    reviveStreak: 0,
    reviveCanUnlock: false,
    reviveBrokenReset: false,
  };
}

/**
 * 精准投喂 1 份口粮：恢复 +60% 饱食度（上限 100%），重置衰减锚点
 */
export function feedPetOnce(
  pet: PetState,
  now = Date.now()
): { nextPet: PetState; beforePercent: number; afterPercent: number } {
  const vitals = computePetVitals(pet, now);
  const nextFullness = Math.min(100, vitals.exactFullness + FEED_RESTORE_PERCENT);
  const isNewDay = formatDateKey(pet.lastFedAt) !== formatDateKey(now);
  const nextPet: PetState = {
    ...pet,
    foodCount: Math.max(0, (pet.foodCount || 0) - 1),
    coins: (pet.coins ?? 40) + 10,
    exp: (pet.exp || 0) + 18,
    lastFedAt: now,
    fullnessBase: nextFullness,
    streakDays: isNewDay ? (pet.streakDays || 0) + 1 : Math.max(1, pet.streakDays || 1),
  };
  return {
    nextPet,
    beforePercent: vitals.healthPercent,
    afterPercent: Math.round(nextFullness),
  };
}

/**
 * 正式执行唤醒复活（硬校验必须集满连续 5 天！）
 */
export function executePetRevive(
  pet: PetState,
  now = Date.now()
): { ok: boolean; nextPet: PetState; reason?: string } {
  const prog = computeReviveProgress(pet, now);
  if (!prog.canRevive) {
    return {
      ok: false,
      nextPet: pet,
      reason: `还需连续记账/核对 ${prog.requiredDays - prog.streakCount} 天才能完成唤醒仪式`,
    };
  }
  const nextPet: PetState = {
    ...pet,
    lastFedAt: now,
    fullnessBase: 100,
    foodCount: Math.min(MAX_FOOD_BAG, Math.max(1, pet.foodCount || 0)),
    exp: Math.max(0, Math.floor((pet.exp || 0) * 0.7)),
    streakDays: 1,
    reviveCount: (pet.reviveCount || 0) + 1,
    reviveStreakDates: [],
    chatHistory: [
      ...pet.chatHistory.slice(-24),
      {
        id: `pet_revive_${now}`,
        role: 'pet',
        text: `呜哇～感谢主人连续 5 天不间断记账把我从星光梦里唤回来！以后咱们拉钩，绝不再超过 48 小时忘记投喂啦🤝✨`,
        timestamp: now,
      },
    ],
  };
  return { ok: true, nextPet };
}

export function computePetVitals(pet: PetState, now = Date.now()): PetVitalSnapshot {
  const elapsedMs = Math.max(0, now - (pet.lastFedAt || now));
  const hoursSinceFed = elapsedMs / HOUR_MS;
  const baseFullness =
    typeof pet.fullnessBase === 'number' && Number.isFinite(pet.fullnessBase)
      ? Math.max(0, Math.min(100, pet.fullnessBase))
      : 100;

  const exactFullness = Math.max(0, Math.min(100, baseFullness - hoursSinceFed * FULLNESS_DECAY_PER_HOUR));
  const healthPercent = Math.round(exactFullness);

  // 距离虚弱（25%）和嗝屁（0%）的精确剩余小时数
  const hoursToWeak = Math.max(0, (exactFullness - 25) / FULLNESS_DECAY_PER_HOUR);
  const hoursToDead = Math.max(0, exactFullness / FULLNESS_DECAY_PER_HOUR);

  let mood: PetMoodState;
  let statusLabel: string;
  let bubbleText: string;

  if (exactFullness <= 0.01) {
    mood = 'dead';
    statusLabel = '饿晕嗝屁了';
    const prog = computeReviveProgress(pet, now);
    bubbleText = prog.canRevive
      ? `✨ 五颗星石已全部点亮！快点击下方按钮把我从星光草地唤回来吧～`
      : `已经超过 48 小时没吃饭啦… ${pet.name} 饿晕成小天使了，需连续记账 5 天唤醒（当前 ${prog.streakCount}/${REVIVE_REQUIRED_DAYS} 天）`;
  } else if (exactFullness <= 25) {
    mood = 'weak';
    statusLabel = '重度虚弱濒危';
    const leftH = Math.max(1, Math.ceil(hoursToDead));
    bubbleText = `好饿好虚弱… 饱食度仅剩 ${healthPercent}%，再过 ${leftH} 小时就要直接饿晕（需连记5天复活），快喂我一口！`;
  } else if (exactFullness <= 50) {
    mood = 'hungry';
    statusLabel = '肚子咕咕叫';
    const leftWeak = Math.max(1, Math.ceil(hoursToWeak));
    bubbleText = `主人今天记账领肉骨头了吗？再过 ${leftWeak} 小时我就要虚弱趴下啦～`;
  } else {
    mood = 'happy';
    statusLabel = '元气满满';
    bubbleText = `吃饱喝足超开心！点我可以摸头踩爪，今天也要和 ${pet.name} 一起坚持记账变富哦～`;
  }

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
    Math.floor(Math.max(0, now - (pet.adoptedAt || now)) / DAY_MS) + 1
  );

  return {
    mood,
    statusLabel,
    hoursSinceFed,
    hoursToWeak,
    hoursToDead,
    healthPercent,
    exactFullness,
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
      : `今天有 ${sym}${todayInc.toFixed(1)} 入账进钱包啦～${pet.name} 开心得在草地上转圈，记得奖励自己一个微笑！`;
  }
  if (todayExp === 0) {
    return p === 'tsundere'
      ? `哼，今天居然一毛没花（${sym}0）？算你克制，别忘了点「今日无消费核对」领今日唯一口粮喂我！`
      : `今日支出 ${sym}0，是清爽克制的一天✨ 记得点一下「无消费核对」给 ${pet.name} 领今日口粮哦～`;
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
    const prog = computeReviveProgress(pet);
    return `（小灵魂飘过 👻）${pet.name} 已经饿晕啦… 连续记账 5 天即可唤醒我（目前进度 ${prog.streakCount}/${REVIVE_REQUIRED_DAYS} 天），加油别断签哦！`;
  }
  if (vitals.mood === 'weak') {
    return `（趴在草地上有气无力 😵）主人… 饱食度只剩 ${vitals.healthPercent}% 了，快喂我吃肉骨头吧，不然饿晕就要连记 5 天才能复活啦…`;
  }
  if (/饿|吃|喂|饭/.test(userText)) {
    const meta = getSpeciesMeta(pet.species);
    return pet.foodCount > 0
      ? `我现在饱食度 ${vitals.healthPercent}%，背包里还有 ${pet.foodCount}/${MAX_FOOD_BAG} 份${meta.foodName}（1份回 +${FEED_RESTORE_PERCENT}%），饿了随时喂我哦${meta.foodEmoji}`
      : `${meta.foodName}吃光光啦！每天记一笔账或无消费核对可以领 1 份口粮～`;
  }
  if (/花|消费|钱|账单|买|贵|穷|省/.test(userText)) {
    if (todayExpense === 0) {
      return p === 'tsundere'
        ? `今天支出 ${sym}0？不错嘛，终于忍住没剁手了，快核对账单领粮来喂我！`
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
      : `摸摸主人～不管今天顺不顺利，${pet.name} 都会一直守在绿草地上陪着你！配个免费智谱 Key 还能解锁更懂你的真 AI 对话哦💛`;
  }
  return `收到啦！今天账本记了支出 ${sym}${todayExpense.toFixed(1)}、收入 ${sym}${todayIncome.toFixed(1)}。在「日历 → AI复盘」填个免费智谱 Key 后，我就能带着你近 7 天的账单记忆用真 AI 陪你聊个痛快✨`;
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
    `请角色扮演用户手机记账 APP「时光记本」里的 3D 电子萌宠「${pet.name}」，品种是「${meta.label}」（坐在绿草地上的红项圈可爱柴犬），等级 Lv.${vitals.level}（${vitals.stageTitle}）。`,
    `你的性格人设：${personalityStyle[personality]}`,
    `你的生理状态：${vitals.statusLabel}（饱食度 ${vitals.healthPercent}%；每 24h 掉 50%，满 48h 饿晕，需连续记账 5 天唤醒复活）。`,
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
