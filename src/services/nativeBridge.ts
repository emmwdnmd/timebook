import { Capacitor, registerPlugin } from '@capacitor/core';
import { App as CapApp } from '@capacitor/app';
import {
  LanPeerDevice,
  NativePermissionStatus,
  RawCapturedEvent,
  TransactionType,
} from '../types/ledger';

interface AutoLedgerPluginInterface {
  getPermissionStatus(): Promise<{
    notificationListenerEnabled: boolean;
    smsPermissionGranted: boolean;
    mediaImagesPermissionGranted: boolean;
    ignoringBatteryOptimizations: boolean;
    overlayPermissionGranted: boolean;
  }>;
  openNotificationListenerSettings(): Promise<void>;
  requestSmsPermissions(): Promise<{ granted: boolean }>;
  requestMediaImagesPermission(): Promise<{ granted: boolean }>;
  openOverlaySettings(): Promise<void>;
  openAppDetailsSettings(): Promise<void>;
  requestIgnoreBatteryOptimizations(): Promise<void>;
  scanRecentSms(options: { days: number }): Promise<{ events: RawCapturedEvent[] }>;
  openSmsMessage(options: {
    sender?: string;
    threadId?: string;
    rawText?: string;
    timestamp?: number;
  }): Promise<{ opened: boolean; sender?: string }>;
  consumePendingEvents(): Promise<{ events: RawCapturedEvent[] }>;
  checkBiometricAvailable(): Promise<{ available: boolean; statusText: string }>;
  authenticateBiometric(options: {
    title?: string;
    subtitle?: string;
  }): Promise<{ authenticated: boolean; error?: string }>;
  // 原生 HTTPS POST（绕过 Android WebView CORS 跨域限制，彻底打通智谱/通义/Kimi/DeepSeek）
  httpPostJson(options: {
    url: string;
    headers?: Record<string, string>;
    body: string;
    timeoutMs?: number;
  }): Promise<{ status: number; body: string }>;
  // 三指截屏自动识账 + 顶部审核弹窗配置 + 用户常用分类目录同步
  setCaptureConfig(options: {
    floatingEnabled: boolean;
    screenshotWatchEnabled: boolean;
    deleteScreenshotDefault: boolean;
    zhipuApiKey?: string;
    expenseCategoriesJson?: string;
    incomeCategoriesJson?: string;
  }): Promise<void>;
  triggerFloatingCaptureNow(): Promise<void>;
  scanLatestScreenshotNow(): Promise<void>;
  requestPostNotificationPermission(): Promise<{ granted: boolean }>;
  scheduleReminder(options: {
    id: string;
    title: string;
    body: string;
    triggerAtMs: number;
    isAlarm: boolean;
  }): Promise<{ scheduled: boolean }>;
  cancelReminder(options: { id: string }): Promise<void>;
  // 局域网免服务器同步与邀请接口
  startLanServer(options: {
    mode: 'sync' | 'invite';
    deviceName: string;
    groupId: string;
    groupSecret: string;
    invitePin?: string;
    invitePayloadJson?: string;
    syncPayloadJson?: string;
  }): Promise<{ port: number; localIp: string }>;
  stopLanServer(): Promise<void>;
  discoverLanPeers(options: { timeoutMs?: number }): Promise<{ peers: LanPeerDevice[] }>;
  consumeLanIncomingSync(): Promise<{ batches: Array<{ groupId: string; payloadJson: string }> }>;
}

const AutoLedger = registerPlugin<AutoLedgerPluginInterface>('AutoLedger');

export interface ShortcutTransactionPayload {
  amount: number;
  type: TransactionType;
  merchant: string;
  accountName?: string;
  categoryName?: string;
  note?: string;
  timestamp: number;
}

export function isAndroidNative(): boolean {
  return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
}

export function isIOSNative(): boolean {
  return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'ios';
}

export async function getNativePermissionStatus(): Promise<NativePermissionStatus> {
  if (!isAndroidNative()) {
    return {
      isNativeAndroid: false,
      isNativeIOS: isIOSNative(),
      notificationListenerEnabled: false,
      smsPermissionGranted: false,
      mediaImagesPermissionGranted: false,
      ignoringBatteryOptimizations: false,
      overlayPermissionGranted: false,
    };
  }

  try {
    const res = await AutoLedger.getPermissionStatus();
    return {
      isNativeAndroid: true,
      isNativeIOS: false,
      ...res,
    };
  } catch {
    return {
      isNativeAndroid: true,
      isNativeIOS: false,
      notificationListenerEnabled: false,
      smsPermissionGranted: false,
      mediaImagesPermissionGranted: false,
      ignoringBatteryOptimizations: false,
      overlayPermissionGranted: false,
    };
  }
}

export async function openNotificationSettings(): Promise<void> {
  if (isAndroidNative()) await AutoLedger.openNotificationListenerSettings();
}

