import React, { memo, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Coins,
  Edit3,
  Heart,
  Loader2,
  MessageCircle,
  PlusCircle,
  RefreshCw,
  Send,
  Sparkles,
  Target,
  Trash2,
  Wand2,
  X,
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
  computeReviveProgress,
  executePetRevive,
  FEED_RESTORE_PERCENT,
  feedPetOnce,
  getSpeciesMeta,
  grantDailyFoodOrReviveCheckIn,
  hasEarnedDailyFoodToday,
  MAX_FOOD_BAG,
  PET_ACCESSORIES,
  PET_PERSONALITIES,
  PET_ROOM_THEMES,
  REVIVE_REQUIRED_DAYS,
} from '../services/petEngine';
import { formatDateKey } from '../services/reviewEngine';
import { hapticLight, hapticSuccess } from '../services/haptics';
import { PetPoseOverride } from './PetAvatar';
import { Pet3DCanvas } from './Pet3DCanvas';
import { SafeDeleteModal } from './SafeDeleteModal';

interface PetViewProps {
  isActive?: boolean;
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

const PetViewImpl: React.FC<PetViewProps> = ({
  isActive = true,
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
  const [chatModalOpen, setChatModalOpen] = useState(false);
  const [clearChatConfirmOpen, setClearChatConfirmOpen] = useState(false);
  const [dockTab, setDockTab] = useState<'interact' | 'wardrobe'>('interact');
  const [personalityOpen, setPersonalityOpen] = useState(false);
  const [noteOpen, setNoteOpen] = useState(false);
  const [editingWish, setEditingWish] = useState(false);
  const [wishTitleInput, setWishTitleInput] = useState(pet.wishGoal?.title || '攒一笔小惊喜基金');
  const [wishTargetInput, setWishTargetInput] = useState(
    String(pet.wishGoal?.targetAmount || 1000)
  );
  const [wishDepositInput, setWishDepositInput] = useState('');

  const chatListRef = useRef<HTMLDivElement | null>(null);
  const prevChatLenRef = useRef<number>(pet.chatHistory.length);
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

  // 切离萌宠栏时自动收起已展开的小纸条、性格选择、改名/心愿编辑等局部展开态
  useEffect(() => {
    if (!isActive) {
      setNoteOpen(false);
      setPersonalityOpen(false);
      setEditingName(false);
      setEditingWish(false);
      setChatModalOpen(false);
    }
  }, [isActive]);

  useEffect(() => {
    // 仅在聊天框内部滚动：打开聊天弹窗时直接滚至最新一条，或在新增消息时平滑滚到底部，绝不拉动外层页面
    if (chatModalOpen && chatListRef.current) {
      if (pet.chatHistory.length > prevChatLenRef.current) {
        chatListRef.current.scrollTo({
          top: chatListRef.current.scrollHeight,
          behavior: 'smooth',
        });
      } else {
        chatListRef.current.scrollTop = chatListRef.current.scrollHeight;
      }
    }
    prevChatLenRef.current = pet.chatHistory.length;
  }, [pet.chatHistory.length, chatModalOpen]);

  const vitals = useMemo(() => computePetVitals(pet, nowTick), [pet, nowTick]);
  const reviveProg = useMemo(() => computeReviveProgress(pet, nowTick), [pet, nowTick]);
  const speciesMeta = useMemo(() => getSpeciesMeta(pet.species), [pet.species]);
  const dailyNote = useMemo(
    () => buildDailyPetNote(pet, transactions, settings),
    [pet, transactions, settings]
  );

  const todayTxCount = useMemo(
    () => transactions.filter((t) => !t.deleted && formatDateKey(t.timestamp) === todayKey).length,
    [transactions, todayKey]
  );
  const foodEarnedToday = hasEarnedDailyFoodToday(pet, todayKey);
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
    const now = Date.now();
    const res = grantDailyFoodOrReviveCheckIn(pet, 'check', now);
    if (res.mode === 'revive') {
      if (res.alreadyDoneToday) {
        onNotify(`今日唤醒星石已点亮（${res.reviveStreak}/${REVIVE_REQUIRED_DAYS} 天），明天继续加油！`);
        return;
      }
      onUpdatePet(() => res.nextPet);
      setNowTick(now);
      hapticSuccess();
      if (res.reviveCanUnlock) {
        onNotify(`✨ 连续 ${REVIVE_REQUIRED_DAYS} 天打卡达成！现在可以点击唤醒「${pet.name}」啦！`);
      } else {
        onNotify(
          `${res.reviveBrokenReset ? '之前断签已重算 · ' : ''}今日星石已点亮（${res.reviveStreak}/${REVIVE_REQUIRED_DAYS} 天）`
        );
      }
      return;
    }

    if (res.alreadyDoneToday) {
      onNotify(`今天已经领过今日唯一的 1 份${speciesMeta.foodName}啦，明天再来～`);
      return;
    }
    onUpdatePet(() => res.nextPet);
    setNowTick(now);
    hapticSuccess();
    if (res.bagFull) {
      triggerActionAnim(
        'pet',
        `核对今日 ${todayTxCount} 笔账单完成！背包已满 ${MAX_FOOD_BAG}/${MAX_FOOD_BAG} 份，先喂我吃吧～(+12 时光币)`
      );
      onNotify(`核对完成！背包已满 ${MAX_FOOD_BAG} 份上限，赠送 +12 时光币`);
    } else {
      triggerActionAnim(
        'pet',
        `核对今日 ${todayTxCount} 笔账单完成！领到今日 +1 份${speciesMeta.foodName}、+12 时光币✨`
      );
      onNotify(`核对成功！获赠 1 份${speciesMeta.foodName} + 12 时光币`);
    }
  };

  const handleFeedPet = () => {
    if (vitals.mood === 'dead') {
      onNotify(`${pet.name} 已经饿晕嗝屁啦，需连续记账 5 天点亮星石才能唤醒`);
      return;
    }
    if (pet.foodCount <= 0) {
      onNotify('口粮不足啦！每天记一笔账或无消费核对可领 1 份口粮');
      return;
    }
    if (vitals.healthPercent >= 96) {
      triggerActionAnim('pet', `我现在吃得圆滚滚的（${vitals.healthPercent}%），省下这份肉骨头晚点再喂吧～`);
      onNotify(`当前饱食度 ${vitals.healthPercent}%，无需投喂以免浪费每日唯一口粮`);
      return;
    }
    const now = Date.now();
    const res = feedPetOnce(pet, now);
    onUpdatePet(() => res.nextPet);
    setNowTick(now);
    hapticSuccess();
    triggerActionAnim(
      'feed',
      `吧唧吧唧！埋头啃完一整盆${speciesMeta.foodName}～饱食度 +${FEED_RESTORE_PERCENT}% → ${res.afterPercent}%，+18 经验💖`,
      3100
    );
    onNotify(`投喂成功！${pet.name} 饱食度恢复至 ${res.afterPercent}%`);
  };

  const handleRevivePet = () => {
    const now = Date.now();
    const res = executePetRevive(pet, now);
    if (!res.ok) {
      onNotify(res.reason || `需连续记账 ${REVIVE_REQUIRED_DAYS} 天才可唤醒复活`);
      return;
    }
    onUpdatePet(() => res.nextPet);
    setNowTick(now);
    hapticSuccess();
    triggerActionAnim('play', '五星连珠！元气满血复活啦，以后每天都要一起记账哦✨');
    onNotify(`✨ 恭喜！「${pet.name}」已从星光祭坛满血唤醒复活！`);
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
    <div className="space-y-3">
      {/* 紧凑顶栏：柴犬头像 + 完整萌宠名（绝不挤占截断）+ 骨头/时光币 + 第二行等级与陪伴信息 */}
      <div className="flex items-center justify-between pt-0.5 gap-2">
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          <div
            className="w-10 h-10 rounded-2xl overflow-hidden shrink-0 flex items-center justify-center p-0.5"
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
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 min-w-0">
              {editingName ? (
                <div className="flex items-center gap-1.5">
                  <input
                    value={nameInput}
                    onChange={(e) => setNameInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.nativeEvent.isComposing) handleSaveName();
                    }}
                    className="px-2 py-0.5 rounded-xl text-sm font-bold w-28"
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
                    className="px-2 py-0.5 rounded-xl text-xs font-semibold cursor-pointer shrink-0"
                    style={{ background: 'var(--neon-primary)', color: 'var(--on-neon-primary)' }}
                  >
                    保存
                  </button>
                </div>
              ) : (
                <>
                  <h1
                    className="text-[17px] font-bold tracking-tight leading-tight break-words"
                    style={{ color: 'var(--text-primary)' }}
                  >
                    {pet.name}
                  </h1>
                  <button
                    type="button"
                    onClick={() => setEditingName(true)}
                    className="p-0.5 rounded-lg cursor-pointer shrink-0"
                    style={{ color: 'var(--text-muted)' }}
                    title="给萌宠改名"
                  >
                    <Edit3 size={13} />
                  </button>
                </>
              )}
            </div>
            <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
              <span
                className="px-1.5 py-0.5 rounded-full text-[9.5px] font-bold whitespace-nowrap shrink-0"
                style={{
                  background: 'color-mix(in srgb, var(--neon-primary) 14%, transparent)',
                  color: 'var(--neon-primary)',
                }}
              >
                Lv.{vitals.level} · {vitals.stageTitle}
              </span>
              <span className="text-[10px] truncate" style={{ color: 'var(--text-muted)' }}>
                相伴 {vitals.companionDays} 天 · 连喂 {pet.streakDays} 天
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0 self-start pt-0.5">
          <div
            className="px-2 py-0.5 rounded-full text-[11px] font-bold flex items-center gap-1 whitespace-nowrap"
            style={{
              background: 'color-mix(in srgb, var(--neon-warn) 16%, transparent)',
              color: 'var(--neon-warn)',
            }}
            title={`背包上限 ${MAX_FOOD_BAG} 份`}
          >
            <span>{speciesMeta.foodEmoji}</span>
            <span>{pet.foodCount}/{MAX_FOOD_BAG}</span>
          </div>
          <div
            className="px-2 py-0.5 rounded-full text-[11px] font-bold flex items-center gap-1 whitespace-nowrap"
            style={{
              background: 'color-mix(in srgb, var(--neon-primary) 13%, transparent)',
              color: 'var(--neon-primary)',
            }}
          >
            <Coins size={11} />
            <span>{coins}</span>
          </div>
        </div>
      </div>

