import React from 'react';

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
}

export const CategoryDonut: React.FC<CategoryDonutProps> = ({
  slices,
  total,
  centerLabel,
  currencySymbol,
}) => {
  const size = 148;
  const strokeWidth = 14;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;

  let cumulative = 0;

  return (
    <div className="relative flex items-center justify-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="var(--border-subtle)"
          strokeWidth={strokeWidth}
        />
        {slices.map((s) => {
          const frac = total > 0 ? s.amount / total : 0;
          const dashLen = Math.max(0, frac * circumference - 2);
          const dashOffset = -cumulative * circumference;
          cumulative += frac;
          return (
            <circle
              key={s.id}
              cx={size / 2}
              cy={size / 2}
              r={radius}
              fill="none"
              stroke={s.color}
              strokeWidth={strokeWidth}
              strokeDasharray={`${dashLen} ${circumference}`}
              strokeDashoffset={dashOffset}
              strokeLinecap="round"
            />
          );
        })}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-3">
        <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
          {centerLabel}
        </span>
        <span
          className="text-base font-bold tabular-nums mt-0.5 truncate max-w-[104px]"
          style={{ color: 'var(--text-primary)' }}
        >
          {currencySymbol}
          {total.toFixed(0)}
        </span>
      </div>
    </div>
  );
};
