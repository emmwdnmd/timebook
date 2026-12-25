import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bot,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Coins,
  Edit3,
  Heart,
  Loader2,
  PlusCircle,
  RefreshCw,
  Send,
  Sparkles,
  Target,
  Trash2,
  Wand2,
} from 'lucide-react';
import {
  AiConfig,
  AppSettings,
  PetAccessoryId,
  PetChatMessage,
  PetPersonality,
  PetRoomThemeId,
  PetState,
  Transaction,
} from '../types/ledger';
import {
  buildDailyPetNote,
  chatWithPetAI,
  computePetVitals,
  getSpeciesMeta,
  PET_ACCESSORIES,
  PET_PERSONALITIES,
  PET_ROOM_THEMES,
} from '../services/petEngine';
import { formatDateKey } from '../services/reviewEngine';
import { hapticLight, hapticSuccess } from '../services/haptics';
import { PetPoseOverride } from './PetAvatar';
import { Pet3DCanvas } from './Pet3DCanvas';

interface PetViewProps {
  pet: PetState;
  transactions: Transaction[];
  settings: AppSettings;
  aiConfig: AiConfig;
  onUpdatePet: (updater: (prev: PetState) => PetState) => void;
  onOpenQuickAdd: () => void;
  onOpenAiSetup: () => void;
  onNotify: (msg: string) => void;
}

const QUICK_PROMPTS = [
  '看看我这几天花钱怎么样',
  '今天有点想剁手，劝劝我',
  '夸夸我今天很克制！',
  '离我的攒钱心愿还差多少？',
];

function resolveRoomGradient(theme: PetRoomThemeId): string {
  const hour = new Date().getHours();
  const effective: PetRoomThemeId =
    theme === 'auto'
      ? hour >= 19 || hour < 6
        ? 'starry'
        : hour >= 6 && hour < 12
        ? 'meadow'
        : 'cozy'
      : theme;

  switch (effective) {
    case 'cozy':
      return 'linear-gradient(180deg, rgba(254, 243, 226, 0.72) 0%, rgba(253, 232, 206, 0.35) 100%)';
    case 'meadow':
      return 'linear-gradient(180deg, rgba(226, 247, 234, 0.7) 0%, rgba(242, 249, 235, 0.35) 100%)';
    case 'starry':
      return 'linear-gradient(180deg, rgba(49, 46, 129, 0.24) 0%, rgba(14, 116, 144, 0.14) 100%)';
    default:
      return 'linear-gradient(180deg, rgba(254, 243, 226, 0.6) 0%, transparent 100%)';
  }
}