export async function requestSmsPermission(): Promise<boolean> {
  if (!isAndroidNative()) return false;
  const res = await AutoLedger.requestSmsPermissions();
  return Boolean(res?.granted);
}

export async function requestMediaImagesPermission(): Promise<boolean> {
  if (!isAndroidNative()) return false;
  const res = await AutoLedger.requestMediaImagesPermission();
  return Boolean(res?.granted);
}

export async function openOverlaySettings(): Promise<void> {
  if (isAndroidNative()) await AutoLedger.openOverlaySettings();
}

export async function openAppDetailsSettings(): Promise<void> {
  if (isAndroidNative()) await AutoLedger.openAppDetailsSettings();
}

export async function requestIgnoreBatteryOptimizations(): Promise<void> {
  if (isAndroidNative()) await AutoLedger.requestIgnoreBatteryOptimizations();
}

export async function scanRecentSmsNative(days: number): Promise<RawCapturedEvent[]> {
  if (!isAndroidNative()) return [];
  const res = await AutoLedger.scanRecentSms({ days });
  return Array.isArray(res?.events) ? res.events : [];
}

/**
 * 一键跳转到手机系统短信 App 对应的原短信会话（支持 iQOO/安卓原生反查发件人，以及 iOS sms: 协议）
 */
export async function openSourceSmsNative(options: {
  sender?: string;
  threadId?: string;
  rawText?: string;
  timestamp?: number;
}): Promise<{ opened: boolean; sender?: string }> {
  if (isAndroidNative()) {
    try {
      return await AutoLedger.openSmsMessage(options);
    } catch {
      return { opened: false };
    }
  }
  if (options.sender && typeof window !== 'undefined') {
    window.location.href = `sms:${encodeURIComponent(options.sender)}`;
    return { opened: true, sender: options.sender };
  }
  return { opened: false };
}

export async function consumePendingNativeEvents(): Promise<RawCapturedEvent[]> {
  if (!isAndroidNative()) return [];
  try {
    const res = await AutoLedger.consumePendingEvents();
    return Array.isArray(res?.events) ? res.events : [];
  } catch {
    return [];
  }
}

export async function checkBiometricSupport(): Promise<{
  available: boolean;
  statusText: string;
}> {
  if (!isAndroidNative()) {
    return {
      available: false,
      statusText: isIOSNative()
        ? '请在 iOS 原生工程中配置 Face ID / Touch ID'
        : '当前为浏览器预览环境，安装至安卓手机后可使用硬件指纹识别',
    };
  }
  try {
    return await AutoLedger.checkBiometricAvailable();
  } catch {
    return { available: false, statusText: '无法检测设备指纹硬件' };
  }
}

export async function authenticateWithBiometric(
  title = '验证本人身份',
  subtitle = '请验证指纹以进入时光记本'
): Promise<{ authenticated: boolean; error?: string }> {
  if (!isAndroidNative()) {
    return { authenticated: false, error: '当前非安卓原生真机环境，无法调起指纹硬件' };
  }
  try {
    return await AutoLedger.authenticateBiometric({ title, subtitle });
  } catch (err) {
    return {
      authenticated: false,
      error: err instanceof Error ? err.message : '指纹验证取消或失败',
    };
  }
}

/**
 * 统一跨平台 POST JSON：Android 原生走 HttpURLConnection（无 CORS 限制），浏览器走 fetch
 */
export async function nativeHttpPostJson(
  url: string,
  headers: Record<string, string>,
  payload: unknown,
  timeoutMs = 45_000
): Promise<{ status: number; body: string }> {
  const bodyStr = JSON.stringify(payload);
  if (isAndroidNative()) {
    return AutoLedger.httpPostJson({
      url,
      headers,
      body: bodyStr,
      timeoutMs,
    });
  }

  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...headers,
    },
    body: bodyStr,
  });
  const text = await res.text();
  return { status: res.status, body: text };
}

export async function syncCaptureConfig(options: {
  floatingEnabled: boolean;
  screenshotWatchEnabled: boolean;
  deleteScreenshotDefault: boolean;
  zhipuApiKey?: string;
  expenseCategoriesJson?: string;
  incomeCategoriesJson?: string;
}): Promise<void> {
  if (!isAndroidNative()) return;
  try {
    await AutoLedger.setCaptureConfig(options);
  } catch {
    // ignore
  }
}

export async function scanLatestScreenshotNow(): Promise<void> {
  if (!isAndroidNative()) return;
  await AutoLedger.scanLatestScreenshotNow();
}

/**
 * 计算日程提醒触发毫秒时间戳（YYYY-MM-DD + HH:mm - 提前分钟数）
 */
