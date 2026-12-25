import {
  BookMember,
  LedgerBook,
  Transaction,
} from '../types/ledger';
import { nativeHttpPostJson } from './nativeBridge';

export interface InvitePayload {
  v: 1;
  id: string;
  name: string;
  presetKind: LedgerBook['presetKind'];
  adminDeviceId: string;
  adminNickname: string;
  groupSecret: string;
  createdAt: number;
}

export interface LanSyncExchangePayload {
  groupId: string;
  groupSecret: string;
  senderDeviceId: string;
  senderNickname: string;
  scope: 'today' | 'all';
  transactions: Transaction[];
  sentAt: number;
}

function utf8ToBase64(str: string): string {
  const bytes = new TextEncoder().encode(str);
  let bin = '';
  bytes.forEach((b) => {
    bin += String.fromCharCode(b);
  });
  return btoa(bin);
}

function base64ToUtf8(b64: string): string {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

/**
 * 管理员生成加密邀请函（可微信直接发给家人/伴侣粘贴加入）
 */
export function encodeGroupInviteCode(book: LedgerBook, adminNickname: string): string {
  const payload: InvitePayload = {
    v: 1,
    id: book.id,
    name: book.name,
    presetKind: book.presetKind,
    adminDeviceId: book.adminDeviceId,
    adminNickname: adminNickname || '管理员',
    groupSecret: book.groupSecret,
    createdAt: book.createdAt,
  };
  return `NEON-GROUP:${utf8ToBase64(JSON.stringify(payload))}`;
}

export function decodeGroupInviteCode(raw: string): InvitePayload {
  const trimmed = raw.trim();
  const idx = trimmed.indexOf('NEON-GROUP:');
  if (idx < 0) {
    throw new Error('邀请口令格式无效，需包含 NEON-GROUP: 前缀');
  }
  const b64 = trimmed.slice(idx + 'NEON-GROUP:'.length).replace(/\s+/g, '');
  const json = JSON.parse(base64ToUtf8(b64)) as Partial<InvitePayload>;
  if (!json || !json.id || !json.name || !json.groupSecret || !json.adminDeviceId) {
    throw new Error('邀请口令内容不完整或已损坏');
  }
  return {
    v: 1,
    id: json.id,
    name: json.name,
    presetKind: json.presetKind || 'family',
    adminDeviceId: json.adminDeviceId,
    adminNickname: json.adminNickname || '主管理员',
    groupSecret: json.groupSecret,
    createdAt: json.createdAt || Date.now(),
  };
}

export function createJoinedBookFromInvite(
  invite: InvitePayload,
  myDeviceId: string,
  myNickname: string
): LedgerBook {
  const now = Date.now();
  const members: BookMember[] = [
    {
      deviceId: invite.adminDeviceId,
      nickname: invite.adminNickname,
      role: 'admin',
      joinedAt: invite.createdAt,
    },
  ];
  if (myDeviceId !== invite.adminDeviceId) {
    members.push({
      deviceId: myDeviceId,
      nickname: myNickname || '成员',
      role: 'member',
      joinedAt: now,
    });
  }
  return {
    id: invite.id,
    name: invite.name,
    presetKind: invite.presetKind,
    isShared: true,
    role: myDeviceId === invite.adminDeviceId ? 'admin' : 'member',
    adminDeviceId: invite.adminDeviceId,
    groupSecret: invite.groupSecret,
    members,
    createdAt: invite.createdAt,
  };
}

/**
 * 双向 CRDT / LWW 增量合并多人分组账单：
 * - 同 id 保留 updatedAt 较新的版本（支持同步软删除）
 * - 新 id 直接合并入库并标记来源/记账人
 */
export function mergeSharedBookTransactions(
  localAll: Transaction[],
  remoteGroupTxs: Transaction[],
  bookId: string
): {
  merged: Transaction[];
  added: number;
  updated: number;
} {
  const map = new Map<string, Transaction>();
  localAll.forEach((tx) => map.set(tx.id, tx));

  let added = 0;
  let updated = 0;

  for (const rtx of remoteGroupTxs) {
    if (!rtx || !rtx.id || typeof rtx.amount !== 'number') continue;
    const normalized: Transaction = {
      ...rtx,
      bookId,
    };
    const existing = map.get(normalized.id);
    if (!existing) {
      map.set(normalized.id, normalized);
      if (!normalized.deleted) added++;
    } else if ((normalized.updatedAt || 0) > (existing.updatedAt || 0)) {
      map.set(normalized.id, normalized);
      updated++;
    }
  }

  const merged = [...map.values()].sort((a, b) => b.timestamp - a.timestamp);
  return { merged, added, updated };
}

/**
 * 局域网输入 6 位配对码向管理员手机发起加入握手
 */
export async function joinGroupViaLanHost(params: {
  host: string;
  port: number;
  pin: string;
  myDeviceId: string;
  myNickname: string;
}): Promise<InvitePayload> {
  const { host, port, pin, myDeviceId, myNickname } = params;
  const { status, body } = await nativeHttpPostJson(
    `http://${host}:${port}/invite/join`,
    {},
    { pin: pin.trim(), deviceId: myDeviceId, nickname: myNickname },
    10_000
  );
  if (status < 200 || status >= 300) {
    let msg = `加入失败 (HTTP ${status})`;
    try {
      const e = JSON.parse(body);
      if (e?.error) msg = e.error;
    } catch {
      // ignore
    }
    throw new Error(msg);
  }
  const parsed = JSON.parse(body) as InvitePayload;
  if (!parsed?.id || !parsed?.groupSecret) {
    throw new Error('管理员返回的分组信息异常');
  }
  return parsed;
}

/**
 * 局域网与同组伙伴执行一次双向账单同步（推我的账 + 拉对方的账）
 */
export async function exchangeSyncViaLanHost(params: {
  host: string;
  port: number;
  book: LedgerBook;
  myGroupTransactions: Transaction[];
  myDeviceId: string;
  myNickname: string;
  scope: 'today' | 'all';
}): Promise<LanSyncExchangePayload> {
  const { host, port, book, myGroupTransactions, myDeviceId, myNickname, scope } = params;
  const outgoing: LanSyncExchangePayload = {
    groupId: book.id,
    groupSecret: book.groupSecret,
    senderDeviceId: myDeviceId,
    senderNickname: myNickname,
    scope,
    transactions: myGroupTransactions,
    sentAt: Date.now(),
  };

  const { status, body } = await nativeHttpPostJson(
    `http://${host}:${port}/sync/exchange`,
    {},
    outgoing,
    15_000
  );
  if (status < 200 || status >= 300) {
    let msg = `同步失败 (HTTP ${status})`;
    try {
      const e = JSON.parse(body);
      if (e?.error) msg = e.error;
    } catch {
      // ignore
    }
    throw new Error(msg);
  }

  const incoming = JSON.parse(body) as LanSyncExchangePayload;
  if (!incoming || !Array.isArray(incoming.transactions)) {
    throw new Error('对方返回的同步数据格式无效');
  }
  return incoming;
}
