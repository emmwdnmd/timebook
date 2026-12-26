import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, Trash2, X } from 'lucide-react';
import { hapticLight } from '../services/haptics';

interface SafeDeleteModalProps {
  open: boolean;
  title: string;
  targetSummary?: string;
  description?: string;
  confirmLabel?: string;
  cooldownSeconds?: number;
  onCancel: () => void;
  onConfirm: () => void;
}

/**
 * 全站统一「3 秒冷静期防呆删除确认弹窗」：
 * - 挂载至 document.body 顶层，免疫父级 transform/overflow 裁切；
 * - 强制锁定 3 秒倒计时（3s → 2s → 1s → 确认删除），彻底杜绝手滑误删账单、日记与多人账本。
 */
export const SafeDeleteModal: React.FC<SafeDeleteModalProps> = ({
  open,
  title,
  targetSummary,
  description = '此操作不可撤回，请冷静确认后再执行删除。',
  confirmLabel = '确认删除',
  cooldownSeconds = 3,
  onCancel,
  onConfirm,
}) => {
  const [secondsLeft, setSecondsLeft] = useState(cooldownSeconds);

  useEffect(() => {
    if (!open) return;
    setSecondsLeft(cooldownSeconds);
    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(timer);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [open, cooldownSeconds]);

  if (!open) return null;

  const locked = secondsLeft > 0;
  const progressPct =
    cooldownSeconds > 0
      ? Math.min(100, Math.round(((cooldownSeconds - secondsLeft) / cooldownSeconds) * 100))
      : 100;

  return createPortal(
    <div
      className="fixed inset-0 z-[9999] flex items-center justify-center p-5"
      style={{
        background: 'rgba(15, 23, 42, 0.56)',
        backdropFilter: 'blur(6px)',
        WebkitBackdropFilter: 'blur(6px)',
      }}
      onClick={(e) => {
        e.stopPropagation();
        onCancel();
      }}
    >
      <div
        className="motion-panel w-full max-w-[332px] rounded-3xl p-5 space-y-4 shadow-2xl relative"
        style={{
          background: 'var(--bg-elevated)',
          border: '1px solid color-mix(in srgb, var(--neon-expense) 32%, var(--border-subtle))',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onCancel}
          className="absolute top-3.5 right-3.5 p-1.5 rounded-full cursor-pointer"
          style={{ background: 'var(--bg-input)', color: 'var(--text-muted)' }}
          aria-label="关闭"
        >
          <X size={14} />
        </button>

        {/* 警示图标与标题 */}
        <div className="flex flex-col items-center text-center gap-2 pt-1">
          <div
            className="w-12 h-12 rounded-2xl flex items-center justify-center"
            style={{
              background: 'color-mix(in srgb, var(--neon-expense) 14%, transparent)',
              color: 'var(--neon-expense)',
              border: '1px solid color-mix(in srgb, var(--neon-expense) 28%, transparent)',
            }}
          >
            <AlertTriangle size={24} />
          </div>
          <h3 className="text-[15px] font-extrabold leading-snug" style={{ color: 'var(--text-primary)' }}>
            {title}
          </h3>
        </div>

        {/* 即将删除的对象摘要 */}
        {targetSummary && (
          <div
            className="px-3 py-2.5 rounded-2xl text-xs font-semibold text-center break-words leading-relaxed"
            style={{
              background: 'var(--bg-input)',
              color: 'var(--text-primary)',
              border: '1px dashed var(--border-strong)',
            }}
          >
            {targetSummary}
          </div>
        )}

        <p className="text-[11.5px] leading-relaxed text-center" style={{ color: 'var(--text-muted)' }}>
          {description}
        </p>

        {/* 底部操作按钮：取消 + 3 秒冷静期确认删除 */}
        <div className="grid grid-cols-2 gap-2.5 pt-1">
          <button
            type="button"
            onClick={() => {
              hapticLight();
              onCancel();
            }}
            className="py-2.5 rounded-2xl text-xs font-bold cursor-pointer active:scale-95 transition-transform"
            style={{
              background: 'var(--bg-input)',
              color: 'var(--text-primary)',
              border: '1px solid var(--border-subtle)',
            }}
          >
            我再想想
          </button>

          <button
            type="button"
            disabled={locked}
            onClick={() => {
              if (locked) return;
              hapticLight();
              onConfirm();
            }}
            className="relative overflow-hidden py-2.5 px-2 rounded-2xl text-xs font-bold flex items-center justify-center gap-1 transition-all cursor-pointer disabled:cursor-not-allowed active:scale-95"
            style={{
              background: locked
                ? 'color-mix(in srgb, var(--neon-expense) 22%, var(--bg-input))'
                : 'var(--neon-expense)',
              color: locked ? 'var(--neon-expense)' : '#FFFFFF',
              border: '1px solid color-mix(in srgb, var(--neon-expense) 45%, transparent)',
            }}
          >
            <Trash2 size={13} />
            <span className="tabular-nums whitespace-nowrap">
              {locked ? `${confirmLabel} (${secondsLeft}s)` : confirmLabel}
            </span>
            {locked && (
              <span
                className="absolute bottom-0 left-0 h-[3px] transition-all duration-1000 ease-linear"
                style={{
                  width: `${progressPct}%`,
                  background: 'var(--neon-expense)',
                }}
              />
            )}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};
