/**
 * 轻量级触觉微震动反馈工具（零外部依赖，兼容 Android WebView 与浏览器）
 */

function canVibrate(): boolean {
  return typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';
}

/** 极轻点按/切换反馈（8ms 清脆微震） */
export function hapticLight(): void {
  if (!canVibrate()) return;
  try {
    navigator.vibrate(8);
  } catch {
    // ignore
  }
}

/** 中等确认/拖拽吸附反馈（14ms） */
export function hapticMedium(): void {
  if (!canVibrate()) return;
  try {
    navigator.vibrate(14);
  } catch {
    // ignore
  }
}

/** 完成/入账/投喂成功双脉冲反馈 */
export function hapticSuccess(): void {
  if (!canVibrate()) return;
  try {
    navigator.vibrate([10, 28, 14]);
  } catch {
    // ignore
  }
}
