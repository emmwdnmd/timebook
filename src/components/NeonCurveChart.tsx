import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, PartyPopper } from 'lucide-react';
import { CurvePoint } from '../services/reviewEngine';
import { getHolidayInfo } from '../data/holidays';
import { hapticLight } from '../services/haptics';

interface NeonCurveChartProps {
  data: CurvePoint[];
  currencySymbol: string;
  showExpense: boolean;
  showIncome: boolean;
  showNet: boolean;
  mode?: 'daily' | 'cumulative';
  dailyBudget?: number;
}

const SVG_W = 344;
const SVG_H = 196;
const PAD_L = 10;
const PAD_R = 38; // 右侧专属刻度列，曲线永不压字
const PAD_T = 16;
const PAD_B = 26;
const PLOT_W = SVG_W - PAD_L - PAD_R;
const PLOT_H = SVG_H - PAD_T - PAD_B;

/**
 * 金融图表标准 Nice Number 步长计算（1 / 2 / 2.5 / 5 × 10^n），告别 195 / 592 / 989 零散刻度
 */
function calcNiceStep(rawSpan: number, targetTicks = 3): number {
  if (rawSpan <= 0) return 25;
  const rough = rawSpan / Math.max(1, targetTicks);
  const exp = Math.floor(Math.log10(rough));
  const pow = Math.pow(10, exp);
  const frac = rough / pow;
  let niceFrac = 1;
  if (frac <= 1) niceFrac = 1;
  else if (frac <= 2) niceFrac = 2;
  else if (frac <= 2.5) niceFrac = 2.5;
  else if (frac <= 5) niceFrac = 5;
  else niceFrac = 10;
  return niceFrac * pow;
}

function formatAxisVal(v: number): string {
  if (Math.abs(v) < 0.001) return '0';
  const sign = v < 0 ? '-' : '';
  const abs = Math.abs(v);
  if (abs >= 10000) {
    const w = abs / 10000;
    return `${sign}${Number.isInteger(w) ? w : w.toFixed(1)}w`;
  }
  if (abs >= 1000) {
    const k = abs / 1000;
    return `${sign}${Number.isInteger(k) ? k : k.toFixed(1)}k`;
  }
  return `${sign}${Math.round(abs)}`;
}

/**
 * Fritsch-Carlson 单调三次样条（Monotone Cubic Hermite Spline）：
 * 既保持曲线温润顺滑，又严格保形不产生过冲鼓包，0 元平地绝不下穿 0 轴！
 */
