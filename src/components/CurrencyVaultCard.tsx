import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowLeftRight,
  ChevronDown,
  Globe,
  Wallet,
  X,
} from 'lucide-react';
import { Account, CurrencyCode } from '../types/ledger';
import {
  ForeignCurrencyBucket,
  formatRateNumber,
  getCurrencyMeta,
  roundMoney2,
} from '../services/currencyEngine';
import { FxLiveStatus } from './CurrencyPickerModal';
import { hapticLight, hapticSuccess } from '../services/haptics';

interface CurrencyVaultCardProps {
  primaryCurrency: CurrencyCode;
  foreignBuckets: ForeignCurrencyBucket[];
  accounts: Account[];
  fxUpdatedAt?: number;
  fxLiveStatus?: FxLiveStatus;
  onSettleToPrimary: (params: {
    fromCurrency: CurrencyCode;
    fromAmount: number;
    rate: number;
    targetAccountId: string;
    note?: string;
  }) => void;
}

/**
 * 多币种外币独立资产舱（与主币分开核算，国际汇率自动实时显示，无需手动点刷新）：
 * - 默认按外币原币展示精确两位小数余额、总收/总支；
 * - 一键切换「折算为本币预览」查看按国际实时汇率折算后的本国货币价值；
 * - 支持「转入本币账户（结汇）」，直接按实时/手调国际汇率划入用户本币账户！
 */
