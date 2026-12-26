import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { BookOpen, Check, FileText, List, Loader2, Printer, X } from 'lucide-react';
import {
  DIARY_PRINT_PAPER_SIZES,
  DiaryPrintPaperSize,
} from '../services/diaryPrintService';
import { hapticLight } from '../services/haptics';

export interface DiaryPrintSelection {
  scope: 'single' | 'all';
  includeCover: boolean;
  includeToc: boolean;
  paperSize: DiaryPrintPaperSize;
}

interface DiaryPrintOptionsModalProps {
  open: boolean;
  defaultScope: 'single' | 'all';
  canChooseScope?: boolean;
  singleLabel?: string;
  totalEntriesCount: number;
  busy?: boolean;
  onClose: () => void;
  onConfirm: (selection: DiaryPrintSelection) => void;
}

export const DiaryPrintOptionsModal: React.FC<DiaryPrintOptionsModalProps> = ({
  open,
  defaultScope,
  canChooseScope = true,
  singleLabel = '仅当前这一篇',
  totalEntriesCount,
  busy = false,
  onClose,
  onConfirm,
}) => {
  const [scope, setScope] = useState<'single' | 'all'>(defaultScope);
  const [includeCover, setIncludeCover] = useState<boolean>(defaultScope === 'all');
  const [includeToc, setIncludeToc] = useState<boolean>(defaultScope === 'all');
  const [paperSize, setPaperSize] = useState<DiaryPrintPaperSize>('A4');

  useEffect(() => {
    if (open) {
      setScope(defaultScope);
      setIncludeCover(defaultScope === 'all');
      setIncludeToc(defaultScope === 'all');
    }
  }, [open, defaultScope]);

  if (!open || typeof document === 'undefined') return null;

  const entryCount = scope === 'all' ? Math.min(20, Math.max(1, totalEntriesCount)) : 1;
  const estTocPages = includeToc ? Math.max(1, Math.ceil(entryCount / 13)) : 0;
  const estMinPages = (includeCover ? 1 : 0) + estTocPages + entryCount;

  return createPortal(
    <div
      className="sheet-backdrop"
      style={{ zIndex: 112 }}
      onClick={(e) => {
        e.stopPropagation();
        if (!busy) onClose();
      }}
    >
      <div className="sheet-panel" onClick={(e) => e.stopPropagation()}>
        <div
          className="px-5 pt-4 pb-3 flex items-center justify-between gap-2"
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
              <Printer size={16} />
            </div>
            <div>
              <div className="text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
                彩印 / 导出 PDF 设置
              </div>
              <div className="text-[10.5px]" style={{ color: 'var(--text-muted)' }}>
                支持附带精装封面、目录页与自定义纸张尺寸
              </div>
            </div>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            className="p-1.5 rounded-full cursor-pointer"
            style={{ background: 'var(--bg-input)', color: 'var(--text-secondary)' }}
          >
            <X size={16} />
          </button>
        </div>

        <div className="p-4 space-y-4 overflow-y-auto">
          {/* 1. 打印范围 */}
          {canChooseScope && totalEntriesCount > 1 && (
            <div className="space-y-1.5">
              <div className="text-xs font-bold" style={{ color: 'var(--text-secondary)' }}>
                打印范围
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    hapticLight();
                    setScope('all');
                    setIncludeCover(true);
                    setIncludeToc(true);
                  }}
                  className="p-2.5 rounded-2xl text-left cursor-pointer transition-all"
                  style={{
                    background:
                      scope === 'all'
                        ? 'color-mix(in srgb, var(--neon-primary) 13%, var(--bg-input))'
                        : 'var(--bg-input)',
                    border: `1.5px solid ${
                      scope === 'all' ? 'var(--neon-primary)' : 'var(--border-subtle)'
                    }`,
                  }}
                >
                  <div className="text-xs font-bold flex items-center gap-1.5" style={{ color: 'var(--text-primary)' }}>
                    <BookOpen size={13} style={{ color: 'var(--neon-primary)' }} />
                    <span>整本手绘册</span>
                  </div>
                  <div className="text-[10px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
                    共 {Math.min(20, totalEntriesCount)} 篇日记装订成册
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    hapticLight();
                    setScope('single');
                  }}
                  className="p-2.5 rounded-2xl text-left cursor-pointer transition-all"
                  style={{
                    background:
                      scope === 'single'
                        ? 'color-mix(in srgb, var(--neon-primary) 13%, var(--bg-input))'
                        : 'var(--bg-input)',
                    border: `1.5px solid ${
                      scope === 'single' ? 'var(--neon-primary)' : 'var(--border-subtle)'
                    }`,
                  }}
                >
                  <div className="text-xs font-bold flex items-center gap-1.5" style={{ color: 'var(--text-primary)' }}>
                    <FileText size={13} style={{ color: 'var(--neon-primary)' }} />
                    <span>{singleLabel}</span>
                  </div>
                  <div className="text-[10px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
                    单篇彩印，也可勾选封面目录
                  </div>
                </button>
              </div>
            </div>
          )}

          {/* 2. 附带装帧页：封面 + 目录 */}
          <div className="space-y-1.5">
            <div className="text-xs font-bold" style={{ color: 'var(--text-secondary)' }}>
              附带装帧页
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  hapticLight();
                  setIncludeCover((v) => !v);
                }}
                className="px-3 py-2.5 rounded-2xl flex items-center justify-between gap-2 cursor-pointer"
                style={{
                  background: includeCover
                    ? 'color-mix(in srgb, var(--neon-primary) 13%, var(--bg-input))'
                    : 'var(--bg-input)',
                  border: `1.5px solid ${
                    includeCover ? 'var(--neon-primary)' : 'var(--border-subtle)'
                  }`,
                }}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <BookOpen size={14} style={{ color: 'var(--neon-primary)' }} />
                  <div className="text-left min-w-0">
                    <div className="text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
                      精装封面
                    </div>
                    <div className="text-[9.5px] truncate" style={{ color: 'var(--text-muted)' }}>
                      含鎏金铭牌与时间跨度
                    </div>
                  </div>
                </div>
                <span
                  className="w-5 h-5 rounded-full flex items-center justify-center shrink-0"
                  style={{
                    background: includeCover ? 'var(--neon-primary)' : 'var(--bg-card-solid)',
                    color: includeCover ? 'var(--on-neon-primary)' : 'transparent',
                    border: `1px solid ${includeCover ? 'var(--neon-primary)' : 'var(--border-strong)'}`,
                  }}
                >
                  <Check size={12} strokeWidth={3} />
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  hapticLight();
                  setIncludeToc((v) => !v);
                }}
                className="px-3 py-2.5 rounded-2xl flex items-center justify-between gap-2 cursor-pointer"
                style={{
                  background: includeToc
                    ? 'color-mix(in srgb, var(--neon-primary) 13%, var(--bg-input))'
                    : 'var(--bg-input)',
                  border: `1.5px solid ${
                    includeToc ? 'var(--neon-primary)' : 'var(--border-subtle)'
                  }`,
                }}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <List size={14} style={{ color: 'var(--neon-primary)' }} />
                  <div className="text-left min-w-0">
                    <div className="text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
                      手绘目录页
                    </div>
                    <div className="text-[9.5px] truncate" style={{ color: 'var(--text-muted)' }}>
                      自动标好每篇页码
                    </div>
                  </div>
                </div>
                <span
                  className="w-5 h-5 rounded-full flex items-center justify-center shrink-0"
                  style={{
                    background: includeToc ? 'var(--neon-primary)' : 'var(--bg-card-solid)',
                    color: includeToc ? 'var(--on-neon-primary)' : 'transparent',
                    border: `1px solid ${includeToc ? 'var(--neon-primary)' : 'var(--border-strong)'}`,
                  }}
                >
                  <Check size={12} strokeWidth={3} />
                </span>
              </button>
            </div>
          </div>

          {/* 3. 选择纸张大小（A4 / B5 / A5 / A6） */}
          <div className="space-y-1.5">
            <div className="text-xs font-bold" style={{ color: 'var(--text-secondary)' }}>
              选择纸张大小
            </div>
            <div className="grid grid-cols-2 gap-2">
              {DIARY_PRINT_PAPER_SIZES.map((spec) => {
                const active = paperSize === spec.id;
                return (
                  <button
                    key={spec.id}
                    type="button"
                    onClick={() => {
                      hapticLight();
                      setPaperSize(spec.id);
                    }}
                    className="p-2.5 rounded-2xl text-left cursor-pointer transition-all"
                    style={{
                      background: active
                        ? 'color-mix(in srgb, var(--neon-primary) 13%, var(--bg-input))'
                        : 'var(--bg-input)',
                      border: `1.5px solid ${active ? 'var(--neon-primary)' : 'var(--border-subtle)'}`,
                    }}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
                        {spec.label}
                      </span>
                      {active && (
                        <Check size={13} strokeWidth={3} style={{ color: 'var(--neon-primary)' }} />
                      )}
                    </div>
                    <div className="text-[10px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
                      {spec.desc}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* 底部一键打印 */}
        <div
          className="px-4 pt-3 pb-1 flex items-center justify-between gap-3"
          style={{ borderTop: '1px solid var(--border-subtle)' }}
        >
          <div className="text-[11px] leading-tight" style={{ color: 'var(--text-muted)' }}>
            纸张 <strong style={{ color: 'var(--text-primary)' }}>{paperSize}</strong> · 预计{' '}
            <strong style={{ color: 'var(--neon-primary)' }}>{estMinPages}+ 页</strong>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={() =>
              onConfirm({
                scope,
                includeCover,
                includeToc,
                paperSize,
              })
            }
            className="px-5 py-2.5 rounded-2xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer active:scale-95 transition-transform disabled:opacity-60"
            style={{
              background: 'var(--neon-primary)',
              color: 'var(--on-neon-primary)',
            }}
          >
            {busy ? <Loader2 size={14} className="animate-spin" /> : <Printer size={14} />}
            <span>{busy ? '正在生成绘本页…' : '开始彩印 / 导出 PDF'}</span>
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};
