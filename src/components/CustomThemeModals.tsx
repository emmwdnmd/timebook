import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Check,
  CheckCircle2,
  CheckSquare,
  Edit3,
  Palette,
  Plus,
  Search,
  Shuffle,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { CustomThemePalette, CustomThemePreset, ThemeId } from '../types/ledger';
import {
  buildCssVarsFromCustomPalette,
  suggestReadableTextColor,
} from '../themes/presets';
import { hapticLight, hapticSuccess } from '../services/haptics';
import { SafeDeleteModal } from './SafeDeleteModal';

const COLOR_SLOTS: Array<{
  key: keyof CustomThemePalette;
  indexLabel: string;
  title: string;
  desc: string;
  swatches: string[];
}> = [
  {
    key: 'bgBase',
    indexLabel: '色彩 1',
    title: '页面大底色',
    desc: '整个软件最底层背景色',
    swatches: ['#F6EFE6', '#FBEBF1', '#E2F1ED', '#EAEFF8', '#14171F', '#181415'],
  },
  {
    key: 'bgCard',
    indexLabel: '色彩 2',
    title: '卡片面板色',
    desc: '记账卡片、日历格子底色',
    swatches: ['#FFFDF8', '#FFF9FC', '#F7FFFD', '#FFFFFF', '#1E2330', '#252021'],
  },
  {
    key: 'primary',
    indexLabel: '色彩 3',
    title: '主按钮高亮色',
    desc: '选中标签、核心按钮与图标色',
    swatches: ['#C2671E', '#D85888', '#158A7A', '#5669DC', '#9BB8DC', '#DFB974'],
  },
  {
    key: 'secondary',
    indexLabel: '色彩 4',
    title: '辅色与氛围光',
    desc: '柔和渐变点缀与装饰线条色',
    swatches: ['#E5A25D', '#EE98BC', '#67C2B7', '#7CB5EC', '#B8A8D8', '#C9A48C'],
  },
  {
    key: 'textColor',
    indexLabel: '色彩 5',
    title: '主要文字颜色',
    desc: '标题、金额与正文字体色',
    swatches: ['#2B1F17', '#3B1829', '#14332F', '#1E2538', '#F2EFEA', '#ECEFF6'],
  },
];

const DECOR_OPTIONS: Array<{ id: ThemeId | 'none'; label: string }> = [
  { id: 'warm-latte', label: '暖茶叶' },
  { id: 'sakura-mist', label: '落樱瓣' },
  { id: 'celadon-light', label: '青竹叶' },
  { id: 'minimal-frost', label: '软云朵' },
  { id: 'obsidian-ink', label: '鎏金月' },
  { id: 'cyber-neon', label: '小星球' },
  { id: 'aurora-pulse', label: '林间萤' },
  { id: 'none', label: '无贴片' },
];

const INSPIRATION_PALETTES: Array<{
  palette: CustomThemePalette;
  decorStyle: ThemeId | 'none';
}> = [
  {
    palette: {
      bgBase: '#F7EFE6',
      bgCard: '#FFFDF9',
      primary: '#C46D3B',
      secondary: '#E5A86E',
      textColor: '#2E2118',
    },
    decorStyle: 'warm-latte',
  },
  {
    palette: {
      bgBase: '#EFEAF8',
      bgCard: '#FDFBFF',
      primary: '#7D63C8',
      secondary: '#B59EE6',
      textColor: '#271E3E',
    },
    decorStyle: 'sakura-mist',
  },
  {
    palette: {
      bgBase: '#E9F2EC',
      bgCard: '#FAFDFB',
      primary: '#3B8366',
      secondary: '#86BFA5',
      textColor: '#193027',
    },
    decorStyle: 'celadon-light',
  },
  {
    palette: {
      bgBase: '#161922',
      bgCard: '#202533',
      primary: '#9BB9DF',
      secondary: '#C4B1DF',
      textColor: '#EFF2F8',
    },
    decorStyle: 'cyber-neon',
  },
  {
    palette: {
      bgBase: '#191514',
      bgCard: '#26201E',
      primary: '#DFB684',
      secondary: '#C99E9E',
      textColor: '#F5EFE9',
    },
    decorStyle: 'obsidian-ink',
  },
];

