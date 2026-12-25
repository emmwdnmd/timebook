import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, PartyPopper } from 'lucide-react';
import { CurvePoint } from '../services/reviewEngine';
import { getHolidayInfo } from '../data/holidays';

interface NeonCurveChartProps {
  data: CurvePoint[];
  currencySymbol: string;
  showExpense: boolean;
  showIncome: boolean;
  showNet: boolean;
}

const SVG_W = 340;
const SVG_H = 198;
const PAD_L = 12;
const PAD_R = 12;
const PAD_T = 18;
const PAD_B = 28;
const PLOT_W = SVG_W - PAD_L - PAD_R;
const PLOT_H = SVG_H - PAD_T - PAD_B;

function buildCurvePath(pts: Array<{ x: number; y: number }>, minY: number, maxY: number): string {
  if (pts.length === 0) return '';
  if (pts.length === 1) return `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;

  if (pts.length > 45) {
    let d = `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
    for (let i = 1; i < pts.length; i++) {
      d += ` L ${pts[i].x.toFixed(1)} ${pts[i].y.toFixed(1)}`;
    }
    return d;
  }

  let d = `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const midX = (p1.x + p2.x) / 2;
    const cp1y = Math.max(minY, Math.min(maxY, p1.y));
    const cp2y = Math.max(minY, Math.min(maxY, p2.y));
    d += ` C ${midX.toFixed(1)} ${cp1y.toFixed(1)}, ${midX.toFixed(1)} ${cp2y.toFixed(1)}, ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
  }
  return d;
}

interface StaticCurvesLayerProps {
  minVal: number;
  maxVal: number;
  zeroY: number;
  hasNegative: boolean;
  showExpense: boolean;
  showIncome: boolean;
  showNet: boolean;
  expPath: string;
  incPath: string;
  netPath: string;
  expArea: string;
  incArea: string;
  xTicks: Array<{ x: number; text: string; key: string }>;
}

const StaticCurvesLayer = React.memo<StaticCurvesLayerProps>(
  ({
    minVal,
    maxVal,
    zeroY,
    hasNegative,
    showExpense,
    showIncome,
    showNet,
    expPath,
    incPath,
    netPath,
    expArea,
    incArea,
    xTicks,
  }) => {
    const span = maxVal - minVal || 100;
    return (
      <g>
        <defs>
          <linearGradient id="neonExpFillFast" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--neon-expense)" stopOpacity="0.24" />
            <stop offset="100%" stopColor="var(--neon-expense)" stopOpacity="0.0" />
          </linearGradient>
          <linearGradient id="neonIncFillFast" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--neon-income)" stopOpacity="0.22" />
            <stop offset="100%" stopColor="var(--neon-income)" stopOpacity="0.0" />
          </linearGradient>
        </defs>

        {/* 水平参考网格 */}
        {[0, 0.33, 0.66, 1].map((ratio, idx) => {
          const y = PAD_T + PLOT_H * ratio;
          const refVal = Math.round(maxVal - span * ratio);
          return (
            <g key={idx}>
              <line
                x1={PAD_L}
                y1={y}
                x2={SVG_W - PAD_R}
                y2={y}
                stroke="var(--border-subtle)"
                strokeDasharray="3 4"
                strokeWidth="1"
              />
              {idx < 3 && (
                <text
                  x={SVG_W - PAD_R}
                  y={y - 3}
                  textAnchor="end"
                  fontSize="9"
                  fill="var(--text-muted)"
                  className="tabular-nums"
                >
                  {refVal}
                </text>
              )}
            </g>
          );
        })}

        {/* 存在正负净盈亏时绘制醒目的 0 元水平基准轴 */}
        {hasNegative && (
          <g>
            <line
              x1={PAD_L}
              y1={zeroY}
              x2={SVG_W - PAD_R}
              y2={zeroY}
              stroke="var(--text-muted)"
              strokeOpacity="0.6"
              strokeDasharray="4 3"
              strokeWidth="1.2"
            />
            <text
              x={PAD_L + 2}
              y={zeroY - 3}
              textAnchor="start"
              fontSize="8.5"
              fill="var(--text-muted)"
              fontWeight="600"
            >
              0 盈亏线
            </text>
          </g>
        )}

        {/* 收入曲线 */}
        {showIncome && incPath && (
          <g>
            <path d={incArea} fill="url(#neonIncFillFast)" />
            <path
              d={incPath}
              fill="none"
              stroke="var(--neon-income)"
              strokeOpacity="0.20"
              strokeWidth="5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d={incPath}
              fill="none"
              stroke="var(--neon-income)"
              strokeWidth="2.0"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </g>
        )}

        {/* 支出曲线 */}
        {showExpense && expPath && (
          <g>
            <path d={expArea} fill="url(#neonExpFillFast)" />
            <path
              d={expPath}
              fill="none"
              stroke="var(--neon-expense)"
              strokeOpacity="0.20"
              strokeWidth="5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d={expPath}
              fill="none"
              stroke="var(--neon-expense)"
              strokeWidth="2.1"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </g>
        )}

        {/* 净盈亏曲线（当日收入 - 当日支出） */}
        {showNet && netPath && (
          <g>
            <path
              d={netPath}
              fill="none"
              stroke="var(--neon-primary)"
              strokeOpacity="0.24"
              strokeWidth="5.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d={netPath}
              fill="none"
              stroke="var(--neon-primary)"
              strokeWidth="2.3"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </g>
        )}

        {/* X 轴刻度 */}
        {xTicks.map((t) => (
          <text
            key={t.key}
            x={t.x}
            y={SVG_H - 7}
            textAnchor="middle"
            fontSize="9.5"
            fill="var(--text-muted)"
          >
            {t.text}
          </text>
        ))}
      </g>
    );
  }
);

