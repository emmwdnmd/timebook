import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  CheckCircle2,
  Copy,
  Crown,
  KeyRound,
  Loader2,
  Plus,
  Radio,
  RefreshCw,
  Trash2,
  UserPlus,
  Users,
  Wifi,
  X,
} from 'lucide-react';
import {
  AppSettings,
  LanPeerDevice,
  LedgerBook,
  Transaction,
} from '../types/ledger';
import {
  generateRandomToken,
  PERSONAL_BOOK_ID,
  SHARED_BOOK_PRESETS,
} from '../data/defaults';
import { formatDateKey } from '../services/reviewEngine';
import {
  createJoinedBookFromInvite,
  decodeGroupInviteCode,
  encodeGroupInviteCode,
  exchangeSyncViaLanHost,
  InvitePayload,
  joinGroupViaLanHost,
  LanSyncExchangePayload,
} from '../services/lanSyncEngine';
import {
  consumeNativeLanIncomingSync,
  discoverNativeLanPeers,
  isNativeMobile,
  startNativeLanServer,
  stopNativeLanServer,
} from '../services/nativeBridge';
import { SafeDeleteModal } from './SafeDeleteModal';

interface SharedBookModalProps {
  open: boolean;
  books: LedgerBook[];
  activeBookId: string;
  transactions: Transaction[];
  settings: AppSettings;
  onClose: () => void;
  onSelectBook: (bookId: string) => void;
  onCreateBook: (book: LedgerBook) => void;
  onJoinBook: (book: LedgerBook) => void;
  onDeleteBook: (bookId: string, alsoDeleteFromBackup?: boolean) => void;
  onUpdateNickname: (nickname: string) => void;
  onMergeSyncedTransactions: (
    bookId: string,
    remoteTxs: Transaction[],
    peerNickname?: string,
    peerDeviceId?: string,
    groupSecret?: string
  ) => void;
  onNotify: (msg: string) => void;
}

