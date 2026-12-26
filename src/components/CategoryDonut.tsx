import React, { useEffect, useState } from 'react';
import { hapticLight } from '../services/haptics';

export interface DonutSlice {
  id: string;
  name: string;
  amount: number;
  color: string;
  percent: number;
}

interface CategoryDonutProps {
  slices: DonutSlice[];
  total: number;
  centerLabel: string;
  currencySymbol: string;
  animKey?: string;
  activeId?: string | null;
  onSelectSlice?: (id: string | null) => void;
}

/**
 * 动态折扇展开分类占比环形图：
 * - 阶段 1：整个圆盘先从中心弹性「砰！」地跃出打开（donut-pop-open）；
 * - 阶段 2：用 rAF 驱动真实角度插值（约 960ms 慢柔缓出），全部扇区从 12 点钟方向
 *   首尾相随、如彩色折扇般优雅顺时针一圈展开！
 */
export const CategoryDonut: React.FC<CategoryDonutProps> = ({
  slices,
  total,
  centerLabel,
  currencySymbol,
  animKey = '',
  activeId = null,
  onSelectSlice,
}) => {
  const size = 148;
  const strokeWidth = 11.5;
  const activeStrokeWidth = 15;
  const radius = (size - activeStrokeWidth - 6) / 2;
  const circumference = 2 * Math.PI * radius;
  const gapPx = slices.length > 1 ? 2.6 : 0;

  // 真实折扇展开进度 0 → 1（960ms 柔和缓出，肉眼清晰欣赏每一片扇叶顺时针铺开）
  const [fanProgress, setFanProgress] = useState(0);

  useEffect(() => {
    setFanProgress(0);
    let rafId = 0;
    const delayMs = 110; // 给圆盘「砰！」弹起留出 110ms 节奏感，紧接着折扇展开
    const durationMs = 960;
    const startAt = performance.now() + delayMs;

    const tick = (now: number) => {
      if (now < startAt) {
        rafId = window.requestAnimationFrame(tick);
        return;
      }
      const raw = Math.min(1, (now - startAt) / durationMs);
      // easeOutQuart：起手干脆流畅，收尾缓慢优雅如折扇定格
      const eased = 1 - Math.pow(1 - raw, 4);
      setFanProgress(eased);
      if (raw < 1) {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [animKey]);

  const activeSlice = activeId ? slices.find((s) => s.id === activeId) : null;
  let cumulative = 0;

  return (
    <div
      key={`wrap_${animKey}`}
      className="relative flex items-center justify-center shrink-0 motion-donut-pop"
      style={{ width: size, height: size }}
    >
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        className="-rotate-90"
      >
        {/* 外层极轻盈底轨 */}
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="var(--bg-input)"
          strokeWidth={strokeWidth}
        />

        {/* 内侧精致虚线装饰细圈 */}
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius - 12}
          fill="none"
          stroke="var(--border-subtle)"
          strokeWidth="1"
          strokeDasharray="2 3"
        />

        {slices.map((s) => {
          const frac = total > 0 ? s.amount / total : 0;
          // 核心折扇算法：起始偏移和每片弧长同步乘以 fanProgress，所有颜色扇叶从 12 点处叠合态一同顺时针舒展！
          const startPos = cumulative * circumference * fanProgress;
          const rawLen = frac * circumference * fanProgress;
          const scaledGap = gapPx * Math.min(1, fanProgress * 1.4);
          const dashLen = rawLen > 0.2 ? Math.max(1.2, rawLen - scaledGap) : 0;
          const dashOffset = -(startPos + scaledGap / 2);
          cumulative += frac;

          const isSelected = activeId === s.id;
          const dimmed = Boolean(activeId && !isSelected);

          return (
            <circle
              key={s.id}
              cx={size / 2}
              cy={size / 2}
              r={radius}
              fill="none"
              stroke={s.color}
              strokeWidth={isSelected ? activeStrokeWidth : strokeWidth}
              strokeDasharray={`${dashLen.toFixed(2)} ${circumference.toFixed(2)}`}
              strokeDashoffset={dashOffset.toFixed(2)}
              strokeLinecap="butt"
              opacity={dimmed ? 0.30 : 0.95}
              style={{
                cursor: onSelectSlice ? 'pointer' : 'default',
                transition: 'stroke-width 0.22s cubic-bezier(0.34, 1.56, 0.64, 1), opacity 0.2s ease',
              }}
              onClick={() => {
                if (!onSelectSlice) return;
                hapticLight();
                onSelectSlice(isSelected ? null : s.id);
              }}
            />
          );
        })}
      </svg>

      {/* 圆心指标：随圆盘砰开轻弹显示 */}
      <button
        type="button"
        onClick={() => {
          if (activeId && onSelectSlice) {
            hapticLight();
            onSelectSlice(null);
          }
        }}
        className="absolute inset-0 flex flex-col items-center justify-center text-center px-5 bg-transparent border-0"
        style={{ cursor: activeId ? 'pointer' : 'default' }}
      >
        <div
          key={`${animKey}_${activeId || 'total'}`}
          className="flex flex-col items-center motion-pop"
        >
          <span
            className="text-[10.5px] font-medium truncate max-w-[86px]"
            style={{ color: activeSlice ? activeSlice.color : 'var(--text-muted)' }}
          >
            {activeSlice ? activeSlice.name : centerLabel}
          </span>
          <span
            className="text-xs font-bold tabular-nums mt-0.5 truncate max-w-[96px]"
            style={{ color: 'var(--text-primary)' }}
          >
            {currencySymbol}
            {(activeSlice ? activeSlice.amount : total).toFixed(2)}
          </span>
          {activeSlice && (
            <span
              className="text-[9.5px] font-semibold tabular-nums mt-0.5"
              style={{ color: 'var(--text-muted)' }}
            >
              占 {activeSlice.percent}%
            </span>
          )}
        </div>
      </button>
    </div>
  );
};