export const CurrencyVaultCard: React.FC<CurrencyVaultCardProps> = ({
  primaryCurrency,
  foreignBuckets,
  accounts,
  fxUpdatedAt,
  fxLiveStatus = 'live',
  onSettleToPrimary,
}) => {
  const [expanded, setExpanded] = useState(true);
  const [previewInPrimary, setPreviewInPrimary] = useState(false);

  // 结汇转入本币账户弹窗状态
  const [settleCurrency, setSettleCurrency] = useState<CurrencyCode | null>(null);
  const [settleAmountStr, setSettleAmountStr] = useState('');
  const [settleRateStr, setSettleRateStr] = useState('');
  const [rateManuallyEdited, setRateManuallyEdited] = useState(false);
  const [targetAccId, setTargetAccId] = useState(accounts[0]?.id || 'acc_bank');
  const [settleNote, setSettleNote] = useState('');

  const primaryMeta = getCurrencyMeta(primaryCurrency);

  const settleBucket = useMemo(
    () =>
      settleCurrency
        ? foreignBuckets.find((b) => b.currency === settleCurrency) || null
        : null,
    [foreignBuckets, settleCurrency]
  );

  // 后台实时汇率更新时，若用户未手动改写结汇牌价，自动跟进最新实时汇率
  useEffect(() => {
    if (settleBucket && !rateManuallyEdited) {
      setSettleRateStr(formatRateNumber(settleBucket.rateToPrimary));
    }
  }, [settleBucket, settleBucket?.rateToPrimary, rateManuallyEdited]);

  const totalConvertedPrimary = useMemo(
    () =>
      roundMoney2(
        foreignBuckets.reduce((sum, b) => sum + b.convertedNetToPrimary, 0)
      ),
    [foreignBuckets]
  );

  if (foreignBuckets.length === 0) return null;

  const openSettleModal = (bucket: ForeignCurrencyBucket) => {
    hapticLight();
    setSettleCurrency(bucket.currency);
    const defaultAmt = bucket.netBalance > 0 ? bucket.netBalance : bucket.totalIncome || 100;
    setSettleAmountStr(defaultAmt.toFixed(2));
    setSettleRateStr(formatRateNumber(bucket.rateToPrimary));
    setRateManuallyEdited(false);
    const preferredAcc =
      accounts.find((a) => a.id === 'acc_bank') || accounts[0];
    setTargetAccId(preferredAcc?.id || '');
    setSettleNote('');
  };

  const parsedAmt = Number.parseFloat(settleAmountStr) || 0;
  const parsedRate = Number.parseFloat(settleRateStr) || 0;
  const computedTargetAmt = roundMoney2(Math.max(0, parsedAmt) * Math.max(0, parsedRate));

  const handleConfirmSettle = () => {
    if (!settleBucket || parsedAmt <= 0 || parsedRate <= 0 || !targetAccId) return;
    hapticSuccess();
    onSettleToPrimary({
      fromCurrency: settleBucket.currency,
      fromAmount: roundMoney2(parsedAmt),
      rate: parsedRate,
      targetAccountId: targetAccId,
      note: settleNote.trim() || undefined,
    });
    setSettleCurrency(null);
  };

  const liveBadgeColor =
    fxLiveStatus === 'live'
      ? 'var(--neon-income)'
      : fxLiveStatus === 'syncing'
      ? 'var(--neon-primary)'
      : 'var(--text-muted)';

  const liveBadgeLabel =
    fxLiveStatus === 'syncing'
      ? '同步中'
      : fxLiveStatus === 'live'
      ? '实时汇率'
      : '离线参考';

  return (
    <>
      <div className="neon-card p-3.5 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => {
              hapticLight();
              setExpanded((v) => !v);
            }}
            className="flex items-center gap-1.5 min-w-0 cursor-pointer text-left"
          >
            <Globe size={15} className="shrink-0" style={{ color: 'var(--neon-primary)' }} />
            <span className="text-xs font-bold truncate" style={{ color: 'var(--text-primary)' }}>
              外币独立资产舱（{foreignBuckets.length} 种）
            </span>
          </button>

          <div className="flex items-center gap-1.5 shrink-0">
            <span
              className="px-2 py-0.5 rounded-full text-[9.5px] font-bold inline-flex items-center gap-1 whitespace-nowrap"
              style={{
                background: `color-mix(in srgb, ${liveBadgeColor} 14%, transparent)`,
                color: liveBadgeColor,
              }}
            >
              <span
                className={`w-1.5 h-1.5 rounded-full ${fxLiveStatus !== 'offline' ? 'animate-pulse' : ''}`}
                style={{ backgroundColor: liveBadgeColor }}
              />
              <span>{liveBadgeLabel}</span>
            </span>

            <button
              type="button"
              onClick={() => {
                hapticLight();
                setPreviewInPrimary((v) => !v);
              }}
              className="px-2 py-1 rounded-full text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
              style={{
                background: previewInPrimary
                  ? 'var(--neon-primary)'
                  : 'var(--bg-input)',
                color: previewInPrimary
                  ? 'var(--on-neon-primary)'
                  : 'var(--text-secondary)',
                border: `1px solid ${previewInPrimary ? 'var(--neon-primary)' : 'var(--border-subtle)'}`,
              }}
            >
              <ArrowLeftRight size={10} />
              <span>{previewInPrimary ? `按${primaryMeta.shortName}看` : '换算本币'}</span>
            </button>

            <button
              type="button"
              onClick={() => setExpanded((v) => !v)}
              className="p-1 rounded-lg cursor-pointer"
              style={{ color: 'var(--text-muted)' }}
            >
              <ChevronDown
                size={15}
                className="transition-transform duration-200"
                style={{ transform: expanded ? 'rotate(180deg)' : 'rotate(0deg)' }}
              />
            </button>
          </div>
        </div>

        {expanded && (
          <div className="space-y-2 motion-expand">
            <div className="flex items-center justify-between text-[10.5px] px-0.5" style={{ color: 'var(--text-muted)' }}>
              <span>与主货币（{primaryMeta.name}）独立分开计算</span>
              <span className="tabular-nums font-semibold">
                折合 {primaryMeta.symbol}
                {totalConvertedPrimary >= 0 ? '+' : ''}
                {totalConvertedPrimary.toFixed(2)}
              </span>
            </div>

            <div className="space-y-1.5">
              {foreignBuckets.map((b) => {
                const useUnit100 = b.rateToPrimary < 0.1;
                const rateDisplay = useUnit100
                  ? formatRateNumber(b.rateToPrimary * 100)
                  : formatRateNumber(b.rateToPrimary);
                return (
                  <div
                    key={b.currency}
                    className="p-2.5 rounded-2xl flex items-center justify-between gap-2"
                    style={{
                      background: 'var(--bg-input)',
                      border: '1px solid var(--border-subtle)',
                    }}
                  >
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-sm leading-none">{b.meta.flag}</span>
                        <span className="text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
                          {b.meta.name}
                        </span>
                        <span className="text-[10px] font-mono" style={{ color: 'var(--text-muted)' }}>
                          {b.currency}
                        </span>
                        <span className="text-[9.5px] tabular-nums" style={{ color: 'var(--text-muted)' }}>
                          {useUnit100 ? '100' : '1'}={rateDisplay}{primaryMeta.symbol}
                        </span>
                      </div>
                      <div className="text-[9.5px] tabular-nums truncate" style={{ color: 'var(--text-secondary)' }}>
                        收 +{b.meta.symbol}{b.totalIncome.toFixed(2)} · 支 -{b.meta.symbol}{b.totalExpense.toFixed(2)}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <div className="text-right">
                        <div
                          className="text-xs font-extrabold tabular-nums"
                          style={{
                            color: b.netBalance >= 0 ? 'var(--neon-income)' : 'var(--neon-expense)',
                          }}
                        >
                          {previewInPrimary ? (
                            <>
                              ≈ {b.convertedNetToPrimary >= 0 ? '+' : '-'}
                              {primaryMeta.symbol}
                              {Math.abs(b.convertedNetToPrimary).toFixed(2)}
                            </>
                          ) : (
                            <>
                              {b.netBalance >= 0 ? '+' : '-'}
                              {b.meta.symbol}
                              {Math.abs(b.netBalance).toFixed(2)}
                            </>
                          )}
                        </div>
                        <div className="text-[9.5px] tabular-nums" style={{ color: 'var(--text-muted)' }}>
                          {previewInPrimary
                            ? `原币 ${b.meta.symbol}${b.netBalance.toFixed(2)}`
                            : `≈ ${primaryMeta.symbol}${b.convertedNetToPrimary.toFixed(2)}`}
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => openSettleModal(b)}
                        className="px-2.5 py-1.5 rounded-xl text-[10.5px] font-bold cursor-pointer whitespace-nowrap active:scale-95"
                        style={{
                          background: 'var(--neon-primary)',
                          color: 'var(--on-neon-primary)',
                        }}
                      >
                        转入本币
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {fxUpdatedAt && (
              <div className="text-[9.5px] text-right tabular-nums" style={{ color: 'var(--text-muted)' }}>
                实时牌价自动同步 · {new Date(fxUpdatedAt).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })}
              </div>
            )}
          </div>
        )}
      </div>

      {/* 外币结汇转入本国主货币账户弹窗 */}
      {settleBucket &&
        typeof document !== 'undefined' &&
        createPortal(
          <div className="sheet-backdrop" style={{ zIndex: 88 }} onClick={() => setSettleCurrency(null)}>
            <div className="sheet-panel" onClick={(e) => e.stopPropagation()}>
              <div
                className="px-5 pt-4 pb-3 flex items-center justify-between gap-2"
                style={{ borderBottom: '1px solid var(--border-subtle)' }}
              >
                <div className="flex items-center gap-2">
                  <span className="text-lg">{settleBucket.meta.flag}</span>
                  <div>
                    <div className="text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
                      {settleBucket.meta.name}结汇转入{primaryMeta.name}账户
                    </div>
                    <div className="text-[10.5px]" style={{ color: 'var(--text-muted)' }}>
                      自动采用实时国际汇率，也可微调银行实际成交牌价
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSettleCurrency(null)}
                  className="p-1.5 rounded-full cursor-pointer"
                  style={{ background: 'var(--bg-input)', color: 'var(--text-secondary)' }}
                >
                  <X size={16} />
                </button>
              </div>

              <div className="p-4 space-y-3.5 overflow-y-auto">
                {/* 1. 转出外币金额 */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold" style={{ color: 'var(--text-secondary)' }}>
                      转出 {settleBucket.meta.name} 金额 ({settleBucket.currency})
                    </span>
                    {settleBucket.netBalance > 0 && (
                      <button
                        type="button"
                        onClick={() => setSettleAmountStr(settleBucket.netBalance.toFixed(2))}
                        className="text-[11px] font-bold cursor-pointer"
                        style={{ color: 'var(--neon-primary)' }}
                      >
                        全部余额 {settleBucket.meta.symbol}{settleBucket.netBalance.toFixed(2)}
                      </button>
                    )}
                  </div>
                  <div
                    className="flex items-center gap-2 px-3 py-2.5 rounded-2xl"
                    style={{
                      background: 'var(--bg-input)',
                      border: '1.5px solid var(--border-strong)',
                    }}
                  >
                    <span className="text-sm font-bold" style={{ color: 'var(--neon-primary)' }}>
                      {settleBucket.meta.symbol}
                    </span>
                    <input
                      type="number"
                      step="0.01"
                      value={settleAmountStr}
                      onChange={(e) => setSettleAmountStr(e.target.value)}
                      className="flex-1 bg-transparent text-base font-extrabold tabular-nums outline-none"
                      style={{ color: 'var(--text-primary)' }}
                    />
                  </div>
                </div>

                {/* 2. 实时国际汇率（默认自动同步，支持微调） */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold" style={{ color: 'var(--text-secondary)' }}>
                      实时结汇汇率（1 {settleBucket.currency} = ? {primaryCurrency}）
                    </span>
                    <span
                      className="text-[10.5px] font-bold inline-flex items-center gap-1"
                      style={{ color: liveBadgeColor }}
                    >
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${fxLiveStatus !== 'offline' ? 'animate-pulse' : ''}`}
                        style={{ backgroundColor: liveBadgeColor }}
                      />
                      {liveBadgeLabel}
                    </span>
                  </div>
                  <input
                    type="number"
                    step="0.0001"
                    value={settleRateStr}
                    onChange={(e) => {
                      setRateManuallyEdited(true);
                      setSettleRateStr(e.target.value);
                    }}
                    className="w-full px-3 py-2 rounded-2xl text-xs font-bold tabular-nums outline-none"
                    style={{
                      background: 'var(--bg-input)',
                      color: 'var(--text-primary)',
                      border: '1px solid var(--border-subtle)',
                    }}
                  />
                </div>

                {/* 实时换算结果卡片 */}
                <div
                  className="p-3 rounded-2xl flex items-center justify-between"
                  style={{
                    background: 'color-mix(in srgb, var(--neon-income) 11%, var(--bg-input))',
                    border: '1px solid color-mix(in srgb, var(--neon-income) 35%, transparent)',
                  }}
                >
                  <span className="text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>
                    预计入账{primaryMeta.name}金额
                  </span>
                  <span className="text-base font-extrabold tabular-nums" style={{ color: 'var(--neon-income)' }}>
                    +{primaryMeta.symbol}
                    {computedTargetAmt.toFixed(2)}
                  </span>
                </div>

                {/* 3. 选择转入哪一个本币账户 */}
                <div className="space-y-1.5">
                  <div className="text-xs font-semibold flex items-center gap-1" style={{ color: 'var(--text-secondary)' }}>
                    <Wallet size={13} />
                    转入我的哪一个本币账户
                  </div>
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {accounts.map((acc) => {
                      const picked = targetAccId === acc.id;
                      return (
                        <button
                          key={acc.id}
                          type="button"
                          onClick={() => setTargetAccId(acc.id)}
                          className="px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer"
                          style={{
                            background: picked ? 'var(--neon-primary)' : 'var(--bg-input)',
                            color: picked ? 'var(--on-neon-primary)' : 'var(--text-primary)',
                            border: `1px solid ${picked ? 'var(--neon-primary)' : 'var(--border-subtle)'}`,
                          }}
                        >
                          {acc.name}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <input
                  value={settleNote}
                  onChange={(e) => setSettleNote(e.target.value)}
                  placeholder="可选备注（如：美股盈利结汇回银行卡）"
                  className="w-full px-3 py-2 rounded-xl text-xs outline-none"
                  style={{
                    background: 'var(--bg-input)',
                    color: 'var(--text-primary)',
                    border: '1px solid var(--border-subtle)',
                  }}
                />
              </div>

              <div
                className="px-4 pt-3 pb-1 flex items-center gap-2"
                style={{ borderTop: '1px solid var(--border-subtle)' }}
              >
                <button
                  type="button"
                  onClick={() => setSettleCurrency(null)}
                  className="px-4 py-2.5 rounded-2xl text-xs font-semibold cursor-pointer"
                  style={{ background: 'var(--bg-input)', color: 'var(--text-secondary)' }}
                >
                  取消
                </button>
                <button
                  type="button"
                  disabled={parsedAmt <= 0 || parsedRate <= 0}
                  onClick={handleConfirmSettle}
                  className="flex-1 py-2.5 rounded-2xl text-xs font-bold cursor-pointer disabled:opacity-45"
                  style={{
                    background: 'var(--neon-primary)',
                    color: 'var(--on-neon-primary)',
                  }}
                >
                  确认结汇入账 +{primaryMeta.symbol}{computedTargetAmt.toFixed(2)}
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </>
  );
};
