import { LedgerBackupData } from '../types/ledger';
import { DEFAULT_PROFILE_ID } from './privacyVault';
import { formatDateKey } from './reviewEngine';
import {
  buildBackupPayload,
  idbDeleteRecord,
  idbReadRecord,
  idbWriteRecord,
  LedgerState,
} from './storage';

/**
 * 每日自动滚动备份引擎（100% 纯离线，按隐私账号 profileId 彻底物理隔离）：
 * - 每天晚上（默认 21:00 后）自动备份最新数据；若昨晚未打开 App，次日任意时刻打开也会自动补备一份；
 * - 严格采用「先写新备份 → 校验落盘完整 → 切换指针 → 自动清理前一晚旧备份」的原子滚动机制：
 *   1) 手机本地永远只占最新 1 份备份空间，绝不越积越大；
 *   2) 写入中途哪怕断电或强退，旧备份也完好无损绝不两头空；
 * - 支持在「删除账本」「清空账本流水」「删除家庭隐私账号」时按用户勾选联动精准清除对应备份！
 */

export interface DailyBackupRecord {
  id: string;
  profileId: string;
  backupDateKey: string; // YYYY-MM-DD（所属夜间日期）
  createdAt: number;
  txCount: number;
  diaryCount: number;
  bookCount: number;
  sizeBytes: number;
  replacedPreviousDateKey?: string;
  payload: LedgerBackupData;
}

export interface DailyBackupSummary {
  id: string;
  profileId: string;
  backupDateKey: string;
  createdAt: number;
  txCount: number;
  diaryCount: number;
  bookCount: number;
  sizeBytes: number;
  replacedPreviousDateKey?: string;
}

interface DailyBackupPointer {
  activeBackupId: string;
  summary: DailyBackupSummary;
}

const PTR_KEY_PREFIX = 'daily_backup_ptr_v1_';
const DATA_KEY_PREFIX = 'daily_backup_slot_v1_';
const LS_META_PREFIX = 'timebook_daily_backup_meta_v1_';

function ptrKey(profileId: string): string {
  return `${PTR_KEY_PREFIX}${profileId || DEFAULT_PROFILE_ID}`;
}

function slotKey(profileId: string, backupId: string): string {
  return `${DATA_KEY_PREFIX}${profileId || DEFAULT_PROFILE_ID}_${backupId}`;
}

function lsMetaKey(profileId: string): string {
  return `${LS_META_PREFIX}${profileId || DEFAULT_PROFILE_ID}`;
}

function saveMetaMirror(profileId: string, summary: DailyBackupSummary | null): void {
  try {
    if (typeof localStorage === 'undefined') return;
    if (!summary) {
      localStorage.removeItem(lsMetaKey(profileId));
    } else {
      localStorage.setItem(lsMetaKey(profileId), JSON.stringify(summary));
    }
  } catch {
    // ignore storage errors
  }
}

function readMetaMirror(profileId: string): DailyBackupSummary | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    const raw = localStorage.getItem(lsMetaKey(profileId));
    return raw ? (JSON.parse(raw) as DailyBackupSummary) : null;
  } catch {
    return null;
  }
}

function estimatePayloadBytes(payload: LedgerBackupData): number {
  try {
    const json = JSON.stringify(payload);
    return typeof Blob !== 'undefined' ? new Blob([json]).size : json.length * 2;
  } catch {
    return 0;
  }
}

export function getYesterdayDateKey(nowMs = Date.now()): string {
  const d = new Date(nowMs);
  d.setDate(d.getDate() - 1);
  return formatDateKey(d.getTime());
}

/**
 * 判断当前是否应该自动触发每晚滚动备份（纯函数，便于测试）：
 * - 若今晚已到达设定时刻（默认 21:00）且最新备份还不是今天 → 触发「今晚自动备份」，备完自动清掉前一晚旧备份；
 * - 若今天还没到 21:00，但此前从未备份过（且有内容）或最新备份早于昨天 → 立即补备一份「截至昨日」的兜底快照。
 */
