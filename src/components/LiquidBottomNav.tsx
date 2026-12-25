import React, { useEffect, useRef, useState } from 'react';
import { hapticLight, hapticMedium } from '../services/haptics';

export interface BottomNavItem<T extends string = string> {
  id: T;
  label: string;
  icon: React.ComponentType<{ size?: number }>;
  alertDot?: boolean;
}

interface LiquidBottomNavProps<T extends string> {
  items: BottomNavItem<T>[];
  activeId: T;
  onSelect: (id: T) => void;
}

/**
 * 计算两滴水珠之间的精确「液态粘连拉丝（Metaball Bridge）」SVG Path：
 * - 两滴水靠近时由内凹平滑双曲液桥连成一体，移动方向前滴饱满、尾滴拉长收缩；
 * - 距离超过拉断阈值时丝滑断开并瞬间回弹融合成完整液滴胶囊。
 */
function buildLiquidDropletPath(
  leadX: number,
  trailX: number,
  cy: number,
  halfW: number,
  halfH: number,
  squish: number
): { bridgePath: string; leadRx: number; leadRy: number; trailRx: number; trailRy: number; showTrail: boolean } {
  const dx = leadX - trailX;
  const dist = Math.abs(dx);

  // 速度形变：运动越快，主水滴沿滑动方向拉伸，到达后弹性回弹
  const stretch = Math.min(0.24, dist / 260) + squish;
  const leadRx = halfW * (1 + stretch * 0.55);
  const leadRy = halfH * Math.max(0.76, 1 - stretch * 0.34);

  if (dist < 2.5) {
    return {
      bridgePath: '',
      leadRx,
      leadRy,
      trailRx: 0,
      trailRy: 0,
      showTrail: false,
    };
  }

  // 粘连范围：相邻栏位(100)及跨2栏(200)内均有明显粘连拉丝，超过 215 拉断
  const maxBridgeDist = 215;
  const t = Math.min(1, dist / maxBridgeDist);
  const trailFactor = Math.max(0.18, 1 - t * 0.72);
  const trailRx = halfW * 0.78 * trailFactor;
  const trailRy = halfH * 0.88 * trailFactor;

  if (dist > maxBridgeDist) {
    return {
      bridgePath: '',
      leadRx,
      leadRy,
      trailRx,
      trailRy,
      showTrail: false,
    };
  }

  // 从左向右有序化两圆端点，生成平滑内凹双曲液桥
  const leftIsTrail = trailX < leadX;
  const xL = leftIsTrail ? trailX : leadX;
  const xR = leftIsTrail ? leadX : trailX;
  const rLy = leftIsTrail ? trailRy : leadRy;
  const rRy = leftIsTrail ? leadRy : trailRy;
  const rLx = leftIsTrail ? trailRx : leadRx;
  const rRx = leftIsTrail ? leadRx : trailRx;

  // 桥接起点/终点锚定在两滴水内侧肩部
  const axL = xL + rLx * 0.25;
  const axR = xR - rRx * 0.25;
  const midX = (axL + axR) * 0.5;

  // 液桥细腰：随拉扯距离变细，呈现真实水滴表面张力粘连拉丝感
  const minR = Math.min(rLy, rRy);
  const waist = Math.max(2.2, minR * Math.pow(1 - t, 1.35) * 0.86);

  const topL = cy - rLy * 0.92;
  const topR = cy - rRy * 0.92;
  const botL = cy + rLy * 0.92;
  const botR = cy + rRy * 0.92;

  const bridgePath = [
    `M ${axL.toFixed(1)} ${topL.toFixed(1)}`,
    `Q ${midX.toFixed(1)} ${(cy - waist).toFixed(1)} ${axR.toFixed(1)} ${topR.toFixed(1)}`,
    `L ${axR.toFixed(1)} ${botR.toFixed(1)}`,
    `Q ${midX.toFixed(1)} ${(cy + waist).toFixed(1)} ${axL.toFixed(1)} ${botL.toFixed(1)}`,
    'Z',
  ].join(' ');

  return {
    bridgePath,
    leadRx,
    leadRy,
    trailRx,
    trailRy,
    showTrail: true,
  };
}

