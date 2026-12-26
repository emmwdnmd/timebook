import { nativeHttpGetText } from './nativeBridge';

export const CURRENT_APP_VERSION = '2.2.2';
export const CURRENT_VERSION_CODE = 60;

const REPO_OWNER = 'emmwdnmd';
const REPO_NAME = 'timebook';

export interface MirrorPrefixItem {
  label: string;
  prefix: string;
}

export interface DirectUrlItem {
  label: string;
  url: string;
}

/**
 * 仓库根目录托管的极轻量版本清单（通过多条国内高速 CDN 镜像秒级拉取，零限流、免梯子！）
 */
export interface LatestVersionManifest {
  version: string;
  versionCode: number;
  title: string;
  releaseDate: string;
  apkFileName: string;
  apkSize: number;
  sha256: string;
  githubDownloadUrl: string;
  releasePageUrl: string;
  directUrls?: DirectUrlItem[];
  mirrorPrefixes?: MirrorPrefixItem[];
  highlights: string[];
}

export interface DownloadCandidate {
  label: string;
  url: string;
}

export interface UpdateCheckResult {
  status: 'available' | 'latest' | 'offline';
  currentVersion: string;
  latestVersion: string;
  title: string;
  releaseDate?: string;
  highlights: string[];
  apkFileName: string;
  apkSize: number;
  sha256: string;
  releasePageUrl: string;
  downloadCandidates: DownloadCandidate[];
  checkedVia?: string;
  errorMessage?: string;
}

// 经实测筛选的中国大陆可用 GitHub Release 公益高速通道（可由 latest-version.json 远程热更新覆盖！）
export const DEFAULT_CN_MIRROR_PREFIXES: MirrorPrefixItem[] = [
  { label: '国内高速节点 1', prefix: 'https://gh-proxy.com/' },
  { label: '国内高速节点 2', prefix: 'https://ghproxy.net/' },
  { label: '国内高速节点 3', prefix: 'https://cdn.gh-proxy.com/' },
  { label: '香港高速节点', prefix: 'https://hk.gh-proxy.com/' },
  { label: '备用加速节点', prefix: 'https://ghfast.top/' },
];

