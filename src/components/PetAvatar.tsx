import React from 'react';
import {
  PetAccessoryId,
  PetMoodState,
  PetSpecies,
} from '../types/ledger';
import { getSpeciesMeta, PET_ACCESSORIES } from '../services/petEngine';

export type PetPoseOverride = 'auto' | 'pet' | 'play' | 'feed' | 'sleep';

interface PetAvatarProps {
  species: PetSpecies;
  mood: PetMoodState;
  poseOverride?: PetPoseOverride;
  accessory?: PetAccessoryId;
  bouncing?: boolean;
  level?: number;
  size?: number;
  onTap?: () => void;
}

export const PetAvatar: React.FC<PetAvatarProps> = ({
  species,
  mood,
  poseOverride = 'auto',
  accessory = 'none',
  bouncing = false,
  level = 1,
  size = 176,
  onTap,
}) => {
  const meta = getSpeciesMeta(species);
  const isDead = mood === 'dead';
  const isWeak = mood === 'weak';
  const isHungry = mood === 'hungry';

  // 根据交互动作与生命状态自动选择最贴合的手绘水彩姿态图
  let spriteUrl = meta.sprites.idle;
  if (isDead || isWeak) {
    spriteUrl = meta.sprites.sleep;
  } else if (poseOverride === 'play') {
    spriteUrl = meta.sprites.play;
  } else if (poseOverride === 'feed') {
    spriteUrl = meta.sprites.feed;
  } else if (isHungry) {
    spriteUrl = meta.sprites.feed;
  }

  const accItem = PET_ACCESSORIES.find((a) => a.id === accessory);
  const showAccessory = !isDead && accessory !== 'none' && accItem;

  const animClass = bouncing
    ? 'pet-bounce-pop'
    : isDead
    ? 'pet-float-ghost'
    : isWeak
    ? 'pet-shiver'
    : 'pet-breathe';

  return (
    <button
      type="button"
      onClick={onTap}
      className={`relative flex items-center justify-center cursor-pointer select-none focus:outline-none ${animClass}`}
      style={{ width: size, height: size, background: 'transparent', border: 'none' }}
      aria-label={`点击摸摸${meta.label}`}
    >
      {/* 柔和脚底绘本投影 */}
      <div
        className="absolute bottom-2 rounded-full blur-md transition-all duration-500"
        style={{
          width: size * 0.62,
          height: 16,
          background: isDead
            ? 'rgba(148, 163, 184, 0.25)'
            : `color-mix(in srgb, ${meta.accentColor} 28%, rgba(15,23,42,0.16))`,
        }}
      />

      {/* 背景柔和暖光 */}
      <div
        className="absolute rounded-full blur-2xl transition-all duration-500"
        style={{
          width: size * 0.72,
          height: size * 0.72,
          background: isDead
            ? 'rgba(148, 163, 184, 0.16)'
            : isWeak
            ? 'color-mix(in srgb, var(--neon-expense) 20%, transparent)'
            : `color-mix(in srgb, ${meta.accentColor} 20%, transparent)`,
        }}
      />

      {/* Lv.10+ 招财神兽星辉光环 */}
      {!isDead && level >= 10 && (
        <div
          className="absolute inset-2 rounded-full pointer-events-none"
          style={{
            border: `1.5px dashed color-mix(in srgb, ${meta.accentColor} 55%, transparent)`,
            opacity: 0.75,
          }}
        />
      )}

      {/* 手绘水彩多姿态透明精灵图 */}
      <img
        src={spriteUrl}
        alt={meta.label}
        draggable={false}
        className="relative z-10 w-full h-full object-contain transition-all duration-300 pointer-events-none"
        style={{
          filter: isDead
            ? 'grayscale(0.92) opacity(0.68) drop-shadow(0 6px 12px rgba(15,23,42,0.14))'
            : isWeak
            ? 'saturate(0.55) brightness(0.95) drop-shadow(0 6px 12px rgba(15,23,42,0.14))'
            : 'drop-shadow(0 8px 14px rgba(15,23,42,0.12))',
        }}
      />

      {/* 穿戴配饰徽章（随萌宠一起呼吸弹跳） */}
      {showAccessory && (
        <span
          className="absolute z-20 text-2xl pointer-events-none select-none"
          style={{
            top: 4,
            right: 16,
            filter: 'drop-shadow(0 2px 6px rgba(15,23,42,0.2))',
          }}
        >
          {accItem.emoji}
        </span>
      )}

      {/* 嗝屁时的天使小光环 */}
      {isDead && (
        <span
          className="absolute z-20 text-xl pointer-events-none"
          style={{ top: 4 }}
        >
          😇
        </span>
      )}

      {/* 虚弱/打盹时飘起 Zzz */}
      {isWeak && (
        <span
          className="absolute z-20 text-xs font-extrabold tracking-widest pointer-events-none"
          style={{
            top: 14,
            right: 14,
            color: 'var(--neon-expense)',
          }}
        >
          Zzz…
        </span>
      )}

      {/* 饥饿小提示 */}
      {isHungry && !isWeak && !isDead && poseOverride === 'auto' && (
        <span
          className="absolute z-20 text-sm px-1.5 py-0.5 rounded-full pointer-events-none"
          style={{
            top: 10,
            right: 10,
            background: 'var(--bg-card-solid)',
            border: '1px solid var(--border-subtle)',
          }}
        >
          {meta.foodEmoji}?
        </span>
      )}
    </button>
  );
};
