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
    mediaImagesPartialOnly?: boolean;
    ignoringBatteryOptimizations: boolean;
    overlayPermissionGranted: boolean;
    deviceManufacturer?: string;
    deviceBrand?: string;
    sdkInt?: number;
  }>;
  openNotificationListenerSettings(): Promise<void>;
  requestSmsPermissions(): Promise<{ granted: boolean }>;
  requestMediaImagesPermission(): Promise<{ granted: boolean }>;
  openOverlaySettings(): Promise<void>;
  openAppDetailsSettings(): Promise<void>;
  requestIgnoreBatteryOptimizations(): Promise<void>;
  scanRecentSms(options: {
    days?: number;
    startMs?: number;
    endMs?: number;
  }): Promise<{ events: RawCapturedEvent[] }>;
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
  httpGetText(options: {
    url: string;
    timeoutMs?: number;
  }): Promise<{ status: number; body: string }>;
  openExternalUrl(options: { url: string }): Promise<{ opened: boolean }>;
  canInstallPackages(): Promise<{ granted: boolean }>;
  openInstallPermissionSettings(): Promise<{ opened: boolean }>;
  downloadApkUpdate(options: {
    urls: string[];
    labels?: string[];
    fileName: string;
    expectedSha256?: string;
    expectedSize?: number;
  }): Promise<{
    downloaded: boolean;
    filePath: string;
    sha256: string;
    nodeLabel: string;
    bytes: number;
  }>;
  cancelApkDownload(): Promise<void>;
  installDownloadedApk(options: { filePath: string }): Promise<{
    started: boolean;
    needsPermission: boolean;
  }>;
  saveImageToGallery(options: {
    base64Data: string;
    fileName: string;
  }): Promise<{ saved: boolean; path?: string }>;
  saveDocumentToDownloads(options: {
    fileName: string;
    contentBase64: string;
    mimeType: string;
  }): Promise<{ saved: boolean; path?: string }>;
  printDiaryImages(options: {
    imagesBase64: string[];
    jobName: string;
    paperSize?: string;
  }): Promise<{ started: boolean }>;
  // iPhone Taptic Engine 线性马达微震动反馈
  hapticImpact(options: { style: 'light' | 'medium' | 'success' }): Promise<void>;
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
  getCaptureDiagnostics(): Promise<{
    serviceRunning: boolean;
    watchedDirsCount: number;
    mediaObserverActive: boolean;
    screenshotWatchEnabled: boolean;
    hasMediaPermission: boolean;
    hasOverlayPermission: boolean;
    logs: string[];
  }>;
  addListener(
    eventName: 'nativeEventEnqueued',
    listenerFunc: (data: { timestamp: number }) => void
  ): Promise<{ remove: () => Promise<void> }>;
  addListener(
    eventName: 'apkDownloadProgress',
    listenerFunc: (data: ApkDownloadProgressEvent) => void
  ): Promise<{ remove: () => Promise<void> }>;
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

export interface ApkDownloadProgressEvent {
  phase: 'connecting' | 'switching' | 'downloading' | 'verifying' | 'done';
  percent: number;
  downloadedBytes: number;
  totalBytes: number;
  speedBytesPerSec: number;
  nodeIndex: number;
  nodeCount: number;
  nodeLabel: string;
}

export interface ShortcutTransactionPayload {
  amount: number;
  type: TransactionType;
  merchant: string;
  accountName?: string;
  categoryName?: string;
  note?: string;
  timestamp: number;
}

export type ShortcutActionPayload =
  | { kind: 'add'; payload: ShortcutTransactionPayload }
  | { kind: 'scan_latest' }
  | { kind: 'ocr_text'; text: string; sourceLabel?: string };

export function isAndroidNative(): boolean {
  return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
}

export function isIOSNative(): boolean {
  return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'ios';
}

export function isNativeMobile(): boolean {
  return isAndroidNative() || isIOSNative();
}

export function triggerNativeHaptic(style: 'light' | 'medium' | 'success'): void {
  if (!isIOSNative()) return;
  AutoLedger.hapticImpact({ style }).catch(() => {});
}