      {/* 一屏化手绘小屋主舞台（3D 展示 + 右上角悬浮聊天按钮 + 下方合并「互动领粮 | 装扮心愿」双栏） */}
      <div
        className="neon-card-accent p-3 relative overflow-hidden space-y-2.5"
        style={{ backgroundImage: resolveRoomGradient(currentRoom) }}
      >
        {/* 轻盈对话气泡 */}
        <div
          className="px-3 py-1.5 rounded-2xl text-[11.5px] leading-snug text-center relative"
          style={{
            background: 'color-mix(in srgb, var(--bg-card-solid) 92%, transparent)',
            color: 'var(--text-primary)',
            border: '1px solid var(--border-subtle)',
          }}
        >
          {tapBubble || vitals.bubbleText}
        </div>

        {/* 3D 柔性骨骼小柴舞台（右上角空位嵌入「聊一聊」弹窗入口） */}
        <div className="flex flex-col items-center justify-center">
          <Pet3DCanvas
            isActive={isActive}
            species="shiba"
            mood={vitals.mood}
            poseOverride={poseOverride}
            actionNonce={actionNonce}
            accessory={pet.accessory || 'none'}
            roomTheme={currentRoom}
            level={vitals.level}
            stageHeight={216}
            topRightSlot={
              <button
                type="button"
                onClick={() => {
                  hapticLight();
                  setChatModalOpen(true);
                }}
                className="px-2.5 py-1.5 rounded-full text-[11px] font-bold flex items-center gap-1.5 cursor-pointer shadow-sm"
                style={{
                  background: 'var(--bg-card-solid)',
                  color: 'var(--neon-primary)',
                  border: '1px solid var(--border-strong)',
                }}
              >
                <MessageCircle size={13} />
                <span>聊一聊</span>
                <span
                  className="w-1.5 h-1.5 rounded-full"
                  style={{
                    backgroundColor: aiConfig.apiKey.trim() ? '#10B981' : '#F59E0B',
                  }}
                />
              </button>
            }
            onTap={handlePetHead}
            onRubPet={handleRubPet}
          />

