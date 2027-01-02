import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Eye,
  EyeOff,
  Fingerprint,
  KeyRound,
  Lock,
  ShieldCheck,
  User,
  Users,
} from 'lucide-react';
import {
  getLockoutRemainingSeconds,
  PrivacyVaultConfig,
} from '../services/privacyVault';
import { hapticLight } from '../services/haptics';
import { isIOSNative } from '../services/nativeBridge';
import { useI18n } from '../i18n';

interface BiometricLockScreenProps {
  vault: PrivacyVaultConfig;
  biometricEnabled: boolean;
  verifying: boolean;
  errorMsg: string | null;
  onUnlockBiometric: () => void;
  onUnlockSinglePassword: (password: string) => Promise<void>;
  onUnlockMultiUser: (username: string, password: string) => Promise<void>;
}

export const BiometricLockScreen: React.FC<BiometricLockScreenProps> = ({
  vault,
  biometricEnabled,
  verifying,
  errorMsg,
  onUnlockBiometric,
  onUnlockSinglePassword,
  onUnlockMultiUser,
}) => {
  const { t } = useI18n();
  const isIOS = isIOSNative();
  const isMultiUser = vault.mode === 'multi_user' && vault.profiles.length > 0;
  const isPasscode = vault.mode === 'passcode' && Boolean(vault.singlePasswordHash);

  const [username, setUsername] = useState(
    isMultiUser && vault.rememberLastUsername && vault.lastUsername ? vault.lastUsername : ''
  );
  const [password, setPassword] = useState('');
  const [showPwd, setShowPwd] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [lockoutSec, setLockoutSec] = useState(() => getLockoutRemainingSeconds(vault));

  // 每次锁屏重新出现或配置变化时，确保未勾选「记住账号」绝不残留上一位家人的账号名与密码
  useEffect(() => {
    setPassword('');
    if (isMultiUser) {
      setUsername(vault.rememberLastUsername && vault.lastUsername ? vault.lastUsername : '');
    } else {
      setUsername('');
    }
  }, [isMultiUser, vault.rememberLastUsername, vault.lastUsername]);

  useEffect(() => {
    const rem = getLockoutRemainingSeconds(vault);
    setLockoutSec(rem);
    if (rem <= 0) return;
    const timer = window.setInterval(() => {
      const next = getLockoutRemainingSeconds(vault);
      setLockoutSec(next);
      if (next <= 0) window.clearInterval(timer);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [vault]);

  const handleSubmit = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (submitting || lockoutSec > 0) return;
    if (isMultiUser) {
      if (!username.trim() || !password.trim()) return;
      hapticLight();
      setSubmitting(true);
      try {
        await onUnlockMultiUser(username, password);
        setPassword('');
      } finally {
        setSubmitting(false);
      }
      return;
    }
    if (isPasscode) {
      if (!password.trim()) return;
      hapticLight();
      setSubmitting(true);
      try {
        await onUnlockSinglePassword(password);
        setPassword('');
      } finally {
        setSubmitting(false);
      }
    }
  };

  const lockNode = (
    <div
      className="fixed inset-0 z-[10020] flex flex-col items-center justify-center px-5 text-center"
      style={{
        backgroundColor: 'var(--bg-base)',
        backgroundImage:
          'radial-gradient(circle at 20% 20%, var(--bg-radial-1), transparent 50%), radial-gradient(circle at 80% 75%, var(--bg-radial-2), transparent 50%)',
      }}
    >
      <div className="neon-card-accent p-6 w-full max-w-[340px] space-y-4">
        <div className="flex flex-col items-center gap-2.5">
          <div className="relative">
            <div
              className="w-16 h-16 rounded-[20px] overflow-hidden"
              style={{
                border: '1.5px solid color-mix(in srgb, var(--neon-primary) 50%, transparent)',
                boxShadow: '0 8px 22px rgba(194, 103, 30, 0.22)',
              }}
            >
              <img
                src="./icon-512.png"
                alt="时光记本"
                className="w-full h-full object-cover"
              />
            </div>
            <span
              className="absolute -bottom-1 -right-1 w-6 h-6 rounded-full flex items-center justify-center shadow"
              style={{
                background: 'var(--neon-primary)',
                color: 'var(--on-neon-primary)',
                border: '2px solid var(--bg-card-solid)',
              }}
            >
              {isMultiUser ? (
                <Users size={12} strokeWidth={2.2} />
              ) : isPasscode ? (
                <KeyRound size={12} strokeWidth={2.2} />
              ) : (
                <Fingerprint size={13} strokeWidth={2.2} />
              )}
            </span>
          </div>
          <div>
            <h2 className="text-lg font-bold tracking-tight" style={{ color: 'var(--text-primary)' }}>
              {isMultiUser ? t('lock.multiTitle') : t('lock.singleTitle')}
            </h2>
            <p className="text-[11.5px] mt-1 leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
              {isMultiUser
                ? t('lock.multiDesc')
                : isPasscode
                ? isIOS
                  ? '请输入自定义密码或使用面容 ID / 触控 ID 验证进入'
                  : t('lock.singleDesc')
                : isIOS
                ? '请验证本人面容 ID 或触控 ID 以访问您的财务数据'
                : t('lock.bioDesc')}
            </p>
          </div>
        </div>

        {(isMultiUser || isPasscode) && (
          <form onSubmit={handleSubmit} className="space-y-2.5 text-left">
            {isMultiUser && (
              <div
                className="flex items-center gap-2 px-3 py-2.5 rounded-2xl"
                style={{
                  background: 'var(--bg-input)',
                  border: '1px solid var(--border-subtle)',
                }}
              >
                <User size={15} style={{ color: 'var(--text-muted)' }} />
                <input
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder={t('lock.userPlaceholder')}
                  autoComplete="username"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  enterKeyHint="next"
                  className="flex-1 bg-transparent text-xs font-semibold outline-none"
                  style={{ color: 'var(--text-primary)' }}
                />
              </div>
            )}

            <div
              className="flex items-center gap-2 px-3 py-2.5 rounded-2xl"
              style={{
                background: 'var(--bg-input)',
                border: '1px solid var(--border-subtle)',
              }}
            >
              <Lock size={15} style={{ color: 'var(--text-muted)' }} />
              <input
                type={showPwd ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={isMultiUser ? '请输入该账号的密码' : '请输入解锁密码'}
                autoComplete="current-password"
                className="flex-1 bg-transparent text-xs font-semibold outline-none"
                style={{ color: 'var(--text-primary)' }}
              />
              <button
                type="button"
                onClick={() => setShowPwd((v) => !v)}
                className="p-0.5 cursor-pointer"
                style={{ color: 'var(--text-muted)' }}
              >
                {showPwd ? <EyeOff size={14} /> : <Eye size={14} />}
              </button>
            </div>

            {errorMsg && (
              <div
                className="text-[11px] px-3 py-2 rounded-xl text-center"
                style={{
                  background: 'color-mix(in srgb, var(--neon-expense) 12%, transparent)',
                  color: 'var(--neon-expense)',
                }}
              >
                {errorMsg}
              </div>
            )}

            {lockoutSec > 0 && (
              <div
                className="text-[11px] px-3 py-2 rounded-xl text-center font-semibold tabular-nums"
                style={{
                  background: 'color-mix(in srgb, var(--neon-warn) 14%, transparent)',
                  color: 'var(--neon-warn)',
                }}
              >
                防暴力试探保护中：请等待 {lockoutSec} 秒后再输入
              </div>
            )}

            <button
              type="submit"
              disabled={
                submitting ||
                lockoutSec > 0 ||
                !password.trim() ||
                (isMultiUser && !username.trim())
              }
              className="w-full py-2.5 rounded-2xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-45 active:scale-95 transition-transform"
              style={{
                background: 'var(--neon-primary)',
                color: 'var(--on-neon-primary)',
              }}
            >
              <ShieldCheck size={15} />
              <span>{submitting ? '…' : isMultiUser ? t('lock.submitMulti') : t('lock.submitSingle')}</span>
            </button>
          </form>
        )}

        {/* 单纯指纹错误提示 */}
        {!isMultiUser && !isPasscode && errorMsg && (
          <div
            className="text-xs px-3 py-2 rounded-xl"
            style={{
              background: 'color-mix(in srgb, var(--neon-expense) 12%, transparent)',
              color: 'var(--neon-expense)',
            }}
          >
            {errorMsg}
          </div>
        )}

        {/* 指纹快捷验证（在纯指纹模式、单人密码+指纹双锁，或家庭账号开启指纹时可用） */}
        {biometricEnabled && !isMultiUser && (
          <button
            type="button"
            disabled={verifying}
            onClick={onUnlockBiometric}
            className="w-full py-2.5 rounded-2xl text-xs font-bold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 active:scale-95 transition-transform"
            style={{
              background: isPasscode
                ? 'var(--bg-input)'
                : 'linear-gradient(135deg, var(--neon-primary), var(--neon-secondary))',
              color: isPasscode ? 'var(--neon-primary)' : '#FFFFFF',
              border: isPasscode ? '1px solid var(--border-strong)' : 'none',
            }}
          >
            <Fingerprint size={16} />
            <span>{verifying ? '…' : isIOS ? '验证面容 ID / 触控 ID 解锁' : t('lock.bioBtn')}</span>
          </button>
        )}

        <div className="text-[10px] flex items-center justify-center gap-1 pt-1" style={{ color: 'var(--text-muted)' }}>
          <ShieldCheck size={11} />
          <span>{t('lock.footer')}</span>
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(lockNode, document.body) : lockNode;
};
