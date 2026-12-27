import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowRightLeft,
  CheckCircle2,
  Crown,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  LogOut,
  Plus,
  ShieldCheck,
  ShieldOff,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {
  createPrivacyAccount,
  DEFAULT_PROFILE_ID,
  disableMultiUserMode,
  disablePasswordLock,
  isPrimaryPrivacyAdmin,
  PrivacyAccountProfile,
  PrivacyVaultConfig,
  reEnableMultiUserMode,
  removePrivacyAccount,
  savePrivacyVault,
  setSinglePasscode,
  updateAccountPassword,
  updateAccountUsername,
  verifyAndSwitchProfile,
} from '../services/privacyVault';
import { purgeProfileLedgerState } from '../services/storage';
import { purgeProfileDailyBackup } from '../services/dailyBackupService';
import { hapticLight, hapticSuccess } from '../services/haptics';
import { SafeDeleteModal } from './SafeDeleteModal';
import { PRESET_AVATARS, UserAvatarBubble } from './UserProfileCard';

interface PrivacyAccountModalProps {
  open: boolean;
  vault: PrivacyVaultConfig;
  currentNickname?: string;
  currentAvatar?: string;
  currentBio?: string;
  onClose: () => void;
  onVaultChanged: (nextVault: PrivacyVaultConfig) => void;
  onPrimaryProfileCreated?: (profile: PrivacyAccountProfile) => void;
  onSwitchToProfileDirect: (profile: PrivacyAccountProfile, nextVault: PrivacyVaultConfig) => Promise<void>;
  onDisableMultiUserAndRestorePrimary: (nextVault: PrivacyVaultConfig) => Promise<void>;
  onLockAndSwitchAccount: () => void;
  onNotify: (msg: string) => void;
}

