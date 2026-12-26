import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import {
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  LogOut,
  Plus,
  ShieldCheck,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {
  createPrivacyAccount,
  DEFAULT_PROFILE_ID,
  disablePasswordLock,
  PrivacyAccountProfile,
  PrivacyVaultConfig,
  removePrivacyAccount,
  savePrivacyVault,
  setSinglePasscode,
  updateAccountPassword,
} from '../services/privacyVault';
import { purgeProfileLedgerState } from '../services/storage';
import { hapticLight, hapticSuccess } from '../services/haptics';
import { SafeDeleteModal } from './SafeDeleteModal';

interface PrivacyAccountModalProps {
  open: boolean;
  vault: PrivacyVaultConfig;
  onClose: () => void;
  onVaultChanged: (nextVault: PrivacyVaultConfig) => void;
  onLockAndSwitchAccount: () => void;
  onNotify: (msg: string) => void;
}

export const PrivacyAccountModal: React.FC<PrivacyAccountModalProps> = ({
  open,
  vault,
  onClose,
  onVaultChanged,
  onLockAndSwitchAccount,
  onNotify,
}) => {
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
  const [newPassword, setNewPassword] = useState('');
  const [showNewPwd, setShowNewPwd] = useState(false);

  // 修改当前账号密码
  const [changingPwdFor, setChangingPwdFor] = useState<string | null>(null);
  const [nextAccPwd, setNextAccPwd] = useState('');
  const [pendingDeleteProfile, setPendingDeleteProfile] = useState<PrivacyAccountProfile | null>(null);

  if (!open || typeof document === 'undefined') return null;

  const activeProfile = vault.profiles.find((p) => p.id === vault.activeProfileId) || null;

  const handleSaveSinglePasscode = async () => {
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
    onNotify('已关闭自定义密码锁');
  };

  const handleCreateFamilyAccount = async () => {
    try {
      const { vault: next, profile } = await createPrivacyAccount(vault, {
        username: newUsername,
        displayName: newDisplayName || newUsername,
        password: newPassword,
      });
      onVaultChanged(next);
      setNewUsername('');
      setNewDisplayName('');
      setNewPassword('');
      hapticSuccess();
      onNotify(
        profile.id === DEFAULT_PROFILE_ID
          ? `已创建主账号「${profile.username}」，原账单和日记已自动保护归入该账号！`
          : `已创建独立隐私账号「${profile.username}」，锁屏后输入它的账号密码即可进入专属空白空间`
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
      onNotify('账号密码已更新');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : '修改密码失败');
    }
  };

  const handleDeleteProfileConfirmed = async (profile: PrivacyAccountProfile) => {
    await purgeProfileLedgerState(profile.id);
    const next = removePrivacyAccount(vault, profile.id);
    onVaultChanged(next);
    onNotify(`已移除隐私账号「${profile.username}」及其独立空间`);
  };

  return createPortal(
    <div className="sheet-backdrop" style={{ zIndex: 86 }} onClick={onClose}>
      <div
        className="sheet-panel"
        style={{ height: '86vh', maxHeight: '86vh' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="px-4 pt-4 pb-3 flex items-center justify-between gap-2 shrink-0"
          style={{ borderBottom: '1px solid var(--border-subtle)' }}
        >
          <div className="flex items-center gap-2">
            <div
              className="w-8 h-8 rounded-xl flex items-center justify-center"
              style={{
                background: 'color-mix(in srgb, var(--neon-primary) 14%, transparent)',
                color: 'var(--neon-primary)',
              }}
            >
              <ShieldCheck size={17} />
            </div>
            <div>
              <div className="text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
                密码锁 & 家庭多账号隐私空间
              </div>
              <div className="text-[10.5px]" style={{ color: 'var(--text-muted)' }}>
                本机加密隔离 · 不同账号密码进入各自独立账本与日记
              </div>
            </div>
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

        <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-3.5">
          {tab === 'single' ? (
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
                    : vault.mode === 'multi_user'
                    ? '当前使用家庭多账号模式'
                    : '未设置自定义密码'}
                </div>
                <div className="text-[11px] leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                  支持 4~24 位数字或字母密码，采用本地 PBKDF2 加盐加密校验（绝不明文保存），连输错 5 次自动保护锁定 30 秒。可与手机指纹同时使用！
                </div>
              </div>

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
            </div>
          ) : (
            <div className="space-y-3.5">
              {/* 隐私隔离原理大白话说明 */}
              <div
                className="p-3 rounded-2xl text-[11px] leading-relaxed space-y-1"
                style={{
                  background: 'color-mix(in srgb, var(--neon-primary) 9%, var(--bg-input))',
                  border: '1px solid var(--border-subtle)',
                  color: 'var(--text-secondary)',
                }}
              >
                <div className="font-bold" style={{ color: 'var(--text-primary)' }}>
                  家庭共用一部手机，彼此隐私完全隔离：
                </div>
                <div>• 每个账号有独立「账号名 + 密码」，进入后只能看到自己的账单、日记、萌宠与皮肤。</div>
                <div>• 锁屏登录页<strong>默认不显示任何账号列表</strong>，别人拿手机根本不知道上面还有几个隐私空间！</div>
                <div>• 第 1 个创建的账号会自动保护并承接你现在手机里的所有历史数据，零丢失。</div>
              </div>

              {/* 当前激活空间 + 立刻锁定切账号 */}
              {activeProfile && (
                <div
                  className="p-3 rounded-2xl flex items-center justify-between gap-2"
                  style={{
                    background: 'color-mix(in srgb, var(--neon-income) 11%, var(--bg-input))',
                    border: '1px solid color-mix(in srgb, var(--neon-income) 38%, transparent)',
                  }}
                >
                  <div className="min-w-0">
                    <div className="text-xs font-bold" style={{ color: 'var(--neon-income)' }}>
                      当前已登录：{activeProfile.displayName}（@{activeProfile.username}）
                    </div>
                    <div className="text-[10px] mt-0.5" style={{ color: 'var(--text-secondary)' }}>
                      点右侧按钮立即锁屏，交给家人输入他们自己的账号密码
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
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

              {/* 新建家庭成员隐私账号 */}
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
                    ? '第 1 步：创建你的主隐私账号（承接原数据）'
                    : '添加一位新家庭成员的独立隐私账号'}
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    value={newUsername}
                    onChange={(e) => setNewUsername(e.target.value)}
                    placeholder="登录账号名（如 baba）"
                    className="px-3 py-2 rounded-xl text-xs outline-none"
                    style={{ background: 'var(--bg-card-solid)', color: 'var(--text-primary)' }}
                  />
                  <input
                    value={newDisplayName}
                    onChange={(e) => setNewDisplayName(e.target.value)}
                    placeholder="显示昵称（如 爸爸）"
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
                    placeholder="设置专属密码（至少 4 位）"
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
                  className="w-full py-2 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1 cursor-pointer"
                  style={{
                    background: 'var(--neon-primary)',
                    color: 'var(--on-neon-primary)',
                  }}
                >
                  <Plus size={13} />
                  <span>创建独立隐私空间</span>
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

              {/* 已建隐私空间管理（仅本人管理界面可见） */}
              {vault.profiles.length > 0 && (
                <div className="space-y-1.5">
                  <div className="text-[11px] font-bold" style={{ color: 'var(--text-muted)' }}>
                    本机已建隐私账号（共 {vault.profiles.length} 个）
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
                          <div className="min-w-0">
                            <div className="text-xs font-bold flex items-center gap-1.5" style={{ color: 'var(--text-primary)' }}>
                              <span>{p.displayName}</span>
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
                              {p.id === DEFAULT_PROFILE_ID ? '主数据空间' : '独立加密隔离空间'}
                            </div>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => {
                                setChangingPwdFor(changingPwdFor === p.id ? null : p.id);
                                setNextAccPwd('');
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

                        {changingPwdFor === p.id && (
                          <div className="flex items-center gap-1.5">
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
            </div>
          )}
        </div>
      </div>

      <SafeDeleteModal
        open={Boolean(pendingDeleteProfile)}
        title="确定要删除这个独立隐私空间吗？"
        targetSummary={
          pendingDeleteProfile
            ? `账号「${pendingDeleteProfile.displayName} (@${pendingDeleteProfile.username})」`
            : undefined
        }
        description="该账号下独立保存的账单、手绘日记和萌宠数据都会永久清空，不会影响其他账号。"
        onCancel={() => setPendingDeleteProfile(null)}
        onConfirm={() => {
          if (pendingDeleteProfile) void handleDeleteProfileConfirmed(pendingDeleteProfile);
          setPendingDeleteProfile(null);
        }}
      />
    </div>,
    document.body
  );
};
