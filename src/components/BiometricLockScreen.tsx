import React from 'react';
import { Fingerprint, Lock, ShieldCheck } from 'lucide-react';

interface BiometricLockScreenProps {
  verifying: boolean;
  errorMsg: string | null;
  onUnlockClick: () => void;
}

export const BiometricLockScreen: React.FC<BiometricLockScreenProps> = ({
  verifying,
  errorMsg,
  onUnlockClick,
}) => {
  return (
    <div
      className="fixed inset-0 z-[100] flex flex-col items-center justify-center px-6 text-center"
      style={{
        backgroundColor: 'var(--bg-base)',
        backgroundImage:
          'radial-gradient(circle at 20% 20%, var(--bg-radial-1), transparent 50%), radial-gradient(circle at 80% 75%, var(--bg-radial-2), transparent 50%)',
      }}
    >
      <div className="neon-card-accent p-7 w-full max-w-xs space-y-5">
        <div className="flex flex-col items-center gap-3">
          <div
            className="w-16 h-16 rounded-3xl flex items-center justify-center"
            style={{
              background: 'color-mix(in srgb, var(--neon-primary) 14%, transparent)',
              border: '1.5px solid var(--neon-primary)',
              color: 'var(--neon-primary)',
            }}
          >
            <Fingerprint size={34} strokeWidth={1.9} />
          </div>
          <div>
            <h2 className="text-lg font-bold tracking-tight" style={{ color: 'var(--text-primary)' }}>
              时光记本已锁定
            </h2>
            <p className="text-xs mt-1" style={{ color: 'var(--text-secondary)' }}>
              请验证本人指纹以访问您的财务数据
            </p>
          </div>
        </div>

        {errorMsg && (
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

        <button
          type="button"
          disabled={verifying}
          onClick={onUnlockClick}
          className="w-full py-3 rounded-2xl text-sm font-bold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 active:scale-95 transition-transform"
          style={{
            background: 'linear-gradient(135deg, var(--neon-primary), var(--neon-secondary))',
            color: '#FFFFFF',
          }}
        >
          {verifying ? (
            <>
              <ShieldCheck size={17} />
              正在验证指纹...
            </>
          ) : (
            <>
              <Lock size={16} />
              点击验证指纹解锁
            </>
          )}
        </button>
      </div>
    </div>
  );
};