export const PetView: React.FC<PetViewProps> = ({
  pet,
  transactions,
  settings,
  aiConfig,
  onUpdatePet,
  onOpenQuickAdd,
  onOpenAiSetup,
  onNotify,
}) => {
  const [nowTick, setNowTick] = useState(Date.now());
  const [actionNonce, setActionNonce] = useState(0);
  const [poseOverride, setPoseOverride] = useState<PetPoseOverride>('auto');
  const [tapBubble, setTapBubble] = useState<string | null>(null);
  const [editingName, setEditingName] = useState(false);
  const [nameInput, setNameInput] = useState(pet.name);
  const [chatInput, setChatInput] = useState('');
  const [sending, setSending] = useState(false);
  const [lowerTab, setLowerTab] = useState<'chat' | 'wardrobe'>('chat');
  const [personalityOpen, setPersonalityOpen] = useState(false);
  const [noteOpen, setNoteOpen] = useState(false);
  const [editingWish, setEditingWish] = useState(false);
  const [wishTitleInput, setWishTitleInput] = useState(pet.wishGoal?.title || '攒一笔小惊喜基金');
  const [wishTargetInput, setWishTargetInput] = useState(
    String(pet.wishGoal?.targetAmount || 1000)
  );
  const [wishDepositInput, setWishDepositInput] = useState('');

  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const chatInputRef = useRef<HTMLInputElement | null>(null);
  const poseTimerRef = useRef<number | null>(null);
  const todayKey = formatDateKey(nowTick);

  useEffect(() => {
    const id = window.setInterval(() => setNowTick(Date.now()), 60_000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    setNameInput(pet.name);
  }, [pet.name]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [pet.chatHistory.length]);

  const vitals = useMemo(() => computePetVitals(pet, nowTick), [pet, nowTick]);
  const speciesMeta = useMemo(() => getSpeciesMeta(pet.species), [pet.species]);
  const dailyNote = useMemo(
    () => buildDailyPetNote(pet, transactions, settings),
    [pet, transactions, settings]
  );

  const todayTxCount = useMemo(
    () => transactions.filter((t) => !t.deleted && formatDateKey(t.timestamp) === todayKey).length,
    [transactions, todayKey]
  );
  const checkedToday = pet.lastCheckedDateKey === todayKey;
  const txRewardedToday = pet.lastTxRewardDateKey === todayKey;
  const coins = pet.coins ?? 40;
  const unlockedAccessories: PetAccessoryId[] = pet.unlockedAccessories || ['none', 'flower'];
  const currentPersonality: PetPersonality = pet.personality || 'warm';
  const currentRoom: PetRoomThemeId = pet.roomTheme || 'auto';
  const wish = pet.wishGoal || { title: '攒一笔小惊喜基金', targetAmount: 1000, savedAmount: 0 };
  const wishPercent =
    wish.targetAmount > 0
      ? Math.min(100, Math.round((wish.savedAmount / wish.targetAmount) * 100))
      : 0;

  const triggerActionAnim = (pose: PetPoseOverride, msg?: string, durationMs = 2800) => {
    setPoseOverride(pose);
    setActionNonce((n) => n + 1);
    if (msg) setTapBubble(msg);
    if (poseTimerRef.current) window.clearTimeout(poseTimerRef.current);
    if (pose !== 'sleep') {
      poseTimerRef.current = window.setTimeout(() => {
        setPoseOverride('auto');
        setTapBubble(null);
      }, durationMs);
    }
  };

  const handlePetHead = () => {
    hapticLight();
    if (vitals.mood === 'dead') {
      triggerActionAnim('auto', '已经饿晕嗝屁啦…快点下方「唤醒复活」喂我一口吧！');
      return;
    }
    if (vitals.mood === 'weak') {
      triggerActionAnim('auto', '好虚弱呀，先给我投喂一点肉骨头恢复元气吧…');
      return;
    }
    const lines = speciesMeta.tapLines;
    const msg = lines[Math.floor(Math.random() * lines.length)];
    triggerActionAnim('pet', msg, 2500);
    onUpdatePet((prev) => ({ ...prev, exp: (prev.exp || 0) + 3 }));
  };

  const handleRubPet = () => {
    if (vitals.mood === 'dead' || vitals.mood === 'weak') return;
    setPoseOverride('auto');
    setTapBubble('（舒服地开飞机耳疯狂摇尾巴💗）呼噜呼噜～主人的手暖暖的好舒服！');
    if (poseTimerRef.current) window.clearTimeout(poseTimerRef.current);
    poseTimerRef.current = window.setTimeout(() => setTapBubble(null), 2600);
    onUpdatePet((prev) => ({ ...prev, exp: (prev.exp || 0) + 4 }));
  };

  const handlePlayFetch = () => {
    hapticLight();
    if (vitals.mood === 'dead') {
      triggerActionAnim('auto', '饿晕啦没力气追球…先点「唤醒复活」吧！');
      return;
    }
    if (vitals.mood === 'weak') {
      triggerActionAnim('auto', '肚子太饿跑不动啦，先喂根骨头再陪你玩球吧…');
      return;
    }
    const lines = speciesMeta.playLines;
    const msg = lines[Math.floor(Math.random() * lines.length)];
    triggerActionAnim('play', msg, 2600);
    onUpdatePet((prev) => ({ ...prev, exp: (prev.exp || 0) + 5 }));
  };

  const handleToggleSleep = () => {
    if (vitals.mood === 'dead' || vitals.mood === 'weak') {
      onNotify('当前状态太虚弱啦，先喂饱再哄睡哦');
      return;
    }
    if (poseOverride === 'sleep') {
      triggerActionAnim('pet', '汪呜～睡醒啦！伸个懒腰继续陪主人记账✨', 2200);
    } else {
      const lines = speciesMeta.sleepLines;
      triggerActionAnim('sleep', lines[Math.floor(Math.random() * lines.length)]);
    }
  };

  const handleDailyCheckIn = () => {
    if (checkedToday) {
      onNotify(`今天已经核对过账单领过${speciesMeta.foodName}啦，明天再来～`);
      return;
    }
    onUpdatePet((prev) => ({
      ...prev,
      foodCount: prev.foodCount + 2,
      coins: (prev.coins ?? 40) + 15,
      exp: prev.exp + 10,
      lastCheckedDateKey: todayKey,
    }));
    triggerActionAnim(
      'feed',
      `核对今日 ${todayTxCount} 笔账单完成！获得 +2 ${speciesMeta.foodName}、+15 时光币✨`
    );
    onNotify(`核对账单成功！获赠 2 份${speciesMeta.foodName} + 15 时光币`);
  };

  const handleFeedPet = () => {
    if (vitals.mood === 'dead') {
      onNotify(`${pet.name} 已经饿晕嗝屁啦，请先点击「唤醒复活」`);
      return;
    }
    if (pet.foodCount <= 0) {
      onNotify('口粮不足啦！记一笔账或点击「核对今日账单」即可免费领粮');
      return;
    }
    const now = Date.now();
    const isNewDay = formatDateKey(pet.lastFedAt) !== formatDateKey(now);
    onUpdatePet((prev) => ({
      ...prev,
      foodCount: Math.max(0, prev.foodCount - 1),
      coins: (prev.coins ?? 40) + 10,
      exp: prev.exp + 18,
      lastFedAt: now,
      streakDays: isNewDay ? prev.streakDays + 1 : Math.max(1, prev.streakDays),
    }));
    setNowTick(now);
    hapticSuccess();
    triggerActionAnim(
      'feed',
      `吧唧吧唧！埋头啃完一整盆${speciesMeta.foodName}～元气回满，+18 经验 +10 时光币💖`,
      3100
    );
    onNotify(`投喂成功！${pet.name} 活力恢复至 100%`);
  };

  const handleRevivePet = () => {
    const now = Date.now();
    onUpdatePet((prev) => ({
      ...prev,
      lastFedAt: now,
      foodCount: Math.max(1, prev.foodCount),
      exp: Math.max(0, Math.floor(prev.exp * 0.65)),
      streakDays: 1,
      reviveCount: prev.reviveCount + 1,
      chatHistory: [
        ...prev.chatHistory.slice(-24),
        {
          id: `pet_revive_${now}`,
          role: 'pet',
          text: `呼哇～我从星光梦里醒过来啦！以后别再连续 3 天忘记喂我了嘛，我们拉钩每天一起记账好不好🤝`,
          timestamp: now,
        },
      ],
    }));
    setNowTick(now);
    hapticSuccess();
    triggerActionAnim('play', '元气复活啦！重新开始陪伴主人✨');
    onNotify(`${pet.name} 已成功复活，记得每 2 天内来喂它哦`);
  };

  const handleSelectAccessory = (accId: PetAccessoryId, cost: number, label: string) => {
    if (unlockedAccessories.includes(accId)) {
      onUpdatePet((prev) => ({ ...prev, accessory: accId }));
      triggerActionAnim('play', accId === 'none' ? '轻装上阵，清爽自然～' : `戴上「${label}」好看吗？✨`);
      return;
    }
    if (coins < cost) {
      onNotify(`需要 ${cost} 时光币解锁「${label}」，记账或核对账单就能免费赚币哦`);
      return;
    }
    onUpdatePet((prev) => ({
      ...prev,
      coins: (prev.coins ?? 40) - cost,
      accessory: accId,
      unlockedAccessories: [...(prev.unlockedAccessories || ['none', 'flower']), accId],
    }));
    triggerActionAnim('play', `解锁并戴上新配饰「${label}」啦！超开心🎉`);
    onNotify(`已用 ${cost} 时光币解锁「${label}」`);
  };

  const handleSaveName = () => {
    const trimmed = nameInput.trim();
    if (!trimmed) {
      setEditingName(false);
      setNameInput(pet.name);
      return;
    }
    onUpdatePet((prev) => ({ ...prev, name: trimmed.slice(0, 10) }));
    setEditingName(false);
    onNotify(`萌宠已更名为「${trimmed.slice(0, 10)}」`);
  };

  const handleSaveWishGoal = () => {
    const t = wishTitleInput.trim() || '攒一笔小惊喜基金';
    const amt = Math.max(10, Number.parseFloat(wishTargetInput) || 1000);
    onUpdatePet((prev) => ({
      ...prev,
      wishGoal: {
        title: t.slice(0, 18),
        targetAmount: Math.round(amt),
        savedAmount: prev.wishGoal?.savedAmount || 0,
      },
    }));
    setEditingWish(false);
    onNotify(`心愿目标已更新为「${t}」`);
  };

  const handleDepositWish = () => {
    const add = Number.parseFloat(wishDepositInput);
    if (!Number.isFinite(add) || add <= 0) {
      onNotify('请输入大于 0 的存入金额');
      return;
    }
    const nextSaved = Math.round(((wish.savedAmount || 0) + add) * 100) / 100;
    onUpdatePet((prev) => ({
      ...prev,
      coins: (prev.coins ?? 40) + 8,
      exp: prev.exp + 12,
      wishGoal: {
        ...wish,
        savedAmount: nextSaved,
      },
    }));
    setWishDepositInput('');
    triggerActionAnim('play', `心愿小金库 +${settings.currencySymbol}${add}！离「${wish.title}」又近一步啦🪙`);
  };

  const handleSendMessage = async (presetText?: string) => {
    // 兜底读取原生 input DOM 实时值，彻底解决 Android 中文输入法预编辑态未触发 React onChange 导致无法发送的问题
    const liveDomValue = chatInputRef.current?.value ?? '';
    const text = (presetText ?? (liveDomValue || chatInput)).trim();
    if (!text || sending) return;

    const now = Date.now();
    const userMsg: PetChatMessage = {
      id: `u_${now}`,
      role: 'user',
      text,
      timestamp: now,
    };

    const nextPetSnapshot: PetState = {
      ...pet,
      chatHistory: [...pet.chatHistory.slice(-26), userMsg],
    };

    onUpdatePet(() => nextPetSnapshot);
    if (!presetText) {
      setChatInput('');
      if (chatInputRef.current) {
        chatInputRef.current.value = '';
      }
    }
    setSending(true);

    try {
      const { reply, isAi } = await chatWithPetAI({
        userMessage: text,
        pet: nextPetSnapshot,
        vitals,
        transactions,
        settings,
        aiConfig,
      });
      const replyMsg: PetChatMessage = {
        id: `p_${Date.now()}`,
        role: 'pet',
        text: reply,
        timestamp: Date.now(),
        isAi,
      };
      onUpdatePet((prev) => ({
        ...prev,
        exp: prev.exp + (vitals.mood === 'dead' ? 0 : 4),
        chatHistory: [...prev.chatHistory.slice(-28), replyMsg],
      }));
      if (vitals.mood !== 'dead' && vitals.mood !== 'weak') {
        triggerActionAnim('play');
      }
    } catch (err) {
      const errText = err instanceof Error ? err.message : 'AI 回复失败，请检查网络或免费 Key';
      onUpdatePet((prev) => ({
        ...prev,
        chatHistory: [
          ...prev.chatHistory.slice(-28),
          {
            id: `p_err_${Date.now()}`,
            role: 'pet',
            text: `哎呀信号开小差啦（${errText}）…不过我一直都在这里陪着你哦💛`,
            timestamp: Date.now(),
            isAi: false,
          },
        ],
      }));
    } finally {
      setSending(false);
    }
  };

  const healthColor =
    vitals.mood === 'dead'
      ? '#94A3B8'
      : vitals.mood === 'weak'
      ? 'var(--neon-expense)'
      : vitals.mood === 'hungry'
      ? 'var(--neon-warn)'
      : 'var(--neon-income)';

  return (
    <div className="space-y-4">
      {/* 顶部标题 + 专属柴犬头像 + 资产胶囊 */}
      <div className="flex items-center justify-between pt-1 gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <div
            className="w-11 h-11 rounded-2xl overflow-hidden shrink-0 flex items-center justify-center p-0.5"
            style={{
              background: 'linear-gradient(145deg, rgba(254, 243, 199, 0.9), rgba(254, 215, 170, 0.7))',
              border: '1.5px solid color-mix(in srgb, #E07A3A 35%, var(--border-subtle))',
            }}
          >
            <img
              src={speciesMeta.iconUrl}
              alt={speciesMeta.label}
              className="w-full h-full object-contain pointer-events-none"
            />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              {editingName ? (
                <div className="flex items-center gap-1.5">
                  <input
                    value={nameInput}
                    onChange={(e) => setNameInput(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && handleSaveName()}
                    className="px-2.5 py-1 rounded-xl text-sm font-bold w-28"
                    style={{
                      background: 'var(--bg-input)',
                      color: 'var(--text-primary)',
                      border: '1px solid var(--neon-primary)',
                    }}
                    autoFocus
                  />
                  <button
                    type="button"
                    onClick={handleSaveName}
                    className="px-2.5 py-1 rounded-xl text-xs font-semibold cursor-pointer"
                    style={{ background: 'var(--neon-primary)', color: 'var(--on-neon-primary)' }}
                  >
                    保存
                  </button>
                </div>
              ) : (
                <>
                  <h1
                    className="text-xl font-bold tracking-tight truncate"
                    style={{ color: 'var(--text-primary)' }}
                  >
                    {pet.name}
                  </h1>
                  <button
                    type="button"
                    onClick={() => setEditingName(true)}
                    className="p-1 rounded-lg cursor-pointer shrink-0"
                    style={{ color: 'var(--text-muted)' }}
                    title="给萌宠改名"
                  >
                    <Edit3 size={14} />
                  </button>
                  <span
                    className="px-2 py-0.5 rounded-full text-[10px] font-bold whitespace-nowrap shrink-0"
                    style={{
                      background: 'color-mix(in srgb, var(--neon-primary) 14%, transparent)',
                      color: 'var(--neon-primary)',
                    }}
                  >
                    Lv.{vitals.level} · {vitals.stageTitle}
                  </span>
                </>
              )}
            </div>
            <p className="text-[11px] mt-0.5 truncate" style={{ color: 'var(--text-muted)' }}>
              {speciesMeta.label} · 相伴第 {vitals.companionDays} 天 · 连喂 {pet.streakDays} 天
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <div
            className="px-2.5 py-1 rounded-full text-[11px] font-bold flex items-center gap-1 whitespace-nowrap"
            style={{
              background: 'color-mix(in srgb, var(--neon-warn) 16%, transparent)',
              color: 'var(--neon-warn)',
            }}
          >
            <span>{speciesMeta.foodEmoji}</span>
            <span>{pet.foodCount}</span>
          </div>
          <div
            className="px-2.5 py-1 rounded-full text-[11px] font-bold flex items-center gap-1 whitespace-nowrap"
            style={{
              background: 'color-mix(in srgb, var(--neon-primary) 13%, transparent)',
              color: 'var(--neon-primary)',
            }}
          >
            <Coins size={12} />
            <span>{coins}</span>
          </div>
        </div>
      </div>

      {/* 手绘绘本小屋主舞台 */}
      <div
        className="neon-card-accent p-4 relative overflow-hidden space-y-3"
        style={{ backgroundImage: resolveRoomGradient(currentRoom) }}
      >
        {/* 对话气泡 */}
        <div
          className="px-3.5 py-2.5 rounded-2xl text-xs leading-relaxed text-center relative"
          style={{
            background: 'color-mix(in srgb, var(--bg-card-solid) 92%, transparent)',
            color: 'var(--text-primary)',
            border: '1px solid var(--border-subtle)',
          }}
        >
          {tapBubble || vitals.bubbleText}
        </div>

        {/* 实时 360° 可旋转 3D 柔性骨骼小柴展示台 */}
        <div className="flex flex-col items-center justify-center">
          <Pet3DCanvas
            species="shiba"
            mood={vitals.mood}
            poseOverride={poseOverride}
            actionNonce={actionNonce}
            accessory={pet.accessory || 'none'}
            roomTheme={currentRoom}
            level={vitals.level}
            onTap={handlePetHead}
            onRubPet={handleRubPet}
          />
          <div className="flex items-center gap-2 mt-1">
            <span
              className="px-2.5 py-0.5 rounded-full text-[11px] font-bold flex items-center gap-1"
              style={{
                background: `color-mix(in srgb, ${healthColor} 16%, transparent)`,
                color: healthColor,
              }}
            >
              <Heart size={11} />
              {vitals.statusLabel}
            </span>
            <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
              {vitals.mood === 'dead'
                ? '已超过 72h 未进食'
                : vitals.mood === 'weak'
                ? `距嗝屁仅剩 ${Math.ceil(vitals.hoursToDead)}h`
                : `距虚弱还有 ${Math.ceil(vitals.hoursToWeak)}h`}
            </span>
          </div>
        </div>

        {/* 双进度条：饱食生命 + 进化亲密 */}
        <div className="grid grid-cols-2 gap-2.5">
          <div className="space-y-1">
            <div className="flex items-center justify-between text-[10.5px]">
              <span style={{ color: 'var(--text-secondary)' }}>饱食生命</span>
              <span className="font-mono font-bold" style={{ color: healthColor }}>
                {vitals.healthPercent}%
              </span>
            </div>
            <div className="h-2 rounded-full overflow-hidden" style={{ background: 'var(--bg-input)' }}>
              <div
                className="h-full rounded-full transition-all duration-500"
                style={{ width: `${vitals.healthPercent}%`, background: healthColor }}
              />
            </div>
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-between text-[10.5px]">
              <span style={{ color: 'var(--text-secondary)' }}>进化经验</span>
              <span className="font-mono font-bold" style={{ color: 'var(--neon-primary)' }}>
                {vitals.levelProgressPercent}%
              </span>
            </div>
            <div className="h-2 rounded-full overflow-hidden" style={{ background: 'var(--bg-input)' }}>
              <div
                className="h-full rounded-full transition-all duration-500"
                style={{
                  width: `${vitals.levelProgressPercent}%`,
                  background: 'linear-gradient(90deg, var(--neon-primary), var(--neon-secondary))',
                }}
              />
            </div>
          </div>
        </div>

        {/* 专属 3D 动作互动 + 领粮行动区 */}
        {vitals.mood === 'dead' ? (
          <button
            type="button"
            onClick={handleRevivePet}
            className="w-full py-3 rounded-2xl text-sm font-bold flex items-center justify-center gap-2 cursor-pointer"
            style={{
              background: 'linear-gradient(135deg, var(--neon-primary), var(--neon-secondary))',
              color: 'var(--on-neon-primary)',
            }}
          >
            <RefreshCw size={16} />
            唤醒复活「{pet.name}」（立赠 1 份{speciesMeta.foodName}）
          </button>
        ) : (
          <div className="space-y-2">
            {/* 第一排：4 大 3D 动态互动动作（干饭 / 摸头飞机耳 / 逗球接球 / 哄睡打盹） */}
            <div className="grid grid-cols-4 gap-1.5">
              <button
                type="button"
                onClick={handleFeedPet}
                className="py-2.5 px-1 rounded-2xl text-[11.5px] font-bold flex flex-col items-center justify-center gap-0.5 cursor-pointer transition-transform active:scale-95"
                style={{
                  background: 'linear-gradient(135deg, var(--neon-primary), var(--neon-secondary))',
                  color: 'var(--on-neon-primary)',
                }}
              >
                <span className="text-sm leading-none">{speciesMeta.foodEmoji}</span>
                <span>干饭({pet.foodCount})</span>
              </button>
              <button
                type="button"
                onClick={handlePetHead}
                className="py-2.5 px-1 rounded-2xl text-[11.5px] font-semibold flex flex-col items-center justify-center gap-0.5 cursor-pointer transition-transform active:scale-95"
                style={{
                  background:
                    poseOverride === 'pet'
                      ? 'color-mix(in srgb, #FB7185 18%, var(--bg-card-solid))'
                      : 'color-mix(in srgb, var(--bg-card-solid) 94%, transparent)',
                  color: poseOverride === 'pet' ? '#E11D48' : 'var(--text-primary)',
                  border: `1px solid ${poseOverride === 'pet' ? '#FB7185' : 'var(--border-subtle)'}`,
                }}
              >
                <span className="text-sm leading-none">✋</span>
                <span>摸摸头</span>
              </button>
              <button
                type="button"
                onClick={handlePlayFetch}
                className="py-2.5 px-1 rounded-2xl text-[11.5px] font-semibold flex flex-col items-center justify-center gap-0.5 cursor-pointer transition-transform active:scale-95"
                style={{
                  background:
                    poseOverride === 'play'
                      ? 'color-mix(in srgb, var(--neon-warn) 18%, var(--bg-card-solid))'
                      : 'color-mix(in srgb, var(--bg-card-solid) 94%, transparent)',
                  color: poseOverride === 'play' ? 'var(--neon-warn)' : 'var(--text-primary)',
                  border: `1px solid ${poseOverride === 'play' ? 'var(--neon-warn)' : 'var(--border-subtle)'}`,
                }}
              >
                <span className="text-sm leading-none">🎾</span>
                <span>逗球玩</span>
              </button>
              <button
                type="button"
                onClick={handleToggleSleep}
                className="py-2.5 px-1 rounded-2xl text-[11.5px] font-semibold flex flex-col items-center justify-center gap-0.5 cursor-pointer transition-transform active:scale-95"
                style={{
                  background:
                    poseOverride === 'sleep'
                      ? 'color-mix(in srgb, #6366F1 18%, var(--bg-card-solid))'
                      : 'color-mix(in srgb, var(--bg-card-solid) 94%, transparent)',
                  color: poseOverride === 'sleep' ? '#6366F1' : 'var(--text-primary)',
                  border: `1px solid ${poseOverride === 'sleep' ? '#6366F1' : 'var(--border-subtle)'}`,
                }}
              >
                <span className="text-sm leading-none">{poseOverride === 'sleep' ? '☀️' : '🌙'}</span>
                <span>{poseOverride === 'sleep' ? '叫醒它' : '哄哄睡'}</span>
              </button>
            </div>

            {/* 第二排：免费领粮快捷入口 */}
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={handleDailyCheckIn}
                className="py-2 px-2.5 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-transform active:scale-95"
                style={{
                  background: checkedToday
                    ? 'color-mix(in srgb, var(--neon-income) 14%, transparent)'
                    : 'color-mix(in srgb, var(--bg-card-solid) 92%, transparent)',
                  color: checkedToday ? 'var(--neon-income)' : 'var(--text-primary)',
                  border: `1px solid ${checkedToday ? 'var(--neon-income)' : 'var(--border-subtle)'}`,
                }}
              >
                <CheckCircle2 size={13} />
                <span>{checkedToday ? '今日已核对账单' : '核对账单 +2骨头'}</span>
              </button>
              <button
                type="button"
                onClick={onOpenQuickAdd}
                className="py-2 px-2.5 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-transform active:scale-95"
                style={{
                  background: txRewardedToday
                    ? 'color-mix(in srgb, var(--neon-income) 14%, transparent)'
                    : 'color-mix(in srgb, var(--bg-card-solid) 92%, transparent)',
                  color: txRewardedToday ? 'var(--neon-income)' : 'var(--text-primary)',
                  border: `1px solid ${txRewardedToday ? 'var(--neon-income)' : 'var(--border-subtle)'}`,
                }}
              >
                <PlusCircle size={13} />
                <span>{txRewardedToday ? '今日首记已领 · 记账' : '今日首记 +2骨头'}</span>
              </button>
            </div>
          </div>
        )}

        {/* 今日小时的小纸条（默认单行轻摘要，点击可展开全文） */}
        <button
          type="button"
          onClick={() => setNoteOpen((v) => !v)}
          className="w-full px-3 py-2 rounded-xl text-[11px] leading-relaxed flex items-start justify-between gap-2 text-left cursor-pointer"
          style={{
            background: 'color-mix(in srgb, var(--bg-card-solid) 86%, transparent)',
            border: '1px dashed var(--border-strong)',
            color: 'var(--text-secondary)',
          }}
        >
          <span className={`min-w-0 flex-1 ${noteOpen ? '' : 'truncate'}`}>
            <span>📝 </span>
            <strong style={{ color: 'var(--text-primary)' }}>{pet.name}纸条：</strong>
            {dailyNote}
          </span>
          <span className="shrink-0 pt-0.5" style={{ color: 'var(--text-muted)' }}>
            {noteOpen ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
          </span>
        </button>
      </div>

      {/* 合并双 Tab 功能卡：💬 陪它聊聊  |  🎀 装扮·小屋·心愿单（告别长页堆叠！） */}
      <div className="neon-card overflow-hidden">
        <div
          className="grid grid-cols-2 p-1.5 gap-1.5"
          style={{ borderBottom: '1px solid var(--border-subtle)' }}
        >
          <button
            type="button"
            onClick={() => setLowerTab('chat')}
            className="py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-all"
            style={{
              background:
                lowerTab === 'chat'
                  ? 'color-mix(in srgb, var(--neon-primary) 16%, var(--bg-input))'
                  : 'transparent',
              color: lowerTab === 'chat' ? 'var(--neon-primary)' : 'var(--text-secondary)',
              border: `1px solid ${lowerTab === 'chat' ? 'var(--neon-primary)' : 'transparent'}`,
            }}
          >
            <Bot size={14} />
            <span>陪「{pet.name}」聊一聊</span>
          </button>
          <button
            type="button"
            onClick={() => setLowerTab('wardrobe')}
            className="py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-all"
            style={{
              background:
                lowerTab === 'wardrobe'
                  ? 'color-mix(in srgb, var(--neon-secondary) 16%, var(--bg-input))'
                  : 'transparent',
              color: lowerTab === 'wardrobe' ? 'var(--neon-secondary)' : 'var(--text-secondary)',
              border: `1px solid ${lowerTab === 'wardrobe' ? 'var(--neon-secondary)' : 'transparent'}`,
            }}
          >
            <Wand2 size={14} />
            <span>装扮 · 心愿({wishPercent}%)</span>
          </button>
        </div>

        {lowerTab === 'wardrobe' ? (
          <div className="p-3.5 space-y-3.5">
            {/* 配饰换装 */}
            <div className="space-y-1.5">
              <div className="text-[11px] font-semibold flex items-center justify-between" style={{ color: 'var(--text-secondary)' }}>
                <span>零氪配饰换装（时光币解锁）</span>
                <span style={{ color: 'var(--neon-primary)' }}>🪙 {coins}</span>
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {PET_ACCESSORIES.map((acc) => {
                  const unlocked = unlockedAccessories.includes(acc.id);
                  const wearing = (pet.accessory || 'none') === acc.id;
                  return (
                    <button
                      key={acc.id}
                      type="button"
                      onClick={() => handleSelectAccessory(acc.id, acc.cost, acc.label)}
                      className="px-2 py-2 rounded-xl text-[11px] flex flex-col items-center gap-0.5 cursor-pointer"
                      style={{
                        background: wearing
                          ? 'color-mix(in srgb, var(--neon-primary) 16%, var(--bg-input))'
                          : 'var(--bg-input)',
                        border: `1px solid ${wearing ? 'var(--neon-primary)' : 'var(--border-subtle)'}`,
                        color: 'var(--text-primary)',
                      }}
                    >
                      <span className="text-base">{acc.emoji}</span>
                      <span className="font-semibold">{acc.label}</span>
                      <span className="text-[9.5px]" style={{ color: 'var(--text-muted)' }}>
                        {wearing ? '佩戴中' : unlocked ? '已拥有' : `🪙 ${acc.cost}`}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 小屋场景 */}
            <div className="space-y-1.5">
              <div className="text-[11px] font-semibold" style={{ color: 'var(--text-secondary)' }}>
                绘本小屋氛围
              </div>
              <div className="grid grid-cols-4 gap-1.5">
                {PET_ROOM_THEMES.map((rm) => {
                  const active = currentRoom === rm.id;
                  return (
                    <button
                      key={rm.id}
                      type="button"
                      onClick={() => onUpdatePet((prev) => ({ ...prev, roomTheme: rm.id }))}
                      className="py-1.5 px-1 rounded-xl text-[10.5px] font-semibold text-center cursor-pointer"
                      style={{
                        background: active
                          ? 'color-mix(in srgb, var(--neon-primary) 16%, var(--bg-input))'
                          : 'var(--bg-input)',
                        border: `1px solid ${active ? 'var(--neon-primary)' : 'var(--border-subtle)'}`,
                        color: active ? 'var(--neon-primary)' : 'var(--text-secondary)',
                      }}
                    >
                      {rm.emoji} {rm.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 攒钱心愿单 */}
            <div
              className="p-3 rounded-2xl space-y-2"
              style={{ background: 'var(--bg-input)', border: '1px solid var(--border-subtle)' }}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-bold min-w-0" style={{ color: 'var(--text-primary)' }}>
                  <Target size={14} className="shrink-0" style={{ color: 'var(--neon-income)' }} />
                  <span className="truncate">{wish.title}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setEditingWish((v) => !v)}
                  className="text-[11px] font-semibold shrink-0 cursor-pointer"
                  style={{ color: 'var(--neon-primary)' }}
                >
                  {editingWish ? '取消' : '改目标'}
                </button>
              </div>

              {editingWish ? (
                <div className="space-y-2">
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      value={wishTitleInput}
                      onChange={(e) => setWishTitleInput(e.target.value)}
                      placeholder="心愿名（如买耳机）"
                      className="px-2.5 py-1.5 rounded-xl text-xs"
                      style={{ background: 'var(--bg-card-solid)', color: 'var(--text-primary)' }}
                    />
                    <input
                      type="number"
                      value={wishTargetInput}
                      onChange={(e) => setWishTargetInput(e.target.value)}
                      placeholder="目标金额"
                      className="px-2.5 py-1.5 rounded-xl text-xs"
                      style={{ background: 'var(--bg-card-solid)', color: 'var(--text-primary)' }}
                    />
                  </div>
                  <button
                    type="button"
                    onClick={handleSaveWishGoal}
                    className="w-full py-1.5 rounded-xl text-xs font-bold cursor-pointer"
                    style={{ background: 'var(--neon-primary)', color: 'var(--on-neon-primary)' }}
                  >
                    保存攒钱心愿
                  </button>
                </div>
              ) : (
                <>
                  <div className="flex items-center justify-between text-[11px]">
                    <span style={{ color: 'var(--text-muted)' }}>
                      已攒 {settings.currencySymbol}
                      {wish.savedAmount.toFixed(0)} / {settings.currencySymbol}
                      {wish.targetAmount.toFixed(0)}
                    </span>
                    <span className="font-mono font-bold" style={{ color: 'var(--neon-income)' }}>
                      {wishPercent}%
                    </span>
                  </div>
                  <div className="h-2 rounded-full overflow-hidden" style={{ background: 'var(--bg-card-solid)' }}>
                    <div
                      className="h-full rounded-full transition-all duration-500"
                      style={{ width: `${wishPercent}%`, background: 'var(--neon-income)' }}
                    />
                  </div>
                  <div className="flex items-center gap-1.5 pt-1">
                    <input
                      type="number"
                      value={wishDepositInput}
                      onChange={(e) => setWishDepositInput(e.target.value)}
                      placeholder="存一笔心愿金（如 50）"
                      className="flex-1 px-2.5 py-1.5 rounded-xl text-xs"
                      style={{ background: 'var(--bg-card-solid)', color: 'var(--text-primary)' }}
                    />
                    <button
                      type="button"
                      onClick={handleDepositWish}
                      className="px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer whitespace-nowrap"
                      style={{ background: 'var(--neon-income)', color: '#FFFFFF' }}
                    >
                      + 存一笔
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        ) : (
          <div className="p-3.5 space-y-2.5">
            {/* 紧凑顶部栏：AI 状态 + 可收起性格切换 + 清空 */}
            <div className="flex items-center justify-between gap-1.5">
              <div className="flex items-center gap-1.5 min-w-0">
                <button
                  type="button"
                  onClick={() => setPersonalityOpen((v) => !v)}
                  className="px-2 py-1 rounded-lg text-[10.5px] font-semibold flex items-center gap-1 cursor-pointer shrink-0"
                  style={{
                    background: 'var(--bg-input)',
                    color: 'var(--text-primary)',
                    border: '1px solid var(--border-subtle)',
                  }}
                  title="切换小柴说话性格"
                >
                  <span>
                    {PET_PERSONALITIES.find((p) => p.id === currentPersonality)?.badge || '💛 治愈'}
                  </span>
                  {personalityOpen ? <ChevronUp size={11} /> : <ChevronDown size={11} />}
                </button>
                <span
                  className="px-2 py-0.5 rounded-full text-[10px] font-semibold whitespace-nowrap truncate"
                  style={{
                    background: aiConfig.apiKey.trim()
                      ? 'color-mix(in srgb, var(--neon-income) 15%, transparent)'
                      : 'var(--bg-input)',
                    color: aiConfig.apiKey.trim() ? 'var(--neon-income)' : 'var(--text-muted)',
                  }}
                >
                  {aiConfig.apiKey.trim() ? 'AI 记忆已连' : '离线陪伴'}
                </span>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                {!aiConfig.apiKey.trim() && (
                  <button
                    type="button"
                    onClick={onOpenAiSetup}
                    className="px-2 py-1 rounded-lg text-[10px] font-semibold flex items-center gap-1 cursor-pointer"
                    style={{
                      background: 'color-mix(in srgb, var(--neon-primary) 14%, transparent)',
                      color: 'var(--neon-primary)',
                    }}
                  >
                    <Sparkles size={11} />
                    接免费 AI
                  </button>
                )}
                <button
                  type="button"
                  onClick={() =>
                    onUpdatePet((prev) => ({
                      ...prev,
                      chatHistory: prev.chatHistory.slice(0, 1),
                    }))
                  }
                  className="p-1.5 rounded-lg cursor-pointer"
                  style={{ color: 'var(--text-muted)' }}
                  title="清空聊天记录"
                >
                  <Trash2 size={13} />
                </button>
              </div>
            </div>

            {/* 按需展开的 4 种性格切换 */}
            {personalityOpen && (
              <div className="grid grid-cols-4 gap-1.5">
                {PET_PERSONALITIES.map((p) => {
                  const active = currentPersonality === p.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        onUpdatePet((prev) => ({ ...prev, personality: p.id }));
                        setPersonalityOpen(false);
                        onNotify(`${pet.name} 已切换为「${p.label}」性格`);
                      }}
                      className="py-1.5 px-1 rounded-xl text-[10.5px] font-semibold text-center cursor-pointer transition-all"
                      style={{
                        background: active
                          ? 'color-mix(in srgb, var(--neon-primary) 16%, var(--bg-input))'
                          : 'var(--bg-input)',
                        color: active ? 'var(--neon-primary)' : 'var(--text-secondary)',
                        border: `1px solid ${active ? 'var(--neon-primary)' : 'var(--border-subtle)'}`,
                      }}
                    >
                      {p.badge}
                    </button>
                  );
                })}
              </div>
            )}

            {/* 快捷话题胶囊 */}
            <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
              {QUICK_PROMPTS.map((q) => (
                <button
                  key={q}
                  type="button"
                  disabled={sending}
                  onClick={() => handleSendMessage(q)}
                  className="px-2.5 py-1 rounded-full text-[10.5px] whitespace-nowrap shrink-0 cursor-pointer"
                  style={{
                    background: 'var(--bg-input)',
                    color: 'var(--text-secondary)',
                    border: '1px solid var(--border-subtle)',
                  }}
                >
                  {q}
                </button>
              ))}
            </div>

        {/* 消息对话列表 */}
        <div
          className="space-y-2.5 max-h-60 overflow-y-auto pr-1 py-1"
          style={{ overscrollBehavior: 'contain' }}
        >
          {pet.chatHistory.map((msg) => {
            const isUser = msg.role === 'user';
            return (
              <div
                key={msg.id}
                className={`flex items-end gap-1.5 ${isUser ? 'justify-end' : 'justify-start'}`}
              >
                {!isUser && (
                  <img
                    src={speciesMeta.iconUrl}
                    alt={pet.name}
                    className="w-7 h-7 rounded-full object-contain shrink-0 p-0.5"
                    style={{
                      background: 'linear-gradient(145deg, rgba(254, 243, 199, 0.9), rgba(254, 215, 170, 0.7))',
                      border: '1px solid var(--border-subtle)',
                    }}
                  />
                )}
                <div
                  className="max-w-[82%] px-3 py-2 rounded-2xl text-xs leading-relaxed whitespace-pre-wrap"
                  style={
                    isUser
                      ? {
                          background: 'var(--neon-primary)',
                          color: 'var(--on-neon-primary)',
                          borderBottomRightRadius: 6,
                        }
                      : {
                          background: 'var(--bg-input)',
                          color: 'var(--text-primary)',
                          border: '1px solid var(--border-subtle)',
                          borderBottomLeftRadius: 6,
                        }
                  }
                >
                  {msg.text}
                </div>
              </div>
            );
          })}
          {sending && (
            <div className="flex justify-start">
              <div
                className="px-3 py-2 rounded-2xl text-xs flex items-center gap-1.5"
                style={{ background: 'var(--bg-input)', color: 'var(--text-muted)' }}
              >
                <Loader2 size={12} className="animate-spin" />
                {pet.name} 正在翻看你的小账本思考…
              </div>
            </div>
          )}
          <div ref={chatEndRef} />
        </div>

            {/* 输入框（全面兼容 Android 中文输入法组合态，首字即可直接点发送） */}
            <div className="flex items-center gap-2">
              <input
                ref={chatInputRef}
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                onInput={(e) => setChatInput(e.currentTarget.value)}
                onCompositionUpdate={(e) => setChatInput(e.currentTarget.value)}
                onCompositionEnd={(e) => setChatInput(e.currentTarget.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                    e.preventDefault();
                    handleSendMessage();
                  }
                }}
                enterKeyHint="send"
                autoComplete="off"
                placeholder={`和 ${pet.name} 聊聊今天的花销或心情…`}
                className="flex-1 px-3 py-2.5 rounded-2xl text-xs"
                style={{
                  background: 'var(--bg-input)',
                  color: 'var(--text-primary)',
                  border: '1px solid var(--border-subtle)',
                }}
              />
              <button
                type="button"
                disabled={sending}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => handleSendMessage()}
                className="w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 cursor-pointer transition-opacity active:scale-95"
                style={{
                  background: 'linear-gradient(135deg, var(--neon-primary), var(--neon-secondary))',
                  color: 'var(--on-neon-primary)',
                  opacity: sending ? 0.45 : chatInput.trim() ? 1 : 0.72,
                }}
                aria-label="发送消息"
              >
                <Send size={15} />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