export function computeScheduleTriggerAtMs(
  dateKey: string,
  timeStr: string,
  remindBeforeMinutes = 0
): number {
  const [y, m, d] = dateKey.split('-').map((n) => Number.parseInt(n, 10));
  const [hh, mm] = (timeStr || '09:00').split(':').map((n) => Number.parseInt(n, 10));
  if (!y || !m || !d) return 0;
  const target = new Date(
    y,
    m - 1,
    d,
    Number.isFinite(hh) ? hh : 9,
    Number.isFinite(mm) ? mm : 0,
    0,
    0
  ).getTime();
  return target - Math.max(0, remindBeforeMinutes) * 60_000;
}

export async function requestPostNotificationPermissionNative(): Promise<boolean> {
  if (!isAndroidNative()) return true;
  try {
    const res = await AutoLedger.requestPostNotificationPermission();
    return Boolean(res?.granted);
  } catch {
    return false;
  }
}

export async function scheduleReminderNative(options: {
  id: string;
  title: string;
  body: string;
  triggerAtMs: number;
  isAlarm: boolean;
}): Promise<boolean> {
  if (options.triggerAtMs <= Date.now() + 1000) return false;
  if (!isAndroidNative()) return true;
  try {
    const res = await AutoLedger.scheduleReminder(options);
    return Boolean(res?.scheduled);
  } catch {
    return false;
  }
}

export async function cancelReminderNative(id: string): Promise<void> {
  if (!isAndroidNative()) return;
  try {
    await AutoLedger.cancelReminder({ id });
  } catch {
    // ignore
  }
}

export async function startNativeLanServer(options: {
  mode: 'sync' | 'invite';
  deviceName: string;
  groupId: string;
  groupSecret: string;
  invitePin?: string;
  invitePayloadJson?: string;
  syncPayloadJson?: string;
}): Promise<{ port: number; localIp: string }> {
  if (!isAndroidNative()) {
    throw new Error('局域网实时发现与互相同步需要在安卓真机上运行');
  }
  return AutoLedger.startLanServer(options);
}

export async function stopNativeLanServer(): Promise<void> {
  if (!isAndroidNative()) return;
  try {
    await AutoLedger.stopLanServer();
  } catch {
    // ignore
  }
}

export async function discoverNativeLanPeers(timeoutMs = 3500): Promise<LanPeerDevice[]> {
  if (!isAndroidNative()) return [];
  const res = await AutoLedger.discoverLanPeers({ timeoutMs });
  return Array.isArray(res?.peers) ? res.peers : [];
}

export async function consumeNativeLanIncomingSync(): Promise<
  Array<{ groupId: string; payloadJson: string }>
> {
  if (!isAndroidNative()) return [];
  try {
    const res = await AutoLedger.consumeLanIncomingSync();
    return Array.isArray(res?.batches) ? res.batches : [];
  } catch {
    return [];
  }
}

export function parseDeepLinkUrl(urlStr: string): ShortcutTransactionPayload | null {
  try {
    const url = new URL(urlStr);
    if (url.protocol !== 'neonledger:' && !url.pathname.includes('add')) {
      return null;
    }
    const params = url.searchParams;
    const rawAmt = (params.get('amount') || '').replace(/[^\d.]/g, '');
    const amount = Number.parseFloat(rawAmt);
    if (!Number.isFinite(amount) || amount <= 0) return null;

    const rawType = (params.get('type') || 'expense').toLowerCase();
    const type: TransactionType =
      rawType === 'income' || rawType === '收入' ? 'income' : 'expense';

    return {
      amount: Math.round(amount * 100) / 100,
      type,
      merchant: (params.get('merchant') || params.get('title') || '快捷指令记账').trim(),
      accountName: params.get('account') || undefined,
      categoryName: params.get('category') || undefined,
      note: params.get('note') || '来自快捷指令自动记录',
      timestamp: Date.now(),
    };
  } catch {
    return null;
  }
}

export function bindNativeLifecycleListeners(handlers: {
  onResume: () => void;
  onShortcutPayload: (payload: ShortcutTransactionPayload) => void;
}): () => void {
  const cleanups: Array<() => void> = [];

  if (typeof window !== 'undefined' && window.location.search.includes('amount=')) {
    const payload = parseDeepLinkUrl(window.location.href);
    if (payload) {
      handlers.onShortcutPayload(payload);
      window.history.replaceState({}, '', window.location.pathname);
    }
  }

  const onVis = () => {
    if (document.visibilityState === 'visible') {
      handlers.onResume();
    }
  };
  document.addEventListener('visibilitychange', onVis);
  cleanups.push(() => document.removeEventListener('visibilitychange', onVis));

  if (Capacitor.isNativePlatform()) {
    CapApp.addListener('appStateChange', ({ isActive }) => {
      if (isActive) handlers.onResume();
    }).then((h) => cleanups.push(() => h.remove()));

    CapApp.addListener('appUrlOpen', ({ url }) => {
      const payload = parseDeepLinkUrl(url);
      if (payload) handlers.onShortcutPayload(payload);
    }).then((h) => cleanups.push(() => h.remove()));
  }

  return () => {
    cleanups.forEach((fn) => fn());
  };
}