export const SharedBookModal: React.FC<SharedBookModalProps> = ({
  open,
  books,
  activeBookId,
  transactions,
  settings,
  onClose,
  onSelectBook,
  onCreateBook,
  onJoinBook,
  onDeleteBook,
  onUpdateNickname,
  onMergeSyncedTransactions,
  onNotify,
}) => {
  const [panelTab, setPanelTab] = useState<'books' | 'sync' | 'invite'>('books');
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [newBookName, setNewBookName] = useState('暖心家账');
  const [newBookKind, setNewBookKind] = useState<LedgerBook['presetKind']>('family');
  const [nicknameDraft, setNicknameDraft] = useState(settings.userNickname || '我');

  // 加入分组（受邀方）
  const [joinCodeInput, setJoinCodeInput] = useState('');
  const [joinPinInput, setJoinPinInput] = useState('');
  const [manualHostInput, setManualHostInput] = useState('');

  // 局域网同步/邀请状态
  const [syncScope, setSyncScope] = useState<'today' | 'all'>('today');
  const [lanActive, setLanActive] = useState(false);
  const [lanInfo, setLanInfo] = useState<{ ip: string; port: number; pin?: string } | null>(null);
  const [discovering, setDiscovering] = useState(false);
  const [peers, setPeers] = useState<LanPeerDevice[]>([]);
  const [syncBusy, setSyncBusy] = useState(false);
  const [pendingDeleteBook, setPendingDeleteBook] = useState<LedgerBook | null>(null);

  const activeBook = books.find((b) => b.id === activeBookId) || books[0];
  const todayKey = formatDateKey(Date.now());

  useEffect(() => {
    setNicknameDraft(settings.userNickname || '我');
  }, [settings.userNickname]);

  // 关闭弹窗时安全停止临时局域网广播服务，确保 0 后台耗电
  useEffect(() => {
    if (!open && lanActive) {
      stopNativeLanServer();
      setLanActive(false);
      setLanInfo(null);
    }
  }, [open, lanActive]);

  const activeBookTxs = useMemo(
    () =>
      transactions.filter(
        (t) => !t.deleted && (t.bookId || PERSONAL_BOOK_ID) === activeBook?.id
      ),
    [transactions, activeBook?.id]
  );

  const memberStats = useMemo(() => {
    if (!activeBook?.isShared) return [];
    const map = new Map<string, { name: string; expense: number; income: number; count: number }>();
    activeBookTxs.forEach((tx) => {
      const key = tx.authorName || '我';
      const cur = map.get(key) || { name: key, expense: 0, income: 0, count: 0 };
      if (tx.type === 'expense') cur.expense += tx.amount;
      else cur.income += tx.amount;
      cur.count += 1;
      map.set(key, cur);
    });
    return [...map.values()].sort((a, b) => b.expense - a.expense);
  }, [activeBook?.isShared, activeBookTxs]);

  if (!open) return null;

  const getScopedTransactionsForSync = (bookId: string): Transaction[] => {
    return transactions.filter((t) => {
      if ((t.bookId || PERSONAL_BOOK_ID) !== bookId) return false;
      if (syncScope === 'today') {
        return formatDateKey(t.timestamp) === todayKey;
      }
      return true;
    });
  };

  const handleCreateSharedBook = () => {
    const trimmed = newBookName.trim();
    if (!trimmed) {
      onNotify('请输入分组名称');
      return;
    }
    const now = Date.now();
    const created: LedgerBook = {
      id: `grp_${now.toString(36)}_${generateRandomToken(6)}`,
      name: trimmed.slice(0, 14),
      presetKind: newBookKind,
      isShared: true,
      role: 'admin',
      adminDeviceId: settings.deviceId,
      groupSecret: generateRandomToken(24),
      members: [
        {
          deviceId: settings.deviceId,
          nickname: settings.userNickname || '我',
          role: 'admin',
          joinedAt: now,
        },
      ],
      createdAt: now,
    };
    onCreateBook(created);
    setShowCreateForm(false);
    setPanelTab('invite');
    onNotify(`已创建多人分组「${created.name}」（你是主管理员）`);
  };

  const handleCopyInviteCode = async () => {
    if (!activeBook || !activeBook.isShared || activeBook.role !== 'admin') return;
    const code = encodeGroupInviteCode(activeBook, settings.userNickname || '主管理员');
    try {
      await navigator.clipboard.writeText(code);
      onNotify('已复制加密邀请函！直接微信发给家人/伴侣粘贴即可加入');
    } catch {
      onNotify('复制失败，请重试');
    }
  };

  const handleJoinByCode = () => {
    try {
      const invite = decodeGroupInviteCode(joinCodeInput);
      const joined = createJoinedBookFromInvite(
        invite,
        settings.deviceId,
        settings.userNickname || '我'
      );
      onJoinBook(joined);
      setJoinCodeInput('');
      setPanelTab('sync');
      onNotify(`成功加入分组「${joined.name}」，现在可随时局域网同步账单！`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : '邀请口令无效');
    }
  };

  // 主管理员开启局域网 6 位配对码邀请
  const handleStartLanInvite = async () => {
    if (!activeBook || activeBook.role !== 'admin') return;
    if (!isNativeMobile()) {
      onNotify('局域网实时发现需在 iPhone 或安卓真机运行；浏览器预览可用“复制加密邀请函”体验');
      return;
    }
    const pin = String(Math.floor(100000 + Math.random() * 900000));
    const invitePayload: InvitePayload = {
      v: 1,
      id: activeBook.id,
      name: activeBook.name,
      presetKind: activeBook.presetKind,
      adminDeviceId: activeBook.adminDeviceId,
      adminNickname: settings.userNickname || '主管理员',
      groupSecret: activeBook.groupSecret,
      createdAt: activeBook.createdAt,
    };
    try {
      const started = await startNativeLanServer({
        mode: 'invite',
        deviceName: settings.userNickname || 'Admin',
        groupId: activeBook.id,
        groupSecret: activeBook.groupSecret,
        invitePin: pin,
        invitePayloadJson: JSON.stringify(invitePayload),
      });
      setLanActive(true);
      setLanInfo({ ip: started.localIp, port: started.port, pin });
      onNotify(`局域网邀请已开启，配对码：${pin}`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : '开启局域网邀请失败');
    }
  };

  // 开启局域网同步服务 + 自动发现同 Wi-Fi 成员
  const handleStartLanSyncAndScan = async () => {
    if (!activeBook?.isShared) {
      onNotify('请先切换到多人分组账本再进行局域网同步');
      return;
    }
    if (!isNativeMobile()) {
      onNotify('局域网一键互相同步需在两台 iPhone/安卓真机同 Wi-Fi 下运行');
      return;
    }
    setDiscovering(true);
    try {
      const myScopedTxs = getScopedTransactionsForSync(activeBook.id);
      const syncPayload: LanSyncExchangePayload = {
        groupId: activeBook.id,
        groupSecret: activeBook.groupSecret,
        senderDeviceId: settings.deviceId,
        senderNickname: settings.userNickname || '我',
        scope: syncScope,
        transactions: myScopedTxs,
        sentAt: Date.now(),
      };
      const started = await startNativeLanServer({
        mode: 'sync',
        deviceName: settings.userNickname || 'Member',
        groupId: activeBook.id,
        groupSecret: activeBook.groupSecret,
        syncPayloadJson: JSON.stringify(syncPayload),
      });
      setLanActive(true);
      setLanInfo({ ip: started.localIp, port: started.port });

      // 顺便消费可能刚收到的对方主动推过来的批次（严格校验 groupId + groupSecret，彻底防止跨分组/跨账号串账）
      const incomingBatches = await consumeNativeLanIncomingSync();
      incomingBatches.forEach((b) => {
        try {
          const parsed = JSON.parse(b.payloadJson) as LanSyncExchangePayload;
          if (
            parsed.groupId === activeBook.id &&
            parsed.groupSecret === activeBook.groupSecret &&
            Array.isArray(parsed.transactions)
          ) {
            onMergeSyncedTransactions(
              activeBook.id,
              parsed.transactions,
              parsed.senderNickname,
              parsed.senderDeviceId,
              parsed.groupSecret
            );
          }
        } catch {
          // ignore
        }
      });

      const found = await discoverNativeLanPeers(3500);
      setPeers(found);
      onNotify(
        found.length > 0
          ? `发现 ${found.length} 台同 Wi-Fi 设备，点击即可双向同步`
          : '暂未搜到同 Wi-Fi 设备（请让对方也点一下「开启同步」，或输入对方显示的 IP:端口）'
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : '局域网扫描失败');
    } finally {
      setDiscovering(false);
    }
  };

  const handleExchangeWithTarget = async (host: string, port: number) => {
    if (!activeBook?.isShared) return;
    setSyncBusy(true);
    try {
      const myScopedTxs = getScopedTransactionsForSync(activeBook.id);
      const remote = await exchangeSyncViaLanHost({
        host,
        port,
        book: activeBook,
        myGroupTransactions: myScopedTxs,
        myDeviceId: settings.deviceId,
        myNickname: settings.userNickname || '我',
        scope: syncScope,
      });
      onMergeSyncedTransactions(
        activeBook.id,
        remote.transactions,
        remote.senderNickname,
        remote.senderDeviceId,
        remote.groupSecret || activeBook.groupSecret
      );
      onNotify(`已与「${remote.senderNickname || host}」双向同步完成！`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : '双向同步失败');
    } finally {
      setSyncBusy(false);
    }
  };

  const handleJoinPeerByPin = async (host: string, port: number) => {
    if (!joinPinInput.trim()) {
      onNotify('请先输入管理员手机上显示的 6 位配对码');
      return;
    }
    setSyncBusy(true);
    try {
      const invite = await joinGroupViaLanHost({
        host,
        port,
        pin: joinPinInput.trim(),
        myDeviceId: settings.deviceId,
        myNickname: settings.userNickname || '我',
      });
      const joined = createJoinedBookFromInvite(
        invite,
        settings.deviceId,
        settings.userNickname || '我'
      );
      onJoinBook(joined);
      setJoinPinInput('');
      setPanelTab('sync');
      onNotify(`验证通过！已加入「${joined.name}」`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : '配对加入失败');
    } finally {
      setSyncBusy(false);
    }
  };

  const handleManualConnect = async () => {
    const raw = manualHostInput.trim();
    const parts = raw.split(':');
    if (parts.length !== 2) {
      onNotify('请按 IP:端口 格式输入（例如 192.168.1.8:45210）');
      return;
    }
    const host = parts[0].trim();
    const port = Number(parts[1].trim());
    if (!host || !Number.isFinite(port) || port <= 0) {
      onNotify('IP 或端口号格式无效');
      return;
    }
    if (panelTab === 'invite') {
      await handleJoinPeerByPin(host, port);
    } else {
      await handleExchangeWithTarget(host, port);
    }
  };

  return (
    <>
      {createPortal(
        <div
          className="sheet-backdrop"
          style={{ zIndex: 85 }}
          onClick={(e) => {
            e.stopPropagation();
            onClose();
          }}
        >
      <div
        className="sheet-panel"
        style={{ height: '86vh', maxHeight: '86vh' }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* 顶部固定栏 */}
        <div
          className="shrink-0 px-4 pt-4 pb-3 space-y-3"
          style={{ borderBottom: '1px solid var(--border-subtle)' }}
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Users size={18} style={{ color: 'var(--neon-primary)' }} />
              <span className="text-base font-bold" style={{ color: 'var(--text-primary)' }}>
                多人账本与局域网同步
              </span>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-full cursor-pointer"
              style={{ background: 'var(--bg-input)', color: 'var(--text-secondary)' }}
            >
              <X size={16} />
            </button>
          </div>

          <div
            className="relative grid grid-cols-3 p-1 rounded-2xl text-xs font-semibold"
            style={{ background: 'var(--bg-input)' }}
          >
            <div
              className="seg-indicator absolute top-1 bottom-1 left-1 rounded-xl pointer-events-none"
              style={{
                width: 'calc((100% - 8px) / 3)',
                transform: `translateX(${
                  panelTab === 'books' ? 0 : panelTab === 'sync' ? 100 : 200
                }%)`,
                background: 'var(--neon-primary)',
              }}
            />
            {(
              [
                { id: 'books', label: '我的账本' },
                { id: 'sync', label: '局域网同步' },
                { id: 'invite', label: '邀请 / 加入' },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setPanelTab(t.id)}
                className="relative z-10 py-1.5 rounded-xl transition-colors cursor-pointer whitespace-nowrap"
                style={{
                  color: panelTab === t.id ? 'var(--on-neon-primary)' : 'var(--text-secondary)',
                }}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        {/* 内容滚动区 */}
        <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-4">
          {/* ====== TAB 1：我的账本与创建多人分组 ====== */}
          {panelTab === 'books' && (
            <>
              {/* 我的称呼设置 */}
              <div
                className="p-3 rounded-2xl flex items-center justify-between gap-2"
                style={{ background: 'var(--bg-input)', border: '1px solid var(--border-subtle)' }}
              >
                <span className="text-xs font-medium whitespace-nowrap" style={{ color: 'var(--text-secondary)' }}>
                  我在多人账本中的称呼
                </span>
                <div className="flex items-center gap-1.5">
                  <input
                    value={nicknameDraft}
                    onChange={(e) => setNicknameDraft(e.target.value)}
                    onBlur={() => nicknameDraft.trim() && onUpdateNickname(nicknameDraft.trim())}
                    maxLength={8}
                    placeholder="如：老公/老婆/爸爸"
                    className="w-28 px-2.5 py-1 rounded-xl text-xs font-semibold outline-none text-right"
                    style={{
                      background: 'var(--bg-elevated)',
                      color: 'var(--text-primary)',
                      border: '1px solid var(--border-subtle)',
                    }}
                  />
                </div>
              </div>

              {/* 账本清单 */}
              <div className="space-y-2">
                {books.map((book) => {
                  const active = book.id === activeBookId;
                  const count = transactions.filter(
                    (t) => !t.deleted && (t.bookId || PERSONAL_BOOK_ID) === book.id
                  ).length;
                  return (
                    <div
                      key={book.id}
                      onClick={() => {
                        onSelectBook(book.id);
                        onNotify(`已切换至「${book.name}」`);
                      }}
                      className="p-3.5 rounded-2xl flex items-center justify-between gap-2 cursor-pointer transition-all"
                      style={{
                        background: active
                          ? 'color-mix(in srgb, var(--neon-primary) 12%, var(--bg-input))'
                          : 'var(--bg-input)',
                        border: `1.5px solid ${active ? 'var(--neon-primary)' : 'var(--border-subtle)'}`,
                      }}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="text-sm font-bold truncate" style={{ color: 'var(--text-primary)' }}>
                            {book.name}
                          </span>
                          {book.isShared && (
                            <span
                              className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-[9.5px] font-semibold whitespace-nowrap shrink-0"
                              style={{
                                background:
                                  book.role === 'admin'
                                    ? 'color-mix(in srgb, var(--neon-warn) 18%, transparent)'
                                    : 'color-mix(in srgb, var(--neon-secondary) 16%, transparent)',
                                color:
                                  book.role === 'admin' ? 'var(--neon-warn)' : 'var(--neon-secondary)',
                              }}
                            >
                              {book.role === 'admin' && <Crown size={9} />}
                              {book.role === 'admin' ? '主管理员' : '受邀成员'}
                            </span>
                          )}
                          {active && (
                            <CheckCircle2 size={14} className="shrink-0" style={{ color: 'var(--neon-primary)' }} />
                          )}
                        </div>
                        <div className="text-[11px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
                          {book.isShared ? `多人共账 · ${book.members.length} 人` : '个人专属账本'} · {count} 笔流水
                        </div>
                      </div>

                      {book.isShared && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setPendingDeleteBook(book);
                          }}
                          className="p-2 rounded-xl cursor-pointer shrink-0"
                          style={{ color: 'var(--neon-expense)' }}
                          title="退出/删除分组"
                        >
                          <Trash2 size={15} />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* 多人分组内成员消费占比 */}
              {activeBook?.isShared && memberStats.length > 0 && (
                <div
                  className="p-3.5 rounded-2xl space-y-2"
                  style={{ background: 'var(--bg-input)', border: '1px solid var(--border-subtle)' }}
                >
                  <div className="text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
                    「{activeBook.name}」成员收支统计
                  </div>
                  {memberStats.map((m) => (
                    <div key={m.name} className="flex items-center justify-between text-xs">
                      <span style={{ color: 'var(--text-secondary)' }}>
                        {m.name}（{m.count}笔）
                      </span>
                      <div className="flex items-center gap-3 tabular-nums font-semibold">
                        <span style={{ color: 'var(--neon-expense)' }}>
                          支 {settings.currencySymbol}
                          {m.expense.toFixed(2)}
                        </span>
                        <span style={{ color: 'var(--neon-income)' }}>
                          收 {settings.currencySymbol}
                          {m.income.toFixed(2)}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* 创建新的多人分组 */}
              <button
                type="button"
                onClick={() => setShowCreateForm((v) => !v)}
                className="w-full py-2.5 rounded-2xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                style={{
                  background: 'color-mix(in srgb, var(--neon-primary) 13%, transparent)',
                  color: 'var(--neon-primary)',
                  border: '1px solid var(--border-strong)',
                }}
              >
                <Plus size={15} />
                {showCreateForm ? '收起创建面板' : '作为主管理员创建多人分组'}
              </button>

              {showCreateForm && (
                <div
                  className="motion-expand p-3.5 rounded-2xl space-y-3"
                  style={{ background: 'var(--bg-input)', border: '1px solid var(--border-strong)' }}
                >
                  <div className="text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
                    选一个预设好听名字，或自己起名
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {SHARED_BOOK_PRESETS.map((p) => (
                      <button
                        key={p.kind}
                        type="button"
                        onClick={() => {
                          setNewBookKind(p.kind);
                          setNewBookName(p.name);
                        }}
                        className="p-2.5 rounded-xl text-left cursor-pointer"
                        style={{
                          background:
                            newBookKind === p.kind
                              ? 'color-mix(in srgb, var(--neon-primary) 14%, var(--bg-elevated))'
                              : 'var(--bg-elevated)',
                          border: `1px solid ${
                            newBookKind === p.kind ? 'var(--neon-primary)' : 'var(--border-subtle)'
                          }`,
                        }}
                      >
                        <div className="text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
                          {p.name}
                        </div>
                        <div className="text-[10px] truncate mt-0.5" style={{ color: 'var(--text-muted)' }}>
                          {p.subtitle}
                        </div>
                      </button>
                    ))}
                  </div>

                  <input
                    value={newBookName}
                    onChange={(e) => setNewBookName(e.target.value)}
                    placeholder="自定义分组名字（如：三口之家、云南旅行）"
                    className="w-full px-3 py-2 rounded-xl text-xs outline-none"
                    style={{
                      background: 'var(--bg-elevated)',
                      color: 'var(--text-primary)',
                      border: '1px solid var(--border-subtle)',
                    }}
                  />

                  <button
                    type="button"
                    onClick={handleCreateSharedBook}
                    className="w-full py-2.5 rounded-xl text-xs font-bold cursor-pointer"
                    style={{ background: 'var(--neon-primary)', color: 'var(--on-neon-primary)' }}
                  >
                    确认创建并生成邀请权限
                  </button>
                </div>
              )}
            </>
          )}

          {/* ====== TAB 2：同局域网一键双向同步 ====== */}
          {panelTab === 'sync' && (
            <div key="tab_sync" className="motion-panel space-y-3.5">
              {!activeBook?.isShared ? (
                <div
                  className="p-5 rounded-2xl text-center space-y-2"
                  style={{ background: 'var(--bg-input)' }}
                >
                  <Wifi size={26} className="mx-auto" style={{ color: 'var(--text-muted)' }} />
                  <div className="text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
                    当前选中的是个人账本「{activeBook?.name}」
                  </div>
                  <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                    请先在「我的账本」中创建或切换到一个多人分组（如暖心家账 / 双人小窝），即可与同一 Wi-Fi 下的成员互相同步。
                  </div>
                </div>
              ) : (
                <>
                  <div
                    className="p-3.5 rounded-2xl space-y-2.5"
                    style={{
                      background: 'color-mix(in srgb, var(--neon-primary) 9%, var(--bg-input))',
                      border: '1px solid var(--border-strong)',
                    }}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
                        当前同步分组：{activeBook.name}
                      </span>
                      <span className="text-[10px] font-semibold" style={{ color: 'var(--neon-income)' }}>
                        同 Wi-Fi 加密直连
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setSyncScope('today')}
                        className={`py-1.5 text-xs font-semibold cursor-pointer ${
                          syncScope === 'today' ? 'neon-pill neon-pill-active' : 'neon-pill'
                        }`}
                      >
                        仅同步今日账单
                      </button>
                      <button
                        type="button"
                        onClick={() => setSyncScope('all')}
                        className={`py-1.5 text-xs font-semibold cursor-pointer ${
                          syncScope === 'all' ? 'neon-pill neon-pill-active' : 'neon-pill'
                        }`}
                      >
                        同步该组全部账单
                      </button>
                    </div>

                    <button
                      type="button"
                      disabled={discovering}
                      onClick={handleStartLanSyncAndScan}
                      className="w-full py-2.5 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
                      style={{
                        background: 'linear-gradient(135deg, var(--neon-primary), var(--neon-secondary))',
                        color: '#FFFFFF',
                      }}
                    >
                      {discovering ? (
                        <>
                          <Loader2 size={14} className="animate-spin" />
                          正在搜索同一 Wi-Fi 下的同组伙伴...
                        </>
                      ) : (
                        <>
                          <Radio size={14} />
                          开启本机同步并搜索同 Wi-Fi 成员
                        </>
                      )}
                    </button>

                    {lanActive && lanInfo && (
                      <div className="text-[11px] pt-1 flex items-center justify-between" style={{ color: 'var(--text-secondary)' }}>
                        <span>本机已上线等待同步</span>
                        <span className="font-mono font-semibold" style={{ color: 'var(--neon-primary)' }}>
                          {lanInfo.ip}:{lanInfo.port}
                        </span>
                      </div>
                    )}
                  </div>

                  {/* 搜到的同 Wi-Fi 伙伴列表 */}
                  <div className="space-y-2">
                    <div className="text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>
                      同 Wi-Fi 在线设备（{peers.length}）
                    </div>
                    {peers.length === 0 ? (
                      <div className="p-4 rounded-2xl text-center text-[11px]" style={{ background: 'var(--bg-input)', color: 'var(--text-muted)' }}>
                        让家人/伴侣也在同一 Wi-Fi 下点「开启本机同步并搜索」，设备会自动出现在这里
                      </div>
                    ) : (
                      peers.map((p) => (
                        <div
                          key={`${p.host}:${p.port}`}
                          className="p-3 rounded-2xl flex items-center justify-between gap-2"
                          style={{ background: 'var(--bg-input)', border: '1px solid var(--border-subtle)' }}
                        >
                          <div className="min-w-0">
                            <div className="text-xs font-bold truncate" style={{ color: 'var(--text-primary)' }}>
                              {p.deviceName}
                            </div>
                            <div className="text-[10px] font-mono" style={{ color: 'var(--text-muted)' }}>
                              {p.host}:{p.port}
                            </div>
                          </div>
                          <button
                            type="button"
                            disabled={syncBusy}
                            onClick={() => handleExchangeWithTarget(p.host, p.port)}
                            className="px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1 cursor-pointer shrink-0 whitespace-nowrap"
                            style={{ background: 'var(--neon-primary)', color: 'var(--on-neon-primary)' }}
                          >
                            <RefreshCw size={12} className={syncBusy ? 'animate-spin' : ''} />
                            双向同步
                          </button>
                        </div>
                      ))
                    )}
                  </div>

                  {/* 路由器禁组播时的 IP:端口 直连兜底 */}
                  <div className="p-3 rounded-2xl space-y-2" style={{ background: 'var(--bg-input)' }}>
                    <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                      搜不到？可直接输入对方屏幕上显示的 IP:端口 直连同步
                    </div>
                    <div className="flex gap-2">
                      <input
                        value={manualHostInput}
                        onChange={(e) => setManualHostInput(e.target.value)}
                        placeholder="如 192.168.1.8:45210"
                        className="flex-1 px-3 py-1.5 rounded-xl text-xs font-mono outline-none"
                        style={{
                          background: 'var(--bg-elevated)',
                          color: 'var(--text-primary)',
                          border: '1px solid var(--border-subtle)',
                        }}
                      />
                      <button
                        type="button"
                        disabled={syncBusy}
                        onClick={handleManualConnect}
                        className="px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer whitespace-nowrap"
                        style={{ background: 'var(--neon-primary)', color: 'var(--on-neon-primary)' }}
                      >
                        直连同步
                      </button>
                    </div>
                  </div>
                </>
              )}
            </div>
          )}

          {/* ====== TAB 3：管理员邀请 & 受邀成员加入 ====== */}
          {panelTab === 'invite' && (
            <div key="tab_invite" className="motion-panel space-y-4">
              {/* 区域 A：我是主管理员 -> 邀请家人/伴侣 */}
              {activeBook?.isShared && activeBook.role === 'admin' ? (
                <div
                  className="p-3.5 rounded-2xl space-y-3"
                  style={{
                    background: 'color-mix(in srgb, var(--neon-warn) 8%, var(--bg-input))',
                    border: '1px solid color-mix(in srgb, var(--neon-warn) 36%, transparent)',
                  }}
                >
                  <div className="flex items-center gap-1.5 text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
                    <Crown size={14} style={{ color: 'var(--neon-warn)' }} />
                    主管理员邀请加入「{activeBook.name}」
                  </div>
                  <p className="text-[11px] leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                    只有通过你签发的邀请，对方手机上才会解锁显示这个分组。任选下面一种最顺手的方式：
                  </p>

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={handleCopyInviteCode}
                      className="py-2.5 px-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1 cursor-pointer"
                      style={{ background: 'var(--neon-primary)', color: 'var(--on-neon-primary)' }}
                    >
                      <Copy size={13} />
                      复制加密邀请函
                    </button>

                    <button
                      type="button"
                      onClick={handleStartLanInvite}
                      className="py-2.5 px-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1 cursor-pointer"
                      style={{
                        background: 'var(--bg-elevated)',
                        color: 'var(--text-primary)',
                        border: '1px solid var(--border-strong)',
                      }}
                    >
                      <Radio size={13} style={{ color: 'var(--neon-primary)' }} />
                      生成6位局域网码
                    </button>
                  </div>

                  {lanActive && lanInfo?.pin && (
                    <div
                      className="p-3 rounded-xl text-center space-y-1"
                      style={{ background: 'var(--bg-elevated)', border: '1px solid var(--neon-primary)' }}
                    >
                      <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                        面对面 6 位局域网配对码（本机 {lanInfo.ip}:{lanInfo.port}）
                      </div>
                      <div
                        className="text-2xl font-extrabold tracking-[0.25em] tabular-nums"
                        style={{ color: 'var(--neon-primary)' }}
                      >
                        {lanInfo.pin}
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <div className="p-3.5 rounded-2xl text-xs" style={{ background: 'var(--bg-input)', color: 'var(--text-muted)' }}>
                  提示：只有多人分组的「主管理员」才能发起邀请。你可以先在「我的账本」创建一个多人分组，或在下方粘贴别人发给你的邀请加入。
                </div>
              )}

              {/* 区域 B：我是受邀成员 -> 加入别人的分组 */}
              <div
                className="p-3.5 rounded-2xl space-y-3"
                style={{ background: 'var(--bg-input)', border: '1px solid var(--border-subtle)' }}
              >
                <div className="flex items-center gap-1.5 text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
                  <UserPlus size={14} style={{ color: 'var(--neon-secondary)' }} />
                  受邀加入别人的多人分组
                </div>

                {/* 方式 1：粘贴微信收到的加密邀请函 */}
                <div className="space-y-1.5">
                  <div className="text-[11px] font-medium" style={{ color: 'var(--text-secondary)' }}>
                    方式 1：粘贴管理员微信发来的加密邀请函（推荐，不限距离）
                  </div>
                  <textarea
                    rows={2}
                    value={joinCodeInput}
                    onChange={(e) => setJoinCodeInput(e.target.value)}
                    placeholder="粘贴 NEON-GROUP: 开头的邀请口令..."
                    className="w-full p-2.5 rounded-xl text-xs font-mono outline-none resize-none"
                    style={{
                      background: 'var(--bg-elevated)',
                      color: 'var(--text-primary)',
                      border: '1px solid var(--border-subtle)',
                    }}
                  />
                  <button
                    type="button"
                    onClick={handleJoinByCode}
                    className="w-full py-2 rounded-xl text-xs font-bold cursor-pointer"
                    style={{ background: 'var(--neon-primary)', color: 'var(--on-neon-primary)' }}
                  >
                    验证邀请函并解锁分组
                  </button>
                </div>

                {/* 方式 2：同 Wi-Fi 输入 6 位配对码直连加入 */}
                <div className="space-y-2 pt-2.5" style={{ borderTop: '1px solid var(--border-subtle)' }}>
                  <div className="text-[11px] font-medium flex items-center gap-1" style={{ color: 'var(--text-secondary)' }}>
                    <KeyRound size={12} />
                    方式 2：面对面同 Wi-Fi 输入 6 位配对码加入
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      value={joinPinInput}
                      onChange={(e) => setJoinPinInput(e.target.value)}
                      placeholder="输入 6 位配对码"
                      maxLength={6}
                      className="px-3 py-2 rounded-xl text-xs font-mono outline-none"
                      style={{
                        background: 'var(--bg-elevated)',
                        color: 'var(--text-primary)',
                        border: '1px solid var(--border-subtle)',
                      }}
                    />
                    <input
                      value={manualHostInput}
                      onChange={(e) => setManualHostInput(e.target.value)}
                      placeholder="管理员 IP:端口"
                      className="px-3 py-2 rounded-xl text-xs font-mono outline-none"
                      style={{
                        background: 'var(--bg-elevated)',
                        color: 'var(--text-primary)',
                        border: '1px solid var(--border-subtle)',
                      }}
                    />
                  </div>
                  <button
                    type="button"
                    disabled={syncBusy}
                    onClick={handleManualConnect}
                    className="w-full py-2 rounded-xl text-xs font-bold cursor-pointer"
                    style={{
                      background: 'var(--bg-elevated)',
                      color: 'var(--neon-primary)',
                      border: '1px solid var(--border-strong)',
                    }}
                  >
                    向管理员验证配对码加入
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
        </div>,
        document.body
      )}

      <SafeDeleteModal
        open={Boolean(pendingDeleteBook)}
        title="确定要移除这个多人账本分组吗？"
        targetSummary={
          pendingDeleteBook
            ? `「${pendingDeleteBook.name}」（${pendingDeleteBook.role === 'admin' ? '主管理员' : '受邀成员'} · ${pendingDeleteBook.members.length} 人）`
            : undefined
        }
        description="移除后本机将不再展示该多人分组账本，请确认是否已同步或备份所需账单。"
        confirmLabel="确认移除"
        extraCheckbox={{
          label: '同时从每日自动备份中一并清除该账本',
          hint: '勾选后连同每日备份里该账本的记录一块清掉；取消勾选则会暂时保留在每日备份中。',
          defaultChecked: true,
        }}
        onCancel={() => setPendingDeleteBook(null)}
        onConfirm={(alsoDeleteBackup) => {
          if (pendingDeleteBook) {
            onDeleteBook(pendingDeleteBook.id, Boolean(alsoDeleteBackup));
          }
          setPendingDeleteBook(null);
        }}
      />
    </>
  );
};