function buildMonotoneSplinePath(
  pts: Array<{ x: number; y: number }>,
  minY: number,
  maxY: number
): string {
  const n = pts.length;
  if (n === 0) return '';
  if (n === 1) return `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;

  // 超过 45 个密集点（如半年/一年）使用精准细折线，清晰锐利且零卡顿
  if (n > 45) {
    let d = `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
    for (let i = 1; i < n; i++) {
      d += ` L ${pts[i].x.toFixed(1)} ${pts[i].y.toFixed(1)}`;
    }
    return d;
  }

  const dx: number[] = new Array(n - 1);
  const dy: number[] = new Array(n - 1);
  const slope: number[] = new Array(n - 1);
  for (let i = 0; i < n - 1; i++) {
    dx[i] = pts[i + 1].x - pts[i].x;
    dy[i] = pts[i + 1].y - pts[i].y;
    slope[i] = dx[i] !== 0 ? dy[i] / dx[i] : 0;
  }

  const tangents: number[] = new Array(n);
  tangents[0] = slope[0];
  tangents[n - 1] = slope[n - 2];

  for (let i = 1; i < n - 1; i++) {
    if (slope[i - 1] * slope[i] <= 0) {
      // 极值点或平台转折点：切线斜率归零，杜绝任何过冲鼓包
      tangents[i] = 0;
    } else {
      const w1 = 2 * dx[i] + dx[i - 1];
      const w2 = dx[i] + 2 * dx[i - 1];
      tangents[i] = (w1 + w2) / (w1 / slope[i - 1] + w2 / slope[i]);
    }
  }

  // Fritsch-Carlson 限制器：保证区间内严格单调
  for (let i = 0; i < n - 1; i++) {
    if (Math.abs(slope[i]) < 1e-6) {
      tangents[i] = 0;
      tangents[i + 1] = 0;
    } else {
      const a = tangents[i] / slope[i];
      const b = tangents[i + 1] / slope[i];
      const sq = a * a + b * b;
      if (sq > 9) {
        const tau = 3 / Math.sqrt(sq);
        tangents[i] = tau * a * slope[i];
        tangents[i + 1] = tau * b * slope[i];
      }
    }
  }

  const clampY = (y: number) => Math.max(minY, Math.min(maxY, y));
  let d = `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
  for (let i = 0; i < n - 1; i++) {
    const seg = dx[i] / 3;
    const cp1x = pts[i].x + seg;
    const cp1y = clampY(pts[i].y + tangents[i] * seg);
    const cp2x = pts[i + 1].x - seg;
    const cp2y = clampY(pts[i + 1].y - tangents[i + 1] * seg);
    d += ` C ${cp1x.toFixed(1)} ${cp1y.toFixed(1)}, ${cp2x.toFixed(1)} ${cp2y.toFixed(1)}, ${pts[i + 1].x.toFixed(1)} ${pts[i + 1].y.toFixed(1)}`;
  }
  return d;
}

interface StaticCurvesLayerProps {
  yTicks: Array<{ val: number; y: number; isZero: boolean }>;
  mode: 'daily' | 'cumulative';
  budgetLineY: number | null;
  dailyBudgetLabel: string;
  showExpense: boolean;
  showIncome: boolean;
  showNet: boolean;
  netOnly: boolean;
  expPath: string;
  incPath: string;
  netPath: string;
  cumPath: string;
  expArea: string;
  incArea: string;
  netArea: string;
  cumArea: string;
  xTicks: Array<{ x: number; text: string; key: string }>;
}

const StaticCurvesLayer = React.memo<StaticCurvesLayerProps>(
  ({
    yTicks,
    mode,
    budgetLineY,
    dailyBudgetLabel,
    showExpense,
    showIncome,
    showNet,
    netOnly,
    expPath,
    incPath,
    netPath,
    cumPath,
    expArea,
    incArea,
    netArea,
    cumArea,
    xTicks,
  }) => {
    // 同时开支/收两条线时进一步调淡面积填充，保持画面通透高级不发脏
    const bothExpInc = showExpense && showIncome;
    return (
      <g>
        <defs>
          <linearGradient id="cleanExpArea" x1="0" y1="0" x2="0" y2="1">
            <stop
              offset="0%"
              stopColor="var(--neon-expense)"
              stopOpacity={bothExpInc ? '0.11' : '0.18'}
            />
            <stop offset="100%" stopColor="var(--neon-expense)" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="cleanIncArea" x1="0" y1="0" x2="0" y2="1">
            <stop
              offset="0%"
              stopColor="var(--neon-income)"
              stopOpacity={bothExpInc ? '0.10' : '0.17'}
            />
            <stop offset="100%" stopColor="var(--neon-income)" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="cleanNetArea" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--neon-primary)" stopOpacity="0.18" />
            <stop offset="100%" stopColor="var(--neon-primary)" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="cleanCumArea" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--neon-secondary)" stopOpacity="0.24" />
            <stop offset="100%" stopColor="var(--neon-secondary)" stopOpacity="0" />
          </linearGradient>
        </defs>

        {/* 极简整数网格参考线 + 右侧独立刻度列 */}
        {yTicks.map((tk, idx) => (
          <g key={`${tk.val}_${idx}`}>
            <line
              x1={PAD_L}
              y1={tk.y}
              x2={SVG_W - PAD_R}
              y2={tk.y}
              stroke={tk.isZero ? 'var(--text-muted)' : 'var(--border-subtle)'}
              strokeOpacity={tk.isZero ? '0.45' : '0.65'}
              strokeDasharray={tk.isZero ? '3 3' : '2 4'}
              strokeWidth={tk.isZero ? '1' : '0.8'}
            />
            <text
              x={SVG_W - 4}
              y={tk.y + 3}
              textAnchor="end"
              fontSize="9"
              fontWeight={tk.isZero ? '700' : '500'}
              fill={tk.isZero ? 'var(--text-secondary)' : 'var(--text-muted)'}
              className="tabular-nums"
            >
              {formatAxisVal(tk.val)}
            </text>
          </g>
        ))}

        {/* 日预算警戒虚线（仅每日波动模式且开启支出时显示） */}
        {mode === 'daily' && showExpense && budgetLineY !== null && (
          <g>
            <line
              x1={PAD_L}
              y1={budgetLineY}
              x2={SVG_W - PAD_R}
              y2={budgetLineY}
              stroke="var(--neon-warn)"
              strokeOpacity="0.78"
              strokeDasharray="4 3"
              strokeWidth="1.15"
            />
            <text
              x={PAD_L + 3}
              y={Math.max(PAD_T + 8, budgetLineY - 4)}
              fontSize="8.5"
              fontWeight="700"
              fill="var(--neon-warn)"
              className="tabular-nums"
            >
              日预算 {dailyBudgetLabel}
            </text>
          </g>
        )}

        {mode === 'cumulative' ? (
          cumPath && (
            <g>
              <path d={cumArea} fill="url(#cleanCumArea)" />
              <path
                d={cumPath}
                fill="none"
                stroke="var(--neon-secondary)"
                strokeWidth="2.15"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </g>
          )
        ) : (
          <>
            {/* 收入曲线 */}
            {showIncome && incPath && (
              <g>
                <path d={incArea} fill="url(#cleanIncArea)" />
                <path
                  d={incPath}
                  fill="none"
                  stroke="var(--neon-income)"
                  strokeWidth="1.85"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </g>
            )}

            {/* 支出曲线 */}
            {showExpense && expPath && (
              <g>
                <path d={expArea} fill="url(#cleanExpArea)" />
                <path
                  d={expPath}
                  fill="none"
                  stroke="var(--neon-expense)"
                  strokeWidth="1.9"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </g>
            )}

            {/* 净盈亏曲线 */}
            {showNet && netPath && (
              <g>
                {netOnly && <path d={netArea} fill="url(#cleanNetArea)" />}
                <path
                  d={netPath}
                  fill="none"
                  stroke="var(--neon-primary)"
                  strokeWidth={netOnly ? '2.0' : '1.75'}
                  strokeDasharray={netOnly ? undefined : '4.5 3.5'}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeOpacity={netOnly ? '1' : '0.88'}
                />
              </g>
            )}
          </>
        )}

        {/* X 轴日期刻度 */}
        {xTicks.map((t) => (
          <text
            key={t.key}
            x={t.x}
            y={SVG_H - 6}
            textAnchor="middle"
            fontSize="9"
            fill="var(--text-muted)"
            className="tabular-nums"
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
  mode = 'daily',
  dailyBudget = 0,
}) => {
  const [activeIdx, setActiveIdx] = useState<number>(Math.max(0, data.length - 1));
  const [scrubX, setScrubX] = useState<number | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const pendingClientXRef = useRef<number | null>(null);
  const isDraggingRef = useRef<boolean>(false);

  const firstPointKey = data[0]?.key || '';
  const lastPointKey = data[data.length - 1]?.key || '';

  useEffect(() => {
    setActiveIdx(Math.max(0, data.length - 1));
    setScrubX(null);
  }, [data.length, firstPointKey, lastPointKey]);

  useEffect(() => {
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  const safeIdx = Math.min(activeIdx, Math.max(0, data.length - 1));
  const activePoint = data[safeIdx];
  const activeHoliday = activePoint ? getHolidayInfo(activePoint.fullLabel) : null;
  const netOnly = showNet && !showExpense && !showIncome;

  const {
    yTicks,
    budgetLineY,
    expPts,
    incPts,
    netPts,
    cumPts,
    expPath,
    incPath,
    netPath,
    cumPath,
    expArea,
    incArea,
    netArea,
    cumArea,
    xTicks,
  } = useMemo(() => {
    let rawMax = 0;
    let rawMin = 0;
    if (mode === 'cumulative') {
      data.forEach((p) => {
        rawMax = Math.max(rawMax, p.cumulativeNet);
        rawMin = Math.min(rawMin, p.cumulativeNet);
      });
    } else {
      data.forEach((p) => {
        if (showExpense) rawMax = Math.max(rawMax, p.expense);
        if (showIncome) rawMax = Math.max(rawMax, p.income);
        if (showNet) {
          rawMax = Math.max(rawMax, p.net);
          rawMin = Math.min(rawMin, p.net);
        }
      });
      if (showExpense && dailyBudget > 0) {
        rawMax = Math.max(rawMax, dailyBudget * 1.15);
      }
    }

    if (rawMax <= 0 && rawMin >= 0) rawMax = 100;

    // 统一整洁 Nice Number 步进，使顶部、中间、0 线、底部全是清爽整洁的刻度
    const rawRange = rawMax - Math.min(0, rawMin);
    const step = calcNiceStep(rawRange, 3);
    const ceiling = Math.max(step, Math.ceil((rawMax * 1.08) / step) * step);
    const floor = rawMin < 0 ? Math.floor((rawMin * 1.12) / step) * step : 0;
    const span = ceiling - floor || step;

    const toXY = (idx: number, val: number) => {
      const x =
        data.length <= 1 ? PAD_L + PLOT_W / 2 : PAD_L + (idx / (data.length - 1)) * PLOT_W;
      const y = PAD_T + ((ceiling - val) / span) * PLOT_H;
      return { x, y };
    };

    const zY = PAD_T + ((ceiling - 0) / span) * PLOT_H;
    const bY =
      mode === 'daily' && showExpense && dailyBudget > 0 && dailyBudget <= ceiling
        ? PAD_T + ((ceiling - dailyBudget) / span) * PLOT_H
        : null;

    // 生成干净对齐的 Y 轴刻度（保证含 0 线且不多于 5 条线，极简清爽）
    const builtYTicks: Array<{ val: number; y: number; isZero: boolean }> = [];
    const totalSteps = Math.round(span / step);
    const stride = totalSteps > 4 ? 2 : 1;
    for (let v = floor; v <= ceiling + step * 0.01; v += step * stride) {
      const rounded = Math.abs(v) < 1e-6 ? 0 : Math.round(v * 100) / 100;
      const y = PAD_T + ((ceiling - rounded) / span) * PLOT_H;
      builtYTicks.push({ val: rounded, y, isZero: rounded === 0 });
    }
    if (!builtYTicks.some((t) => t.isZero)) {
      builtYTicks.push({ val: 0, y: zY, isZero: true });
    }
    if (!builtYTicks.some((t) => Math.abs(t.val - ceiling) < step * 0.1)) {
      builtYTicks.push({ val: ceiling, y: PAD_T, isZero: false });
    }
    builtYTicks.sort((a, b) => b.val - a.val);

    const ePts = data.map((p, i) => toXY(i, p.expense));
    const iPts = data.map((p, i) => toXY(i, p.income));
    const nPts = data.map((p, i) => toXY(i, p.net));
    const cPts = data.map((p, i) => toXY(i, p.cumulativeNet));

    const minY = PAD_T;
    const maxY = PAD_T + PLOT_H;
    const ePath = buildMonotoneSplinePath(ePts, minY, maxY);
    const iPath = buildMonotoneSplinePath(iPts, minY, maxY);
    const nPath = buildMonotoneSplinePath(nPts, minY, maxY);
    const cPath = buildMonotoneSplinePath(cPts, minY, maxY);

    const makeArea = (path: string, pts: Array<{ x: number; y: number }>) =>
      pts.length > 0
        ? `${path} L ${pts[pts.length - 1].x.toFixed(1)} ${zY.toFixed(1)} L ${pts[0].x.toFixed(1)} ${zY.toFixed(1)} Z`
        : '';

    const ticks: Array<{ x: number; text: string; key: string }> = [];
    if (data.length <= 7) {
      data.forEach((p, i) => ticks.push({ x: ePts[i].x, text: p.label, key: p.key }));
    } else {
      const count = 5;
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
      yTicks: builtYTicks,
      budgetLineY: bY,
      expPts: ePts,
      incPts: iPts,
      netPts: nPts,
      cumPts: cPts,
      expPath: ePath,
      incPath: iPath,
      netPath: nPath,
      cumPath: cPath,
      expArea: makeArea(ePath, ePts),
      incArea: makeArea(iPath, iPts),
      netArea: makeArea(nPath, nPts),
      cumArea: makeArea(cPath, cPts),
      xTicks: ticks,
    };
  }, [data, showExpense, showIncome, showNet, mode, dailyBudget]);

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
      setActiveIdx((prev) => {
        if (prev !== nearest) {
          hapticLight();
          return nearest;
        }
        return prev;
      });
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
                ? 'color-mix(in srgb, var(--neon-primary) 10%, var(--bg-input))'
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

            {mode === 'cumulative' ? (
              <span
                className="tabular-nums font-bold shrink-0"
                style={{
                  color:
                    activePoint.cumulativeNet >= 0
                      ? 'var(--neon-secondary)'
                      : 'var(--neon-expense)',
                }}
              >
                累计结余 {activePoint.cumulativeNet >= 0 ? '+' : ''}
                {currencySymbol}
                {activePoint.cumulativeNet.toFixed(1)}
              </span>
            ) : (
              showNet && (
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
              )
            )}
          </div>

          {mode === 'cumulative' ? (
            <div className="flex items-center gap-3 tabular-nums text-[11px] font-semibold">
              <span
                style={{
                  color: activePoint.net >= 0 ? 'var(--neon-income)' : 'var(--neon-expense)',
                }}
              >
                当日变动 {activePoint.net >= 0 ? '+' : ''}
                {currencySymbol}
                {activePoint.net.toFixed(2)}
              </span>
              {activePoint.expense > 0 && (
                <span style={{ color: 'var(--text-muted)' }}>
                  (支 {currencySymbol}
                  {activePoint.expense.toFixed(1)} / 收 {currencySymbol}
                  {activePoint.income.toFixed(1)})
                </span>
              )}
            </div>
          ) : (
            (showExpense || showIncome) && (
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
            )
          )}
        </div>
      )}

      {/* 极简金融级 60fps 丝滑滑动交互画布 */}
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
            yTicks={yTicks}
            mode={mode}
            budgetLineY={budgetLineY}
            dailyBudgetLabel={`${currencySymbol}${formatAxisVal(dailyBudget)}`}
            showExpense={showExpense}
            showIncome={showIncome}
            showNet={showNet}
            netOnly={netOnly}
            expPath={expPath}
            incPath={incPath}
            netPath={netPath}
            cumPath={cumPath}
            expArea={expArea}
            incArea={incArea}
            netArea={netArea}
            cumArea={cumArea}
            xTicks={xTicks}
          />

          {/* 精致纤细垂直引导标尺线 */}
          <line
            x1={indicatorX}
            y1={PAD_T - 2}
            x2={indicatorX}
            y2={PAD_T + PLOT_H}
            stroke="var(--neon-primary)"
            strokeOpacity={scrubX !== null ? '0.65' : '0.32'}
            strokeWidth={scrubX !== null ? '1.2' : '0.9'}
            strokeDasharray={scrubX !== null ? undefined : '2.5 3'}
          />

          {/* 精致小巧实心高亮节点 */}
          {mode === 'cumulative' ? (
            cumPts[safeIdx] && (
              <g>
                <circle
                  cx={cumPts[safeIdx].x}
                  cy={cumPts[safeIdx].y}
                  r={scrubX !== null ? '7' : '5.5'}
                  fill="var(--neon-secondary)"
                  fillOpacity="0.18"
                />
                <circle
                  cx={cumPts[safeIdx].x}
                  cy={cumPts[safeIdx].y}
                  r="3.6"
                  fill="var(--neon-secondary)"
                  stroke="var(--bg-card-solid)"
                  strokeWidth="1.6"
                />
              </g>
            )
          ) : (
            <>
              {showIncome && incPts[safeIdx] && (
                <circle
                  cx={incPts[safeIdx].x}
                  cy={incPts[safeIdx].y}
                  r="3.2"
                  fill="var(--neon-income)"
                  stroke="var(--bg-card-solid)"
                  strokeWidth="1.6"
                />
              )}

              {showExpense && expPts[safeIdx] && (
                <circle
                  cx={expPts[safeIdx].x}
                  cy={expPts[safeIdx].y}
                  r="3.3"
                  fill="var(--neon-expense)"
                  stroke="var(--bg-card-solid)"
                  strokeWidth="1.6"
                />
              )}

              {showNet && netPts[safeIdx] && (
                <g>
                  <circle
                    cx={netPts[safeIdx].x}
                    cy={netPts[safeIdx].y}
                    r={scrubX !== null ? '6.5' : '5.2'}
                    fill="var(--neon-primary)"
                    fillOpacity="0.16"
                  />
                  <circle
                    cx={netPts[safeIdx].x}
                    cy={netPts[safeIdx].y}
                    r="3.4"
                    fill="var(--neon-primary)"
                    stroke="var(--bg-card-solid)"
                    strokeWidth="1.6"
                  />
                </g>
              )}
            </>
          )}
        </svg>
      </div>

      <div className="flex items-center justify-between gap-2 pt-0.5">
        <button
          type="button"
          disabled={safeIdx <= 0}
          onClick={() => {
            hapticLight();
            setActiveIdx((i) => Math.max(0, i - 1));
          }}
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
          onClick={() => {
            hapticLight();
            setActiveIdx((i) => Math.min(data.length - 1, i + 1));
          }}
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
