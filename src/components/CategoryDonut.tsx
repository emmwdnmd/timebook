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
 * 高级极简分段动态圆环图：
 * - 纤薄齐平切口（butt）+ 干净 2.6px 分段间隙，彻底告别香肠重叠；
 * - 切换支出/收入或周期时，各分段圆弧平滑生长展开 + 轻微柔旋入场；
 * - 点击任意扇区或圆心支持双向高亮联动，圆心数字轻弹切换。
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
  const size = 144;
  const strokeWidth = 10;
  const activeStrokeWidth = 13.5;
  const radius = (size - activeStrokeWidth - 6) / 2;
  const circumference = 2 * Math.PI * radius;
  const gapPx = slices.length > 1 ? 2.6 : 0;

  // 每次切换类型/周期时由 0 → 目标弧长丝滑展开（两帧 rAF 触发 CSS 过渡，零重排零卡顿）
  const [grown, setGrown] = useState(true);
  useEffect(() => {
    setGrown(false);
    let raf2 = 0;
    const raf1 = window.requestAnimationFrame(() => {
      raf2 = window.requestAnimationFrame(() => {
        setGrown(true);
      });
    });
    return () => {
      window.cancelAnimationFrame(raf1);
      if (raf2) window.cancelAnimationFrame(raf2);
    };
  }, [animKey]);

  const activeSlice = activeId ? slices.find((s) => s.id === activeId) : null;
  let cumulative = 0;

  return (
    <div
      className="relative flex items-center justify-center shrink-0"
      style={{ width: size, height: size }}
    >
      <svg
        key={animKey}
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        className="-rotate-90 motion-donut-spin"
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
          r={radius - 11}
          fill="none"
          stroke="var(--border-subtle)"
          strokeWidth="1"
          strokeDasharray="2 3"
        />

        {slices.map((s) => {
          const frac = total > 0 ? s.amount / total : 0;
          const rawLen = frac * circumference;
          const targetLen = Math.max(rawLen > 0 ? 1.8 : 0, rawLen - gapPx);
          const dashLen = grown ? targetLen : 0.01;
          const dashOffset = -(cumulative * circumference + gapPx / 2);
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
              opacity={dimmed ? 0.32 : 0.94}
              style={{
                cursor: onSelectSlice ? 'pointer' : 'default',
                transition:
                  'stroke-dasharray 0.42s cubic-bezier(0.22, 1, 0.36, 1), stroke-dashoffset 0.38s cubic-bezier(0.22, 1, 0.36, 1), stroke-width 0.18s ease, opacity 0.18s ease',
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

      {/* 圆心指标：点击扇区或切换支出/收入时轻弹切换 */}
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
            className="text-sm font-bold tabular-nums mt-0.5 truncate max-w-[92px]"
            style={{ color: 'var(--text-primary)' }}
          >
            {currencySymbol}
            {(activeSlice ? activeSlice.amount : total).toFixed(
              (activeSlice ? activeSlice.amount : total) >= 1000 ? 0 : 1
            )}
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