export async function getNativePermissionStatus(): Promise<NativePermissionStatus> {
  if (!isNativeMobile()) {
    return {
      isNativeAndroid: false,
      isNativeIOS: false,
      notificationListenerEnabled: false,
      smsPermissionGranted: false,
      mediaImagesPermissionGranted: false,
      mediaImagesPartialOnly: false,
      ignoringBatteryOptimizations: false,
      overlayPermissionGranted: false,
    };
  }

  const nativeAndroid = isAndroidNative();
  const nativeIOS = isIOSNative();
  try {
    const res = await AutoLedger.getPermissionStatus();
    return {
      isNativeAndroid: nativeAndroid,
      isNativeIOS: nativeIOS,
      ...res,
    };
  } catch {
    return {
      isNativeAndroid: nativeAndroid,
      isNativeIOS: nativeIOS,
      notificationListenerEnabled: false,
      smsPermissionGranted: false,
      mediaImagesPermissionGranted: false,
      mediaImagesPartialOnly: false,
      ignoringBatteryOptimizations: nativeIOS,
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
  if (!isNativeMobile()) return false;
  const res = await AutoLedger.requestMediaImagesPermission();
  return Boolean(res?.granted);
}

export async function openOverlaySettings(): Promise<void> {
  if (isAndroidNative()) await AutoLedger.openOverlaySettings();
}

export async function openAppDetailsSettings(): Promise<void> {
  if (isNativeMobile()) await AutoLedger.openAppDetailsSettings();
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
 * 精准按自定义起止日期（本地时间 YYYY-MM-DD 00:00:00 ~ YYYY-MM-DD 23:59:59.999）扫描短信，
 * 避免把已平掉的古早旧短信重新刷入账本！
 */
export function dateRangeKeysToMs(
  startDateKey: string,
  endDateKey: string
): { startMs: number; endMs: number; normalizedStart: string; normalizedEnd: string } {
  const [sKey, eKey] =
    startDateKey <= endDateKey ? [startDateKey, endDateKey] : [endDateKey, startDateKey];
  const parseParts = (k: string) => {
    const [y, m, d] = k.split('-').map((n) => Number.parseInt(n, 10));
    return { y: y || 2026, m: m || 1, d: d || 1 };
  };
  const sp = parseParts(sKey);
  const ep = parseParts(eKey);
  const startMs = new Date(sp.y, sp.m - 1, sp.d, 0, 0, 0, 0).getTime();
  const endMs = new Date(ep.y, ep.m - 1, ep.d, 23, 59, 59, 999).getTime();
  return { startMs, endMs, normalizedStart: sKey, normalizedEnd: eKey };
}

export async function scanSmsInRangeNative(
  startDateKey: string,
  endDateKey: string
): Promise<RawCapturedEvent[]> {
  if (!isAndroidNative()) return [];
  const { startMs, endMs } = dateRangeKeysToMs(startDateKey, endDateKey);
  const res = await AutoLedger.scanRecentSms({ startMs, endMs });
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
  if (isNativeMobile()) {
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
  if (!isNativeMobile()) return [];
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
  if (!isNativeMobile()) {
    return {
      available: false,
      statusText: '当前为浏览器预览环境，安装至 iPhone 或安卓手机后可使用面容 ID / 指纹识别',
    };
  }
  try {
    return await AutoLedger.checkBiometricAvailable();
  } catch {
    return {
      available: false,
      statusText: isIOSNative() ? '无法检测面容 ID / 触控 ID 硬件' : '无法检测设备指纹硬件',
    };
  }
}

export async function authenticateWithBiometric(
  title = '验证本人身份',
  subtitle?: string
): Promise<{ authenticated: boolean; error?: string }> {
  const defaultSub = isIOSNative()
    ? '请验证面容 ID 或触控 ID 以进入时光记本'
    : '请验证指纹以进入时光记本';
  if (!isNativeMobile()) {
    return { authenticated: false, error: '当前非原生手机环境，无法调起生物识别硬件' };
  }
  try {
    return await AutoLedger.authenticateBiometric({
      title,
      subtitle: subtitle || defaultSub,
    });
  } catch (err) {
    return {
      authenticated: false,
      error: err instanceof Error ? err.message : '生物识别验证取消或失败',
    };
  }
}

/**
 * 统一跨平台 POST JSON：Android/iOS 原生走系统网络层（彻底绕过 WebView CORS），浏览器走 fetch
 */
export async function nativeHttpPostJson(
  url: string,
  headers: Record<string, string>,
  payload: unknown,
  timeoutMs = 45_000
): Promise<{ status: number; body: string }> {
  const bodyStr = JSON.stringify(payload);
  if (isNativeMobile()) {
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
  if (!isNativeMobile()) return;
  try {
    await AutoLedger.setCaptureConfig(options);
  } catch {
    // ignore
  }
}

export async function scanLatestScreenshotNow(): Promise<void> {
  if (!isNativeMobile()) return;
  await AutoLedger.scanLatestScreenshotNow();
}

export interface CaptureDiagnosticsInfo {
  serviceRunning: boolean;
  watchedDirsCount: number;
  mediaObserverActive: boolean;
  screenshotWatchEnabled: boolean;
  hasMediaPermission: boolean;
  hasOverlayPermission: boolean;
  logs: string[];
}

export async function getCaptureDiagnosticsNative(): Promise<CaptureDiagnosticsInfo | null> {
  if (!isNativeMobile()) return null;
  try {
    return await AutoLedger.getCaptureDiagnostics();
  } catch {
    return null;
  }
}

export function bindNativeEventEnqueuedListener(onEnqueued: () => void): () => void {
  if (!isNativeMobile()) return () => {};
  let removed = false;
  let handle: { remove: () => Promise<void> } | null = null;
  AutoLedger.addListener('nativeEventEnqueued', () => {
    if (!removed) onEnqueued();
  })
    .then((h) => {
      if (removed) {
        h.remove();
      } else {
        handle = h;
      }
    })
    .catch(() => {});
  return () => {
    removed = true;
    handle?.remove();
  };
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
  if (!isNativeMobile()) return true;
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
  if (!isNativeMobile()) return true;
  try {
    const res = await AutoLedger.scheduleReminder(options);
    return Boolean(res?.scheduled);
  } catch {
    return false;
  }
}

export async function cancelReminderNative(id: string): Promise<void> {
  if (!isNativeMobile()) return;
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
  if (!isNativeMobile()) {
    throw new Error('局域网实时发现与互相同步需要在 iPhone 或安卓手机真机上运行');
  }
  return AutoLedger.startLanServer(options);
}

export async function stopNativeLanServer(): Promise<void> {
  if (!isNativeMobile()) return;
  try {
    await AutoLedger.stopLanServer();
  } catch {
    // ignore
  }
}

export async function discoverNativeLanPeers(timeoutMs = 3500): Promise<LanPeerDevice[]> {
  if (!isNativeMobile()) return [];
  const res = await AutoLedger.discoverLanPeers({ timeoutMs });
  return Array.isArray(res?.peers) ? res.peers : [];
}

export async function consumeNativeLanIncomingSync(): Promise<
  Array<{ groupId: string; payloadJson: string }>
> {
  if (!isNativeMobile()) return [];
  try {
    const res = await AutoLedger.consumeLanIncomingSync();
    return Array.isArray(res?.batches) ? res.batches : [];
  } catch {
    return [];
  }
}

export async function openExternalUrlNative(url: string): Promise<boolean> {
  if (!url) return false;
  if (isNativeMobile()) {
    try {
      const res = await AutoLedger.openExternalUrl({ url });
      return Boolean(res?.opened);
    } catch {
      // fallback below
    }
  }
  if (typeof window !== 'undefined') {
    window.open(url, '_blank', 'noopener,noreferrer');
    return true;
  }
  return false;
}

export async function canInstallPackagesNative(): Promise<boolean> {
  if (!isAndroidNative()) return false;
  try {
    const res = await AutoLedger.canInstallPackages();
    return Boolean(res?.granted);
  } catch {
    return false;
  }
}

export async function openInstallPermissionSettingsNative(): Promise<void> {
  if (!isAndroidNative()) return;
  await AutoLedger.openInstallPermissionSettings();
}

export function bindApkDownloadProgressListener(
  onProgress: (ev: ApkDownloadProgressEvent) => void
): () => void {
  if (!isAndroidNative()) return () => {};
  let removed = false;
  let handle: { remove: () => Promise<void> } | null = null;
  AutoLedger.addListener('apkDownloadProgress', (ev) => {
    if (!removed) onProgress(ev);
  })
    .then((h) => {
      if (removed) {
        h.remove();
      } else {
        handle = h;
      }
    })
    .catch(() => {});
  return () => {
    removed = true;
    handle?.remove();
  };
}

export async function downloadApkUpdateNative(options: {
  urls: string[];
  labels?: string[];
  fileName: string;
  expectedSha256?: string;
  expectedSize?: number;
}): Promise<{
  downloaded: boolean;
  filePath: string;
  sha256: string;
  nodeLabel: string;
  bytes: number;
}> {
  if (!isAndroidNative()) {
    throw new Error('仅安卓手机端支持应用内自动下载安装，当前环境请直接点击外部下载');
  }
  return AutoLedger.downloadApkUpdate(options);
}

export async function cancelApkDownloadNative(): Promise<void> {
  if (!isAndroidNative()) return;
  try {
    await AutoLedger.cancelApkDownload();
  } catch {
    // ignore
  }
}

export async function installDownloadedApkNative(filePath: string): Promise<{
  started: boolean;
  needsPermission: boolean;
}> {
  if (!isAndroidNative()) {
    return { started: false, needsPermission: false };
  }
  return AutoLedger.installDownloadedApk({ filePath });
}

export async function nativeHttpGetText(
  url: string,
  timeoutMs = 15_000
): Promise<{ status: number; body: string }> {
  if (isNativeMobile()) {
    return AutoLedger.httpGetText({ url, timeoutMs });
  }
  const res = await fetch(url, {
    method: 'GET',
    headers: { Accept: 'application/vnd.github+json, application/json' },
  });
  const text = await res.text();
  return { status: res.status, body: text };
}

export async function saveImageToGalleryNative(
  base64Data: string,
  fileName: string
): Promise<{ saved: boolean; path?: string }> {
  if (isNativeMobile()) {
    return AutoLedger.saveImageToGallery({ base64Data, fileName });
  }
  // 浏览器预览兜底触发下载
  const a = document.createElement('a');
  a.href = base64Data;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  return { saved: true, path: fileName };
}

function utf8ToBase64(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let bin = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    bin += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(bin);
}

export async function saveDocumentFileNative(
  fileName: string,
  content: string,
  mimeType = 'text/csv;charset=utf-8'
): Promise<{ saved: boolean; path?: string }> {
  if (isNativeMobile()) {
    return AutoLedger.saveDocumentToDownloads({
      fileName,
      contentBase64: utf8ToBase64(content),
      mimeType: mimeType.split(';')[0] || 'text/plain',
    });
  }
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return { saved: true, path: fileName };
}

export async function printDiaryImagesNative(
  imagesBase64: string[],
  jobName = '时光记本·手绘日记',
  paperSize: 'A4' | 'B5' | 'A5' | 'A6' = 'A4'
): Promise<boolean> {
  if (isNativeMobile()) {
    const res = await AutoLedger.printDiaryImages({ imagesBase64, jobName, paperSize });
    return Boolean(res?.started);
  }
  return false;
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

/**
 * 解析全部 neonledger:// 快捷指令深链（兼容 iOS 敲击背面两下截屏识账 + OCR 传文本 + 直接传参入账）：
 * - neonledger://scan-latest  -> 立即触发本机 Apple Vision 离线识别最新截屏
 * - neonledger://ocr?text=... -> 直接用离线解析引擎分析快捷指令提取的账单文字并入账
 * - neonledger://add?amount=...&merchant=... -> 直接记账
 */
export function parseDeepLinkAction(urlStr: string): ShortcutActionPayload | null {
  try {
    const url = new URL(urlStr);
    const hostAction = (url.hostname || '').toLowerCase();
    const pathAction = (url.pathname || '').replace(/^\/+/, '').toLowerCase();
    const actionKey = hostAction || pathAction;

    if (url.protocol === 'neonledger:') {
      if (actionKey === 'scan-latest' || actionKey === 'scan' || actionKey === 'screenshot') {
        return { kind: 'scan_latest' };
      }
      if (actionKey === 'ocr') {
        const text = (url.searchParams.get('text') || '').trim();
        if (text) {
          return {
            kind: 'ocr_text',
            text,
            sourceLabel: (url.searchParams.get('source') || 'iOS快捷指令OCR').trim(),
          };
        }
      }
    }

    const addPayload = parseDeepLinkUrl(urlStr);
    if (addPayload) {
      return { kind: 'add', payload: addPayload };
    }
    return null;
  } catch {
    return null;
  }
}

export function bindNativeLifecycleListeners(handlers: {
  onResume: () => void;
  onShortcutPayload: (payload: ShortcutTransactionPayload) => void;
  onShortcutAction?: (action: ShortcutActionPayload) => void;
}): () => void {
  const cleanups: Array<() => void> = [];

  const dispatchUrl = (url: string) => {
    const action = parseDeepLinkAction(url);
    if (!action) return;
    if (action.kind === 'add') {
      handlers.onShortcutPayload(action.payload);
    } else if (handlers.onShortcutAction) {
      handlers.onShortcutAction(action);
    }
  };

  if (typeof window !== 'undefined' && window.location.search.includes('amount=')) {
    dispatchUrl(window.location.href);
    window.history.replaceState({}, '', window.location.pathname);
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
      dispatchUrl(url);
    }).then((h) => cleanups.push(() => h.remove()));
  }

  return () => {
    cleanups.forEach((fn) => fn());
  };
}