          {/* 紧凑状态与双进度条 */}
          <div className="w-full space-y-1.5 mt-1">
            <div className="flex items-center justify-between text-[10.5px] px-0.5">
              <span
                className="px-2 py-0.5 rounded-full font-bold flex items-center gap-1"
                style={{
                  background: `color-mix(in srgb, ${healthColor} 15%, transparent)`,
                  color: healthColor,
                }}
              >
                <Heart size={10} />
                {vitals.statusLabel}
              </span>
              <span style={{ color: vitals.mood === 'weak' ? 'var(--neon-expense)' : 'var(--text-muted)' }}>
                {vitals.mood === 'dead'
                  ? `已超 48h 未进食 · 唤醒 ${reviveProg.streakCount}/${REVIVE_REQUIRED_DAYS} 天`
                  : vitals.mood === 'weak'
                  ? `濒危！距饿晕仅剩 ${Math.max(1, Math.ceil(vitals.hoursToDead))}h`
                  : `距虚弱 ${Math.max(1, Math.ceil(vitals.hoursToWeak))}h · 48h饿晕`}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div className="space-y-0.5">
                <div className="flex items-center justify-between text-[10px]">
                  <span style={{ color: 'var(--text-secondary)' }}>饱食生命</span>
                  <span className="font-mono font-bold" style={{ color: healthColor }}>
                    {vitals.healthPercent}%
                  </span>
                </div>
                <div className="h-1.5 rounded-full overflow-hidden" style={{ background: 'var(--bg-input)' }}>
                  <div
                    className="h-full rounded-full transition-all duration-500"
                    style={{ width: `${vitals.healthPercent}%`, background: healthColor }}
                  />
                </div>
              </div>