export function nextDefaultPresetName(existing: CustomThemePreset[]): string {
  const cnNums = ['一', '二', '三', '四', '五', '六', '七', '八', '九', '十'];
  for (let i = 0; i < 99; i++) {
    const candidate = i < cnNums.length ? `预设${cnNums[i]}` : `预设 ${i + 1}`;
    if (!existing.some((t) => t.name.trim() === candidate)) {
      return candidate;
    }
  }
  return `我的风格 ${existing.length + 1}`;
}

export function getDecorLabel(decorStyle: ThemeId | 'none'): string {
  return DECOR_OPTIONS.find((d) => d.id === decorStyle)?.label || '手绘贴片';
}

// ==================== 1. 自定义 5 色风格编辑器弹窗 ====================
interface CustomThemeEditorModalProps {
  open: boolean;
  editingPreset: CustomThemePreset | null;
  existingPresets: CustomThemePreset[];
  onClose: () => void;
  onSave: (preset: CustomThemePreset, applyNow: boolean) => void;
}

export const CustomThemeEditorModal: React.FC<CustomThemeEditorModalProps> = ({
  open,
  editingPreset,
  existingPresets,
  onClose,
  onSave,
}) => {
  const [name, setName] = useState('');
  const [palette, setPalette] = useState<CustomThemePalette>(INSPIRATION_PALETTES[0].palette);
  const [decorStyle, setDecorStyle] = useState<ThemeId | 'none'>('warm-latte');

  useEffect(() => {
    if (!open) return;
    if (editingPreset) {
      setName(editingPreset.name);
      setPalette({ ...editingPreset.palette });
      setDecorStyle(editingPreset.decorStyle || 'warm-latte');
    } else {
      setName(nextDefaultPresetName(existingPresets));
      const pick = INSPIRATION_PALETTES[existingPresets.length % INSPIRATION_PALETTES.length];
      setPalette({ ...pick.palette });
      setDecorStyle(pick.decorStyle);
    }
  }, [open, editingPreset, existingPresets]);

  const previewBuilt = useMemo(() => buildCssVarsFromCustomPalette(palette), [palette]);

  if (!open || typeof document === 'undefined') return null;

  const updateSlot = (key: keyof CustomThemePalette, hex: string) => {
    setPalette((prev) => {
      const next = { ...prev, [key]: hex };
      // 改卡片底色时若文字对比度太接近，友好联动推荐清晰文字色
      if (key === 'bgCard' || key === 'bgBase') {
        const prevSuggested = suggestReadableTextColor(prev.bgCard);
        if (prev.textColor.toLowerCase() === prevSuggested.toLowerCase()) {
          next.textColor = suggestReadableTextColor(key === 'bgCard' ? hex : prev.bgCard);
        }
      }
      return next;
    });
  };

  const handleShuffle = () => {
    hapticLight();
    const randomPick =
      INSPIRATION_PALETTES[Math.floor(Math.random() * INSPIRATION_PALETTES.length)];
    setPalette({ ...randomPick.palette });
    setDecorStyle(randomPick.decorStyle);
  };

  const handleSubmit = () => {
    const cleanName = name.trim() || nextDefaultPresetName(existingPresets);
    const now = Date.now();
    const saved: CustomThemePreset = editingPreset
      ? {
          ...editingPreset,
          name: cleanName,
          palette,
          decorStyle,
          updatedAt: now,
        }
      : {
          id: `custom_theme_${now}_${Math.random().toString(36).slice(2, 6)}`,
          name: cleanName,
          palette,
          decorStyle,
          createdAt: now,
          updatedAt: now,
        };
    hapticSuccess();
    onSave(saved, true);
  };

  return createPortal(
    <div
      className="sheet-backdrop"
      style={{ zIndex: 112 }}
      onClick={(e) => {
        e.stopPropagation();
        onClose();
      }}
    >
      <div
        className="sheet-panel"
        style={{ height: '90vh', maxHeight: '90vh' }}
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
              <Palette size={16} />
            </div>
            <div>
              <div className="text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
                {editingPreset ? '编辑自定义风格' : '调一个新自定义风格'}
              </div>
              <div className="text-[10.5px]" style={{ color: 'var(--text-muted)' }}>
                分别挑选色彩 1~5，每个颜色管不同区域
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

        <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-3.5">
          {/* 实时微型效果预览卡 */}
          <div
            className="rounded-2xl p-3 space-y-2.5 transition-colors"
            style={{
              backgroundColor: palette.bgBase,
              backgroundImage: `radial-gradient(circle at 12% 10%, ${previewBuilt.vars['--bg-radial-1']}, transparent 50%), radial-gradient(circle at 92% 22%, ${previewBuilt.vars['--bg-radial-2']}, transparent 52%)`,
              border: `1.5px solid ${previewBuilt.vars['--border-strong']}`,
            }}
          >
            <div className="flex items-center justify-between gap-2">
              <span
                className="text-[11px] font-bold"
                style={{ color: palette.textColor }}
              >
                实时预览 · {name.trim() || '未命名预设'}
              </span>
              <span
                className="px-2 py-0.5 rounded-full text-[9.5px] font-bold"
                style={{
                  background: palette.primary,
                  color: previewBuilt.vars['--on-neon-primary'],
                }}
              >
                {getDecorLabel(decorStyle)}
              </span>
            </div>
            <div
              className="rounded-xl p-2.5 flex items-center justify-between gap-2"
              style={{
                background: palette.bgCard,
                border: `1px solid ${previewBuilt.vars['--border-subtle']}`,
              }}
            >
              <div>
                <div className="text-[10px]" style={{ color: previewBuilt.vars['--text-secondary'] }}>
                  今日支出 · 示例卡片
                </div>
                <div className="text-sm font-extrabold tabular-nums" style={{ color: palette.textColor }}>
                  ¥36.50
                </div>
              </div>
              <div className="flex items-center gap-1.5">
                <span
                  className="px-2.5 py-1 rounded-full text-[10px] font-bold"
                  style={{
                    background: palette.secondary,
                    color: previewBuilt.vars['--on-neon-primary'],
                  }}
                >
                  辅助色
                </span>
                <span
                  className="px-2.5 py-1 rounded-full text-[10px] font-bold"
                  style={{
                    background: palette.primary,
                    color: previewBuilt.vars['--on-neon-primary'],
                  }}
                >
                  主按钮
                </span>
              </div>
            </div>
          </div>

          {/* 预设名称 + 随机灵感 */}
          <div className="flex items-center gap-2">
            <div
              className="flex-1 flex items-center gap-2 px-3 py-2 rounded-2xl"
              style={{
                background: 'var(--bg-input)',
                border: '1px solid var(--border-subtle)',
              }}
            >
              <Edit3 size={13} style={{ color: 'var(--text-muted)' }} />
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                maxLength={14}
                placeholder="给风格起个名字，如：预设一 / 奶油乌龙"
                className="flex-1 bg-transparent text-xs font-semibold outline-none min-w-0"
                style={{ color: 'var(--text-primary)' }}
              />
            </div>
            <button
              type="button"
              onClick={handleShuffle}
              className="px-2.5 py-2 rounded-2xl text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer shrink-0"
              style={{
                background: 'var(--bg-input)',
                color: 'var(--neon-primary)',
                border: '1px solid var(--border-subtle)',
              }}
            >
              <Shuffle size={12} />
              <span>摇灵感</span>
            </button>
          </div>

          {/* 色彩 1 ~ 色彩 5 精准调色槽 */}
          <div className="space-y-2">
            {COLOR_SLOTS.map((slot) => {
              const value = palette[slot.key];
              return (
                <div
                  key={slot.key}
                  className="p-2.5 rounded-2xl space-y-2"
                  style={{
                    background: 'var(--bg-input)',
                    border: '1px solid var(--border-subtle)',
                  }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-xs font-bold flex items-center gap-1.5" style={{ color: 'var(--text-primary)' }}>
                        <span
                          className="px-1.5 py-0.5 rounded-md text-[9.5px] font-extrabold"
                          style={{
                            background: 'var(--bg-card-solid)',
                            color: 'var(--neon-primary)',
                          }}
                        >
                          {slot.indexLabel}
                        </span>
                        <span>{slot.title}</span>
                      </div>
                      <div className="text-[10px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
                        {slot.desc}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {slot.key === 'textColor' && (
                        <button
                          type="button"
                          onClick={() => {
                            hapticLight();
                            updateSlot('textColor', suggestReadableTextColor(palette.bgCard));
                          }}
                          className="px-2 py-1 rounded-lg text-[10px] font-semibold cursor-pointer"
                          style={{
                            background: 'var(--bg-card-solid)',
                            color: 'var(--neon-primary)',
                          }}
                        >
                          自动配字色
                        </button>
                      )}
                      <label
                        className="flex items-center gap-1.5 px-2 py-1 rounded-xl cursor-pointer"
                        style={{
                          background: 'var(--bg-card-solid)',
                          border: '1px solid var(--border-strong)',
                        }}
                      >
                        <input
                          type="color"
                          value={value}
                          onChange={(e) => updateSlot(slot.key, e.target.value)}
                          className="w-5 h-5 rounded border-0 p-0 bg-transparent cursor-pointer"
                        />
                        <span className="text-[10px] font-mono uppercase" style={{ color: 'var(--text-secondary)' }}>
                          {value}
                        </span>
                      </label>
                    </div>
                  </div>

                  {/* 快捷柔和色点 */}
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {slot.swatches.map((hex) => {
                      const picked = value.toLowerCase() === hex.toLowerCase();
                      return (
                        <button
                          key={hex}
                          type="button"
                          onClick={() => {
                            hapticLight();
                            updateSlot(slot.key, hex);
                          }}
                          className="w-6 h-6 rounded-full flex items-center justify-center cursor-pointer transition-transform active:scale-90"
                          style={{
                            backgroundColor: hex,
                            border: picked
                              ? '2px solid var(--neon-primary)'
                              : '1px solid rgba(128,128,128,0.34)',
                            boxShadow: picked ? '0 0 0 2px var(--bg-card-solid)' : 'none',
                          }}
                          aria-label={`选择 ${hex}`}
                        >
                          {picked && (
                            <Check
                              size={11}
                              strokeWidth={3}
                              style={{ color: suggestReadableTextColor(hex) }}
                            />
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>

          {/* 配套手绘贴片风格选择 */}
          <div className="space-y-1.5">
            <div className="text-[11px] font-semibold flex items-center gap-1" style={{ color: 'var(--text-secondary)' }}>
              <Sparkles size={12} style={{ color: 'var(--neon-primary)' }} />
              搭配手绘风小贴片
            </div>
            <div className="flex items-center gap-1.5 flex-wrap">
              {DECOR_OPTIONS.map((opt) => {
                const active = decorStyle === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      hapticLight();
                      setDecorStyle(opt.id);
                    }}
                    className="px-2.5 py-1 rounded-full text-[11px] font-semibold cursor-pointer"
                    style={{
                      background: active ? 'var(--neon-primary)' : 'var(--bg-input)',
                      color: active ? 'var(--on-neon-primary)' : 'var(--text-secondary)',
                      border: `1px solid ${active ? 'var(--neon-primary)' : 'var(--border-subtle)'}`,
                    }}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <div
          className="px-4 pt-3 pb-1 flex items-center gap-2 shrink-0"
          style={{ borderTop: '1px solid var(--border-subtle)' }}
        >
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2.5 rounded-2xl text-xs font-semibold cursor-pointer"
            style={{ background: 'var(--bg-input)', color: 'var(--text-secondary)' }}
          >
            取消
          </button>
          <button
            type="button"
            onClick={handleSubmit}
            className="flex-1 py-2.5 rounded-2xl text-xs font-bold cursor-pointer active:scale-[0.99]"
            style={{
              background: 'var(--neon-primary)',
              color: 'var(--on-neon-primary)',
            }}
          >
            {editingPreset ? '保存修改并使用' : '保存预设并立即生效'}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};

// ==================== 2. 全部自定义风格「详细」弹窗（顶部搜索 + 无限预设管理 + 多选批量删除） ====================
interface CustomThemeLibraryModalProps {
  open: boolean;
  presets: CustomThemePreset[];
  activeCustomThemeId?: string | null;
  onClose: () => void;
  onApply: (presetId: string) => void;
  onCreateNew: () => void;
  onEdit: (preset: CustomThemePreset) => void;
  onDelete: (presetId: string) => void;
  onDeleteMany?: (presetIds: string[]) => void;
}

export const CustomThemeLibraryModal: React.FC<CustomThemeLibraryModalProps> = ({
  open,
  presets,
  activeCustomThemeId,
  onClose,
  onApply,
  onCreateNew,
  onEdit,
  onDelete,
  onDeleteMany,
}) => {
  const [searchText, setSearchText] = useState('');
  const [pendingDelete, setPendingDelete] = useState<CustomThemePreset | null>(null);
  const [batchMode, setBatchMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [batchDeleteOpen, setBatchDeleteOpen] = useState(false);

  useEffect(() => {
    if (open) {
      setSearchText('');
      setPendingDelete(null);
      setBatchMode(false);
      setSelectedIds([]);
      setBatchDeleteOpen(false);
    }
  }, [open]);

  const filtered = useMemo(() => {
    const kw = searchText.trim().toLowerCase();
    if (!kw) return presets;
    return presets.filter((p) => {
      const hay = `${p.name} ${getDecorLabel(p.decorStyle)} ${Object.values(p.palette).join(' ')}`.toLowerCase();
      return hay.includes(kw);
    });
  }, [presets, searchText]);

  const filteredIdSet = useMemo(() => new Set(filtered.map((p) => p.id)), [filtered]);
  const selectedSet = useMemo(
    () => new Set(selectedIds.filter((id) => filteredIdSet.has(id))),
    [selectedIds, filteredIdSet]
  );

  const toggleSelect = (id: string) => {
    hapticLight();
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const toggleSelectAll = () => {
    hapticLight();
    if (selectedSet.size === filtered.length && filtered.length > 0) {
      setSelectedIds([]);
    } else {
      setSelectedIds(filtered.map((p) => p.id));
    }
  };

  if (!open || typeof document === 'undefined') return null;

  return createPortal(
    <div
      className="sheet-backdrop"
      style={{ zIndex: 82 }}
      onClick={(e) => {
        e.stopPropagation();
        onClose();
      }}
    >
      <div
        className="sheet-panel"
        style={{ height: '85vh', maxHeight: '85vh' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="px-4 pt-4 pb-3 space-y-2.5 shrink-0"
          style={{ borderBottom: '1px solid var(--border-subtle)' }}
        >
          <div className="flex items-center justify-between gap-2">
            <div>
              <div className="text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
                全部自定义风格（{presets.length} 个）
              </div>
              <div className="text-[10.5px]" style={{ color: 'var(--text-muted)' }}>
                不限数量，支持搜索、改名与多选批量删除
              </div>
            </div>
            <div className="flex items-center gap-1.5">
              {presets.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    hapticLight();
                    setBatchMode((v) => !v);
                    setSelectedIds([]);
                  }}
                  className="px-2.5 py-1.5 rounded-xl text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                  style={{
                    background: batchMode
                      ? 'color-mix(in srgb, var(--neon-expense) 14%, var(--bg-input))'
                      : 'var(--bg-input)',
                    color: batchMode ? 'var(--neon-expense)' : 'var(--text-primary)',
                    border: `1px solid ${batchMode ? 'var(--neon-expense)' : 'var(--border-subtle)'}`,
                  }}
                >
                  <CheckSquare size={12} />
                  <span>{batchMode ? '退出多选' : '多选'}</span>
                </button>
              )}
              {!batchMode && (
                <button
                  type="button"
                  onClick={() => {
                    hapticLight();
                    onCreateNew();
                  }}
                  className="px-2.5 py-1.5 rounded-xl text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                  style={{
                    background: 'var(--neon-primary)',
                    color: 'var(--on-neon-primary)',
                  }}
                >
                  <Plus size={12} />
                  <span>新建</span>
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                className="p-1.5 rounded-full cursor-pointer"
                style={{ background: 'var(--bg-input)', color: 'var(--text-secondary)' }}
              >
                <X size={16} />
              </button>
            </div>
          </div>

          {/* 顶部实时搜索栏 */}
          <div
            className="flex items-center gap-2 px-3 py-2 rounded-2xl"
            style={{
              background: 'var(--bg-input)',
              border: '1px solid var(--border-strong)',
            }}
          >
            <Search size={14} style={{ color: 'var(--text-muted)' }} />
            <input
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              placeholder="搜自定义风格名字或贴片..."
              className="flex-1 bg-transparent text-xs outline-none"
              style={{ color: 'var(--text-primary)' }}
            />
            {searchText && (
              <button
                type="button"
                onClick={() => setSearchText('')}
                className="p-0.5 cursor-pointer"
                style={{ color: 'var(--text-muted)' }}
              >
                <X size={13} />
              </button>
            )}
          </div>

          {/* 多选批量删除操作条 */}
          {batchMode && (
            <div
              className="motion-expand px-3 py-2 rounded-2xl flex items-center justify-between gap-2"
              style={{
                background: 'color-mix(in srgb, var(--neon-expense) 10%, var(--bg-input))',
                border: '1px solid color-mix(in srgb, var(--neon-expense) 40%, transparent)',
              }}
            >
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={toggleSelectAll}
                  className="px-2.5 py-1 rounded-xl text-[10.5px] font-bold cursor-pointer"
                  style={{
                    background: 'var(--bg-card-solid)',
                    color: 'var(--neon-primary)',
                    border: '1px solid var(--border-strong)',
                  }}
                >
                  {selectedSet.size === filtered.length && filtered.length > 0
                    ? '取消全选'
                    : '全选'}
                </button>
                <span className="text-[11px] font-semibold tabular-nums" style={{ color: 'var(--text-primary)' }}>
                  已选 {selectedSet.size}/{filtered.length} 个
                </span>
              </div>

              <button
                type="button"
                disabled={selectedSet.size === 0}
                onClick={() => {
                  hapticLight();
                  setBatchDeleteOpen(true);
                }}
                className="px-3 py-1 rounded-xl text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-40"
                style={{
                  background: 'var(--neon-expense)',
                  color: '#FFFFFF',
                }}
              >
                <Trash2 size={11} />
                <span>删除所选({selectedSet.size})</span>
              </button>
            </div>
          )}
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-2">
          {filtered.length === 0 ? (
            <div className="py-12 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
              {presets.length === 0 ? '还没有保存过自定义风格，点右上角「新建」试试吧' : '没搜到匹配的自定义预设'}
            </div>
          ) : (
            filtered.map((preset) => {
              const active = activeCustomThemeId === preset.id;
              const checked = batchMode && selectedSet.has(preset.id);
              const dots = [
                preset.palette.bgBase,
                preset.palette.bgCard,
                preset.palette.primary,
                preset.palette.secondary,
                preset.palette.textColor,
              ];
              return (
                <div
                  key={preset.id}
                  onClick={() => {
                    if (batchMode) {
                      toggleSelect(preset.id);
                    } else {
                      hapticLight();
                      onApply(preset.id);
                    }
                  }}
                  className="p-3 rounded-2xl flex items-center justify-between gap-2.5 cursor-pointer transition-all"
                  style={{
                    background: checked
                      ? 'color-mix(in srgb, var(--neon-expense) 11%, var(--bg-input))'
                      : active
                      ? 'color-mix(in srgb, var(--neon-primary) 12%, var(--bg-input))'
                      : 'var(--bg-input)',
                    border: `1.5px solid ${
                      checked
                        ? 'var(--neon-expense)'
                        : active
                        ? 'var(--neon-primary)'
                        : 'var(--border-subtle)'
                    }`,
                  }}
                >
                  {batchMode && (
                    <div
                      className="w-5 h-5 rounded-full flex items-center justify-center shrink-0 transition-all"
                      style={{
                        background: checked ? 'var(--neon-expense)' : 'var(--bg-card-solid)',
                        border: checked ? 'none' : '1.5px solid var(--border-strong)',
                        color: '#FFFFFF',
                      }}
                    >
                      {checked && <Check size={12} strokeWidth={3} />}
                    </div>
                  )}

                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-xs font-bold truncate" style={{ color: 'var(--text-primary)' }}>
                        {preset.name}
                      </span>
                      <span
                        className="px-1.5 py-0.5 rounded-full text-[9.5px] font-medium"
                        style={{
                          background: 'var(--bg-card-solid)',
                          color: 'var(--text-secondary)',
                          border: '1px solid var(--border-subtle)',
                        }}
                      >
                        {getDecorLabel(preset.decorStyle)}
                      </span>
                      {active && (
                        <CheckCircle2 size={13} className="shrink-0" style={{ color: 'var(--neon-primary)' }} />
                      )}
                    </div>
                    <div className="flex items-center gap-1">
                      {dots.map((c, idx) => (
                        <span
                          key={idx}
                          className="w-4 h-4 rounded-full"
                          style={{
                            backgroundColor: c,
                            border: '1px solid rgba(128,128,128,0.32)',
                          }}
                        />
                      ))}
                    </div>
                  </div>

                  {!batchMode && (
                    <div className="flex items-center gap-1.5 shrink-0" onClick={(e) => e.stopPropagation()}>
                      <button
                        type="button"
                        onClick={() => {
                          hapticLight();
                          onEdit(preset);
                        }}
                        className="p-2 rounded-xl cursor-pointer"
                        style={{
                          background: 'var(--bg-card-solid)',
                          color: 'var(--text-secondary)',
                          border: '1px solid var(--border-subtle)',
                        }}
                        title="改名或改配色"
                      >
                        <Edit3 size={13} />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          hapticLight();
                          setPendingDelete(preset);
                        }}
                        className="p-2 rounded-xl cursor-pointer"
                        style={{
                          background: 'color-mix(in srgb, var(--neon-expense) 12%, var(--bg-card-solid))',
                          color: 'var(--neon-expense)',
                          border: '1px solid color-mix(in srgb, var(--neon-expense) 30%, transparent)',
                        }}
                        title="删除预设"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>

      <SafeDeleteModal
        open={Boolean(pendingDelete)}
        title="确定要删除这个自定义风格吗？"
        targetSummary={pendingDelete ? `风格「${pendingDelete.name}」` : undefined}
        description="删除后若正在使用该风格，会自动切回默认的暖杏纸白。"
        onCancel={() => setPendingDelete(null)}
        onConfirm={() => {
          if (pendingDelete) onDelete(pendingDelete.id);
          setPendingDelete(null);
        }}
      />

      <SafeDeleteModal
        open={batchDeleteOpen && selectedSet.size > 0}
        title={`确定要批量删除这 ${selectedSet.size} 个自定义风格吗？`}
        targetSummary={`将删除 ${selectedSet.size} 个自定义皮肤预设`}
        description="若包含当前正在使用的皮肤，删除后会自动安全切回默认主题。"
        confirmLabel={`确认删除 (${selectedSet.size})`}
        onCancel={() => setBatchDeleteOpen(false)}
        onConfirm={() => {
          const ids = Array.from(selectedSet);
          setBatchDeleteOpen(false);
          setBatchMode(false);
          setSelectedIds([]);
          if (ids.length > 0) {
            if (onDeleteMany) {
              onDeleteMany(ids);
            } else {
              ids.forEach((id) => onDelete(id));
            }
          }
        }}
      />
    </div>,
    document.body
  );
};