export function compareSemver(a: string, b: string): number {
  const pa = a.replace(/^v/i, '').split('.').map((n) => Number.parseInt(n, 10) || 0);
  const pb = b.replace(/^v/i, '').split('.').map((n) => Number.parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const da = pa[i] || 0;
    const db = pb[i] || 0;
    if (da !== db) return da > db ? 1 : -1;
  }
  return 0;
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 MB';
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function formatSpeed(bytesPerSec: number): string {
  if (!Number.isFinite(bytesPerSec) || bytesPerSec <= 0) return '测速中…';
  if (bytesPerSec < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytesPerSec / 1024))} KB/s`;
  }
  return `${(bytesPerSec / (1024 * 1024)).toFixed(2)} MB/s`;
}

/**
 * 组合有序的多线路加速下载清单：
 * 1) 优先使用清单里配置的专属直链（例如未来拓展的国内 OSS/R2 直链）
 * 2) 其次按顺序使用可热更新的中国大陆加速镜像节点
 * 3) 最后保留官方直链兜底，自动去重
 */
export function buildDownloadCandidates(params: {
  githubDownloadUrl?: string;
  directUrls?: DirectUrlItem[];
  mirrorPrefixes?: MirrorPrefixItem[];
}): DownloadCandidate[] {
  const result: DownloadCandidate[] = [];
  const seen = new Set<string>();
  const pushUnique = (label: string, url: string) => {
    const clean = url.trim();
    if (!clean || seen.has(clean)) return;
    seen.add(clean);
    result.push({ label, url: clean });
  };

  if (Array.isArray(params.directUrls)) {
    for (const item of params.directUrls) {
      if (item?.url) pushUnique(item.label || '专属高速通道', item.url);
    }
  }

  const rawGh = (params.githubDownloadUrl || '').trim();
  if (rawGh) {
    const prefixes =
      Array.isArray(params.mirrorPrefixes) && params.mirrorPrefixes.length > 0
        ? params.mirrorPrefixes
        : DEFAULT_CN_MIRROR_PREFIXES;
    for (const m of prefixes) {
      if (!m?.prefix) continue;
      const p = m.prefix.endsWith('/') ? m.prefix : `${m.prefix}/`;
      pushUnique(m.label || '国内加速通道', `${p}${rawGh}`);
    }
    pushUnique('官方直连通道', rawGh);
  }

  return result;
}

function parseHighlightsFromBody(body?: string): string[] {
  if (!body) return [];
  const lines = body
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => /^([-*•]|\d+\.)\s+/.test(l))
    .map((l) => l.replace(/^([-*•]|\d+\.)\s+/, '').replace(/\*\*/g, '').trim())
    .filter((l) => l.length > 2 && l.length <= 120);
  return lines.slice(0, 6);
}

/**
 * 中国大陆免梯子多源极速检测更新：
 * 优先走 4 条国内直连极速 CDN / 代理镜像读取 latest-version.json（零限流、防墙、秒开），
 * 全部不可用时自动降级查询 GitHub Releases API。
 */
export async function checkLatestUpdate(
  currentVersion = CURRENT_APP_VERSION
): Promise<UpdateCheckResult> {
  const bust = Math.floor(Date.now() / 60_000);
  const manifestSources: Array<{ label: string; url: string }> = [
    {
      label: '国内加速清单 1',
      url: `https://gh-proxy.com/https://raw.githubusercontent.com/${REPO_OWNER}/${REPO_NAME}/main/latest-version.json?t=${bust}`,
    },
    {
      label: '国内 CDN 清单 2',
      url: `https://fastly.jsdelivr.net/gh/${REPO_OWNER}/${REPO_NAME}@main/latest-version.json`,
    },
    {
      label: '国内 CDN 清单 3',
      url: `https://gcore.jsdelivr.net/gh/${REPO_OWNER}/${REPO_NAME}@main/latest-version.json`,
    },
    {
      label: '国内加速清单 4',
      url: `https://ghproxy.net/https://raw.githubusercontent.com/${REPO_OWNER}/${REPO_NAME}/main/latest-version.json?t=${bust}`,
    },
    {
      label: '全球 CDN 清单',
      url: `https://cdn.jsdelivr.net/gh/${REPO_OWNER}/${REPO_NAME}@main/latest-version.json`,
    },
  ];

  for (const src of manifestSources) {
    try {
      const res = await nativeHttpGetText(src.url, 5500);
      if (res.status === 200 && res.body) {
        const manifest = JSON.parse(res.body) as Partial<LatestVersionManifest>;
        const ver = (manifest.version || '').trim().replace(/^v/i, '');
        if (ver && /^\d+\.\d+/.test(ver)) {
          const isNewer =
            compareSemver(ver, currentVersion) > 0 ||
            (compareSemver(ver, currentVersion) === 0 &&
              typeof manifest.versionCode === 'number' &&
              manifest.versionCode > CURRENT_VERSION_CODE);
          const candidates = buildDownloadCandidates({
            githubDownloadUrl: manifest.githubDownloadUrl,
            directUrls: manifest.directUrls,
            mirrorPrefixes: manifest.mirrorPrefixes,
          });
          return {
            status: isNewer ? 'available' : 'latest',
            currentVersion,
            latestVersion: ver,
            title: manifest.title || `时光记本 v${ver}`,
            releaseDate: manifest.releaseDate,
            highlights: Array.isArray(manifest.highlights) ? manifest.highlights : [],
            apkFileName: manifest.apkFileName || `TimeBook-v${ver}-android.apk`,
            apkSize: typeof manifest.apkSize === 'number' ? manifest.apkSize : 0,
            sha256: (manifest.sha256 || '').trim().toLowerCase(),
            releasePageUrl:
              manifest.releasePageUrl ||
              `https://github.com/${REPO_OWNER}/${REPO_NAME}/releases/tag/v${ver}`,
            downloadCandidates: candidates,
            checkedVia: src.label,
          };
        }
      }
    } catch {
      // 自动静默切换下一高速源
    }
  }

  // 兜底：回退官方 Releases API
  try {
    const res = await nativeHttpGetText(
      `https://api.github.com/repos/${REPO_OWNER}/${REPO_NAME}/releases/latest`,
      8500
    );
    if (res.status === 200 && res.body) {
      const data = JSON.parse(res.body) as {
        tag_name?: string;
        name?: string;
        body?: string;
        html_url?: string;
        published_at?: string;
        assets?: Array<{ name?: string; size?: number; browser_download_url?: string }>;
      };
      const ver = (data.tag_name || '').trim().replace(/^v/i, '');
      const apk = (data.assets || []).find(
        (a) => a.name?.toLowerCase().endsWith('.apk') && a.browser_download_url
      );
      if (ver) {
        const isNewer = compareSemver(ver, currentVersion) > 0;
        const candidates = buildDownloadCandidates({
          githubDownloadUrl: apk?.browser_download_url || '',
        });
        return {
          status: isNewer ? 'available' : 'latest',
          currentVersion,
          latestVersion: ver,
          title: data.name || `时光记本 v${ver}`,
          releaseDate: data.published_at?.slice(0, 10),
          highlights: parseHighlightsFromBody(data.body),
          apkFileName: apk?.name || `TimeBook-v${ver}-android.apk`,
          apkSize: apk?.size || 0,
          sha256: '',
          releasePageUrl: data.html_url || '',
          downloadCandidates: candidates,
          checkedVia: '官方通道',
        };
      }
    }
  } catch {
    // all sources failed
  }

  return {
    status: 'offline',
    currentVersion,
    latestVersion: currentVersion,
    title: `当前版本 v${currentVersion}`,
    highlights: [],
    apkFileName: '',
    apkSize: 0,
    sha256: '',
    releasePageUrl: '',
    downloadCandidates: [],
    errorMessage: '暂时无法连接更新节点，请检查手机网络后重试',
  };
}