              <div className="space-y-0.5">
                <div className="flex items-center justify-between text-[10px]">
                  <span style={{ color: 'var(--text-secondary)' }}>进化经验</span>
                  <span className="font-mono font-bold" style={{ color: 'var(--neon-primary)' }}>
                    {vitals.levelProgressPercent}%
                  </span>
                </div>
                <div className="h-1.5 rounded-full overflow-hidden" style={{ background: 'var(--bg-input)' }}>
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
          </div>
        </div>

        {/* 小狗下方合并双栏位（带弹性滑动胶囊）：🐾 互动领粮  |  🎀 装扮·心愿 */}
        <div
          className="relative grid grid-cols-2 p-1 rounded-xl text-[11px] font-bold"
          style={{
            background: 'color-mix(in srgb, var(--bg-card-solid) 86%, transparent)',
            border: '1px solid var(--border-subtle)',
          }}
        >
          <div
            className="seg-indicator absolute top-1 bottom-1 left-1 rounded-lg pointer-events-none"
            style={{
              width: 'calc((100% - 8px) / 2)',
              transform: `translateX(${dockTab === 'interact' ? 0 : 100}%)`,
              background: 'var(--neon-primary)',
            }}
          />
          <button
            type="button"
            onClick={() => {
              hapticLight();
              setDockTab('interact');
            }}
            className="relative z-10 py-1.5 rounded-lg flex items-center justify-center gap-1 cursor-pointer transition-colors"
            style={{
              color: dockTab === 'interact' ? 'var(--on-neon-primary)' : 'var(--text-secondary)',
            }}
          >
            <span>🐾</span>
            <span>互动 · 领粮</span>
          </button>
          <button
            type="button"
            onClick={() => {
              hapticLight();
              setDockTab('wardrobe');
            }}
            className="relative z-10 py-1.5 rounded-lg flex items-center justify-center gap-1 cursor-pointer transition-colors"
            style={{
              color: dockTab === 'wardrobe' ? 'var(--on-neon-primary)' : 'var(--text-secondary)',
            }}
          >
            <Wand2 size={12} />
            <span>装扮 · 心愿({wishPercent}%)</span>
          </button>
        </div>

