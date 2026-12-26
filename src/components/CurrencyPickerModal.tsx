import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, Globe, Search, X } from 'lucide-react';
import { CurrencyCode } from '../types/ledger';
import {
  CURRENCY_CATALOG,
  formatRateNumber,
  getCurrencyMeta,
  getExchangeRate,
} from '../services/currencyEngine';
import { hapticLight } from '../services/haptics';

export type FxLiveStatus = 'live' | 'syncing' | 'offline';

interface CurrencyPickerModalProps {
  open: boolean;
  title?: string;
  subtitle?: string;
  selectedCurrency: CurrencyCode;
  primaryCurrency: CurrencyCode;
  fxRatesToUsd?: Partial<Record<CurrencyCode, number>>;
  fxUpdatedAt?: number;
  fxLiveStatus?: FxLiveStatus;
  onSelect: (code: CurrencyCode) => void;
  onClose: () => void;
}

/**
 * 贴合当前激活主题风格的国家与货币选择弹窗：
 * - 彻底替换系统原生白灰 <select>，深度适配全部内置主题与 5 色自定义皮肤；
 * - 实时展示每个币种相对本国主货币的国际实时汇率，带呼吸状态绿点与中英/国家快捷搜索。
 */
export const CurrencyPickerModal: React.FC<CurrencyPickerModalProps> = ({
  open,
  title = '选择国家与货币',
  subtitle = '不同国家货币独立核算，随时按国际实时汇率折算或结汇',
  selectedCurrency,
  primaryCurrency,
  fxRatesToUsd,
  fxUpdatedAt,
  fxLiveStatus = 'live',
  onSelect,
  onClose,
}) => {
  const [search, setSearch] = useState('');

  useEffect(() => {
    if (open) setSearch('');
  }, [open]);

  const primaryMeta = getCurrencyMeta(primaryCurrency);

  const filteredList = useMemo(() => {
    const kw = search.trim().toLowerCase();
    if (!kw) return CURRENCY_CATALOG;
    return CURRENCY_CATALOG.filter((c) => {
      const hay = `${c.name} ${c.shortName} ${c.region} ${c.code} ${c.symbol}`.toLowerCase();
      return hay.includes(kw);
    });
  }, [search]);

  if (!open || typeof document === 'undefined') return null;

  const statusText =
    fxLiveStatus === 'syncing'
      ? '实时汇率同步中'
      : fxLiveStatus === 'live'
      ? '国际实时汇率'
      : '离线参考汇率';

  const statusColor =
    fxLiveStatus === 'live'
      ? 'var(--neon-income)'
      : fxLiveStatus === 'syncing'
      ? 'var(--neon-primary)'
      : 'var(--text-muted)';

  return createPortal(
    <div
      className="sheet-backdrop"
      style={{ zIndex: 115 }}
      onClick={(e) => {
        e.stopPropagation();
        onClose();
      }}
    >
      <div
        className="sheet-panel"
        style={{ height: '82vh', maxHeight: '82vh' }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* 顶栏 */}
        <div
          className="px-4 pt-4 pb-3 space-y-2.5 shrink-0"
          style={{ borderBottom: '1px solid var(--border-subtle)' }}
        >
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div
                className="w-9 h-9 rounded-2xl flex items-center justify-center shrink-0"
                style={{
                  background: 'color-mix(in srgb, var(--neon-primary) 14%, transparent)',
                  color: 'var(--neon-primary)',
                }}
              >
                <Globe size={18} />
              </div>
              <div className="min-w-0">
                <div className="text-sm font-bold truncate" style={{ color: 'var(--text-primary)' }}>
                  {title}
                </div>
                <div className="text-[10.5px] truncate mt-0.5" style={{ color: 'var(--text-muted)' }}>
                  {subtitle}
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

          {/* 实时汇率呼吸状态条 + 搜索框 */}
          <div className="flex items-center justify-between text-[10.5px] px-0.5">
            <span className="inline-flex items-center gap-1.5 font-semibold" style={{ color: statusColor }}>
              <span
                className={`w-2 h-2 rounded-full ${fxLiveStatus !== 'offline' ? 'animate-pulse' : ''}`}
                style={{ backgroundColor: statusColor }}
              />
              <span>{statusText}</span>
            </span>
            <span className="tabular-nums" style={{ color: 'var(--text-muted)' }}>
              基准：{primaryMeta.flag} {primaryMeta.name}
              {fxUpdatedAt
                ? ` · ${new Date(fxUpdatedAt).toLocaleTimeString('zh-CN', {
                    hour: '2-digit',
                    minute: '2-digit',
                  })}`
                : ''}
            </span>
          </div>

          <div
            className="flex items-center gap-2 px-3 py-2 rounded-2xl"
            style={{
              background: 'var(--bg-input)',
              border: '1px solid var(--border-strong)',
            }}
          >
            <Search size={14} style={{ color: 'var(--text-muted)' }} />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="搜国家、货币名或代码（如：日本 / 美元 / USD）..."
              className="flex-1 bg-transparent text-xs outline-none"
              style={{ color: 'var(--text-primary)' }}
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                className="p-0.5 cursor-pointer"
                style={{ color: 'var(--text-muted)' }}
              >
                <X size={13} />
              </button>
            )}
          </div>
        </div>

        {/* 国家货币网格列表 */}
        <div className="flex-1 min-h-0 overflow-y-auto p-3.5 space-y-2">
          {filteredList.length === 0 ? (
            <div className="py-10 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
              没有找到匹配的国家或货币
            </div>
          ) : (
            filteredList.map((item) => {
              const isSelected = item.code === selectedCurrency;
              const isPrimary = item.code === primaryCurrency;
              const rateToPrimary = getExchangeRate(item.code, primaryCurrency, fxRatesToUsd);
              const useUnit100 = !isPrimary && rateToPrimary < 0.1;
              const shownRate = useUnit100
                ? formatRateNumber(rateToPrimary * 100)
                : formatRateNumber(rateToPrimary);

              return (
                <button
                  key={item.code}
                  type="button"
                  onClick={() => {
                    hapticLight();
                    onSelect(item.code);
                    onClose();
                  }}
                  className="w-full p-3 rounded-2xl flex items-center justify-between gap-2.5 text-left transition-all cursor-pointer active:scale-[0.985]"
                  style={{
                    background: isSelected
                      ? 'color-mix(in srgb, var(--neon-primary) 13%, var(--bg-input))'
                      : 'var(--bg-input)',
                    border: `1.5px solid ${
                      isSelected ? 'var(--neon-primary)' : 'var(--border-subtle)'
                    }`,
                  }}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div
                      className="w-10 h-10 rounded-2xl flex items-center justify-center text-xl shrink-0"
                      style={{
                        background: 'var(--bg-card-solid)',
                        border: '1px solid var(--border-subtle)',
                      }}
                    >
                      {item.flag}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span
                          className="text-xs font-bold"
                          style={{ color: 'var(--text-primary)' }}
                        >
                          {item.name}
                        </span>
                        <span
                          className="text-[10.5px]"
                          style={{ color: 'var(--text-muted)' }}
                        >
                          · {item.region}
                        </span>
                        {isPrimary && (
                          <span
                            className="px-1.5 py-0.5 rounded-full text-[9px] font-bold"
                            style={{
                              background: 'color-mix(in srgb, var(--neon-income) 16%, transparent)',
                              color: 'var(--neon-income)',
                            }}
                          >
                            主货币
                          </span>
                        )}
                      </div>
                      <div
                        className="text-[10.5px] tabular-nums mt-0.5"
                        style={{ color: 'var(--text-secondary)' }}
                      >
                        {isPrimary
                          ? '本国主要核算货币（1 : 1）'
                          : `${useUnit100 ? '100' : '1'} ${item.code} ≈ ${primaryMeta.symbol}${shownRate}`}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <span
                      className="px-2 py-1 rounded-xl text-[10.5px] font-mono font-bold"
                      style={{
                        background: 'var(--bg-card-solid)',
                        color: isSelected ? 'var(--neon-primary)' : 'var(--text-secondary)',
                        border: '1px solid var(--border-subtle)',
                      }}
                    >
                      {item.code} {item.symbol}
                    </span>
                    <div
                      className="w-5 h-5 rounded-full flex items-center justify-center shrink-0"
                      style={{
                        background: isSelected ? 'var(--neon-primary)' : 'transparent',
                        border: isSelected
                          ? 'none'
                          : '1.5px solid var(--border-strong)',
                        color: 'var(--on-neon-primary)',
                      }}
                    >
                      {isSelected && <Check size={12} strokeWidth={3} />}
                    </div>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>,
    document.body
  );
};
