import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  ExternalLink,
  Loader2,
  PackageCheck,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import {
  formatBytes,
  formatSpeed,
  UpdateCheckResult,
} from '../services/updateService';
import {
  ApkDownloadProgressEvent,
  bindApkDownloadProgressListener,
  cancelApkDownloadNative,
  downloadApkUpdateNative,
  installDownloadedApkNative,
  isAndroidNative,
  isIOSNative,
  openExternalUrlNative,
  openInstallPermissionSettingsNative,
} from '../services/nativeBridge';
import { hapticLight, hapticSuccess } from '../services/haptics';

interface AppUpdateModalProps {
  open: boolean;
  updateInfo: UpdateCheckResult | null;
  onClose: () => void;
  onNotify: (msg: string) => void;
}

type DownloadUiStage =
  | 'ready'
  | 'downloading'
  | 'downloaded'
  | 'needs_permission'
  | 'error';

/**
 * 贴合当前主题的应用内高速下载与一键安装弹窗：
 * - 展示新版亮点、体积与 SHA-256 防篡改保护徽章；
 * - Android 手机端直接在软件内走多条国内加速线路自动竞速下载，显示实时进度条与网速；
 * - 下载并校验通过后直接弹出安卓系统安装界面，用户只需点一下「安装」即可无损升级！
 */
