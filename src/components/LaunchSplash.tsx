import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useI18n } from '../i18n';

interface LaunchSplashProps {
  /** 后台真实加载进度（0 ~ 100） */
  progress: number;
  /** 当前后台初始化阶段文案 */
  statusText: string;
  /** 核心数据、字体、主题与首屏均已彻底加载完成 */
  ready: boolean;
  /** 开屏退场动画完全结束后的回调（此时可卸载并触发生物识别弹窗） */
  onExited: () => void;
}

/**
 * 首次进入「时光记本」的品牌流金开屏动画：
 * - 在后台真实完成 IndexedDB 账本加载、主题渲染、字体与图片预热、原生权限与待入账同步后再丝滑退场；
 * - 全程使用纯 GPU 合成动画（transform / opacity），高刷手机 120fps 丝滑无掉帧；
 * - 自动跟随用户当前主题配色（浅色手账暖金 / 暗色护眼流金），告别生硬白屏或黑屏闪烁。
 */
export const LaunchSplash: React.FC<LaunchSplashProps> = ({
  progress,
  statusText,
  ready,
  onExited,
}) => {
  const { t } = useI18n();
  const [exiting, setExiting] = useState(false);

  useEffect(() => {
    if (!ready) return;
    // 在 100% 就绪状态短暂停顿 180ms 让进度条优雅落满，再执行 420ms 羽化缩放退场
    const startTimer = window.setTimeout(() => {
      setExiting(true);
    }, 180);
    const doneTimer = window.setTimeout(() => {
      onExited();
    }, 620);
    return () => {
      window.clearTimeout(startTimer);
      window.clearTimeout(doneTimer);
    };
  }, [ready, onExited]);

  const safePct = Math.min(100, Math.max(8, Math.round(progress)));

  const node = (
    <div
      className={`launch-splash-overlay ${exiting ? 'launch-splash-exit' : ''}`}
      aria-label="时光记本正在启动加载"
    >
      {/* 柔和氛围流金双光晕 */}
      <div className="launch-splash-glow launch-splash-glow-1" />
      <div className="launch-splash-glow launch-splash-glow-2" />

      {/* 中央品牌徽章区 */}
      <div className="relative z-10 flex flex-col items-center">
        <div className="relative w-32 h-32 flex items-center justify-center">
          {/* 外圈逆时针流金星轨 */}
          <svg
            className="launch-orbit-outer absolute inset-0 w-full h-full pointer-events-none"
            viewBox="0 0 128 128"
            fill="none"
          >
            <defs>
              <linearGradient id="tbGoldRing1" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#E6B65C" stopOpacity="0.95" />
                <stop offset="50%" stopColor="#C2671E" stopOpacity="0.35" />
                <stop offset="100%" stopColor="#F5D68E" stopOpacity="0.06" />
              </linearGradient>
            </defs>
            <circle
              cx="64"
              cy="64"
              r="58"
              stroke="url(#tbGoldRing1)"
              strokeWidth="1.6"
              strokeDasharray="120 26 24 22"
              strokeLinecap="round"
            />
            <circle cx="118" cy="46" r="2.6" fill="#E8BA62" />
            <circle cx="16" cy="90" r="1.8" fill="#D88A38" opacity="0.85" />
          </svg>

          {/* 内圈顺时针流光细环 */}
          <svg
            className="launch-orbit-inner absolute inset-2 w-[calc(100%-16px)] h-[calc(100%-16px)] pointer-events-none"
            viewBox="0 0 112 112"
            fill="none"
          >
            <defs>
              <linearGradient id="tbGoldRing2" x1="100%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stopColor="#F3CE7A" stopOpacity="0.9" />
                <stop offset="60%" stopColor="#C2671E" stopOpacity="0.18" />
                <stop offset="100%" stopColor="#E6B65C" stopOpacity="0.02" />
              </linearGradient>
            </defs>
            <circle
              cx="56"
              cy="56"
              r="50"
              stroke="url(#tbGoldRing2)"
              strokeWidth="1.2"
              strokeDasharray="68 48"
              strokeLinecap="round"
            />
            {/* 四角小星芒 */}
            <path
              d="M56 2 L57.5 6.5 L62 8 L57.5 9.5 L56 14 L54.5 9.5 L50 8 L54.5 6.5 Z"
              fill="#E6B555"
            />
          </svg>

          {/* 核心流金图标容器（呼吸微浮 + 柔金扫光） */}
          <div
            className="launch-icon-float relative w-[86px] h-[86px] rounded-[24px] overflow-hidden"
            style={{
              boxShadow:
                '0 14px 32px rgba(194, 103, 30, 0.24), 0 0 0 1.5px rgba(230, 182, 92, 0.55)',
            }}
          >
            <img
              src="./icon-512.png"
              alt="时光记本"
              className="w-full h-full object-cover"
              draggable={false}
            />
            <div className="launch-icon-sheen" />
          </div>
        </div>

        {/* 品牌标题与副标题 */}
        <div className="launch-title-reveal mt-5 flex flex-col items-center text-center">
          <h1
            className="text-[24px] font-extrabold tracking-[0.22em] pl-[0.22em]"
            style={{ color: 'var(--text-primary)' }}
          >
            {t('app.name')}
          </h1>
          <div
            className="mt-1.5 flex items-center gap-2 text-[10.5px] font-semibold tracking-[0.18em] uppercase"
            style={{ color: 'var(--neon-primary)', opacity: 0.85 }}
          >
            <span
              className="w-4 h-[1px] rounded-full"
              style={{ background: 'currentColor', opacity: 0.45 }}
            />
            <span>{t('app.subtitle')}</span>
            <span
              className="w-4 h-[1px] rounded-full"
              style={{ background: 'currentColor', opacity: 0.45 }}
            />
          </div>
        </div>
      </div>

      {/* 底部极细流金加载进度条与实时阶段提示 */}
      <div
        className="absolute left-0 right-0 flex flex-col items-center px-10"
        style={{ bottom: 'calc(var(--safe-bottom) + 46px)' }}
      >
        <div
          className="w-44 h-[4px] rounded-full overflow-hidden"
          style={{
            background: 'color-mix(in srgb, var(--neon-primary) 16%, transparent)',
          }}
        >
          <div
            className="h-full rounded-full transition-all duration-300 ease-out"
            style={{
              width: `${safePct}%`,
              background:
                'linear-gradient(90deg, var(--neon-primary), #E6B65C, var(--neon-secondary))',
            }}
          />
        </div>
        <div
          className="mt-2.5 text-[11px] font-medium tracking-wide tabular-nums"
          style={{ color: 'var(--text-muted)' }}
        >
          {statusText}
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(node, document.body) : node;
};