export function shouldTriggerAutoDailyBackup(params: {
  enabled?: boolean;
  triggerHour?: number;
  latestSummary: DailyBackupSummary | null;
  hasAnyUserData: boolean;
  nowMs?: number;
}): { shouldRun: boolean; targetDateKey: string; reason: 'tonight' | 'catchup' | 'none' } {
  const {
    enabled = true,
    triggerHour = 21,
    latestSummary,
    hasAnyUserData,
    nowMs = Date.now(),
  } = params;

  if (!enabled || !hasAnyUserData) {
    return { shouldRun: false, targetDateKey: formatDateKey(nowMs), reason: 'none' };
  }

  const now = new Date(nowMs);
  const todayKey = formatDateKey(nowMs);
  const yesterdayKey = getYesterdayDateKey(nowMs);
  const safeHour = Math.min(23, Math.max(0, Math.round(triggerHour)));
  const lastDate = latestSummary?.backupDateKey || '';

  // 情况 1：已到今晚设定备份时刻（如 21:00 后）且今晚还没备过 → 立即备份今晚并替换清理昨晚旧备份
  if (now.getHours() >= safeHour) {
    if (lastDate !== todayKey) {
      return { shouldRun: true, targetDateKey: todayKey, reason: 'tonight' };
    }
    return { shouldRun: false, targetDateKey: todayKey, reason: 'none' };
  }

  // 情况 2：白天打开 App，但昨晚（或更早）漏备了 → 自动补备一份截至前一天的备份
  if (!lastDate || lastDate < yesterdayKey) {
    return { shouldRun: true, targetDateKey: yesterdayKey, reason: 'catchup' };
  }

  return { shouldRun: false, targetDateKey: todayKey, reason: 'none' };
}

/**
 * 读取指定隐私账号空间最新一份每日备份的摘要元数据
 */
export async function getLatestDailyBackupSummary(
  profileId = DEFAULT_PROFILE_ID
): Promise<DailyBackupSummary | null> {
  const ptr = await idbReadRecord<DailyBackupPointer>(ptrKey(profileId));
  if (ptr?.summary) {
    saveMetaMirror(profileId, ptr.summary);
    return ptr.summary;
  }
  return readMetaMirror(profileId);
}

/**
 * 读取指定隐私账号空间最新一份每日备份的完整快照（用于导出或恢复）
 */
export async function loadLatestDailyBackupRecord(
  profileId = DEFAULT_PROFILE_ID
): Promise<DailyBackupRecord | null> {
  const ptr = await idbReadRecord<DailyBackupPointer>(ptrKey(profileId));
  if (!ptr?.activeBackupId) return null;
  const record = await idbReadRecord<DailyBackupRecord>(slotKey(profileId, ptr.activeBackupId));
  return record || null;
}

/**
 * 执行原子滚动备份：
 * 1) 写入全新槽位 daily_backup_slot_v1_<profileId>_<newId>；
 * 2) 读回核验新槽位写入成功且数据完整；
 * 3) 更新活动指针到新槽位；
 * 4) 彻底删除前一晚的旧槽位（绝不累积占用存储空间！）。
 */