export const AppUpdateModal: React.FC<AppUpdateModalProps> = ({
  open,
  updateInfo,
  onClose,
  onNotify,
}) => {
  const [stage, setStage] = useState<DownloadUiStage>('ready');
  const [progress, setProgress] = useState<ApkDownloadProgressEvent | null>(null);
  const [downloadedPath, setDownloadedPath] = useState<string>('');
  const [completedNodeLabel, setCompletedNodeLabel] = useState<string>('');
  const [errorText, setErrorText] = useState<string>('');

  useEffect(() => {
    if (!open) return;
    const dispose = bindApkDownloadProgressListener((ev) => {
      setProgress(ev);
    });
    return dispose;
  }, [open]);

  // 切换新版本信息时重置状态
  useEffect(() => {
    if (open && updateInfo) {
      setErrorText('');
      if (stage === 'error') setStage('ready');
    }
  }, [open, updateInfo?.latestVersion]);

  if (!open || !updateInfo || typeof document === 'undefined') return null;

  const isNative = isAndroidNative();
  const isIOS = isIOSNative();

  const triggerSystemInstall = async (apkPath: string) => {
    try {
      const res = await installDownloadedApkNative(apkPath);
      if (res.needsPermission) {
        setStage('needs_permission');
        onNotify('请先开启「允许时光记本安装应用」，回来点一键安装');
      } else if (res.started) {
        hapticSuccess();
        onNotify('已调起系统安装器，点击「安装」即可无损升级');
      }
    } catch (err) {
      setErrorText(err instanceof Error ? err.message : '拉起系统安装界面失败');
      setStage('error');
    }
  };

  const handleStartInAppDownload = async () => {
    if (isIOS) {
      const targetUrl = updateInfo.releasePageUrl || updateInfo.downloadCandidates[0]?.url;
      if (targetUrl) {
        void openExternalUrlNative(targetUrl);
        onNotify('已为您打开新版发布页，可获取 iOS 最新安装包（账单与日记全部保留）');
      }
      return;
    }
    if (!isNative) {
      const firstUrl =
        updateInfo.downloadCandidates[0]?.url || updateInfo.releasePageUrl;
      if (firstUrl) {
        void openExternalUrlNative(firstUrl);
        onNotify('已为您打开加速下载通道');
      }
      return;
    }

    if (updateInfo.downloadCandidates.length === 0) {
      if (updateInfo.releasePageUrl) {
        void openExternalUrlNative(updateInfo.releasePageUrl);
      }
      return;
    }

    hapticLight();
    setStage('downloading');
    setErrorText('');
    setProgress({
      phase: 'connecting',
      percent: 0,
      downloadedBytes: 0,
      totalBytes: updateInfo.apkSize,
      speedBytesPerSec: 0,
      nodeIndex: 1,
      nodeCount: updateInfo.downloadCandidates.length,
      nodeLabel: updateInfo.downloadCandidates[0].label,
    });

    try {
      const res = await downloadApkUpdateNative({
        urls: updateInfo.downloadCandidates.map((c) => c.url),
        labels: updateInfo.downloadCandidates.map((c) => c.label),
        fileName: updateInfo.apkFileName || `TimeBook-v${updateInfo.latestVersion}-android.apk`,
        expectedSha256: updateInfo.sha256,
        expectedSize: updateInfo.apkSize,
      });

      if (res.downloaded && res.filePath) {
        setDownloadedPath(res.filePath);
        setCompletedNodeLabel(res.nodeLabel || '国内高速通道');
        setStage('downloaded');
        hapticSuccess();
        // 下载 + SHA-256 校验通过后，自动立刻拉起安卓系统安装界面！
        await triggerSystemInstall(res.filePath);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : '下载失败，请稍后重试';
      if (msg.includes('已取消')) {
        setStage('ready');
        setProgress(null);
        onNotify('已取消下载');
      } else {
        setErrorText(msg);
        setStage('error');
      }
    }
  };

  const handleCancelDownload = async () => {
    hapticLight();
    await cancelApkDownloadNative();
    setStage('ready');
    setProgress(null);
  };

  const handleCloseModal = () => {
    if (stage === 'downloading') {
      onNotify('正在高速下载安装包，点「取消下载」可中止');
      return;
    }
    onClose();
  };

  const pct = Math.min(100, Math.max(0, progress?.percent || 0));
  const phaseLabel =
    progress?.phase === 'verifying'
      ? '正在进行 SHA-256 安全防篡改校验…'
      : progress?.phase === 'switching'
      ? `正在切换至 ${progress.nodeLabel}（${progress.nodeIndex}/${progress.nodeCount}）…`
      : progress?.phase === 'connecting'
      ? `正在连接 ${progress.nodeLabel}…`
      : progress?.phase === 'downloading'
      ? `${progress.nodeLabel} · ${formatSpeed(progress.speedBytesPerSec)}`
      : '准备中…';

  return createPortal(
    <div className="sheet-backdrop" style={{ zIndex: 98 }} onClick={handleCloseModal}>
      <div
        className="sheet-panel"
        style={{ maxHeight: '86vh' }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* 顶栏 */}
        <div
          className="px-4 pt-4 pb-3 flex items-start justify-between gap-2 shrink-0"
          style={{ borderBottom: '1px solid var(--border-subtle)' }}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className="w-10 h-10 rounded-2xl flex items-center justify-center shrink-0"
              style={{
                background: 'color-mix(in srgb, var(--neon-primary) 15%, transparent)',
                color: 'var(--neon-primary)',
              }}
            >
              <Sparkles size={20} />
            </div>
            <div className="min-w-0">
              <div className="text-sm font-bold flex items-center gap-1.5 flex-wrap" style={{ color: 'var(--text-primary)' }}>
                <span>发现新版本</span>
                <span
                  className="px-2 py-0.5 rounded-full text-[10.5px] font-extrabold font-mono"
                  style={{
                    background: 'var(--neon-primary)',
                    color: 'var(--on-neon-primary)',
                  }}
                >
                  v{updateInfo.latestVersion}
                </span>
              </div>
              <div className="text-[10.5px] mt-0.5 tabular-nums" style={{ color: 'var(--text-muted)' }}>
                当前 v{updateInfo.currentVersion}
                {updateInfo.apkSize > 0 ? ` · 安装包 ${formatBytes(updateInfo.apkSize)}` : ''}
                {updateInfo.releaseDate ? ` · ${updateInfo.releaseDate}` : ''}
              </div>
            </div>
          </div>

          {stage !== 'downloading' && (
            <button
              type="button"
              onClick={handleCloseModal}
              className="p-1.5 rounded-full cursor-pointer shrink-0"
              style={{ background: 'var(--bg-input)', color: 'var(--text-secondary)' }}
            >
              <X size={16} />
            </button>
          )}
        </div>

        {/* 正文区 */}
        <div className="p-4 space-y-3.5 overflow-y-auto flex-1 min-h-0">
          {/* 安全与加速说明条 */}
          <div
            className="px-3 py-2 rounded-2xl flex items-center justify-between gap-2 text-[11px]"
            style={{
              background: 'color-mix(in srgb, var(--neon-income) 10%, var(--bg-input))',
              border: '1px solid color-mix(in srgb, var(--neon-income) 34%, transparent)',
              color: 'var(--neon-income)',
            }}
          >
            <span className="inline-flex items-center gap-1.5 font-semibold min-w-0 truncate">
              <ShieldCheck size={14} className="shrink-0" />
              <span className="truncate">
                {isIOS
                  ? '支持 TestFlight / AltStore / SideStore 无损更新'
                  : `国内多线路自动加速${updateInfo.sha256 ? ' · SHA-256 防篡改校验' : ''}`}
              </span>
            </span>
            <span className="text-[10px] font-bold shrink-0 whitespace-nowrap">
              {isIOS ? '数据自动保留' : '无损覆盖升级'}
            </span>
          </div>

          {/* 新版亮点列表 */}
          {updateInfo.highlights.length > 0 && (
            <div
              className="p-3.5 rounded-2xl space-y-2"
              style={{
                background: 'var(--bg-input)',
                border: '1px solid var(--border-subtle)',
              }}
            >
              <div className="text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
                {updateInfo.title || `v${updateInfo.latestVersion} 更新内容`}
              </div>
              <ul className="space-y-1.5 text-[11.5px] leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                {updateInfo.highlights.map((line, i) => (
                  <li key={i} className="flex items-start gap-2">
                    <span
                      className="w-1.5 h-1.5 rounded-full mt-1.5 shrink-0"
                      style={{ backgroundColor: 'var(--neon-primary)' }}
                    />
                    <span>{line}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* 下载中实时进度卡片 */}
          {stage === 'downloading' && (
            <div
              className="p-3.5 rounded-2xl space-y-2.5 motion-expand"
              style={{
                background: 'color-mix(in srgb, var(--neon-primary) 9%, var(--bg-input))',
                border: '1.5px solid var(--border-strong)',
              }}
            >
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-bold flex items-center gap-1.5 min-w-0 truncate" style={{ color: 'var(--text-primary)' }}>
                  <Loader2 size={14} className="animate-spin shrink-0" style={{ color: 'var(--neon-primary)' }} />
                  <span className="truncate">{phaseLabel}</span>
                </span>
                <span className="font-extrabold tabular-nums shrink-0" style={{ color: 'var(--neon-primary)' }}>
                  {pct}%
                </span>
              </div>

              <div className="h-2.5 rounded-full overflow-hidden" style={{ background: 'var(--bg-card-solid)' }}>
                <div
                  className="h-full rounded-full transition-all duration-200"
                  style={{
                    width: `${Math.max(4, pct)}%`,
                    background: 'linear-gradient(90deg, var(--neon-primary), var(--neon-secondary))',
                  }}
                />
              </div>

              <div className="flex items-center justify-between text-[10.5px] tabular-nums" style={{ color: 'var(--text-muted)' }}>
                <span>
                  {formatBytes(progress?.downloadedBytes || 0)}
                  {(progress?.totalBytes || updateInfo.apkSize) > 0
                    ? ` / ${formatBytes(progress?.totalBytes || updateInfo.apkSize)}`
                    : ''}
                </span>
                <span>线路 {progress?.nodeIndex || 1}/{progress?.nodeCount || updateInfo.downloadCandidates.length}</span>
              </div>
            </div>
          )}

          {/* 已下载完毕待安装提示 */}
          {stage === 'downloaded' && (
            <div
              className="p-3 rounded-2xl flex items-center gap-2.5 text-xs motion-expand"
              style={{
                background: 'color-mix(in srgb, var(--neon-income) 12%, var(--bg-input))',
                border: '1px solid var(--neon-income)',
                color: 'var(--neon-income)',
              }}
            >
              <CheckCircle2 size={18} className="shrink-0" />
              <div className="min-w-0">
                <div className="font-bold">安装包下载并校验通过！</div>
                <div className="text-[10.5px] opacity-90">
                  来自「{completedNodeLabel}」，点击下方按钮即可直接安装（账单与日记全部保留）
                </div>
              </div>
            </div>
          )}

          {/* 尚未允许应用内安装权限时的友好大白话一步引导 */}
          {stage === 'needs_permission' && (
            <div
              className="p-3.5 rounded-2xl space-y-2 text-xs motion-expand"
              style={{
                background: 'color-mix(in srgb, var(--neon-warn) 13%, var(--bg-input))',
                border: '1.5px solid var(--neon-warn)',
              }}
            >
              <div className="font-bold flex items-center gap-1.5" style={{ color: 'var(--neon-warn)' }}>
                <AlertTriangle size={15} />
                <span>安装包已下载好！最后一步打开安装开关</span>
              </div>
              <div className="text-[11px] leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                点下方「去打开安装开关」→ 打开「允许安装未知应用」后返回本页，再点「立即安装」即可完成升级。
              </div>
            </div>
          )}

          {/* 异常提示 */}
          {stage === 'error' && errorText && (
            <div
              className="p-3 rounded-2xl text-xs space-y-1 motion-expand"
              style={{
                background: 'color-mix(in srgb, var(--neon-expense) 11%, var(--bg-input))',
                border: '1px solid color-mix(in srgb, var(--neon-expense) 42%, transparent)',
                color: 'var(--neon-expense)',
              }}
            >
              <div className="font-bold">下载遇到了一点小问题</div>
              <div className="text-[11px] leading-relaxed opacity-90">{errorText}</div>
            </div>
          )}
        </div>

        {/* 底部操作区 */}
        <div
          className="px-4 pt-3 pb-2 space-y-2 shrink-0"
          style={{ borderTop: '1px solid var(--border-subtle)' }}
        >
          {stage === 'downloading' ? (
            <button
              type="button"
              onClick={handleCancelDownload}
              className="w-full py-2.5 rounded-2xl text-xs font-bold cursor-pointer"
              style={{
                background: 'var(--bg-input)',
                color: 'var(--neon-expense)',
                border: '1px solid color-mix(in srgb, var(--neon-expense) 35%, transparent)',
              }}
            >
              取消下载
            </button>
          ) : stage === 'needs_permission' ? (
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={async () => {
                  hapticLight();
                  await openInstallPermissionSettingsNative();
                }}
                className="py-2.5 rounded-2xl text-xs font-bold cursor-pointer"
                style={{
                  background: 'var(--neon-warn)',
                  color: '#FFFFFF',
                }}
              >
                1. 去打开安装开关
              </button>
              <button
                type="button"
                onClick={() => void triggerSystemInstall(downloadedPath)}
                className="py-2.5 rounded-2xl text-xs font-bold cursor-pointer"
                style={{
                  background: 'var(--neon-primary)',
                  color: 'var(--on-neon-primary)',
                }}
              >
                2. 我已打开，立即安装
              </button>
            </div>
          ) : stage === 'downloaded' ? (
            <button
              type="button"
              onClick={() => void triggerSystemInstall(downloadedPath)}
              className="w-full py-3 rounded-2xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer active:scale-[0.99]"
              style={{
                background: 'var(--neon-income)',
                color: '#FFFFFF',
              }}
            >
              <PackageCheck size={15} />
              <span>立即安装时光记本 v{updateInfo.latestVersion}</span>
            </button>
          ) : (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleCloseModal}
                className="px-4 py-2.5 rounded-2xl text-xs font-semibold cursor-pointer"
                style={{ background: 'var(--bg-input)', color: 'var(--text-secondary)' }}
              >
                稍后再说
              </button>
              <button
                type="button"
                onClick={handleStartInAppDownload}
                className="flex-1 py-2.5 rounded-2xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer active:scale-[0.99]"
                style={{
                  background: 'var(--neon-primary)',
                  color: 'var(--on-neon-primary)',
                }}
              >
                <Download size={14} />
                <span>
                  {isIOS
                    ? '前往获取 iOS 最新版本'
                    : stage === 'error'
                    ? '重新高速下载'
                    : '软件内高速下载并安装'}
                </span>
              </button>
            </div>
          )}

          {/* 备用外部通道（不露仓库地址，仅作为极端网络兜底） */}
          {!isIOS && stage !== 'downloading' && (updateInfo.downloadCandidates[0]?.url || updateInfo.releasePageUrl) && (
            <button
              type="button"
              onClick={() => {
                const fallbackUrl =
                  updateInfo.downloadCandidates[0]?.url || updateInfo.releasePageUrl;
                void openExternalUrlNative(fallbackUrl);
              }}
              className="w-full py-1 text-[10.5px] inline-flex items-center justify-center gap-1 cursor-pointer"
              style={{ color: 'var(--text-muted)' }}
            >
              <span>遇到网络限制？用手机浏览器加速下载</span>
              <ExternalLink size={10} />
            </button>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
};
