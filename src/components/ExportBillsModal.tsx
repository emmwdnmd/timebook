import React, { useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Download,
  FileCode2,
  FileSpreadsheet,
  FileText,
  FileUp,
  Loader2,
  X,
} from 'lucide-react';
import { Account, Category, CurrencyCode, Transaction } from '../types/ledger';
import { BillExportFormat, exportBillsInFormat } from '../services/importExportService';
import { hapticLight, hapticSuccess } from '../services/haptics';

interface ExportBillsModalProps {
  open: boolean;
  bookName: string;
  transactions: Transaction[];
  categories: Category[];
  accounts: Account[];
  primaryCurrency: CurrencyCode;
  onClose: () => void;
  onImportMultiFormatFile: (file: File) => void;
  onExportFullJsonBackup: () => void;
  onNotify: (msg: string) => void;
}

const EXPORT_OPTIONS: Array<{
  format: BillExportFormat;
  title: string;
  desc: string;
  ext: string;
  icon: React.ComponentType<{ size?: number }>;
}> = [
  {
    format: 'xls',
    title: 'Excel 表格报表 (.xls)',
    desc: '带表头配色、精准两位小数与币种列，WPS / Excel 直开',
    ext: '.XLS',
    icon: FileSpreadsheet,
  },
  {
    format: 'csv',
    title: '通用标准表格 (.csv)',
    desc: 'UTF-8 防乱码，可导入其他记账软件或电脑表格分析',
    ext: '.CSV',
    icon: FileSpreadsheet,
  },
  {
    format: 'md',
    title: 'Markdown 报表 (.md)',
    desc: '排版整洁，适合存入 Obsidian / Notion / 个人笔记',
    ext: '.MD',
    icon: FileText,
  },
  {
    format: 'json',
    title: '结构化数据 (.json)',
    desc: '标准 JSON 账单清单，适合二次统计与长期归档',
    ext: '.JSON',
    icon: FileCode2,
  },
  {
    format: 'txt',
    title: '纯文本对账单 (.txt)',
    desc: '轻巧好发微信/邮件，手机电脑随手打开就能核对',
    ext: '.TXT',
    icon: FileText,
  },
];

export const ExportBillsModal: React.FC<ExportBillsModalProps> = ({
  open,
  bookName,
  transactions,
  categories,
  accounts,
  primaryCurrency,
  onClose,
  onImportMultiFormatFile,
  onExportFullJsonBackup,
  onNotify,
}) => {
  const [busyFormat, setBusyFormat] = useState<BillExportFormat | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  if (!open || typeof document === 'undefined') return null;

  const activeCount = transactions.filter((t) => !t.deleted).length;

  const handleExport = async (format: BillExportFormat) => {
    if (activeCount === 0) {
      onNotify('当前账本还没有可导出的流水哦');
      return;
    }
    if (busyFormat) return;
    hapticLight();
    setBusyFormat(format);
    try {
      const res = await exportBillsInFormat({
        format,
        bookName,
        transactions,
        categories,
        accounts,
        primaryCurrency,
      });
      hapticSuccess();
      onNotify(`已导出 ${activeCount} 笔账单至 ${res.path || res.filename}`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : '导出失败');
    } finally {
      setBusyFormat(null);
    }
  };

  return createPortal(
    <div className="sheet-backdrop" style={{ zIndex: 85 }} onClick={onClose}>
      <div
        className="sheet-panel"
        style={{ maxHeight: '86vh' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="px-5 pt-4 pb-3 flex items-center justify-between gap-2 shrink-0"
          style={{ borderBottom: '1px solid var(--border-subtle)' }}
        >
          <div>
            <div className="text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
              多格式账单导入 & 导出
            </div>
            <div className="text-[10.5px]" style={{ color: 'var(--text-muted)' }}>
              无缝迁移旧记账软件，或导出 Excel / CSV / Markdown 对账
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

        <div className="p-4 space-y-4 overflow-y-auto">
          {/* 1. 多平台账单导入区 */}
          <div
            className="p-3.5 rounded-2xl space-y-2.5"
            style={{
              background: 'color-mix(in srgb, var(--neon-primary) 9%, var(--bg-input))',
              border: '1px solid var(--border-strong)',
            }}
          >
            <div className="text-xs font-bold flex items-center gap-1.5" style={{ color: 'var(--text-primary)' }}>
              <FileUp size={15} style={{ color: 'var(--neon-primary)' }} />
              从其他记账软件导入旧账单
            </div>
            <div className="text-[11px] leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
              已智能兼容 <strong>微信支付、支付宝（自动解 GBK 乱码）、钱迹、鲨鱼记账、随手记、挖财</strong> 及通用表格。支持选择{' '}
              <code>.csv</code> / <code>.xlsx</code> / <code>.tsv</code> / <code>.json</code> 文件，自动识别币种与去重。
            </div>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="w-full py-2.5 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer active:scale-[0.99]"
              style={{
                background: 'var(--neon-primary)',
                color: 'var(--on-neon-primary)',
              }}
            >
              <FileUp size={14} />
              选择账单文件导入（CSV / Excel / JSON）
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".csv,.xlsx,.tsv,.json,.txt,text/csv,application/json,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) {
                  onImportMultiFormatFile(f);
                  onClose();
                }
                e.target.value = '';
              }}
            />
          </div>

          {/* 2. 多格式导出区 */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold" style={{ color: 'var(--text-primary)' }}>
                导出当前账本（{bookName} · {activeCount} 笔）
              </span>
              <span className="text-[10.5px]" style={{ color: 'var(--text-muted)' }}>
                存入手机「下载/TimeBook」
              </span>
            </div>

            <div className="space-y-1.5">
              {EXPORT_OPTIONS.map((opt) => {
                const Icon = opt.icon;
                const loading = busyFormat === opt.format;
                return (
                  <button
                    key={opt.format}
                    type="button"
                    disabled={busyFormat !== null}
                    onClick={() => handleExport(opt.format)}
                    className="w-full p-3 rounded-2xl flex items-center justify-between gap-2.5 text-left cursor-pointer active:scale-[0.99] disabled:opacity-55"
                    style={{
                      background: 'var(--bg-input)',
                      border: '1px solid var(--border-subtle)',
                    }}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div
                        className="w-8 h-8 rounded-xl flex items-center justify-center shrink-0"
                        style={{
                          background: 'var(--bg-card-solid)',
                          color: 'var(--neon-primary)',
                        }}
                      >
                        {loading ? <Loader2 size={14} className="animate-spin" /> : <Icon size={15} />}
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs font-bold truncate" style={{ color: 'var(--text-primary)' }}>
                          {opt.title}
                        </div>
                        <div className="text-[10px] truncate mt-0.5" style={{ color: 'var(--text-muted)' }}>
                          {opt.desc}
                        </div>
                      </div>
                    </div>
                    <span
                      className="px-2 py-1 rounded-lg text-[10px] font-extrabold shrink-0"
                      style={{
                        background: 'var(--bg-card-solid)',
                        color: 'var(--neon-primary)',
                      }}
                    >
                      {opt.ext}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 3. 全量整机迁移备份快捷入口 */}
          <button
            type="button"
            onClick={() => {
              onExportFullJsonBackup();
              onClose();
            }}
            className="w-full py-2.5 rounded-2xl text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
            style={{
              background: 'var(--bg-input)',
              color: 'var(--neon-income)',
              border: '1px solid color-mix(in srgb, var(--neon-income) 36%, transparent)',
            }}
          >
            <Download size={14} />
            导出全量整机备份（含全部账单 + 日记照片 + 萌宠 + 自定义皮肤）
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};