export async function performRollingDailyBackup(params: {
  state: LedgerState;
  profileId?: string;
  targetDateKey?: string;
  nowMs?: number;
}): Promise<{ ok: boolean; summary?: DailyBackupSummary; clearedOldDateKey?: string }> {
  const profileId = params.profileId || DEFAULT_PROFILE_ID;
  const nowMs = params.nowMs ?? Date.now();
  const backupDateKey = params.targetDateKey || formatDateKey(nowMs);
  const payload = buildBackupPayload(params.state);

  const prevPtr = await idbReadRecord<DailyBackupPointer>(ptrKey(profileId));
  const oldBackupId = prevPtr?.activeBackupId;
  const oldDateKey = prevPtr?.summary?.backupDateKey;

  const newId = `bak_${backupDateKey}_${nowMs}_${Math.random().toString(36).slice(2, 6)}`;
  const activeTxs = (payload.transactions || []).filter((t) => !t.deleted);
  const summary: DailyBackupSummary = {
    id: newId,
    profileId,
    backupDateKey,
    createdAt: nowMs,
    txCount: activeTxs.length,
    diaryCount: Object.keys(payload.diaryEntries || {}).length,
    bookCount: (payload.books || []).length,
    sizeBytes: estimatePayloadBytes(payload),
    replacedPreviousDateKey: oldDateKey && oldDateKey !== backupDateKey ? oldDateKey : undefined,
  };

  const fullRecord: DailyBackupRecord = {
    ...summary,
    payload,
  };

  // 第 1 步：写入新备份槽位
  const written = await idbWriteRecord(slotKey(profileId, newId), fullRecord);
  if (!written) {
    return { ok: false };
  }

  // 第 2 步：读回验真（确认新备份真实落盘无损）
  const verified = await idbReadRecord<DailyBackupRecord>(slotKey(profileId, newId));
  if (!verified || verified.id !== newId || !verified.payload) {
    return { ok: false };
  }

  // 第 3 步：切换活动指针至新备份
  const ptrOk = await idbWriteRecord<DailyBackupPointer>(ptrKey(profileId), {
    activeBackupId: newId,
    summary,
  });
  if (!ptrOk) {
    return { ok: false };
  }
  saveMetaMirror(profileId, summary);

  // 第 4 步：安全清理前一晚旧备份（释放空间，永远只留最新 1 份！）
  if (oldBackupId && oldBackupId !== newId) {
    await idbDeleteRecord(slotKey(profileId, oldBackupId));
  }

  return {
    ok: true,
    summary,
    clearedOldDateKey: oldDateKey && oldDateKey !== backupDateKey ? oldDateKey : undefined,
  };
}

/**
 * 当用户删除某个账本（或清空某账本流水）并勾选「连同每日备份一块删」时：
 * 精准从当前账号的每日自动备份快照中剔除该账本条目及其名下流水，不影响其他账本！
 */
export async function removeBookFromDailyBackup(
  profileId: string,
  bookId: string,
  removeBookEntry = true
): Promise<DailyBackupSummary | null> {
  const record = await loadLatestDailyBackupRecord(profileId);
  if (!record?.payload) return null;

  const nextTransactions = (record.payload.transactions || []).filter(
    (t) => (t.bookId || 'book_personal') !== bookId
  );
  const nextBooks = removeBookEntry
    ? (record.payload.books || []).filter((b) => b.id !== bookId)
    : record.payload.books || [];
  const nextRecurring = removeBookEntry
    ? (record.payload.recurringRules || []).filter((r) => r.bookId !== bookId)
    : record.payload.recurringRules || [];

  const nextPayload: LedgerBackupData = {
    ...record.payload,
    transactions: nextTransactions,
    books: nextBooks,
    recurringRules: nextRecurring,
  };

  const nextSummary: DailyBackupSummary = {
    ...record,
    txCount: nextTransactions.filter((t) => !t.deleted).length,
    diaryCount: Object.keys(nextPayload.diaryEntries || {}).length,
    bookCount: nextBooks.length,
    sizeBytes: estimatePayloadBytes(nextPayload),
  };

  const nextRecord: DailyBackupRecord = {
    ...nextSummary,
    payload: nextPayload,
  };

  await idbWriteRecord(slotKey(profileId, record.id), nextRecord);
  await idbWriteRecord<DailyBackupPointer>(ptrKey(profileId), {
    activeBackupId: record.id,
    summary: nextSummary,
  });
  saveMetaMirror(profileId, nextSummary);
  return nextSummary;
}

/**
 * 当用户删除某个家庭隐私账号（或手动清理备份）并勾选「连同每日备份一块删」时：
 * 彻底抹除该 profileId 的全部每日自动备份指针、数据槽位与元数据镜像！
 */
export async function purgeProfileDailyBackup(profileId = DEFAULT_PROFILE_ID): Promise<void> {
  const ptr = await idbReadRecord<DailyBackupPointer>(ptrKey(profileId));
  if (ptr?.activeBackupId) {
    await idbDeleteRecord(slotKey(profileId, ptr.activeBackupId));
  }
  await idbDeleteRecord(ptrKey(profileId));
  saveMetaMirror(profileId, null);
}