        {dockTab === 'interact' ? (
          <div key="dock_interact" className="motion-slide-left space-y-2">
            {vitals.mood === 'dead' ? (
              <div
                className="p-3 rounded-2xl space-y-2.5"
                style={{
                  background: 'color-mix(in srgb, var(--bg-card-solid) 94%, transparent)',
                  border: '1px solid color-mix(in srgb, var(--neon-warn) 45%, var(--border-subtle))',
                }}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="text-xs font-bold flex items-center gap-1" style={{ color: 'var(--text-primary)' }}>
                    <span>✨</span>
                    <span>星光唤醒祭坛</span>
                  </div>
                  <span
                    className="px-2 py-0.5 rounded-full text-[10px] font-bold tabular-nums"
                    style={{
                      background: reviveProg.canRevive
                        ? 'color-mix(in srgb, var(--neon-income) 18%, transparent)'
                        : 'color-mix(in srgb, var(--neon-warn) 18%, transparent)',
                      color: reviveProg.canRevive ? 'var(--neon-income)' : 'var(--neon-warn)',
                    }}
                  >
                    已连续 {reviveProg.streakCount} / {REVIVE_REQUIRED_DAYS} 天
                  </span>
                </div>

                {/* 5 颗星石进度条 */}
                <div className="grid grid-cols-5 gap-1.5">
                  {Array.from({ length: REVIVE_REQUIRED_DAYS }, (_, idx) => {
                    const lit = idx < reviveProg.streakCount;
                    return (
                      <div
                        key={idx}
                        className="py-1.5 rounded-xl flex flex-col items-center justify-center gap-0.5 text-[10px] font-bold transition-all"
                        style={{
                          background: lit
                            ? 'linear-gradient(135deg, rgba(250, 204, 21, 0.28), rgba(245, 158, 11, 0.16))'
                            : 'var(--bg-input)',
                          border: `1px ${lit ? 'solid' : 'dashed'} ${
                            lit ? '#F59E0B' : 'var(--border-subtle)'
                          }`,
                          color: lit ? '#D97706' : 'var(--text-muted)',
                        }}
                      >
                        <span className="text-sm leading-none">{lit ? '⭐' : '☆'}</span>
                        <span>第{idx + 1}天</span>
                      </div>
                    );
                  })}
                </div>

                <div
                  className="text-[10.5px] leading-relaxed"
                  style={{ color: reviveProg.brokenRecently ? 'var(--neon-expense)' : 'var(--text-muted)' }}
                >
                  {reviveProg.brokenRecently
                    ? '⚠️ 检测到中途断签超过 1 天，星石进度已自动清零，请重新连续坚持 5 天！'
                    : '规则：需连续 5 天记账或无消费打卡点亮星石，中途漏 1 天清零重算。'}
                </div>

                {reviveProg.canRevive ? (
                  <button
                    type="button"
                    onClick={handleRevivePet}
                    className="w-full py-2.5 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer shadow-sm"
                    style={{
                      background: 'linear-gradient(135deg, #F59E0B, #EA580C)',
                      color: '#FFFFFF',
                    }}
                  >
                    <RefreshCw size={14} />
                    <span>✨ 五星连珠 · 立即满血唤醒「{pet.name}」</span>
                  </button>
                ) : (
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={onOpenQuickAdd}
                      className="py-2 px-2 rounded-xl text-[11px] font-bold flex items-center justify-center gap-1 cursor-pointer"
                      style={{
                        background: reviveProg.checkedToday
                          ? 'color-mix(in srgb, var(--neon-income) 15%, transparent)'
                          : 'var(--neon-primary)',
                        color: reviveProg.checkedToday
                          ? 'var(--neon-income)'
                          : 'var(--on-neon-primary)',
                      }}
                    >
                      <PlusCircle size={12} />
                      <span>{reviveProg.checkedToday ? '今日已点亮' : '记一笔点亮'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleDailyCheckIn}
                      className="py-2 px-2 rounded-xl text-[11px] font-semibold flex items-center justify-center gap-1 cursor-pointer"
                      style={{
                        background: reviveProg.checkedToday
                          ? 'color-mix(in srgb, var(--neon-income) 15%, transparent)'
                          : 'var(--bg-input)',
                        color: reviveProg.checkedToday
                          ? 'var(--neon-income)'
                          : 'var(--text-primary)',
                        border: '1px solid var(--border-subtle)',
                      }}
                    >
                      <CheckCircle2 size={12} />
                      <span>{reviveProg.checkedToday ? '明日再来 ✓' : '无消费打卡'}</span>
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <>
                {/* 第一排：4 大 3D 动作互动 */}
                <div className="grid grid-cols-4 gap-1.5">
                  <button
                    type="button"
                    onClick={handleFeedPet}
                    className="py-2 px-1 rounded-xl text-[11px] font-bold flex flex-col items-center justify-center gap-0.5 cursor-pointer"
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
                    className="py-2 px-1 rounded-xl text-[11px] font-semibold flex flex-col items-center justify-center gap-0.5 cursor-pointer"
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
                    className="py-2 px-1 rounded-xl text-[11px] font-semibold flex flex-col items-center justify-center gap-0.5 cursor-pointer"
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
                    className="py-2 px-1 rounded-xl text-[11px] font-semibold flex flex-col items-center justify-center gap-0.5 cursor-pointer"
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

                {/* 第二排：每日限量 1 份口粮互斥领取入口（背包上限 2 份） */}
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={handleDailyCheckIn}
                    className="py-1.5 px-2 rounded-xl text-[11px] font-semibold flex items-center justify-center gap-1 cursor-pointer"
                    style={{
                      background: foodEarnedToday
                        ? 'color-mix(in srgb, var(--neon-income) 14%, transparent)'
                        : 'color-mix(in srgb, var(--bg-card-solid) 92%, transparent)',
                      color: foodEarnedToday ? 'var(--neon-income)' : 'var(--text-primary)',
                      border: `1px solid ${foodEarnedToday ? 'var(--neon-income)' : 'var(--border-subtle)'}`,
                    }}
                  >
                    <CheckCircle2 size={12} />
                    <span>{foodEarnedToday ? '今日已领 (1/1)' : '无消费核对 +1骨'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={onOpenQuickAdd}
                    className="py-1.5 px-2 rounded-xl text-[11px] font-semibold flex items-center justify-center gap-1 cursor-pointer"
                    style={{
                      background: foodEarnedToday
                        ? 'color-mix(in srgb, var(--neon-income) 14%, transparent)'
                        : 'color-mix(in srgb, var(--bg-card-solid) 92%, transparent)',
                      color: foodEarnedToday ? 'var(--neon-income)' : 'var(--text-primary)',
                      border: `1px solid ${foodEarnedToday ? 'var(--neon-income)' : 'var(--border-subtle)'}`,
                    }}
                  >
                    <PlusCircle size={12} />
                    <span>{foodEarnedToday ? '继续记账' : '今日首记 +1骨'}</span>
                  </button>
                </div>
              </>
            )}

            {/* 单行小时纸条 */}
            <button
              type="button"
              onClick={() => setNoteOpen((v) => !v)}
              className="w-full px-2.5 py-1.5 rounded-xl text-[10.5px] leading-relaxed flex items-start justify-between gap-2 text-left cursor-pointer"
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
                {noteOpen ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
              </span>
            </button>
          </div>
        ) : (
          <div key="dock_wardrobe" className="motion-slide-right space-y-2.5">
            {/* 配饰换装（紧凑 3×2） */}
            <div className="grid grid-cols-3 gap-1.5">
              {PET_ACCESSORIES.map((acc) => {
                const unlocked = unlockedAccessories.includes(acc.id);
                const wearing = (pet.accessory || 'none') === acc.id;
                return (
                  <button
                    key={acc.id}
                    type="button"
                    onClick={() => handleSelectAccessory(acc.id, acc.cost, acc.label)}
                    className="px-1.5 py-1.5 rounded-xl text-[10.5px] flex items-center justify-center gap-1 cursor-pointer"
                    style={{
                      background: wearing ? 'var(--neon-primary)' : 'var(--bg-card-solid)',
                      border: `1px solid ${wearing ? 'var(--neon-primary)' : 'var(--border-subtle)'}`,
                      color: wearing ? 'var(--on-neon-primary)' : 'var(--text-primary)',
                    }}
                  >
                    <span className="text-sm">{acc.emoji}</span>
                    <span className="font-semibold truncate">{acc.label}</span>
                    {!unlocked && <span className="text-[9px] opacity-80">🪙{acc.cost}</span>}
                  </button>
                );
              })}
            </div>

            {/* 小屋场景（单行 4 选） */}
            <div className="grid grid-cols-4 gap-1.5">
              {PET_ROOM_THEMES.map((rm) => {
                const active = currentRoom === rm.id;
                return (
                  <button
                    key={rm.id}
                    type="button"
                    onClick={() => onUpdatePet((prev) => ({ ...prev, roomTheme: rm.id }))}
                    className="py-1 px-1 rounded-xl text-[10px] font-semibold text-center cursor-pointer"
                    style={{
                      background: active ? 'var(--neon-primary)' : 'var(--bg-card-solid)',
                      border: `1px solid ${active ? 'var(--neon-primary)' : 'var(--border-subtle)'}`,
                      color: active ? 'var(--on-neon-primary)' : 'var(--text-secondary)',
                    }}
                  >
                    {rm.emoji} {rm.label}
                  </button>
                );
              })}
            </div>

            {/* 紧凑攒钱心愿单 */}
            <div
              className="p-2.5 rounded-xl space-y-1.5"
              style={{ background: 'var(--bg-card-solid)', border: '1px solid var(--border-subtle)' }}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1 text-[11px] font-bold min-w-0" style={{ color: 'var(--text-primary)' }}>
                  <Target size={12} className="shrink-0" style={{ color: 'var(--neon-income)' }} />
                  <span className="truncate">{wish.title}</span>
                  <span className="font-mono font-bold text-[10px]" style={{ color: 'var(--neon-income)' }}>
                    {wishPercent}%
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setEditingWish((v) => !v)}
                  className="text-[10.5px] font-semibold shrink-0 cursor-pointer"
                  style={{ color: 'var(--neon-primary)' }}
                >
                  {editingWish ? '取消' : '改目标'}
                </button>
              </div>

              {editingWish ? (
                <div className="flex items-center gap-1.5">
                  <input
                    value={wishTitleInput}
                    onChange={(e) => setWishTitleInput(e.target.value)}
                    placeholder="心愿名"
                    className="flex-1 min-w-0 px-2 py-1 rounded-lg text-[11px]"
                    style={{ background: 'var(--bg-input)', color: 'var(--text-primary)' }}
                  />
                  <input
                    type="number"
                    value={wishTargetInput}
                    onChange={(e) => setWishTargetInput(e.target.value)}
                    placeholder="目标额"
                    className="w-16 px-2 py-1 rounded-lg text-[11px]"
                    style={{ background: 'var(--bg-input)', color: 'var(--text-primary)' }}
                  />
                  <button
                    type="button"
                    onClick={handleSaveWishGoal}
                    className="px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer shrink-0"
                    style={{ background: 'var(--neon-primary)', color: 'var(--on-neon-primary)' }}
                  >
                    保存
                  </button>
                </div>
              ) : (
                <>
                  <div className="h-1.5 rounded-full overflow-hidden" style={{ background: 'var(--bg-input)' }}>
                    <div
                      className="h-full rounded-full transition-all duration-500"
                      style={{ width: `${wishPercent}%`, background: 'var(--neon-income)' }}
                    />
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="text-[10px] tabular-nums shrink-0" style={{ color: 'var(--text-muted)' }}>
                      {settings.currencySymbol}{wish.savedAmount.toFixed(2)}/{wish.targetAmount.toFixed(2)}
                    </span>
                    <input
                      type="number"
                      value={wishDepositInput}
                      onChange={(e) => setWishDepositInput(e.target.value)}
                      placeholder="存心愿金"
                      className="flex-1 min-w-0 px-2 py-1 rounded-lg text-[11px]"
                      style={{ background: 'var(--bg-input)', color: 'var(--text-primary)' }}
                    />
                    <button
                      type="button"
                      onClick={handleDepositWish}
                      className="px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer whitespace-nowrap shrink-0"
                      style={{ background: 'var(--neon-income)', color: '#FFFFFF' }}
                    >
                      + 存一笔
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        )}
      </div>

      {/* 独立 AI 聊天弹窗（Portal 至 document.body，免受滚动容器 contain 限制） */}
      {chatModalOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="sheet-backdrop"
            style={{ zIndex: 85 }}
            onClick={(e) => {
              e.stopPropagation();
              setChatModalOpen(false);
            }}
          >
          <div
            className="sheet-panel"
            style={{ maxHeight: '84vh' }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* 弹窗顶部标题栏 */}
            <div
              className="flex items-center justify-between px-4 pt-3.5 pb-2.5 gap-2"
              style={{ borderBottom: '1px solid var(--border-subtle)' }}
            >
              <div className="flex items-center gap-2 min-w-0">
                <img
                  src={speciesMeta.iconUrl}
                  alt={pet.name}
                  className="w-8 h-8 rounded-full object-contain shrink-0 p-0.5"
                  style={{
                    background: 'linear-gradient(145deg, rgba(254, 243, 199, 0.9), rgba(254, 215, 170, 0.7))',
                    border: '1px solid var(--border-subtle)',
                  }}
                />
                <div className="min-w-0">
                  <div className="text-sm font-bold flex items-center gap-1.5" style={{ color: 'var(--text-primary)' }}>
                    <span>和「{pet.name}」聊一聊</span>
                    <span
                      className="px-1.5 py-0.5 rounded-full text-[9.5px] font-semibold"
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
                </div>
              </div>

              <button
                type="button"
                onClick={() => setChatModalOpen(false)}
                className="p-1.5 rounded-full cursor-pointer"
                style={{ background: 'var(--bg-input)', color: 'var(--text-secondary)' }}
              >
                <X size={16} />
              </button>
            </div>

            <div className="p-3.5 space-y-2.5 flex-1 flex flex-col min-h-0">
              {/* 性格 + 免费 AI + 清空栏 */}
              <div className="flex items-center justify-between gap-1.5">
                <button
                  type="button"
                  onClick={() => setPersonalityOpen((v) => !v)}
                  className="px-2 py-1 rounded-lg text-[10.5px] font-semibold flex items-center gap-1 cursor-pointer shrink-0"
                  style={{
                    background: 'var(--bg-input)',
                    color: 'var(--text-primary)',
                    border: '1px solid var(--border-subtle)',
                  }}
                >
                  <span>
                    {PET_PERSONALITIES.find((p) => p.id === currentPersonality)?.badge || '💛 治愈'}
                  </span>
                  {personalityOpen ? <ChevronUp size={11} /> : <ChevronDown size={11} />}
                </button>

                <div className="flex items-center gap-1.5">
                  {!aiConfig.apiKey.trim() && (
                    <button
                      type="button"
                      onClick={() => {
                        setChatModalOpen(false);
                        onOpenAiSetup();
                      }}
                      className="px-2 py-1 rounded-lg text-[10px] font-semibold flex items-center gap-1 cursor-pointer"
                      style={{
                        background: 'var(--neon-primary)',
                        color: 'var(--on-neon-primary)',
                      }}
                    >
                      <Sparkles size={11} />
                      接免费 AI
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setClearChatConfirmOpen(true)}
                    className="p-1.5 rounded-lg cursor-pointer"
                    style={{ color: 'var(--text-muted)' }}
                    title="清空聊天记录"
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              </div>

              {personalityOpen && (
                <div className="motion-expand grid grid-cols-4 gap-1.5">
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
                          background: active ? 'var(--neon-primary)' : 'var(--bg-input)',
                          color: active ? 'var(--on-neon-primary)' : 'var(--text-secondary)',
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
              <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-0.5 shrink-0">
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
                ref={chatListRef}
                className="space-y-2.5 flex-1 overflow-y-auto pr-1 py-1 min-h-[210px] max-h-[42vh]"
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
              </div>

              {/* 输入框（全面兼容 Android 中文输入法组合态） */}
              <div className="flex items-center gap-2 pt-1 shrink-0">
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
          </div>
        </div>,
          document.body
        )}

      <SafeDeleteModal
        open={clearChatConfirmOpen}
        title={`确定要清空与「${pet.name}」的聊天记录吗？`}
        description="清空后仅保留初次见面的迎新问候，历史对话将无法找回。"
        confirmLabel="确认清空"
        onCancel={() => setClearChatConfirmOpen(false)}
        onConfirm={() => {
          onUpdatePet((prev) => ({
            ...prev,
            chatHistory: prev.chatHistory.slice(0, 1),
          }));
          setClearChatConfirmOpen(false);
          onNotify('已清空聊天记录');
        }}
      />
    </div>
  );
};

export const PetView = memo(
  PetViewImpl,
  (prev, next) => !prev.isActive && !next.isActive
);