export function LiquidBottomNav<T extends string>({
  items,
  activeId,
  onSelect,
}: LiquidBottomNavProps<T>) {
  const count = Math.max(1, items.length);
  const activeIndex = Math.max(
    0,
    items.findIndex((item) => item.id === activeId)
  );

  const navRef = useRef<HTMLDivElement | null>(null);
  const svgW = count * 100;
  const svgH = 56;
  const cy = svgH / 2;
  const cellCenter = (idx: number) => idx * 100 + 50;

  // 60fps 物理弹簧状态（lead 奔向目标，trail 带粘滞阻力拉丝追赶）
  const physRef = useRef({
    leadX: cellCenter(activeIndex),
    leadV: 0,
    trailX: cellCenter(activeIndex),
    trailV: 0,
    targetX: cellCenter(activeIndex),
    dragging: false,
    dragStartX: 0,
    dragStartIdx: activeIndex,
    dragMoved: false,
    squish: 0,
    squishV: 0,
  });

  const [renderGeom, setRenderGeom] = useState(() => ({
    leadX: cellCenter(activeIndex),
    trailX: cellCenter(activeIndex),
    squish: 0,
  }));

  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  // 目标索引变化时触发弹簧奔跑与液桥拉丝
  useEffect(() => {
    const p = physRef.current;
    const nextTarget = cellCenter(activeIndex);
    if (!p.dragging && Math.abs(p.targetX - nextTarget) > 0.5) {
      p.targetX = nextTarget;
      // 给主水滴一点初速度爆发，形成拉丝瞬间
      p.leadV += (nextTarget > p.leadX ? 1 : -1) * 140;
      p.squishV = 1.6;
    }
  }, [activeIndex]);

  // 独立 60fps 物理动画循环（静止时自动降频，几乎零耗电）
  useEffect(() => {
    let rafId = 0;
    let lastTs = performance.now();

    const step = (now: number) => {
      rafId = window.requestAnimationFrame(step);
      const dt = Math.min(0.034, Math.max(0.004, (now - lastTs) / 1000));
      lastTs = now;

      const p = physRef.current;
      let dirty = false;

      if (!p.dragging) {
        // 主水滴：高弹性快弹簧（stiffness=300, damping=23）
        const fLead = (p.targetX - p.leadX) * 300 - p.leadV * 23;
        p.leadV += fLead * dt;
        p.leadX += p.leadV * dt;

        // 粘滞尾水滴：稍慢的粘稠阻尼（stiffness=135, damping=17.5），拉出清晰的水滴粘连桥！
        const fTrail = (p.leadX - p.trailX) * 135 - p.trailV * 17.5;
        p.trailV += fTrail * dt;
        p.trailX += p.trailV * dt;

        // Q 弹果冻形变阻尼
        const fSq = -p.squish * 240 - p.squishV * 16;
        p.squishV += fSq * dt;
        p.squish += p.squishV * dt;

        const moving =
          Math.abs(p.targetX - p.leadX) > 0.15 ||
          Math.abs(p.leadV) > 0.4 ||
          Math.abs(p.leadX - p.trailX) > 0.25 ||
          Math.abs(p.trailV) > 0.4 ||
          Math.abs(p.squish) > 0.002;

        if (moving) {
          dirty = true;
        } else if (
          Math.abs(p.leadX - p.targetX) > 0.001 ||
          Math.abs(p.trailX - p.targetX) > 0.001
        ) {
          p.leadX = p.targetX;
          p.trailX = p.targetX;
          p.leadV = 0;
          p.trailV = 0;
          p.squish = 0;
          p.squishV = 0;
          dirty = true;
        }
      } else {
        // 拖拽模式：尾水滴带粘滞弹性拖在手指后方，形成实时水滴拉丝！
        const fTrail = (p.leadX - p.trailX) * 90 - p.trailV * 14;
        p.trailV += fTrail * dt;
        p.trailX += p.trailV * dt;
        dirty = true;
      }

      if (dirty) {
        setRenderGeom({
          leadX: p.leadX,
          trailX: p.trailX,
          squish: p.squish,
        });
      }
    };

    rafId = window.requestAnimationFrame(step);
    return () => window.cancelAnimationFrame(rafId);
  }, []);

  const clientXToSvgX = (clientX: number): number => {
    const el = navRef.current;
    if (!el) return cellCenter(activeIndex);
    const rect = el.getBoundingClientRect();
    const innerPad = 6;
    const usableW = Math.max(1, rect.width - innerPad * 2);
    const ratio = (clientX - rect.left - innerPad) / usableW;
    return Math.max(44, Math.min(svgW - 44, ratio * svgW));
  };

  const svgXToIndex = (svgX: number): number => {
    return Math.max(0, Math.min(count - 1, Math.floor(svgX / 100)));
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const p = physRef.current;
    p.dragging = true;
    p.dragMoved = false;
    p.dragStartX = e.clientX;
    p.dragStartIdx = activeIndex;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const p = physRef.current;
    if (!p.dragging) return;
    if (Math.abs(e.clientX - p.dragStartX) > 10) {
      p.dragMoved = true;
    }
    if (!p.dragMoved) return;

    const svgX = clientXToSvgX(e.clientX);
    p.leadX = svgX;
    p.targetX = svgX;
    const idx = svgXToIndex(svgX);
    if (idx !== hoverIdx) {
      setHoverIdx(idx);
      hapticLight();
    }
  };

  const finishDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    const p = physRef.current;
    if (!p.dragging) return;
    const wasDragged = p.dragMoved;
    p.dragging = false;
    p.dragMoved = false;
    setHoverIdx(null);

    if (wasDragged) {
      const svgX = clientXToSvgX(e.clientX);
      const targetIdx = svgXToIndex(svgX);
      p.targetX = cellCenter(targetIdx);
      p.squishV = 2.0;
      const targetItem = items[targetIdx];
      if (targetItem && targetItem.id !== activeId) {
        hapticMedium();
        onSelect(targetItem.id);
      }
    } else {
      p.targetX = cellCenter(activeIndex);
    }
  };

  const geom = buildLiquidDropletPath(
    renderGeom.leadX,
    renderGeom.trailX,
    cy,
    41,
    21,
    renderGeom.squish
  );

  const highlightIdx = hoverIdx !== null ? hoverIdx : activeIndex;

  return (
    <nav className="bottom-nav-wrap">
      <div
        ref={navRef}
        className="bottom-nav"
        style={{ touchAction: 'none' }}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={finishDrag}
        onPointerCancel={finishDrag}
      >
        {/* 纯矢量 60fps 液态水滴粘连拉丝层 */}
        <svg
          className="liquid-nav-svg"
          viewBox={`0 0 ${svgW} ${svgH}`}
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id="liquidDropGrad" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="var(--neon-primary)" stopOpacity="0.24" />
              <stop offset="100%" stopColor="var(--neon-secondary)" stopOpacity="0.18" />
            </linearGradient>
            <linearGradient id="liquidDropHighlight" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.48" />
              <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
            </linearGradient>
          </defs>

          {/* 两滴水之间实时粘连的液态桥 */}
          {geom.bridgePath && (
            <path d={geom.bridgePath} fill="url(#liquidDropGrad)" />
          )}

          {/* 被离开栏位的尾随粘滞水滴 */}
          {geom.showTrail && geom.trailRx > 3 && (
            <rect
              x={renderGeom.trailX - geom.trailRx}
              y={cy - geom.trailRy}
              width={geom.trailRx * 2}
              height={geom.trailRy * 2}
              rx={geom.trailRy}
              ry={geom.trailRy}
              fill="url(#liquidDropGrad)"
            />
          )}

          {/* 主水滴（滑动方向前端饱满水滴 + 玻璃折射高光边） */}
          <rect
            x={renderGeom.leadX - geom.leadRx}
            y={cy - geom.leadRy}
            width={geom.leadRx * 2}
            height={geom.leadRy * 2}
            rx={geom.leadRy}
            ry={geom.leadRy}
            fill="url(#liquidDropGrad)"
            stroke="var(--neon-primary)"
            strokeOpacity="0.38"
            strokeWidth="1.2"
          />

          {/* 顶部水滴晶莹高光弧 */}
          <rect
            x={renderGeom.leadX - geom.leadRx * 0.68}
            y={cy - geom.leadRy + 2.5}
            width={geom.leadRx * 1.36}
            height={Math.max(4, geom.leadRy * 0.45)}
            rx={Math.max(2, geom.leadRy * 0.22)}
            fill="url(#liquidDropHighlight)"
          />
        </svg>

        {items.map((item, idx) => {
          const Icon = item.icon;
          const active = highlightIdx === idx;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                if (item.id !== activeId) {
                  hapticLight();
                  onSelect(item.id);
                } else {
                  // 点击当前栏位也给一点轻柔水滴弹动反馈
                  physRef.current.squishV = 1.4;
                  hapticLight();
                }
              }}
              className={`nav-tab-btn ${active ? 'nav-tab-btn-active' : ''}`}
              style={{
                color: active ? 'var(--neon-primary)' : 'var(--text-muted)',
              }}
            >
              <div className="relative">
                <Icon size={18} />
                {item.alertDot && (
                  <span
                    className="w-2 h-2 rounded-full absolute -top-0.5 -right-1"
                    style={{ backgroundColor: 'var(--neon-expense)' }}
                  />
                )}
              </div>
              <span className="text-[10px] font-semibold whitespace-nowrap">{item.label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