export const NeonCurveChart: React.FC<NeonCurveChartProps> = ({
  data,
  currencySymbol,
  showExpense,
  showIncome,
  showNet,
}) => {
  const [activeIdx, setActiveIdx] = useState<number>(Math.max(0, data.length - 1));
  const [scrubX, setScrubX] = useState<number | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const pendingClientXRef = useRef<number | null>(null);
  const isDraggingRef = useRef<boolean>(false);

  useEffect(() => {
    setActiveIdx(Math.max(0, data.length - 1));
    setScrubX(null);
  }, [data.length]);

  useEffect(() => {
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  const safeIdx = Math.min(activeIdx, Math.max(0, data.length - 1));
  const activePoint = data[safeIdx];
  const activeHoliday = activePoint ? getHolidayInfo(activePoint.fullLabel) : null;

  const {
    minVal,
    maxVal,
    zeroY,
    hasNegative,
    expPts,
    incPts,
    netPts,
    expPath,
    incPath,
    netPath,
    expArea,
    incArea,
    xTicks,
  } = useMemo(() => {
    let max = 0;
    let min = 0;
    data.forEach((p) => {
      if (showExpense) max = Math.max(max, p.expense);
      if (showIncome) max = Math.max(max, p.income);
      if (showNet) {
        max = Math.max(max, p.net);
        min = Math.min(min, p.net);
      }
    });

    if (max <= 0 && min >= 0) max = 100;
    const ceiling = max > 0 ? max * 1.15 : Math.abs(min) * 0.15;
    const floor = min < 0 ? min * 1.15 : 0;
    const span = ceiling - floor || 100;

    const toXY = (idx: number, val: number) => {
      const x =
        data.length <= 1 ? PAD_L + PLOT_W / 2 : PAD_L + (idx / (data.length - 1)) * PLOT_W;
      const y = PAD_T + ((ceiling - val) / span) * PLOT_H;
      return { x, y };
    };

    const zY = PAD_T + ((ceiling - 0) / span) * PLOT_H;
    const ePts = data.map((p, i) => toXY(i, p.expense));
    const iPts = data.map((p, i) => toXY(i, p.income));
    const nPts = data.map((p, i) => toXY(i, p.net));

    const minY = PAD_T;
    const maxY = PAD_T + PLOT_H;
    const ePath = buildCurvePath(ePts, minY, maxY);
    const iPath = buildCurvePath(iPts, minY, maxY);
    const nPath = buildCurvePath(nPts, minY, maxY);

    const eArea =
      ePts.length > 0
        ? `${ePath} L ${ePts[ePts.length - 1].x.toFixed(1)} ${zY.toFixed(1)} L ${ePts[0].x.toFixed(1)} ${zY.toFixed(1)} Z`
        : '';
    const iArea =
      iPts.length > 0
        ? `${iPath} L ${iPts[iPts.length - 1].x.toFixed(1)} ${zY.toFixed(1)} L ${iPts[0].x.toFixed(1)} ${zY.toFixed(1)} Z`
        : '';

    const ticks: Array<{ x: number; text: string; key: string }> = [];
    if (data.length <= 7) {
      data.forEach((p, i) => ticks.push({ x: ePts[i].x, text: p.label, key: p.key }));
    } else {
      const count = 6;
      for (let t = 0; t < count; t++) {
        const idx = Math.round((t / (count - 1)) * (data.length - 1));
        const p = data[idx];
        const parts = p.fullLabel.split('-');
        ticks.push({
          x: ePts[idx].x,
          text: `${Number(parts[1])}/${Number(parts[2])}`,
          key: `${p.key}_${t}`,
        });
      }
    }

    return {
      minVal: floor,
      maxVal: ceiling,
      zeroY: zY,
      hasNegative: floor < 0,
      expPts: ePts,
      incPts: iPts,
      netPts: nPts,
      expPath: ePath,
      incPath: iPath,
      netPath: nPath,
      expArea: eArea,
      incArea: iArea,
      xTicks: ticks,
    };
  }, [data, showExpense, showIncome, showNet]);

  const commitScrubPosition = useCallback(
    (clientX: number) => {
      if (!svgRef.current || data.length <= 1) return;
      const rect = svgRef.current.getBoundingClientRect();
      if (rect.width <= 0) return;
      const svgX = ((clientX - rect.left) / rect.width) * SVG_W;
      const clampedX = Math.max(PAD_L, Math.min(SVG_W - PAD_R, svgX));
      const ratio = (clampedX - PAD_L) / PLOT_W;
      const nearest = Math.round(ratio * (data.length - 1));
      setScrubX(clampedX);
      setActiveIdx((prev) => (prev === nearest ? prev : nearest));
    },
    [data.length]
  );

  const scheduleScrub = useCallback(
    (clientX: number) => {
      pendingClientXRef.current = clientX;
      if (rafRef.current !== null) return;
      rafRef.current = requestAnimationFrame(() => {
        rafRef.current = null;
        if (pendingClientXRef.current !== null) {
          commitScrubPosition(pendingClientXRef.current);
        }
      });
    },
    [commitScrubPosition]
  );

  const handlePointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    isDraggingRef.current = true;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    commitScrubPosition(e.clientX);
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!isDraggingRef.current && e.pointerType !== 'mouse') return;
    if (e.pointerType === 'mouse' && e.buttons !== 1 && !isDraggingRef.current) {
      scheduleScrub(e.clientX);
      return;
    }
    scheduleScrub(e.clientX);
  };

  const handlePointerEnd = (e: React.PointerEvent<SVGSVGElement>) => {
    isDraggingRef.current = false;
    setScrubX(null);
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  };

  const indicatorX = scrubX ?? expPts[safeIdx]?.x ?? PAD_L;

  return (
    <div className="space-y-2.5">
      {/* 实时跟手浮窗提示栏（支持 支 / 收 / 净 三值同步） */}
      {activePoint && (
        <div
          className="px-3 py-2 rounded-xl text-xs transition-colors space-y-1"
          style={{
            background:
              scrubX !== null
                ? 'color-mix(in srgb, var(--neon-primary) 11%, var(--bg-input))'
                : 'var(--bg-input)',
            border: `1px solid ${
              scrubX !== null ? 'var(--neon-primary)' : 'var(--border-subtle)'
            }`,
          }}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 min-w-0">
              <span style={{ color: 'var(--text-primary)' }} className="font-bold tabular-nums">
                {activePoint.fullLabel}
              </span>
              {activeHoliday && (
                <span
                  className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-[9.5px] font-semibold shrink-0"
                  style={{
                    background: 'color-mix(in srgb, var(--neon-warn) 18%, transparent)',
                    color: 'var(--neon-warn)',
                  }}
                >
                  <PartyPopper size={9} />
                  {activeHoliday.shortName}
                </span>
              )}
              <span className="text-[10.5px] shrink-0" style={{ color: 'var(--text-muted)' }}>
                {activePoint.count}笔
              </span>
            </div>

            {showNet && (
              <span
                className="tabular-nums font-bold shrink-0"
                style={{
                  color: activePoint.net >= 0 ? 'var(--neon-primary)' : 'var(--neon-expense)',
                }}
              >
                净 {activePoint.net >= 0 ? '+' : ''}
                {currencySymbol}
                {activePoint.net.toFixed(1)}
              </span>
            )}
          </div>

          {(showExpense || showIncome) && (
            <div className="flex items-center gap-3 tabular-nums text-[11px] font-semibold">
              {showExpense && (
                <span style={{ color: 'var(--neon-expense)' }}>
                  支出 -{currencySymbol}
                  {activePoint.expense.toFixed(2)}
                </span>
              )}
              {showIncome && (
                <span style={{ color: 'var(--neon-income)' }}>
                  收入 +{currencySymbol}
                  {activePoint.income.toFixed(2)}
                </span>
              )}
            </div>
          )}
        </div>
      )}

      {/* 60fps 丝滑滑动交互画布 */}
      <div className="w-full overflow-hidden">
        <svg
          ref={svgRef}
          viewBox={`0 0 ${SVG_W} ${SVG_H}`}
          className="w-full h-auto block select-none cursor-ew-resize"
          style={{ touchAction: 'none' }}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerEnd}
          onPointerCancel={handlePointerEnd}
          onPointerLeave={() => {
            if (!isDraggingRef.current) setScrubX(null);
          }}
        >
          <StaticCurvesLayer
            minVal={minVal}
            maxVal={maxVal}
            zeroY={zeroY}
            hasNegative={hasNegative}
            showExpense={showExpense}
            showIncome={showIncome}
            showNet={showNet}
            expPath={expPath}
            incPath={incPath}
            netPath={netPath}
            expArea={expArea}
            incArea={incArea}
            xTicks={xTicks}
          />

          <line
            x1={indicatorX}
            y1={PAD_T - 4}
            x2={indicatorX}
            y2={PAD_T + PLOT_H}
            stroke="var(--neon-primary)"
            strokeOpacity={scrubX !== null ? '0.9' : '0.5'}
            strokeWidth={scrubX !== null ? '1.6' : '1.1'}
            strokeDasharray={scrubX !== null ? undefined : '2 3'}
          />

          {showIncome && incPts[safeIdx] && (
            <circle
              cx={incPts[safeIdx].x}
              cy={incPts[safeIdx].y}
              r="3.4"
              fill="var(--bg-card-solid)"
              stroke="var(--neon-income)"
              strokeWidth="2.1"
            />
          )}

          {showExpense && expPts[safeIdx] && (
            <circle
              cx={expPts[safeIdx].x}
              cy={expPts[safeIdx].y}
              r="3.5"
              fill="var(--bg-card-solid)"
              stroke="var(--neon-expense)"
              strokeWidth="2.1"
            />
          )}

          {showNet && netPts[safeIdx] && (
            <g>
              <circle
                cx={netPts[safeIdx].x}
                cy={netPts[safeIdx].y}
                r={scrubX !== null ? '7.5' : '6'}
                fill="var(--neon-primary)"
                fillOpacity="0.24"
              />
              <circle
                cx={netPts[safeIdx].x}
                cy={netPts[safeIdx].y}
                r="3.8"
                fill="var(--bg-card-solid)"
                stroke="var(--neon-primary)"
                strokeWidth="2.3"
              />
            </g>
          )}
        </svg>
      </div>

      <div className="flex items-center justify-between gap-2 pt-0.5">
        <button
          type="button"
          disabled={safeIdx <= 0}
          onClick={() => setActiveIdx((i) => Math.max(0, i - 1))}
          className="px-2.5 py-1 rounded-xl text-[11px] font-medium flex items-center gap-0.5 cursor-pointer disabled:opacity-35"
          style={{
            background: 'var(--bg-input)',
            color: 'var(--text-secondary)',
            border: '1px solid var(--border-subtle)',
          }}
        >
          <ChevronLeft size={13} />
          前一天
        </button>

        <span className="text-[10px] tabular-nums" style={{ color: 'var(--text-muted)' }}>
          左右滑动曲线 · 第 {safeIdx + 1}/{data.length} 天
        </span>

        <button
          type="button"
          disabled={safeIdx >= data.length - 1}
          onClick={() => setActiveIdx((i) => Math.min(data.length - 1, i + 1))}
          className="px-2.5 py-1 rounded-xl text-[11px] font-medium flex items-center gap-0.5 cursor-pointer disabled:opacity-35"
          style={{
            background: 'var(--bg-input)',
            color: 'var(--text-secondary)',
            border: '1px solid var(--border-subtle)',
          }}
        >
          后一天
          <ChevronRight size={13} />
        </button>
      </div>
    </div>
  );
};
