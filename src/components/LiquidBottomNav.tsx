import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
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

function parseCssColorRgb(raw: string, fallback: [number, number, number]): [number, number, number] {
  const s = raw.trim();
  if (!s) return fallback;
  if (s.startsWith('#')) {
    let hex = s.slice(1);
    if (hex.length === 3) {
      hex = hex[0] + hex[0] + hex[1] + hex[1] + hex[2] + hex[2];
    }
    if (hex.length >= 6) {
      const n = Number.parseInt(hex.slice(0, 6), 16);
      if (!Number.isNaN(n)) {
        return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
      }
    }
  }
  const m = s.match(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i);
  if (m) {
    return [Number(m[1]), Number(m[2]), Number(m[3])];
  }
  return fallback;
}

/**
 * 硬件加速 Canvas 2D「单整体粘弹液态水滴（Single Unified Viscoelastic Droplet）」：
 * - 彻底摒弃“两个球拼一起”的割裂感，自始至终是一整滴完整、柔软、体积守恒的液态玻璃水珠！
 * - 前沿敏捷冲刺、后沿粘滞滞后：移动时整滴水柔韧拉伸、中间自然收腰、前端流线饱满满溢动感；
 * - 收口合体时：后沿带着惯性无缝追进水滴体内，因体积守恒将整滴水瞬间推得略微饱满 Q 弹鼓起再平稳归位，
 *   全程同一条 C1 连续高阶贝塞尔闭合曲线，绝对零断层、零分裂卡顿、零上下裁切！
 */
