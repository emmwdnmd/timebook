/**
 * 轻量级跨平台触觉微震动反馈工具：
 * - iPhone / iPad 原生端：走 Taptic Engine 线性马达（UIImpactFeedbackGenerator / UINotificationFeedbackGenerator）
 * - Android / 浏览器端：走 navigator.vibrate
 */
import { isIOSNative, triggerNativeHaptic } from './nativeBridge';

function canVibrate(): boolean {
  return typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';
}

/** 极轻点按/切换反馈（8ms 清脆微震 / iOS Light Impact） */
export function hapticLight(): void {
  if (isIOSNative()) {
    triggerNativeHaptic('light');
    return;
  }
  if (!canVibrate()) return;
  try {
    navigator.vibrate(8);
  } catch {
    // ignore
  }
}

/** 中等确认/拖拽吸附反馈（14ms / iOS Medium Impact） */
export function hapticMedium(): void {
  if (isIOSNative()) {
    triggerNativeHaptic('medium');
    return;
  }
  if (!canVibrate()) return;
  try {
    navigator.vibrate(14);
  } catch {
    // ignore
  }
}

/** 完成/入账/投喂成功双脉冲反馈（iOS Success Notification） */
export function hapticSuccess(): void {
  if (isIOSNative()) {
    triggerNativeHaptic('success');
    return;
  }
  if (!canVibrate()) return;
  try {
    navigator.vibrate([10, 28, 14]);
  } catch {
    // ignore
  }
}