export const PrivacyAccountModal: React.FC<PrivacyAccountModalProps> = ({
  open,
  vault,
  currentNickname,
  currentAvatar,
  currentBio,
  onClose,
  onVaultChanged,
  onPrimaryProfileCreated,
  onSwitchToProfileDirect,
  onDisableMultiUserAndRestorePrimary,
  onLockAndSwitchAccount,
  onNotify,
}) => {
  const isAdmin = isPrimaryPrivacyAdmin(vault);
  const [tab, setTab] = useState<'single' | 'family'>(
    vault.mode === 'multi_user' ? 'family' : 'single'
  );

  // 单人密码锁表单
  const [singlePwd, setSinglePwd] = useState('');
  const [singlePwd2, setSinglePwd2] = useState('');
  const [showSinglePwd, setShowSinglePwd] = useState(false);

  // 家庭多账号新建表单
  const [newUsername, setNewUsername] = useState('');
  const [newDisplayName, setNewDisplayName] = useState('');
  const [newAvatar, setNewAvatar] = useState('preset:cat');
  const [newPassword, setNewPassword] = useState('');
  const [showNewPwd, setShowNewPwd] = useState(false);

  // 修改密码 / 修改账号名 / 验证密码快捷切换空间
  const [changingPwdFor, setChangingPwdFor] = useState<string | null>(null);
  const [nextAccPwd, setNextAccPwd] = useState('');
  const [renamingUserFor, setRenamingUserFor] = useState<string | null>(null);
  const [nextAccUsername, setNextAccUsername] = useState('');
  const [switchingFor, setSwitchingFor] = useState<string | null>(null);
  const [switchPwd, setSwitchPwd] = useState('');
  const [switchingBusy, setSwitchingBusy] = useState(false);

  // 防呆删除/退出确认
  const [pendingDeleteProfile, setPendingDeleteProfile] = useState<PrivacyAccountProfile | null>(null);
  const [confirmDisableMultiOpen, setConfirmDisableMultiOpen] = useState(false);

  // 每次打开时同步当前模式，非主管理员强制锁在「本人账号安全」视角
  useEffect(() => {
    if (!open) return;
    setTab(vault.mode === 'multi_user' ? 'family' : 'single');
    setChangingPwdFor(null);
    setNextAccPwd('');
    setRenamingUserFor(null);
    setNextAccUsername('');
    setSwitchingFor(null);
    setSwitchPwd('');
    if (vault.profiles.length === 0) {
      setNewDisplayName(currentNickname && currentNickname !== '我' ? currentNickname : '我的主空间');
      setNewAvatar(currentAvatar || 'preset:shiba');
    } else {
      setNewDisplayName('');
      const usedAvatars = new Set(vault.profiles.map((p) => p.avatar));
      const suggested = PRESET_AVATARS.find((a) => !usedAvatars.has(a.id))?.id || 'preset:cat';
      setNewAvatar(suggested);
    }
  }, [open, vault.mode, vault.profiles.length, currentNickname, currentAvatar]);

  if (!open || typeof document === 'undefined') return null;

  const activeProfile = vault.profiles.find((p) => p.id === vault.activeProfileId) || null;
  const isMultiUserActive = vault.mode === 'multi_user' && vault.profiles.length > 0;

  const handleSaveSinglePasscode = async () => {
    if (isMultiUserActive) {
      onNotify('当前已开启家庭多账号，请先在「家庭多账号空间」底部退出多账号模式再设单人锁');
      return;
    }
    if (singlePwd.trim().length < 4) {
      onNotify('密码至少 4 位字符或数字');
      return;
    }
    if (singlePwd !== singlePwd2) {
      onNotify('两次输入的密码不一致');
      return;
    }
    try {
      const next = await setSinglePasscode(vault, singlePwd);
      onVaultChanged(next);
      setSinglePwd('');
      setSinglePwd2('');
      hapticSuccess();
      onNotify('已开启自定义密码锁（支持与指纹锁双解锁）');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : '设置密码失败');
    }
  };

  const handleDisableSinglePasscode = () => {
    const next = disablePasswordLock(vault);
    onVaultChanged(next);
    hapticLight();
    onNotify('已关闭自定义密码锁');
  };

  const handleCreateFamilyAccount = async () => {
    try {
      const isFirst = vault.profiles.length === 0;
      const { vault: next, profile } = await createPrivacyAccount(vault, {
        username: newUsername,
        displayName: newDisplayName || newUsername,
        avatar: newAvatar,
        bio: isFirst ? currentBio : undefined,
        password: newPassword,
      });
      onVaultChanged(next);
      if (profile.id === DEFAULT_PROFILE_ID && onPrimaryProfileCreated) {
        onPrimaryProfileCreated(profile);
      }
      setNewUsername('');
      setNewDisplayName('');
      setNewPassword('');
      const used = new Set(next.profiles.map((p) => p.avatar));
      setNewAvatar(PRESET_AVATARS.find((a) => !used.has(a.id))?.id || 'preset:sakura');
      hapticSuccess();
      onNotify(
        profile.id === DEFAULT_PROFILE_ID
          ? `已创建主空间「${profile.displayName} (@${profile.username})」，原账单和日记已自动保护归入！`
          : `已创建家人独立空间「${profile.displayName} (@${profile.username})」，可点「切换进入」或「锁定换人」登录`
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : '创建账号失败');
    }
  };

  const handleUpdateAccPwd = async (profileId: string) => {
    try {
      const next = await updateAccountPassword(vault, profileId, nextAccPwd);
      onVaultChanged(next);
      setChangingPwdFor(null);
      setNextAccPwd('');
      hapticSuccess();
      onNotify('登录密码已更新');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : '修改密码失败');
    }
  };

  const handleUpdateAccUsername = (profileId: string) => {
    try {
      const next = updateAccountUsername(vault, profileId, nextAccUsername);
      onVaultChanged(next);
      setRenamingUserFor(null);
      setNextAccUsername('');
      hapticSuccess();
      onNotify('登录账号名已更新');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : '修改账号名失败');
    }
  };

  const handleReEnableMultiUser = () => {
    const next = reEnableMultiUserMode(vault);
    onVaultChanged(next);
    hapticSuccess();
    onNotify(`已重新开启家庭多账号锁（已恢复 ${next.profiles.length} 个隐私空间）`);
  };

  const handleDirectSwitch = async (profileId: string) => {
    if (!switchPwd.trim() || switchingBusy) return;
    setSwitchingBusy(true);
    try {
      const res = await verifyAndSwitchProfile(vault, profileId, switchPwd);
      if (res.ok && res.profile) {
        hapticSuccess();
        setSwitchingFor(null);
        setSwitchPwd('');
        onClose();
        await onSwitchToProfileDirect(res.profile, res.vault);
      } else {
        onVaultChanged(res.vault);
        onNotify(res.error || '密码不正确');
      }
    } finally {
      setSwitchingBusy(false);
    }
  };

  const handleDeleteProfileConfirmed = async (
    profile: PrivacyAccountProfile,
    alsoDeleteDailyBackup = true
  ) => {
    await purgeProfileLedgerState(profile.id);
    if (alsoDeleteDailyBackup) {
      await purgeProfileDailyBackup(profile.id);
    }
    const next = removePrivacyAccount(vault, profile.id);
    onVaultChanged(next);
    hapticSuccess();
    onNotify(
      alsoDeleteDailyBackup
        ? `已彻底移除「${profile.displayName} (@${profile.username})」及其每日备份`
        : `已移除「${profile.displayName} (@${profile.username})」（已按选择保留其每日备份）`
    );
  };

  const handleDisableMultiUserConfirmed = async () => {
    const next = disableMultiUserMode(vault);
    await onDisableMultiUserAndRestorePrimary(next);
    hapticSuccess();
    onNotify('已关闭家庭多账号锁，保留你的全部主空间数据');
    onClose();
  };

  return (
    <>
      {createPortal(
        <div
          className="sheet-backdrop"
          style={{ zIndex: 86 }}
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
            {/* 顶栏 */}
            <div
              className="px-4 pt-4 pb-3 flex items-center justify-between gap-2 shrink-0"
              style={{ borderBottom: '1px solid var(--border-subtle)' }}
            >
              <div className="flex items-center gap-2 min-w-0">
                <div
                  className="w-8 h-8 rounded-xl flex items-center justify-center shrink-0"
                  style={{
                    background: 'color-mix(in srgb, var(--neon-primary) 14%, transparent)',
                    color: 'var(--neon-primary)',
                  }}
                >
                  <ShieldCheck size={17} />
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-bold truncate" style={{ color: 'var(--text-primary)' }}>
                    {isAdmin ? '密码锁 & 家庭多账号隐私空间' : '我的专属隐私空间安全'}
                  </div>
                  <div className="text-[10.5px] truncate" style={{ color: 'var(--text-muted)' }}>
                    {isAdmin
                      ? '本机物理隔离 · 不同账号密码进各自独立账本、日记与头像'
                      : '已开启物理隔离 · 其他家庭成员信息对本空间完全不可见'}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="p-1.5 rounded-full cursor-pointer shrink-0"
                style={{ background: 'var(--bg-input)', color: 'var(--text-secondary)' }}
              >
                <X size={16} />
              </button>
            </div>

            {/* 仅主空间管理员可见「单人密码锁 / 家庭多账号」模式切换标签 */}
            {isAdmin && (
              <div className="px-4 pt-3 shrink-0">
                <div
                  className="grid grid-cols-2 p-1 rounded-2xl text-xs font-bold"
                  style={{ background: 'var(--bg-input)' }}
                >
                  <button
                    type="button"
                    onClick={() => {
                      hapticLight();
                      setTab('single');
                    }}
                    className="py-2 rounded-xl cursor-pointer inline-flex items-center justify-center gap-1.5"
                    style={{
                      background: tab === 'single' ? 'var(--neon-primary)' : 'transparent',
                      color: tab === 'single' ? 'var(--on-neon-primary)' : 'var(--text-secondary)',
                    }}
                  >
                    <KeyRound size={13} />
                    <span>单人自定义密码</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      hapticLight();
                      setTab('family');
                    }}
                    className="py-2 rounded-xl cursor-pointer inline-flex items-center justify-center gap-1.5"
                    style={{
                      background: tab === 'family' ? 'var(--neon-primary)' : 'transparent',
                      color: tab === 'family' ? 'var(--on-neon-primary)' : 'var(--text-secondary)',
                    }}
                  >
                    <Users size={13} />
                    <span>家庭多账号空间</span>
                  </button>
                </div>
              </div>
            )}

            <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-3.5">
              {/* === 分支 A：普通家庭成员视图（彻底隐藏其他家人账号列表，严防窥探与越权修改！） === */}
              {!isAdmin && activeProfile ? (
                <div className="space-y-3.5">
                  <div
                    className="p-3.5 rounded-2xl flex items-center gap-3"
                    style={{
                      background: 'color-mix(in srgb, var(--neon-income) 10%, var(--bg-input))',
                      border: '1px solid color-mix(in srgb, var(--neon-income) 34%, transparent)',
                    }}
                  >
                    <UserAvatarBubble
                      avatar={currentAvatar || activeProfile.avatar}
                      nickname={activeProfile.displayName}
                      size={46}
                    />
                    <div className="flex-1 min-w-0">
                      <div className="text-sm font-extrabold truncate" style={{ color: 'var(--text-primary)' }}>
                        {activeProfile.displayName}
                      </div>
                      <div className="text-[11px] font-mono mt-0.5" style={{ color: 'var(--text-secondary)' }}>
                        登录账号：@{activeProfile.username}
                      </div>
                      <div className="text-[10px] mt-0.5" style={{ color: 'var(--neon-income)' }}>
                        🔒 专属独立加密空间（仅你自己可见）
                      </div>
                    </div>
                  </div>

                  {/* 修改自己的登录账号名 */}
                  <div
                    className="p-3.5 rounded-2xl space-y-2.5"
                    style={{
                      background: 'var(--bg-input)',
                      border: '1px solid var(--border-subtle)',
                    }}
                  >
                    <div className="text-xs font-bold flex items-center gap-1.5" style={{ color: 'var(--text-primary)' }}>
                      <Users size={14} style={{ color: 'var(--neon-primary)' }} />
                      修改我的登录账号名（支持中文/字母/数字）
                    </div>
                    <div className="flex items-center gap-2">
                      <input
                        value={renamingUserFor === activeProfile.id ? nextAccUsername : activeProfile.username}
                        onFocus={() => {
                          if (renamingUserFor !== activeProfile.id) {
                            setRenamingUserFor(activeProfile.id);
                            setNextAccUsername(activeProfile.username);
                          }
                        }}
                        onChange={(e) => {
                          setRenamingUserFor(activeProfile.id);
                          setNextAccUsername(e.target.value);
                        }}
                        autoCapitalize="none"
                        autoCorrect="off"
                        spellCheck={false}
                        placeholder="输入新的登录账号名"
                        className="flex-1 px-3 py-2 rounded-xl text-xs outline-none"
                        style={{ background: 'var(--bg-card-solid)', color: 'var(--text-primary)' }}
                      />
                      <button
                        type="button"
                        onClick={() => handleUpdateAccUsername(activeProfile.id)}
                        className="px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer shrink-0"
                        style={{ background: 'var(--neon-primary)', color: 'var(--on-neon-primary)' }}
                      >
                        保存账号
                      </button>
                    </div>
                  </div>

                  {/* 修改自己的密码 */}
                  <div
                    className="p-3.5 rounded-2xl space-y-2.5"
                    style={{
                      background: 'var(--bg-input)',
                      border: '1px solid var(--border-subtle)',
                    }}
                  >
                    <div className="text-xs font-bold flex items-center gap-1.5" style={{ color: 'var(--text-primary)' }}>
                      <KeyRound size={14} style={{ color: 'var(--neon-primary)' }} />
                      修改我的登录密码
                    </div>
                    <div className="flex items-center gap-2">
                      <input
                        type="password"
                        value={nextAccPwd}
                        onChange={(e) => setNextAccPwd(e.target.value)}
                        placeholder="输入新密码（至少 4 位）"
                        className="flex-1 px-3 py-2 rounded-xl text-xs outline-none"
                        style={{ background: 'var(--bg-card-solid)', color: 'var(--text-primary)' }}
                      />
                      <button
                        type="button"
                        onClick={() => handleUpdateAccPwd(activeProfile.id)}
                        className="px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer shrink-0"
                        style={{ background: 'var(--neon-primary)', color: 'var(--on-neon-primary)' }}
                      >
                        更新密码
                      </button>
                    </div>
                  </div>

                  {/* 锁定交由其他家人登录 */}
                  <button
                    type="button"
                    onClick={() => {
                      hapticLight();
                      onClose();
                      onLockAndSwitchAccount();
                    }}
                    className="w-full py-3 rounded-2xl text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    style={{
                      background: 'var(--neon-primary)',
                      color: 'var(--on-neon-primary)',
                    }}
                  >
                    <LogOut size={14} />
                    <span>立即锁屏，切换其他家人账号</span>
                  </button>

                  <div
                    className="p-3 rounded-2xl text-[11px] leading-relaxed"
                    style={{ background: 'var(--bg-input)', color: 'var(--text-muted)' }}
                  >
                    💡 为保护全家人各自的财务与日记隐私，普通成员空间只可管理自己的账号与密码；如需新增或移除家庭成员，请锁定后由主账号登录管理。
                  </div>
                </div>
              ) : tab === 'single' ? (
                /* === 分支 B：单人自定义密码锁 === */
                <div className="space-y-3">
                  <div
                    className="p-3.5 rounded-2xl space-y-1.5"
                    style={{
                      background: 'var(--bg-input)',
                      border: '1px solid var(--border-subtle)',
                    }}
                  >
                    <div className="text-xs font-bold flex items-center gap-1.5" style={{ color: 'var(--text-primary)' }}>
                      <Lock size={14} style={{ color: 'var(--neon-primary)' }} />
                      当前状态：
                      {vault.mode === 'passcode'
                        ? '已开启单人自定义密码锁'
                        : isMultiUserActive
                        ? '正在使用家庭多账号空间'
                        : '未设置自定义密码'}
                    </div>
                    <div className="text-[11px] leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                      支持 4~24 位数字或字母密码，采用本地 PBKDF2 加盐加密校验（绝不明文保存），连输错 5 次自动保护锁定 30 秒。可与手机指纹同时使用！
                    </div>
                  </div>

                  {isMultiUserActive ? (
                    <div
                      className="p-3.5 rounded-2xl space-y-2 text-[11px]"
                      style={{
                        background: 'color-mix(in srgb, var(--neon-warn) 12%, var(--bg-input))',
                        border: '1px solid color-mix(in srgb, var(--neon-warn) 38%, transparent)',
                        color: 'var(--text-secondary)',
                      }}
                    >
                      <div className="font-bold" style={{ color: 'var(--text-primary)' }}>
                        已开启家庭多账号模式
                      </div>
                      <div>
                        如果只需单人密码锁，请切回「家庭多账号空间」并点击底部的「退出多账号锁」后再设置单人密码。
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      <div
                        className="flex items-center gap-2 px-3 py-2.5 rounded-2xl"
                        style={{ background: 'var(--bg-input)', border: '1px solid var(--border-subtle)' }}
                      >
                        <KeyRound size={14} style={{ color: 'var(--text-muted)' }} />
                        <input
                          type={showSinglePwd ? 'text' : 'password'}
                          value={singlePwd}
                          onChange={(e) => setSinglePwd(e.target.value)}
                          placeholder="输入新密码（至少 4 位）"
                          className="flex-1 bg-transparent text-xs outline-none"
                          style={{ color: 'var(--text-primary)' }}
                        />
                        <button
                          type="button"
                          onClick={() => setShowSinglePwd((v) => !v)}
                          className="p-0.5 cursor-pointer"
                          style={{ color: 'var(--text-muted)' }}
                        >
                          {showSinglePwd ? <EyeOff size={14} /> : <Eye size={14} />}
                        </button>
                      </div>

                      <div
                        className="flex items-center gap-2 px-3 py-2.5 rounded-2xl"
                        style={{ background: 'var(--bg-input)', border: '1px solid var(--border-subtle)' }}
                      >
                        <CheckCircle2 size={14} style={{ color: 'var(--text-muted)' }} />
                        <input
                          type={showSinglePwd ? 'text' : 'password'}
                          value={singlePwd2}
                          onChange={(e) => setSinglePwd2(e.target.value)}
                          placeholder="再输入一次确认密码"
                          className="flex-1 bg-transparent text-xs outline-none"
                          style={{ color: 'var(--text-primary)' }}
                        />
                      </div>

                      <button
                        type="button"
                        onClick={handleSaveSinglePasscode}
                        className="w-full py-2.5 rounded-2xl text-xs font-bold cursor-pointer"
                        style={{
                          background: 'var(--neon-primary)',
                          color: 'var(--on-neon-primary)',
                        }}
                      >
                        {vault.mode === 'passcode' ? '修改解锁密码' : '保存并启用自定义密码锁'}
                      </button>

                      {vault.mode === 'passcode' && (
                        <button
                          type="button"
                          onClick={handleDisableSinglePasscode}
                          className="w-full py-2.5 rounded-2xl text-xs font-semibold cursor-pointer"
                          style={{
                            background: 'color-mix(in srgb, var(--neon-expense) 11%, var(--bg-input))',
                            color: 'var(--neon-expense)',
                          }}
                        >
                          关闭自定义密码锁
                        </button>
                      )}
                    </div>
                  )}
                </div>
              ) : (
                /* === 分支 C：主空间管理员 · 家庭多账号空间管理 === */
                <div className="space-y-3.5">
                  <div
                    className="p-3 rounded-2xl text-[11px] leading-relaxed space-y-1"
                    style={{
                      background: 'color-mix(in srgb, var(--neon-primary) 9%, var(--bg-input))',
                      border: '1px solid var(--border-subtle)',
                      color: 'var(--text-secondary)',
                    }}
                  >
                    <div className="font-bold" style={{ color: 'var(--text-primary)' }}>
                      家庭共用一部手机，账单/日记/头像/萌宠完全独立隔离：
                    </div>
                    <div>• 第 1 个账号为<strong>主管理员空间</strong>，自动承接你现有的全部账单与日记，零丢失。</div>
                    <div>• 锁屏页<strong>不暴露任何账号名</strong>；普通家人登录后也完全看不到其他家人的账号列表。</div>
                  </div>

                  {/* 若曾关闭过多账号锁但本机仍封存着历史家人空间，提供一键重新开启入口（彻底防死锁！） */}
                  {!isMultiUserActive && vault.profiles.length > 0 && (
                    <div
                      className="p-3.5 rounded-2xl flex items-center justify-between gap-2.5"
                      style={{
                        background: 'color-mix(in srgb, var(--neon-warn) 12%, var(--bg-input))',
                        border: '1.5px solid color-mix(in srgb, var(--neon-warn) 42%, transparent)',
                      }}
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
                          本机已封存 {vault.profiles.length} 个历史家人空间
                        </div>
                        <div className="text-[10.5px] mt-0.5" style={{ color: 'var(--text-secondary)' }}>
                          点右侧一键重新开启家庭多账号锁，原账号与密码完整可用
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={handleReEnableMultiUser}
                        className="px-3 py-1.5 rounded-xl text-[11px] font-bold shrink-0 cursor-pointer"
                        style={{ background: 'var(--neon-primary)', color: 'var(--on-neon-primary)' }}
                      >
                        重新开启
                      </button>
                    </div>
                  )}

                  {/* 当前已登录主空间快捷锁屏换人 */}
                  {activeProfile && isMultiUserActive && (
                    <div
                      className="p-3 rounded-2xl flex items-center justify-between gap-2.5"
                      style={{
                        background: 'color-mix(in srgb, var(--neon-income) 11%, var(--bg-input))',
                        border: '1px solid color-mix(in srgb, var(--neon-income) 38%, transparent)',
                      }}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <UserAvatarBubble
                          avatar={currentAvatar || activeProfile.avatar}
                          nickname={activeProfile.displayName}
                          size={38}
                        />
                        <div className="min-w-0">
                          <div className="text-xs font-bold flex items-center gap-1 truncate" style={{ color: 'var(--neon-income)' }}>
                            <Crown size={11} className="shrink-0" />
                            <span className="truncate">
                              {activeProfile.displayName}（@{activeProfile.username}）
                            </span>
                          </div>
                          <div className="text-[10px] mt-0.5 truncate" style={{ color: 'var(--text-secondary)' }}>
                            点右侧立即锁屏，交由家人输账号密码登录
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          hapticLight();
                          onClose();
                          onLockAndSwitchAccount();
                        }}
                        className="px-3 py-1.5 rounded-xl text-[11px] font-bold inline-flex items-center gap-1 shrink-0 cursor-pointer"
                        style={{ background: 'var(--neon-income)', color: '#FFFFFF' }}
                      >
                        <LogOut size={12} />
                        <span>锁定换人</span>
                      </button>
                    </div>
                  )}

                  {/* 新建家庭成员隐私账号（支持自选可爱头像） */}
                  <div
                    className="p-3.5 rounded-2xl space-y-2.5"
                    style={{
                      background: 'var(--bg-input)',
                      border: '1px solid var(--border-subtle)',
                    }}
                  >
                    <div className="text-xs font-bold flex items-center gap-1.5" style={{ color: 'var(--text-primary)' }}>
                      <UserPlus size={14} style={{ color: 'var(--neon-primary)' }} />
                      {vault.profiles.length === 0
                        ? '第 1 步：创建你的主隐私账号（承接现有账单）'
                        : '添加一位新家庭成员的独立空间'}
                    </div>

                    {/* 快捷挑一个专属头像 */}
                    <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5">
                      {PRESET_AVATARS.slice(0, 8).map((av) => {
                        const picked = newAvatar === av.id;
                        return (
                          <button
                            key={av.id}
                            type="button"
                            onClick={() => {
                              hapticLight();
                              setNewAvatar(av.id);
                            }}
                            className="p-0.5 rounded-full shrink-0 cursor-pointer transition-transform active:scale-90"
                            style={{
                              boxShadow: picked ? '0 0 0 2px var(--neon-primary)' : 'none',
                              opacity: picked ? 1 : 0.65,
                            }}
                            title={av.label}
                          >
                            <UserAvatarBubble avatar={av.id} nickname={av.label} size={32} />
                          </button>
                        );
                      })}
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <input
                        value={newUsername}
                        onChange={(e) => setNewUsername(e.target.value)}
                        autoCapitalize="none"
                        autoCorrect="off"
                        spellCheck={false}
                        placeholder="登录账号（中文/字母皆可）"
                        className="px-3 py-2 rounded-xl text-xs outline-none"
                        style={{ background: 'var(--bg-card-solid)', color: 'var(--text-primary)' }}
                      />
                      <input
                        value={newDisplayName}
                        onChange={(e) => setNewDisplayName(e.target.value)}
                        placeholder="显示昵称（如 妈妈）"
                        className="px-3 py-2 rounded-xl text-xs outline-none"
                        style={{ background: 'var(--bg-card-solid)', color: 'var(--text-primary)' }}
                      />
                    </div>
                    <div
                      className="flex items-center gap-2 px-3 py-2 rounded-xl"
                      style={{ background: 'var(--bg-card-solid)' }}
                    >
                      <Lock size={13} style={{ color: 'var(--text-muted)' }} />
                      <input
                        type={showNewPwd ? 'text' : 'password'}
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        placeholder="设置该账号专属密码（至少 4 位）"
                        className="flex-1 bg-transparent text-xs outline-none"
                        style={{ color: 'var(--text-primary)' }}
                      />
                      <button
                        type="button"
                        onClick={() => setShowNewPwd((v) => !v)}
                        className="p-0.5 cursor-pointer"
                        style={{ color: 'var(--text-muted)' }}
                      >
                        {showNewPwd ? <EyeOff size={13} /> : <Eye size={13} />}
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={handleCreateFamilyAccount}
                      className="w-full py-2.5 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1 cursor-pointer"
                      style={{
                        background: 'var(--neon-primary)',
                        color: 'var(--on-neon-primary)',
                      }}
                    >
                      <Plus size={13} />
                      <span>
                        {vault.profiles.length === 0 ? '创建主管理员空间' : '创建独立家人空间'}
                      </span>
                    </button>
                  </div>

                  {/* 隐私设置选项 */}
                  {vault.profiles.length > 0 && (
                    <label
                      className="flex items-center justify-between gap-2 px-3 py-2.5 rounded-2xl text-xs cursor-pointer"
                      style={{ background: 'var(--bg-input)', color: 'var(--text-secondary)' }}
                    >
                      <span>锁屏时隐藏上次登录账号名（更高隐私）</span>
                      <input
                        type="checkbox"
                        checked={!vault.rememberLastUsername}
                        onChange={(e) => {
                          const next: PrivacyVaultConfig = {
                            ...vault,
                            rememberLastUsername: !e.target.checked,
                            lastUsername: e.target.checked ? undefined : vault.lastUsername,
                          };
                          savePrivacyVault(next);
                          onVaultChanged(next);
                        }}
                        className="accent-indigo-500 cursor-pointer"
                      />
                    </label>
                  )}

                  {/* 已建隐私空间管理（仅主空间管理员可见） */}
                  {vault.profiles.length > 0 && (
                    <div className="space-y-2">
                      <div className="text-[11px] font-bold px-0.5" style={{ color: 'var(--text-muted)' }}>
                        本机已建隐私账号（共 {vault.profiles.length} 个 · 仅主空间可见）
                      </div>
                      {vault.profiles.map((p) => {
                        const isCur = p.id === vault.activeProfileId;
                        return (
                          <div
                            key={p.id}
                            className="p-2.5 rounded-2xl space-y-2"
                            style={{
                              background: 'var(--bg-input)',
                              border: `1px solid ${isCur ? 'var(--neon-primary)' : 'var(--border-subtle)'}`,
                            }}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-2 min-w-0">
                                <UserAvatarBubble
                                  avatar={isCur ? currentAvatar || p.avatar : p.avatar}
                                  nickname={p.displayName}
                                  size={34}
                                />
                                <div className="min-w-0">
                                  <div className="text-xs font-bold flex items-center gap-1 flex-wrap" style={{ color: 'var(--text-primary)' }}>
                                    <span className="truncate">{p.displayName}</span>
                                    <span className="text-[10px] font-mono" style={{ color: 'var(--text-muted)' }}>
                                      @{p.username}
                                    </span>
                                    {isCur && (
                                      <span
                                        className="px-1.5 py-0.5 rounded-full text-[9px] font-bold"
                                        style={{ background: 'var(--neon-primary)', color: 'var(--on-neon-primary)' }}
                                      >
                                        当前
                                      </span>
                                    )}
                                  </div>
                                  <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                                    {p.id === DEFAULT_PROFILE_ID ? '主管理员空间' : '独立物理隔离空间'}
                                  </div>
                                </div>
                              </div>
                              <div className="flex items-center gap-1 shrink-0">
                                {!isCur && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      hapticLight();
                                      setSwitchingFor(switchingFor === p.id ? null : p.id);
                                      setSwitchPwd('');
                                      setChangingPwdFor(null);
                                    }}
                                    className="px-2 py-1 rounded-lg text-[10px] font-bold inline-flex items-center gap-0.5 cursor-pointer"
                                    style={{
                                      background: 'color-mix(in srgb, var(--neon-primary) 14%, var(--bg-card-solid))',
                                      color: 'var(--neon-primary)',
                                    }}
                                  >
                                    <ArrowRightLeft size={10} />
                                    <span>切换</span>
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => {
                                    hapticLight();
                                    setRenamingUserFor(renamingUserFor === p.id ? null : p.id);
                                    setNextAccUsername(p.username);
                                    setChangingPwdFor(null);
                                    setSwitchingFor(null);
                                  }}
                                  className="px-2 py-1 rounded-lg text-[10px] font-semibold cursor-pointer"
                                  style={{ background: 'var(--bg-card-solid)', color: 'var(--text-secondary)' }}
                                >
                                  改账号
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    hapticLight();
                                    setChangingPwdFor(changingPwdFor === p.id ? null : p.id);
                                    setNextAccPwd('');
                                    setRenamingUserFor(null);
                                    setSwitchingFor(null);
                                  }}
                                  className="px-2 py-1 rounded-lg text-[10px] font-semibold cursor-pointer"
                                  style={{ background: 'var(--bg-card-solid)', color: 'var(--text-secondary)' }}
                                >
                                  改密码
                                </button>
                                {p.id !== DEFAULT_PROFILE_ID && !isCur && (
                                  <button
                                    type="button"
                                    onClick={() => setPendingDeleteProfile(p)}
                                    className="p-1.5 rounded-lg cursor-pointer"
                                    style={{
                                      background: 'color-mix(in srgb, var(--neon-expense) 12%, var(--bg-card-solid))',
                                      color: 'var(--neon-expense)',
                                    }}
                                    title="删除该独立空间"
                                  >
                                    <Trash2 size={12} />
                                  </button>
                                )}
                              </div>
                            </div>

                            {/* 验证密码直接切入该空间 */}
                            {switchingFor === p.id && (
                              <div className="flex items-center gap-1.5 pt-0.5">
                                <input
                                  type="password"
                                  value={switchPwd}
                                  onChange={(e) => setSwitchPwd(e.target.value)}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter') void handleDirectSwitch(p.id);
                                  }}
                                  placeholder={`输入「${p.displayName}」的密码切入空间`}
                                  className="flex-1 px-2.5 py-1.5 rounded-xl text-xs outline-none"
                                  style={{ background: 'var(--bg-card-solid)', color: 'var(--text-primary)' }}
                                />
                                <button
                                  type="button"
                                  disabled={switchingBusy || !switchPwd.trim()}
                                  onClick={() => void handleDirectSwitch(p.id)}
                                  className="px-3 py-1.5 rounded-xl text-[11px] font-bold cursor-pointer disabled:opacity-45"
                                  style={{ background: 'var(--neon-primary)', color: 'var(--on-neon-primary)' }}
                                >
                                  {switchingBusy ? '验证中' : '进入'}
                                </button>
                              </div>
                            )}

                            {/* 修改登录账号名输入框 */}
                            {renamingUserFor === p.id && (
                              <div className="flex items-center gap-1.5 pt-0.5">
                                <input
                                  value={nextAccUsername}
                                  onChange={(e) => setNextAccUsername(e.target.value)}
                                  autoCapitalize="none"
                                  autoCorrect="off"
                                  spellCheck={false}
                                  placeholder="输入新登录账号名（中文/字母/数字）"
                                  className="flex-1 px-2.5 py-1.5 rounded-xl text-xs outline-none"
                                  style={{ background: 'var(--bg-card-solid)', color: 'var(--text-primary)' }}
                                />
                                <button
                                  type="button"
                                  onClick={() => handleUpdateAccUsername(p.id)}
                                  className="px-3 py-1.5 rounded-xl text-[11px] font-bold cursor-pointer"
                                  style={{ background: 'var(--neon-primary)', color: 'var(--on-neon-primary)' }}
                                >
                                  保存
                                </button>
                              </div>
                            )}

                            {/* 修改密码输入框 */}
                            {changingPwdFor === p.id && (
                              <div className="flex items-center gap-1.5 pt-0.5">
                                <input
                                  type="password"
                                  value={nextAccPwd}
                                  onChange={(e) => setNextAccPwd(e.target.value)}
                                  placeholder="输入新密码（至少 4 位）"
                                  className="flex-1 px-2.5 py-1.5 rounded-xl text-xs outline-none"
                                  style={{ background: 'var(--bg-card-solid)', color: 'var(--text-primary)' }}
                                />
                                <button
                                  type="button"
                                  onClick={() => handleUpdateAccPwd(p.id)}
                                  className="px-3 py-1.5 rounded-xl text-[11px] font-bold cursor-pointer"
                                  style={{ background: 'var(--neon-primary)', color: 'var(--on-neon-primary)' }}
                                >
                                  确定
                                </button>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* 关闭多账号锁（保留主空间数据，退回自由进入） */}
                  {isMultiUserActive && (
                    <button
                      type="button"
                      onClick={() => setConfirmDisableMultiOpen(true)}
                      className="w-full py-2.5 rounded-2xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                      style={{
                        background: 'color-mix(in srgb, var(--neon-expense) 10%, var(--bg-input))',
                        color: 'var(--neon-expense)',
                        border: '1px solid color-mix(in srgb, var(--neon-expense) 26%, transparent)',
                      }}
                    >
                      <ShieldOff size={13} />
                      <span>关闭家庭多账号锁（保留主账单，退回自由进入）</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* 3 秒防呆确认：删除家人独立空间（支持选择是否连同该账号的每日自动备份一块删！） */}
      <SafeDeleteModal
        open={Boolean(pendingDeleteProfile)}
        title="确定要删除这个独立隐私空间吗？"
        targetSummary={
          pendingDeleteProfile
            ? `账号「${pendingDeleteProfile.displayName} (@${pendingDeleteProfile.username})」`
            : undefined
        }
        description="该账号下独立保存的账单、手绘日记、头像和萌宠数据都会永久清空，不会影响主账号或其他家人。"
        extraCheckbox={{
          label: '同时彻底删除该账号的每日自动备份',
          hint: '勾选后连同昨晚自动备份一并清除不留痕迹；取消勾选则会保留该账号最后一份备份用于应急恢复。',
          defaultChecked: true,
        }}
        onCancel={() => setPendingDeleteProfile(null)}
        onConfirm={(alsoDeleteBackup) => {
          if (pendingDeleteProfile) {
            void handleDeleteProfileConfirmed(pendingDeleteProfile, Boolean(alsoDeleteBackup));
          }
          setPendingDeleteProfile(null);
        }}
      />

      {/* 3 秒防呆确认：退出家庭多账号锁模式 */}
      <SafeDeleteModal
        open={confirmDisableMultiOpen}
        title="关闭家庭多账号锁模式？"
        targetSummary="启动 App 将不再要求输入账号密码"
        description="你的主空间账单和日记会 100% 保留不受影响；已创建的家人独立空间数据也会封存在本地，日后重新开启仍可管理。"
        confirmLabel="确认关闭多账号锁"
        onCancel={() => setConfirmDisableMultiOpen(false)}
        onConfirm={() => {
          setConfirmDisableMultiOpen(false);
          void handleDisableMultiUserConfirmed();
        }}
      />
    </>
  );
};