function drawUnifiedElasticDroplet(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  count: number,
  leftX: number,
  rightX: number,
  leftV: number,
  rightV: number,
  primaryRgb: [number, number, number],
  secondaryRgb: [number, number, number]
) {
  ctx.clearRect(0, 0, w, h);

  const cellW = w / count;
  const cy = h * 0.5;
  const restW = Math.max(44, cellW - 8);
  const restHalfW = restW * 0.5;
  // 留足上下安全边距，即便合体 Q 弹微鼓（+8%）也绝不触碰 Canvas 边缘裁切
  const restRy = Math.max(15.5, (h - 9) * 0.5);
  const maxSafeRy = cy - 1.6;

  // 保证物理左右顺序与最小可压缩宽度（真实液滴不可压成负宽）
  const rawLeft = Math.min(leftX, rightX);
  const rawRight = Math.max(leftX, rightX);
  const centerX = (rawLeft + rawRight) * 0.5;
  const curW = Math.max(restW * 0.82, rawRight - rawLeft);
  const xL = Math.max(1.2, centerX - curW * 0.5);
  const xR = Math.min(w - 1.2, centerX + curW * 0.5);
  const effectiveW = Math.max(restW * 0.82, xR - xL);

  // 拉伸比：1.0 = 静止；>1.0 = 移动拉伸；<1.0 = 合体挤压 Q 弹鼓起！
  const stretchRatio = effectiveW / restW;
  const centerV = (leftV + rightV) * 0.5;
  const signedVel = Math.tanh(centerV / 650);
  const speedMag = Math.abs(signedVel);

  // 真实液滴质量/面积守恒：
  // - 拉伸时(stretchRatio > 1)：整滴水纵向平滑略收细，前端略饱满于后端（动量聚在前端水头！）
  // - 合体挤压时(stretchRatio < 1)：纵向自然 Q 弹微鼓（高达 +8%），水润回弹超有弹性！
  const volumeScale = Math.pow(1 / stretchRatio, 0.34);
  const baseDynamicRy = Math.min(maxSafeRy, Math.max(restRy * 0.78, restRy * volumeScale));

  // 运动方向头部微微饱满前倾，尾部顺势拉细（仅随拉伸与速度平滑浮现，停止时严格归零 100% 对称！）
  const excessStretch = Math.max(0, stretchRatio - 1.03);
  const dirBias = signedVel * Math.min(0.14, excessStretch * 0.14 + speedMag * 0.08);
  const ryR = Math.min(maxSafeRy, baseDynamicRy * (1 + dirBias * 0.55));
  const ryL = Math.min(maxSafeRy, baseDynamicRy * (1 - dirBias * 0.55));

  // 中段腰部：拉长时自然流畅内凹收腰，合体回归 stretchRatio <= 1.03 时严格归零变平，绝不残余凹沟！
  const waistDip = Math.min(0.36, Math.pow(excessStretch, 0.92) * 0.29);
  const avgEndRy = (ryL + ryR) * 0.5;
  const ryWaist = avgEndRy * (1 - waistDip);

  // 端头圆弧深度：前端高速时微微前凸拉长（流线水滴鼻而非硬半圆！），合体挤压时饱满圆润
  const capBaseL = Math.min(effectiveW * 0.44, ryL * (1 + (signedVel < 0 ? speedMag * 0.24 : 0)));
  const capBaseR = Math.min(effectiveW * 0.44, ryR * (1 + (signedVel > 0 ? speedMag * 0.24 : 0)));
  const axL = xL + capBaseL;
  const axR = xR - capBaseR;

  // 右端头与左端头的流线系数（前冲侧略尖润流线，静止/收尾严格回归标准圆润 0.552）
  const noseR = signedVel > 0 ? speedMag * 0.72 : 0;
  const noseL = signedVel < 0 ? speedMag * 0.72 : 0;

  const drawEndCap = (
    anchorX: number,
    tipX: number,
    ry: number,
    side: 1 | -1,
    nose: number
  ) => {
    const depth = Math.abs(tipX - anchorX);
    // 0.5523 是标准圆弧贝塞尔系数；前冲时肩部拉长、尖端收窄，形成丝滑流线水头
    const shoulder = depth * (0.552 + nose * 0.24);
    const tipTanY = ry * (0.552 - nose * 0.17);
    if (side === 1) {
      ctx.bezierCurveTo(anchorX + shoulder, cy - ry, tipX, cy - tipTanY, tipX, cy);
      ctx.bezierCurveTo(tipX, cy + tipTanY, anchorX + shoulder, cy + ry, anchorX, cy + ry);
    } else {
      ctx.bezierCurveTo(anchorX - shoulder, cy + ry, tipX, cy + tipTanY, tipX, cy);
      ctx.bezierCurveTo(tipX, cy - tipTanY, anchorX - shoulder, cy - ry, anchorX, cy - ry);
    }
  };

  ctx.beginPath();
  ctx.moveTo(axL, cy - ryL);

  if (axR - axL > 4) {
    // 腰心略偏向尾随侧（真实水滴前大后小收腰美学）
    const waistRatio = 0.5 - signedVel * 0.1 * Math.min(1, excessStretch * 1.4);
    const waistX = axL + (axR - axL) * waistRatio;
    const hL = (waistX - axL) * 0.52;
    const hR = (axR - waistX) * 0.52;

    // 顶部一体平滑曲线：左肩 -> 柔韧细腰 -> 右肩（严格 C1 水平切线）
    ctx.bezierCurveTo(axL + hL, cy - ryL, waistX - hL * 0.75, cy - ryWaist, waistX, cy - ryWaist);
    ctx.bezierCurveTo(waistX + hR * 0.75, cy - ryWaist, axR - hR, cy - ryR, axR, cy - ryR);

    // 右端流体头
    drawEndCap(axR, xR, ryR, 1, noseR);

    // 底部严格对称平滑曲线：右肩 -> 柔韧细腰 -> 左肩
    ctx.bezierCurveTo(axR - hR, cy + ryR, waistX + hR * 0.75, cy + ryWaist, waistX, cy + ryWaist);
    ctx.bezierCurveTo(waistX - hL * 0.75, cy + ryWaist, axL + hL, cy + ryL, axL, cy + ryL);

    // 左端流体头
    drawEndCap(axL, xL, ryL, -1, noseL);
  } else {
    // 压缩合体态（极紧凑圆润果冻胶囊，100% 对称无接缝）
    const midX = (xL + xR) * 0.5;
    drawEndCap(midX, xR, ryR, 1, noseR);
    drawEndCap(midX, xL, ryL, -1, noseL);
  }
  ctx.closePath();

  // 液态玻璃主体渐变（随水滴自身位置动态跟随，像一颗真正会折射光的透明水珠！）
  const bodyGrad = ctx.createLinearGradient(xL, cy - restRy, xR, cy + restRy);
  bodyGrad.addColorStop(0, `rgba(${primaryRgb[0]}, ${primaryRgb[1]}, ${primaryRgb[2]}, 0.22)`);
  bodyGrad.addColorStop(0.55, `rgba(${secondaryRgb[0]}, ${secondaryRgb[1]}, ${secondaryRgb[2]}, 0.16)`);
  bodyGrad.addColorStop(1, `rgba(${primaryRgb[0]}, ${primaryRgb[1]}, ${primaryRgb[2]}, 0.20)`);
  ctx.fillStyle = bodyGrad;
  ctx.fill();

  // 内部立体流动高光（向运动前沿轻盈游动，赋予“活水”质感）
  ctx.save();
  ctx.clip();
  const focusX = centerX + signedVel * effectiveW * 0.22;
  const glowR = Math.max(restHalfW * 0.95, baseDynamicRy * 1.45);
  const innerGlow = ctx.createRadialGradient(focusX, cy - baseDynamicRy * 0.35, 2, focusX, cy, glowR);
  innerGlow.addColorStop(0, 'rgba(255, 255, 255, 0.42)');
  innerGlow.addColorStop(0.55, 'rgba(255, 255, 255, 0.08)');
  innerGlow.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = innerGlow;
  ctx.fillRect(xL - 2, cy - maxSafeRy - 2, effectiveW + 4, (maxSafeRy + 2) * 2);
  ctx.restore();

  // 细腻水膜外轮廓描边
  ctx.lineWidth = 1.15;
  ctx.strokeStyle = `rgba(${primaryRgb[0]}, ${primaryRgb[1]}, ${primaryRgb[2]}, 0.36)`;
  ctx.stroke();

  // 顶部月牙玻璃反光条（严格贴合当前水滴形态，静止 100% 对称）
  const glossW = Math.max(18, Math.min(effectiveW * 0.56, restW * 0.72));
  const glossH = Math.max(3.2, avgEndRy * 0.26);
  const glossCx = centerX + signedVel * Math.min(10, effectiveW * 0.12);
  const glossTopRy = Math.min(ryWaist, avgEndRy);
  const glossCy = cy - glossTopRy + 2.5 + glossH * 0.5;
  const gr = glossH * 0.5;
  const gxL = glossCx - glossW * 0.5;
  const gxR = glossCx + glossW * 0.5;
  const gyT = glossCy - gr;
  const gyB = glossCy + gr;

  const glossGrad = ctx.createLinearGradient(0, gyT, 0, gyB);
  glossGrad.addColorStop(0, 'rgba(255, 255, 255, 0.58)');
  glossGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');

  ctx.beginPath();
  ctx.moveTo(gxL + gr, gyT);
  ctx.lineTo(gxR - gr, gyT);
  ctx.arcTo(gxR, gyT, gxR, glossCy, gr);
  ctx.arcTo(gxR, gyB, gxR - gr, gyB, gr);
  ctx.lineTo(gxL + gr, gyB);
  ctx.arcTo(gxL, gyB, gxL, glossCy, gr);
  ctx.arcTo(gxL, gyT, gxL + gr, gyT, gr);
  ctx.closePath();
  ctx.fillStyle = glossGrad;
  ctx.fill();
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
  const activeIndexRef = useRef(activeIndex);
  activeIndexRef.current = activeIndex;

  const navRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const boxSizeRef = useRef({ w: 360, h: 52, dpr: 2 });
  const colorsRef = useRef<{
    primary: [number, number, number];
    secondary: [number, number, number];
  }>({
    primary: [79, 70, 229],
    secondary: [6, 182, 212],
  });

  const cellCenter = useCallback(
    (idx: number, w = boxSizeRef.current.w) => ((idx + 0.5) * w) / count,
    [count]
  );

  const restHalfWidth = useCallback(
    (w = boxSizeRef.current.w) => Math.max(22, (w / count - 8) * 0.5),
    [count]
  );

  const initCenter = cellCenter(activeIndex, 360);
  const initHalfW = restHalfWidth(360);

  // 单整体粘弹液滴的双边缘物理状态：leftX / rightX 各自带独立速度，一拉一合行云流水！
  const physRef = useRef({
    leftX: initCenter - initHalfW,
    leftV: 0,
    rightX: initCenter + initHalfW,
    rightV: 0,
    targetCenter: initCenter,
    moveDir: 0 as -1 | 0 | 1,
    dragging: false,
    dragStartX: 0,
    dragMoved: false,
    dragTargetCenter: initCenter,
    rafId: 0,
    lastTs: 0,
  });

  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const syncThemeColors = useCallback(() => {
    if (typeof window === 'undefined') return;
    const cs = window.getComputedStyle(document.documentElement);
    colorsRef.current = {
      primary: parseCssColorRgb(cs.getPropertyValue('--neon-primary'), [79, 70, 229]),
      secondary: parseCssColorRgb(cs.getPropertyValue('--neon-secondary'), [6, 182, 212]),
    };
  }, []);

  const paintCanvasNow = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const { w, h, dpr } = boxSizeRef.current;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const p = physRef.current;
    drawUnifiedElasticDroplet(
      ctx,
      w,
      h,
      count,
      p.leftX,
      p.rightX,
      p.leftV,
      p.rightV,
      colorsRef.current.primary,
      colorsRef.current.secondary
    );
  }, [count]);

  const startLoop = useCallback(() => {
    const p = physRef.current;
    if (p.rafId) return;
    p.lastTs = performance.now();

    const tick = (now: number) => {
      const rawDt = Math.min(0.064, Math.max(0.001, (now - p.lastTs) / 1000));
      p.lastTs = now;
      const subStep = 0.004;
      let remain = rawDt;

      const halfW = restHalfWidth();

      while (remain > 0.0001) {
        const dt = remain > subStep ? subStep : remain;
        remain -= dt;

        const goalCenter = p.dragging ? p.dragTargetCenter : p.targetCenter;
        const targetL = goalCenter - halfW;
        const targetR = goalCenter + halfW;

        const curCenter = (p.leftX + p.rightX) * 0.5;
        const dir =
          Math.abs(goalCenter - curCenter) > 1.5
            ? goalCenter > curCenter
              ? 1
              : -1
            : p.moveDir;

        // 灵魂所在：前沿弹簧干脆敏捷先飞出去，后沿弹簧柔韧滞后粘连跟上，抵达时自然压缩弹回一体！
        let kL: number;
        let dL: number;
        let kR: number;
        let dR: number;

        if (p.dragging) {
          // 手指拖动模式：前沿紧贴手指，后沿自带拉丝阻尼跟随，手指一停水珠立刻 Q 弹收拢！
          if (dir >= 0) {
            kR = 540;
            dR = 36;
            kL = 175;
            dL = 21;
          } else {
            kL = 540;
            dL = 36;
            kR = 175;
            dR = 21;
          }
        } else {
          // 点击切换模式：
          // - 前沿刚度高(460)微过冲，瞬间动起来；
          // - 后沿刚度柔和(185)略低阻尼(19.5)，带着饱满惯性追进前沿完成“咕咚”果冻合体回弹！
          if (dir > 0) {
            kR = 460;
            dR = 29;
            kL = 185;
            dL = 19.5;
          } else if (dir < 0) {
            kL = 460;
            dL = 29;
            kR = 185;
            dR = 19.5;
          } else {
            kL = 340;
            dL = 25;
            kR = 340;
            dR = 25;
          }
        }

        const fL = (targetL - p.leftX) * kL - p.leftV * dL;
        const fR = (targetR - p.rightX) * kR - p.rightV * dR;

        p.leftV += fL * dt;
        p.leftX += p.leftV * dt;
        p.rightV += fR * dt;
        p.rightX += p.rightV * dt;

        // 防止极端快速反向连点导致左右边缘交叉（真实液滴保持最小厚度并把多余动量传递给整滴）
        const minSpan = halfW * 1.66;
        if (p.rightX - p.leftX < minSpan) {
          const mid = (p.leftX + p.rightX) * 0.5;
          p.leftX = mid - minSpan * 0.5;
          p.rightX = mid + minSpan * 0.5;
          const avgV = (p.leftV + p.rightV) * 0.5;
          p.leftV = avgV;
          p.rightV = avgV;
        }
      }

      const targetL = (p.dragging ? p.dragTargetCenter : p.targetCenter) - halfW;
      const targetR = (p.dragging ? p.dragTargetCenter : p.targetCenter) + halfW;

      let keepRunning = false;
      if (!p.dragging) {
        const moving =
          Math.abs(targetL - p.leftX) > 0.08 ||
          Math.abs(targetR - p.rightX) > 0.08 ||
          Math.abs(p.leftV) > 0.35 ||
          Math.abs(p.rightV) > 0.35;
        if (moving) {
          keepRunning = true;
        } else {
          p.leftX = targetL;
          p.rightX = targetR;
          p.leftV = 0;
          p.rightV = 0;
          p.moveDir = 0;
        }
      } else {
        keepRunning = true;
      }

      paintCanvasNow();

      if (keepRunning) {
        p.rafId = window.requestAnimationFrame(tick);
      } else {
        p.rafId = 0;
      }
    };

    p.rafId = window.requestAnimationFrame(tick);
  }, [paintCanvasNow, restHalfWidth]);

  useEffect(() => {
    const el = navRef.current;
    const canvas = canvasRef.current;
    if (!el || !canvas) return;

    const measure = () => {
      const rect = el.getBoundingClientRect();
      const innerW = Math.max(200, Math.round(rect.width - 12));
      const innerH = Math.max(44, Math.round(rect.height - 12));
      const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
      const changed =
        boxSizeRef.current.w !== innerW ||
        boxSizeRef.current.h !== innerH ||
        boxSizeRef.current.dpr !== dpr;

      if (changed) {
        boxSizeRef.current = { w: innerW, h: innerH, dpr };
        canvas.width = Math.round(innerW * dpr);
        canvas.height = Math.round(innerH * dpr);
        const cx = cellCenter(activeIndexRef.current, innerW);
        const hw = restHalfWidth(innerW);
        const p = physRef.current;
        p.leftX = cx - hw;
        p.rightX = cx + hw;
        p.targetCenter = cx;
        p.dragTargetCenter = cx;
        p.leftV = 0;
        p.rightV = 0;
        p.moveDir = 0;
      }
      syncThemeColors();
      paintCanvasNow();
    };

    measure();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null;
    ro?.observe(el);
    window.addEventListener('resize', measure);

    const mo =
      typeof MutationObserver !== 'undefined'
        ? new MutationObserver(() => {
            syncThemeColors();
            paintCanvasNow();
          })
        : null;
    mo?.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['style', 'data-theme', 'data-glow'],
    });

    return () => {
      ro?.disconnect();
      mo?.disconnect();
      window.removeEventListener('resize', measure);
      if (physRef.current.rafId) {
        window.cancelAnimationFrame(physRef.current.rafId);
        physRef.current.rafId = 0;
      }
    };
  }, [cellCenter, paintCanvasNow, restHalfWidth, syncThemeColors]);

  useLayoutEffect(() => {
    syncThemeColors();
    paintCanvasNow();
  }, [paintCanvasNow, syncThemeColors]);

  useEffect(() => {
    const p = physRef.current;
    const nextCenter = cellCenter(activeIndex);
    if (!p.dragging) {
      const curCenter = (p.leftX + p.rightX) * 0.5;
      if (Math.abs(nextCenter - curCenter) > 0.5) {
        p.moveDir = nextCenter > curCenter ? 1 : -1;
      }
      p.targetCenter = nextCenter;
      const hw = restHalfWidth();
      const needsAnim =
        Math.abs(p.leftX - (nextCenter - hw)) > 0.25 ||
        Math.abs(p.rightX - (nextCenter + hw)) > 0.25;
      if (needsAnim) {
        startLoop();
      } else {
        paintCanvasNow();
      }
    }
  }, [activeIndex, cellCenter, paintCanvasNow, restHalfWidth, startLoop]);

  const clientXToLocalX = (clientX: number): number => {
    const el = navRef.current;
    const w = boxSizeRef.current.w;
    if (!el) return cellCenter(activeIndex, w);
    const rect = el.getBoundingClientRect();
    const pad = 6;
    const x = clientX - rect.left - pad;
    const margin = restHalfWidth(w) + 2;
    return Math.max(margin, Math.min(w - margin, x));
  };

  const localXToIndex = (x: number): number => {
    const w = boxSizeRef.current.w;
    return Math.max(0, Math.min(count - 1, Math.floor((x / w) * count)));
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const p = physRef.current;
    p.dragging = true;
    p.dragMoved = false;
    p.dragStartX = e.clientX;
    p.dragTargetCenter = (p.leftX + p.rightX) * 0.5;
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

    const x = clientXToLocalX(e.clientX);
    const curCenter = (p.leftX + p.rightX) * 0.5;
    if (Math.abs(x - curCenter) > 1) {
      p.moveDir = x > curCenter ? 1 : -1;
    }
    p.dragTargetCenter = x;
    startLoop();
    const idx = localXToIndex(x);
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
      const x = clientXToLocalX(e.clientX);
      const targetIdx = localXToIndex(x);
      const nextCenter = cellCenter(targetIdx);
      const curCenter = (p.leftX + p.rightX) * 0.5;
      p.moveDir = nextCenter >= curCenter ? 1 : -1;
      p.targetCenter = nextCenter;
      startLoop();
      const targetItem = items[targetIdx];
      if (targetItem && targetItem.id !== activeId) {
        hapticMedium();
        onSelect(targetItem.id);
      }
    }
  };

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
        <canvas ref={canvasRef} className="liquid-nav-canvas" aria-hidden="true" />

        {items.map((item, idx) => {
          const Icon = item.icon;
          const active = highlightIdx === idx;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                if (item.id !== activeId) {
                  const p = physRef.current;
                  const nextCenter = cellCenter(idx);
                  const curCenter = (p.leftX + p.rightX) * 0.5;
                  p.moveDir = nextCenter >= curCenter ? 1 : -1;
                  p.targetCenter = nextCenter;
                  startLoop();
                  hapticLight();
                  onSelect(item.id);
                } else {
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
