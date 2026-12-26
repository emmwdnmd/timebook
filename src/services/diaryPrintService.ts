import { DiaryEntry, DiaryFontId, DiaryMood, DiaryPaperId, DiaryPhoto, DiaryWeather } from '../types/ledger';
import { getHolidayInfo } from '../data/holidays';
import {
  printDiaryImagesNative,
  saveImageToGalleryNative,
} from './nativeBridge';

export interface DiaryPaperMeta {
  id: DiaryPaperId;
  group: 'weather' | 'theme';
  label: string;
  shortLabel: string;
  emoji: string;
  paperUrl: string;
  accent: string;
  border: string;
  tint: string;
  tapeColor: string;
  tagline: string;
}

export const DIARY_PAPER_META: Record<DiaryPaperId, DiaryPaperMeta> = {
  // ===== 5 款天气水彩纸 =====
  sunny: {
    id: 'sunny',
    group: 'weather',
    label: '晴朗暖阳',
    shortLabel: '晴朗',
    emoji: '☀️',
    paperUrl: './diary-papers/paper-sunny.jpg',
    accent: '#D97706',
    border: '#F59E0B',
    tint: 'rgba(255, 251, 238, 0.72)',
    tapeColor: 'rgba(251, 191, 36, 0.45)',
    tagline: '阳光落在纸页上的温柔一天',
  },
  cloudy: {
    id: 'cloudy',
    group: 'weather',
    label: '多云微风',
    shortLabel: '多云',
    emoji: '⛅',
    paperUrl: './diary-papers/paper-cloudy.jpg',
    accent: '#4F6D9A',
    border: '#7FA3D1',
    tint: 'rgba(248, 251, 255, 0.74)',
    tapeColor: 'rgba(147, 197, 253, 0.46)',
    tagline: '云朵慢慢飘过屋檐的惬意时光',
  },
  rainy: {
    id: 'rainy',
    group: 'weather',
    label: '细雨青黛',
    shortLabel: '细雨',
    emoji: '🌧️',
    paperUrl: './diary-papers/paper-rainy.jpg',
    accent: '#0E7490',
    border: '#38BDF8',
    tint: 'rgba(243, 251, 252, 0.74)',
    tapeColor: 'rgba(103, 232, 249, 0.42)',
    tagline: '窗外滴答雨声与室内温暖小记',
  },
  snowy: {
    id: 'snowy',
    group: 'weather',
    label: '冬日落雪',
    shortLabel: '落雪',
    emoji: '❄️',
    paperUrl: './diary-papers/paper-snowy.jpg',
    accent: '#2563EB',
    border: '#93C5FD',
    tint: 'rgba(248, 250, 255, 0.75)',
    tapeColor: 'rgba(191, 219, 254, 0.52)',
    tagline: '雪花悄悄落下，藏一页暖冬记忆',
  },
  night: {
    id: 'night',
    group: 'weather',
    label: '星夜微风',
    shortLabel: '星夜',
    emoji: '🌙',
    paperUrl: './diary-papers/paper-night.jpg',
    accent: '#4338CA',
    border: '#818CF8',
    tint: 'rgba(248, 247, 255, 0.78)',
    tapeColor: 'rgba(165, 180, 252, 0.46)',
    tagline: '月光与星火相伴的静谧夜话',
  },
  // ===== 7 款情绪 / 主题特色手绘纸 =====
  sakura: {
    id: 'sakura',
    group: 'theme',
    label: '樱花微甜',
    shortLabel: '樱花',
    emoji: '🌸',
    paperUrl: './diary-papers/paper-sakura.jpg',
    accent: '#DB2777',
    border: '#F472B6',
    tint: 'rgba(255, 248, 251, 0.72)',
    tapeColor: 'rgba(249, 168, 212, 0.48)',
    tagline: '粉红樱瓣飘落的甜美小确幸',
  },
  sunset: {
    id: 'sunset',
    group: 'theme',
    label: '橘子晚霞',
    shortLabel: '晚霞',
    emoji: '🌅',
    paperUrl: './diary-papers/paper-sunset.jpg',
    accent: '#EA580C',
    border: '#FB923C',
    tint: 'rgba(255, 249, 244, 0.72)',
    tapeColor: 'rgba(253, 186, 116, 0.50)',
    tagline: '把日落橘子海装进今日手账',
  },
  forest: {
    id: 'forest',
    group: 'theme',
    label: '森系绿野',
    shortLabel: '森系',
    emoji: '🌿',
    paperUrl: './diary-papers/paper-forest.jpg',
    accent: '#15803D',
    border: '#4ADE80',
    tint: 'rgba(247, 253, 248, 0.72)',
    tapeColor: 'rgba(134, 239, 172, 0.46)',
    tagline: '深呼吸一口清新温柔的草木气息',
  },
  cafe: {
    id: 'cafe',
    group: 'theme',
    label: '暖咖手账',
    shortLabel: '暖咖',
    emoji: '☕',
    paperUrl: './diary-papers/paper-cafe.jpg',
    accent: '#92400E',
    border: '#D97706',
    tint: 'rgba(255, 251, 242, 0.74)',
    tapeColor: 'rgba(217, 164, 108, 0.45)',
    tagline: '一杯热拿铁配一段慢节奏日常',
  },
  ocean: {
    id: 'ocean',
    group: 'theme',
    label: '海盐微蓝',
    shortLabel: '海盐',
    emoji: '🐚',
    paperUrl: './diary-papers/paper-ocean.jpg',
    accent: '#0284C7',
    border: '#38BDF8',
    tint: 'rgba(244, 252, 255, 0.72)',
    tapeColor: 'rgba(125, 211, 252, 0.48)',
    tagline: '吹一缕海盐清风，自由放空片刻',
  },
  amber: {
    id: 'amber',
    group: 'theme',
    label: '秋叶拾光',
    shortLabel: '秋叶',
    emoji: '🍁',
    paperUrl: './diary-papers/paper-amber.jpg',
    accent: '#B45309',
    border: '#F59E0B',
    tint: 'rgba(255, 250, 241, 0.73)',
    tapeColor: 'rgba(251, 191, 36, 0.46)',
    tagline: '拾起一片温柔的焦糖秋光',
  },
  lavender: {
    id: 'lavender',
    group: 'theme',
    label: '薰衣草梦',
    shortLabel: '薰衣草',
    emoji: '💜',
    paperUrl: './diary-papers/paper-lavender.jpg',
    accent: '#7C3AED',
    border: '#A78BFA',
    tint: 'rgba(251, 248, 255, 0.74)',
    tapeColor: 'rgba(196, 181, 253, 0.48)',
    tagline: '轻柔安抚疲惫，祝今晚有个好梦',
  },
};

export const WEATHER_PAPER_META: Record<DiaryWeather, DiaryPaperMeta> = {
  sunny: DIARY_PAPER_META.sunny,
  cloudy: DIARY_PAPER_META.cloudy,
  rainy: DIARY_PAPER_META.rainy,
  snowy: DIARY_PAPER_META.snowy,
  night: DIARY_PAPER_META.night,
};

export const THEME_PAPER_IDS: DiaryPaperId[] = [
  'sakura',
  'sunset',
  'forest',
  'cafe',
  'ocean',
  'amber',
  'lavender',
];

export const ALL_PAPER_IDS: DiaryPaperId[] = [
  'sunny',
  'cloudy',
  'rainy',
  'snowy',
  'night',
  ...THEME_PAPER_IDS,
];

export interface DiaryMoodMeta {
  id: DiaryMood;
  emoji: string;
  label: string;
  shortLabel: string;
  color: string;
  defaultPaperId: DiaryPaperId;
  /** 叠加在当前天气/自定义主画纸上的细腻色彩滤镜微调 */
  bgFilter: string;
  /** 彩印 Canvas 同步使用的情绪水彩洗色叠加层 */
  canvasWashTop: string;
  canvasWashBottom: string;
  /** 简短氛围微调描述（例：晴朗底纸 + 微郁灰蓝薄雾） */
  atmosphereHint: string;
  /** 柔和微调纸面边框与胶带点缀色 */
  tintBorder: string;
}

/**
 * 12 种细腻心情目录（极克制微调滤镜 + 独一无二的一眼可见纸页手绘彩蛋与定制和纸胶带）
 * 保留原有 4 项 ID（great/steady/caution/overspend）完全向后兼容
 */
export const DIARY_MOOD_CATALOG: DiaryMoodMeta[] = [
  {
    id: 'great',
    emoji: '😊',
    label: '开心充实',
    shortLabel: '开心',
    color: '#D97706',
    defaultPaperId: 'sunny',
    bgFilter: 'brightness(1.02) saturate(1.06)',
    canvasWashTop: 'rgba(254, 215, 102, 0.08)',
    canvasWashBottom: 'rgba(253, 186, 116, 0.06)',
    atmosphereHint: '金音符 · 折纸鹤',
    tintBorder: '#F59E0B',
  },
  {
    id: 'sweet',
    emoji: '🥰',
    label: '甜蜜心动',
    shortLabel: '甜蜜',
    color: '#DB2777',
    defaultPaperId: 'sakura',
    bgFilter: 'brightness(1.01) saturate(1.04) hue-rotate(-4deg)',
    canvasWashTop: 'rgba(251, 182, 206, 0.11)',
    canvasWashBottom: 'rgba(249, 168, 212, 0.08)',
    atmosphereHint: '樱花瓣 · 草莓蛋糕',
    tintBorder: '#F472B6',
  },
  {
    id: 'healing',
    emoji: '🌅',
    label: '治愈松弛',
    shortLabel: '治愈',
    color: '#EA580C',
    defaultPaperId: 'sunset',
    bgFilter: 'brightness(1.01) sepia(0.06) saturate(1.05)',
    canvasWashTop: 'rgba(253, 186, 116, 0.10)',
    canvasWashBottom: 'rgba(254, 215, 170, 0.07)',
    atmosphereHint: '蒲公英 · 向日葵',
    tintBorder: '#FB923C',
  },
  {
    id: 'steady',
    emoji: '😌',
    label: '平静惬意',
    shortLabel: '平静',
    color: '#15803D',
    defaultPaperId: 'forest',
    bgFilter: 'none',
    canvasWashTop: 'rgba(167, 224, 186, 0.05)',
    canvasWashBottom: 'rgba(167, 224, 186, 0.05)',
    atmosphereHint: '橄榄叶 · 青瓷茶盏',
    tintBorder: '#4ADE80',
  },
  {
    id: 'cozy',
    emoji: '☕',
    label: '慵懒慢调',
    shortLabel: '慵懒',
    color: '#92400E',
    defaultPaperId: 'cafe',
    bgFilter: 'sepia(0.09) brightness(1.0)',
    canvasWashTop: 'rgba(217, 169, 118, 0.08)',
    canvasWashBottom: 'rgba(180, 128, 78, 0.07)',
    atmosphereHint: '热拿铁 · 暖咖胶带',
    tintBorder: '#D97706',
  },
  {
    id: 'inspired',
    emoji: '✨',
    label: '灵感清风',
    shortLabel: '灵感',
    color: '#0284C7',
    defaultPaperId: 'ocean',
    bgFilter: 'brightness(1.02) saturate(1.05)',
    canvasWashTop: 'rgba(125, 211, 252, 0.09)',
    canvasWashBottom: 'rgba(253, 224, 71, 0.05)',
    atmosphereHint: '亮灯泡 · 纸飞机',
    tintBorder: '#38BDF8',
  },
  {
    id: 'cloudy_calm',
    emoji: '☁️',
    label: '放空发呆',
    shortLabel: '放空',
    color: '#4F6D9A',
    defaultPaperId: 'cloudy',
    bgFilter: 'saturate(0.92) brightness(1.01)',
    canvasWashTop: 'rgba(148, 163, 184, 0.07)',
    canvasWashBottom: 'rgba(203, 213, 225, 0.06)',
    atmosphereHint: '棉花云 · 小纸船',
    tintBorder: '#94A3B8',
  },
  {
    id: 'caution',
    emoji: '😮‍💨',
    label: '略微忙碌',
    shortLabel: '忙碌',
    color: '#B45309',
    defaultPaperId: 'amber',
    bgFilter: 'sepia(0.06) saturate(1.02)',
    canvasWashTop: 'rgba(245, 158, 11, 0.07)',
    canvasWashBottom: 'rgba(180, 83, 9, 0.05)',
    atmosphereHint: '小闹钟 · 待办便签',
    tintBorder: '#F59E0B',
  },
  {
    id: 'emo',
    emoji: '🌧️',
    label: '低落微郁',
    shortLabel: '微郁',
    color: '#0E7490',
    defaultPaperId: 'rainy',
    bgFilter: 'saturate(0.86) brightness(0.97) hue-rotate(5deg)',
    canvasWashTop: 'rgba(71, 102, 128, 0.11)',
    canvasWashBottom: 'rgba(65, 92, 118, 0.09)',
    atmosphereHint: '细雨云 · 荷叶蜗牛',
    tintBorder: '#6489A6',
  },
  {
    id: 'snow_quiet',
    emoji: '❄️',
    label: '独处沉淀',
    shortLabel: '沉淀',
    color: '#2563EB',
    defaultPaperId: 'snowy',
    bgFilter: 'saturate(0.92) brightness(1.0) hue-rotate(4deg)',
    canvasWashTop: 'rgba(147, 197, 253, 0.09)',
    canvasWashBottom: 'rgba(191, 219, 254, 0.07)',
    atmosphereHint: '冰晶挂饰 · 书签书',
    tintBorder: '#60A5FA',
  },
  {
    id: 'overspend',
    emoji: '🫧',
    label: '疲惫反思',
    shortLabel: '疲惫',
    color: '#7C3AED',
    defaultPaperId: 'lavender',
    bgFilter: 'saturate(0.90) brightness(0.98)',
    canvasWashTop: 'rgba(167, 139, 250, 0.10)',
    canvasWashBottom: 'rgba(109, 40, 217, 0.07)',
    atmosphereHint: '舒缓泡 · 薰衣草束',
    tintBorder: '#A78BFA',
  },
  {
    id: 'night_muse',
    emoji: '🌙',
    label: '深夜思绪',
    shortLabel: '夜思',
    color: '#4338CA',
    defaultPaperId: 'night',
    bgFilter: 'brightness(0.96) saturate(0.95) hue-rotate(5deg)',
    canvasWashTop: 'rgba(49, 46, 129, 0.11)',
    canvasWashBottom: 'rgba(30, 27, 75, 0.09)',
    atmosphereHint: '挂星月 · 暖光提灯',
    tintBorder: '#818CF8',
  },
];

export const DIARY_MOOD_MAP: Record<DiaryMood, DiaryMoodMeta> = DIARY_MOOD_CATALOG.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<DiaryMood, DiaryMoodMeta>
);

export function getMoodMeta(mood?: DiaryMood): DiaryMoodMeta {
  if (mood && DIARY_MOOD_MAP[mood]) return DIARY_MOOD_MAP[mood];
  return DIARY_MOOD_MAP.steady;
}

// 情绪关联推荐色纸（供需要一键按心情找特色纸时参考）
export const MOOD_SUGGESTED_PAPER: Record<DiaryMood, DiaryPaperId> = DIARY_MOOD_CATALOG.reduce(
  (acc, item) => {
    acc[item.id] = item.defaultPaperId;
    return acc;
  },
  {} as Record<DiaryMood, DiaryPaperId>
);

/**
 * 解析当前生效的主水彩底纸：
 * 优先使用已存的自定义画纸 paperId；否则严格跟随当日天气（晴/多云/细雨/落雪/星夜）！
 */
export function resolvePaperMeta(
  paperId?: DiaryPaperId,
  fallbackWeather: DiaryWeather = 'sunny'
): DiaryPaperMeta {
  if (paperId && DIARY_PAPER_META[paperId]) return DIARY_PAPER_META[paperId];
  return DIARY_PAPER_META[fallbackWeather] || DIARY_PAPER_META.sunny;
}

export interface DiaryFontMeta {
  id: DiaryFontId;
  label: string;
  shortLabel: string;
  sample: string;
  /** CSS / UI 字体族 */
  fontFamily: string;
  /** Canvas 彩印字体族 */
  canvasFontFamily: string;
  /** 正文笔迹墨色（铅笔手写体采用真实 2B 石墨暖灰碳色！） */
  inkColor: string;
  /** 标题笔迹墨色 */
  titleColor: string;
  /** 字距 */
  letterSpacing: string;
  /** 是否模拟木头铅笔轻微石墨纸纹触感 */
  isPencil: boolean;
  /** FontFace 预热名（离线 WOFF2 用） */
  preloadFamily?: string;
}

export const DIARY_FONT_CATALOG: DiaryFontMeta[] = [
  {
    id: 'pencil',
    label: '铅笔手写体',
    shortLabel: '铅笔手写',
    sample: '沙沙记下时光',
    fontFamily: '"TimeBookPencil", "KaiTi", "STKaiti", cursive',
    canvasFontFamily: '"TimeBookPencil", "KaiTi", "STKaiti", serif',
    inkColor: '#48423C',
    titleColor: '#37322D',
    letterSpacing: '0.04em',
    isPencil: true,
    preloadFamily: 'TimeBookPencil',
  },
  {
    id: 'wenkai',
    label: '温润手账楷',
    shortLabel: '手账文楷',
    sample: '温润书信笔意',
    fontFamily: '"TimeBookWenkai", "KaiTi", "STKaiti", serif',
    canvasFontFamily: '"TimeBookWenkai", "KaiTi", "STKaiti", serif',
    inkColor: '#3C3026',
    titleColor: '#2B2118',
    letterSpacing: '0.025em',
    isPencil: false,
    preloadFamily: 'TimeBookWenkai',
  },
  {
    id: 'song',
    label: '文艺书刊宋',
    shortLabel: '文艺宋体',
    sample: '纸间清雅墨韵',
    fontFamily: '"Songti SC", "Noto Serif SC", "STSong", "SimSun", Georgia, serif',
    canvasFontFamily: '"Songti SC", "Noto Serif SC", "STSong", "SimSun", serif',
    inkColor: '#312923',
    titleColor: '#221C18',
    letterSpacing: '0.03em',
    isPencil: false,
  },
  {
    id: 'rounded',
    label: '软萌手账圆',
    shortLabel: '软萌圆体',
    sample: '轻快可爱日常',
    fontFamily: '"YouYuan", "Hiragino Maru Gothic ProN", "TimeBookWenkai", "PingFang SC", sans-serif',
    canvasFontFamily: '"YouYuan", "Hiragino Maru Gothic ProN", "TimeBookWenkai", "PingFang SC", sans-serif',
    inkColor: '#40342A',
    titleColor: '#2D231B',
    letterSpacing: '0.02em',
    isPencil: false,
    preloadFamily: 'TimeBookWenkai',
  },
  {
    id: 'standard',
    label: '标准现代黑',
    shortLabel: '标准字体',
    sample: '清晰利落阅读',
    fontFamily: 'system-ui, -apple-system, "PingFang SC", "Microsoft YaHei", "Roboto", sans-serif',
    canvasFontFamily: '"PingFang SC", "Microsoft YaHei", "Roboto", sans-serif',
    inkColor: '#2E2A27',
    titleColor: '#1E1A17',
    letterSpacing: '0.01em',
    isPencil: false,
  },
];

export function resolveDiaryFontMeta(fontId?: DiaryFontId): DiaryFontMeta {
  return DIARY_FONT_CATALOG.find((f) => f.id === fontId) || DIARY_FONT_CATALOG[0];
}

export async function ensureDiaryFontLoaded(fontId?: DiaryFontId): Promise<void> {
  if (typeof document === 'undefined' || !('fonts' in document)) return;
  const meta = resolveDiaryFontMeta(fontId);
  try {
    if (meta.preloadFamily) {
      await Promise.all([
        document.fonts.load(`400 32px "${meta.preloadFamily}"`, '时光记本手绘日记'),
        document.fonts.load(`700 42px "${meta.preloadFamily}"`, '时光记本手绘日记'),
      ]);
    }
    await document.fonts.ready;
  } catch {
    // 忽略字体预热异常，保证离线回退不阻塞打印
  }
}

export const DIARY_COVER_URL = './diary-papers/book-cover.jpg';

const WEEK_CN = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六'];

/**
 * 将本地上传的照片离线压缩成轻量 DataURL（最长边 960px，JPEG 0.82），兼顾彩印清晰度与 IndexedDB 性能
 */
export function compressPhotoFileToDataUrl(file: File, maxDim = 960): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('读取图片失败'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('图片解码失败'));
      img.onload = () => {
        const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(String(reader.result || ''));
          return;
        }
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/jpeg', 0.82));
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}

function loadImageSafe(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const rad = Math.min(r, w * 0.5, h * 0.5);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

function wrapChineseLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const out: string[] = [];
  const paragraphs = text.replace(/\r\n/g, '\n').split('\n');
  for (const para of paragraphs) {
    if (!para) {
      out.push('');
      continue;
    }
    let cur = '';
    for (const ch of Array.from(para)) {
      const next = cur + ch;
      if (ctx.measureText(next).width > maxWidth && cur.length > 0) {
        out.push(cur);
        cur = ch;
      } else {
        cur = next;
      }
    }
    if (cur) out.push(cur);
  }
  return out;
}

/**
 * 100% 无裁切自适应拍立得绘制（彻底根治竖图/宽图/长图打印显示不完整问题！）
 * 严格按照片真实宽高比 Math.min 完整塞入可用槽位，相纸白框紧贴照片比例包裹并居中展示，绝不裁掉 1 像素。
 */
function drawPolaroidContain(
  ctx: CanvasRenderingContext2D,
  pImg: HTMLImageElement | null,
  slotX: number,
  slotY: number,
  slotW: number,
  slotH: number,
  deg: number,
  tapeColor: string,
  captionFontFamily: string,
  caption?: string
) {
  if (!pImg || !pImg.width || !pImg.height) return;
  const cleanCap = (caption || '').trim();
  // 留一点旋转安全呼吸边，确保倾斜后四角绝不越界裁切
  const safeMargin = 14;
  const maxFrameW = Math.max(120, slotW - safeMargin * 2);
  const maxFrameH = Math.max(120, slotH - safeMargin * 2);

  const pad = 16;
  const padBottom = cleanCap ? 56 : 36;
  const maxImgW = Math.max(80, maxFrameW - pad * 2);
  const maxImgH = Math.max(80, maxFrameH - pad - padBottom);

  // 核心修复：用 Math.min 保证 100% 完整展示整张照片，绝不裁切！
  const scale = Math.min(maxImgW / pImg.width, maxImgH / pImg.height);
  const drawW = Math.max(48, Math.round(pImg.width * scale));
  const drawH = Math.max(48, Math.round(pImg.height * scale));

  const fw = drawW + pad * 2;
  const fh = drawH + pad + padBottom;
  const cx = slotX + slotW * 0.5;
  const cy = slotY + slotH * 0.5;

  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate((deg * Math.PI) / 180);

  // 拍立得柔和纸阴影与纯白相纸外框
  ctx.shadowColor = 'rgba(45, 35, 25, 0.16)';
  ctx.shadowBlur = 20;
  ctx.shadowOffsetY = 7;
  ctx.fillStyle = '#FFFFFF';
  drawRoundedRectPath(ctx, -fw * 0.5, -fh * 0.5, fw, fh, 14);
  ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.strokeStyle = 'rgba(180, 162, 138, 0.28)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // 完整绘制整张原图（100% 无裁切、零变形）
  ctx.save();
  drawRoundedRectPath(ctx, -fw * 0.5 + pad, -fh * 0.5 + pad, drawW, drawH, 8);
  ctx.clip();
  ctx.drawImage(pImg, -fw * 0.5 + pad, -fh * 0.5 + pad, drawW, drawH);
  ctx.restore();

  // 拍立得白色底边：居中绘制手写风一句话配文
  if (cleanCap) {
    ctx.fillStyle = '#5F4E3E';
    ctx.textAlign = 'center';
    ctx.font = `500 23px ${captionFontFamily}`;
    ctx.fillText(cleanCap.slice(0, 20), 0, fh * 0.5 - 18, fw - 28);
  }

  // 顶部半透明和纸贴纸胶带
  const tapeW = Math.min(92, Math.max(54, fw * 0.34));
  ctx.fillStyle = tapeColor;
  ctx.fillRect(-tapeW * 0.5, -fh * 0.5 - 10, tapeW, 20);
  ctx.restore();
}

/**
 * 在指定可用画幅区域 (areaX, areaY, areaW, areaH) 内智能布局 1~4 张完整不裁切拍立得照片
 * 自动根据照片横竖比例选择总展示面积最大的杂志网格，确保每张图大、完整、互不重叠！
 */
function drawPhotoCollageContain(
  ctx: CanvasRenderingContext2D,
  photos: DiaryPhoto[],
  loadedPhotos: Array<HTMLImageElement | null>,
  areaX: number,
  areaY: number,
  areaW: number,
  areaH: number,
  tapeColor: string,
  captionFontFamily: string
) {
  const validItems = photos
    .map((photo, idx) => ({ photo, img: loadedPhotos[idx] }))
    .filter((it) => Boolean(it.img && it.img.width > 0 && it.img.height > 0));
  const count = validItems.length;
  if (count === 0 || areaH < 140) return;

  const gap = 28;
  const aspectOf = (img: HTMLImageElement | null) =>
    img && img.height > 0 ? img.width / img.height : 1.25;

  if (count === 1) {
    drawPolaroidContain(
      ctx,
      validItems[0].img,
      areaX,
      areaY,
      areaW,
      areaH,
      -0.9,
      tapeColor,
      captionFontFamily,
      validItems[0].photo.caption
    );
    return;
  }

  if (count === 2) {
    // 比较「左右并排」vs「上下叠排」，自动选出两张照片合计面积更大的排法（竖图自动并排，超宽横图自动上下！）
    const a0 = aspectOf(validItems[0].img);
    const a1 = aspectOf(validItems[1].img);
    const colW = (areaW - gap) / 2;
    const rowH = (areaH - gap) / 2;
    const areaSideBySide =
      Math.min(colW, areaH * a0) * Math.min(areaH, colW / a0) +
      Math.min(colW, areaH * a1) * Math.min(areaH, colW / a1);
    const areaStacked =
      Math.min(areaW, rowH * a0) * Math.min(rowH, areaW / a0) +
      Math.min(areaW, rowH * a1) * Math.min(rowH, areaW / a1);

    if (areaStacked > areaSideBySide * 1.12 && areaH >= 520) {
      drawPolaroidContain(ctx, validItems[0].img, areaX, areaY, areaW, rowH, -1.0, tapeColor, captionFontFamily, validItems[0].photo.caption);
      drawPolaroidContain(ctx, validItems[1].img, areaX, areaY + rowH + gap, areaW, rowH, 1.0, tapeColor, captionFontFamily, validItems[1].photo.caption);
    } else {
      drawPolaroidContain(ctx, validItems[0].img, areaX, areaY, colW, areaH, -1.2, tapeColor, captionFontFamily, validItems[0].photo.caption);
      drawPolaroidContain(ctx, validItems[1].img, areaX + colW + gap, areaY, colW, areaH, 1.2, tapeColor, captionFontFamily, validItems[1].photo.caption);
    }
    return;
  }

  if (count === 3) {
    // 比较「上1+下2」vs「左1竖+右2叠」，自动选对照片展示最完整大气的杂志拼法！
    const a0 = aspectOf(validItems[0].img);
    if (a0 < 0.85 && areaW >= 820) {
      // 第 1 张是竖图：左侧 48% 独占全高竖展位，右侧 52% 上下排两张
      const leftW = Math.round((areaW - gap) * 0.48);
      const rightW = areaW - gap - leftW;
      const rightH = (areaH - gap) / 2;
      drawPolaroidContain(ctx, validItems[0].img, areaX, areaY, leftW, areaH, -1.0, tapeColor, captionFontFamily, validItems[0].photo.caption);
      drawPolaroidContain(ctx, validItems[1].img, areaX + leftW + gap, areaY, rightW, rightH, 1.1, tapeColor, captionFontFamily, validItems[1].photo.caption);
      drawPolaroidContain(ctx, validItems[2].img, areaX + leftW + gap, areaY + rightH + gap, rightW, rightH, -1.1, tapeColor, captionFontFamily, validItems[2].photo.caption);
    } else {
      // 经典上 1 宽幅 + 下 2 并排
      const topH = Math.round((areaH - gap) * 0.52);
      const botH = areaH - gap - topH;
      const botW = (areaW - gap) / 2;
      drawPolaroidContain(ctx, validItems[0].img, areaX, areaY, areaW, topH, -0.8, tapeColor, captionFontFamily, validItems[0].photo.caption);
      drawPolaroidContain(ctx, validItems[1].img, areaX, areaY + topH + gap, botW, botH, 1.2, tapeColor, captionFontFamily, validItems[1].photo.caption);
      drawPolaroidContain(ctx, validItems[2].img, areaX + botW + gap, areaY + topH + gap, botW, botH, -1.2, tapeColor, captionFontFamily, validItems[2].photo.caption);
    }
    return;
  }

  // 4 张图：舒展 2×2 四宫格，每张独立按真实宽高比完整无裁切包裹！
  const cellW = (areaW - gap) / 2;
  const cellH = (areaH - gap) / 2;
  const degs = [-1.2, 1.1, 1.1, -1.2];
  for (let idx = 0; idx < 4; idx++) {
    const r = Math.floor(idx / 2);
    const c = idx % 2;
    drawPolaroidContain(
      ctx,
      validItems[idx].img,
      areaX + c * (cellW + gap),
      areaY + r * (cellH + gap),
      cellW,
      cellH,
      degs[idx],
      tapeColor,
      captionFontFamily,
      validItems[idx].photo.caption
    );
  }
}

/**
 * 绘制统一的水彩信纸底板与纸框（供主页面和自动续页共享）
 */
function drawPaperShell(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  bgImg: HTMLImageElement | null,
  paperMeta: DiaryPaperMeta,
  moodMeta: DiaryMoodMeta
) {
  ctx.fillStyle = '#FFFDF7';
  ctx.fillRect(0, 0, W, H);
  if (bgImg) {
    ctx.save();
    if (moodMeta.bgFilter && moodMeta.bgFilter !== 'none') {
      ctx.filter = moodMeta.bgFilter;
    }
    const coverScale = Math.max(W / bgImg.width, H / bgImg.height);
    const dw = bgImg.width * coverScale;
    const dh = bgImg.height * coverScale;
    ctx.drawImage(bgImg, (W - dw) * 0.5, (H - dh) * 0.5, dw, dh);
    ctx.restore();
  }

  const washGrad = ctx.createLinearGradient(0, 0, 0, H);
  washGrad.addColorStop(0, moodMeta.canvasWashTop);
  washGrad.addColorStop(0.55, 'rgba(255, 255, 255, 0)');
  washGrad.addColorStop(1, moodMeta.canvasWashBottom);
  ctx.fillStyle = washGrad;
  ctx.fillRect(0, 0, W, H);

  const cardX = 84;
  const cardY = 116;
  const cardW = W - 168;
  const cardH = H - 244;

  ctx.save();
  drawRoundedRectPath(ctx, cardX, cardY, cardW, cardH, 40);
  ctx.fillStyle = 'rgba(255, 253, 248, 0.78)';
  ctx.shadowColor = 'rgba(71, 55, 39, 0.08)';
  ctx.shadowBlur = 28;
  ctx.shadowOffsetY = 8;
  ctx.fill();
  ctx.restore();

  ctx.save();
  drawRoundedRectPath(ctx, cardX + 14, cardY + 14, cardW - 28, cardH - 28, 30);
  ctx.strokeStyle = moodMeta.tintBorder;
  ctx.globalAlpha = 0.62;
  ctx.lineWidth = 2.5;
  ctx.setLineDash([12, 8]);
  ctx.stroke();
  ctx.restore();

  const drawTape = (cx: number, cy: number, angleDeg: number) => {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate((angleDeg * Math.PI) / 180);
    ctx.fillStyle = paperMeta.tapeColor;
    ctx.fillRect(-76, -18, 152, 36);
    ctx.restore();
  };
  drawTape(cardX + 155, cardY + 4, -7.5);
  drawTape(cardX + cardW - 155, cardY + 4, 7);

  return { cardX, cardY, cardW, cardH };
}

/**
 * 将一篇日记渲染为 1 或多页 A4 高清手绘水彩绘本 PNG DataURL（1240×1754）
 * - 100% 保留图片原始长宽比无裁切展示（竖图/横图/方图均完整呈现）
 * - 同步应用当前所选离线铅笔手写体 / 霞鹜文楷 / 宋体 / 圆体 / 标准黑体
 * - 长文 + 多图智能自动续页，彻底杜绝文字被截断或图片被压扁重叠！
 */
export async function renderDiaryPagesToPrintDataUrls(
  entry: DiaryEntry,
  pageNumber?: number
): Promise<string[]> {
  const W = 1240;
  const H = 1754;
  await ensureDiaryFontLoaded(entry.fontStyle);

  const paperMeta = resolvePaperMeta(entry.paperStyle, entry.weather);
  const weatherMeta = WEATHER_PAPER_META[entry.weather] || WEATHER_PAPER_META.sunny;
  const moodMeta = getMoodMeta(entry.mood);
  const fontMeta = resolveDiaryFontMeta(entry.fontStyle);
  const holiday = getHolidayInfo(entry.dateKey);
  const dObj = new Date(`${entry.dateKey}T12:00:00`);
  const weekStr = Number.isNaN(dObj.getTime()) ? '' : WEEK_CN[dObj.getDay()] || '';

  const bgImg = await loadImageSafe(paperMeta.paperUrl);
  const photos = (entry.images || []).slice(0, 4);
  const loadedPhotos = await Promise.all(photos.map((p) => loadImageSafe(p.dataUrl)));

  // 初始化主页面画布
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('无法初始化彩印画布');

  const { cardX, cardY, cardW, cardH } = drawPaperShell(ctx, W, H, bgImg, paperMeta, moodMeta);
  const contentLeft = cardX + 58;
  const contentWidth = cardW - 116;

  // 1. 页眉：左侧圆形邮戳日期章 + 右侧手绘小团子心情章
  const stampX = cardX + 92;
  const stampY = cardY + 94;
  ctx.save();
  ctx.beginPath();
  ctx.arc(stampX, stampY, 52, 0, Math.PI * 2);
  ctx.fillStyle = '#FFFDF9';
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = paperMeta.accent;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(stampX, stampY, 44, 0, Math.PI * 2);
  ctx.setLineDash([5, 4]);
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.restore();

  ctx.fillStyle = paperMeta.accent;
  ctx.textAlign = 'center';
  ctx.font = `bold 40px ${fontMeta.canvasFontFamily}`;
  ctx.fillText(entry.dateKey.slice(8, 10), stampX, stampY + 8);
  ctx.font = `600 17px "PingFang SC", "Microsoft YaHei", sans-serif`;
  ctx.fillText(entry.dateKey.slice(0, 7).replace('-', '.'), stampX, stampY + 31);

  ctx.textAlign = 'left';
  ctx.fillStyle = '#3F362E';
  ctx.font = `bold 30px ${fontMeta.canvasFontFamily}`;
  const dateTitle = `${Number(entry.dateKey.slice(5, 7))}月${Number(entry.dateKey.slice(8, 10))}日 · ${weekStr}`;
  ctx.fillText(dateTitle, cardX + 166, cardY + 84);

  ctx.fillStyle = '#7C6E60';
  ctx.font = `500 21px "PingFang SC", "Microsoft YaHei", sans-serif`;
  const subLine = holiday
    ? `${holiday.fullName} · ${weatherMeta.label} · ${moodMeta.atmosphereHint}`
    : `${weatherMeta.label} · ${paperMeta.label} · ${moodMeta.atmosphereHint}`;
  ctx.fillText(subLine, cardX + 166, cardY + 122);

  // 右上角手绘小团子印章 + 心情徽章
  const badgeLabel = moodMeta.label;
  ctx.font = `bold 24px ${fontMeta.canvasFontFamily}`;
  const badgeW = Math.max(166, ctx.measureText(badgeLabel).width + 78);
  const badgeX = cardX + cardW - badgeW - 42;
  const badgeY = cardY + 64;
  drawRoundedRectPath(ctx, badgeX, badgeY, badgeW, 54, 27);
  ctx.fillStyle = `${moodMeta.color}1C`;
  ctx.fill();
  ctx.strokeStyle = moodMeta.color;
  ctx.lineWidth = 2;
  ctx.stroke();

  const faceCx = badgeX + 30;
  const faceCy = badgeY + 27;
  ctx.save();
  ctx.beginPath();
  ctx.arc(faceCx, faceCy, 15, 0, Math.PI * 2);
  ctx.fillStyle = '#FFF7E8';
  ctx.fill();
  ctx.strokeStyle = '#5A3F29';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = '#5A3F29';
  ctx.beginPath();
  ctx.arc(faceCx - 5, faceCy - 2, 1.8, 0, Math.PI * 2);
  ctx.arc(faceCx + 5, faceCy - 2, 1.8, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  if (entry.mood === 'emo' || entry.mood === 'overspend') {
    ctx.arc(faceCx, faceCy + 8, 4.5, Math.PI * 1.15, Math.PI * 1.85);
  } else {
    ctx.arc(faceCx, faceCy + 2, 4.5, Math.PI * 0.15, Math.PI * 0.85);
  }
  ctx.strokeStyle = '#5A3F29';
  ctx.lineWidth = 1.8;
  ctx.stroke();
  ctx.restore();

  ctx.fillStyle = moodMeta.color;
  ctx.textAlign = 'left';
  ctx.fillText(badgeLabel, badgeX + 54, badgeY + 36);

  // 2. 手绘日记标题 + 波浪下划线
  let cursorY = cardY + 210;
  const displayTitle = entry.title.trim() || `${dateTitle} 手绘日记`;
  ctx.textAlign = 'left';
  ctx.fillStyle = fontMeta.titleColor;
  ctx.font = `bold 44px ${fontMeta.canvasFontFamily}`;
  ctx.fillText(displayTitle.slice(0, 22), contentLeft, cursorY);

  const titleW = Math.min(contentWidth, ctx.measureText(displayTitle.slice(0, 22)).width + 16);
  ctx.save();
  ctx.beginPath();
  const waveY = cursorY + 16;
  for (let x = 0; x <= titleW; x += 6) {
    const wy = waveY + Math.sin(x * 0.14) * 3.2;
    if (x === 0) ctx.moveTo(contentLeft + x, wy);
    else ctx.lineTo(contentLeft + x, wy);
  }
  ctx.strokeStyle = moodMeta.tintBorder;
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.globalAlpha = 0.72;
  ctx.stroke();
  ctx.restore();

  cursorY += 66;

  // 3. 精确测量正文行数，决定「单页完美图文混排」或「长文/多图自动优雅续页」
  const bodyFontSize = fontMeta.isPencil ? 33 : 30;
  const lineH = fontMeta.isPencil ? 56 : 54;
  ctx.font = `500 ${bodyFontSize}px ${fontMeta.canvasFontFamily}`;
  const allLines = wrapChineseLines(
    ctx,
    entry.content.trim() || '这一天静静地收藏在时光记本里。',
    contentWidth
  );

  const footerTopLimit = cardY + cardH - 96;
  const photoCount = loadedPhotos.filter(Boolean).length;
  // 为图片留出舒适大气的最小高度门槛：不够这个高度宁可自动翻出第 2 页照片画册，绝不把照片压扁截断！
  const minComfortPhotoH =
    photoCount === 0 ? 0 : photoCount === 1 ? 420 : photoCount === 2 ? 380 : 560;

  const estimatedTextEndY = cursorY + allLines.length * lineH;
  const remainAfterAllText = footerTopLimit - (estimatedTextEndY + 26);
  const canFitPhotosOnPage1 = photoCount > 0 && remainAfterAllText >= minComfortPhotoH;

  // 绘制第 1 页正文（若图片去续页，正文可舒展使用整页直到页脚，一字不截断！）
  const page1TextLimit = canFitPhotosOnPage1 ? estimatedTextEndY + 4 : footerTopLimit;
  const overflowLines: string[] = [];

  for (let i = 0; i < allLines.length; i++) {
    const line = allLines[i];
    if (cursorY > page1TextLimit) {
      overflowLines.push(...allLines.slice(i));
      break;
    }
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(contentLeft, cursorY + 14);
    ctx.lineTo(contentLeft + contentWidth, cursorY + 14);
    ctx.strokeStyle = 'rgba(130, 112, 92, 0.16)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.restore();

    if (line) {
      ctx.save();
      ctx.fillStyle = fontMeta.inkColor;
      if (fontMeta.isPencil) {
        // 铅笔石墨在冷压水彩纸上的轻微暖灰笔触质感
        ctx.globalAlpha = 0.92;
      }
      ctx.fillText(line, contentLeft, cursorY);
      ctx.restore();
    }
    cursorY += lineH;
  }

  // 4. 若第 1 页剩余空间充足，紧跟正文下方绘制 100% 无裁切自适应拍立得照片！
  if (canFitPhotosOnPage1) {
    const photoAreaTop = cursorY + 18;
    const photoAreaH = Math.max(220, footerTopLimit - photoAreaTop);
    drawPhotoCollageContain(
      ctx,
      photos,
      loadedPhotos,
      contentLeft,
      photoAreaTop,
      contentWidth,
      photoAreaH,
      paperMeta.tapeColor,
      fontMeta.canvasFontFamily
    );
  }

  // 5. 第 1 页页脚：标签与「时光记本」印章落款
  const drawFooter = (targetCtx: CanvasRenderingContext2D, suffixMark = '') => {
    const fy = cardY + cardH - 48;
    if (!suffixMark && entry.tags && entry.tags.length > 0) {
      targetCtx.textAlign = 'left';
      targetCtx.font = `600 22px ${fontMeta.canvasFontFamily}`;
      let tx = contentLeft;
      for (const tag of entry.tags.slice(0, 5)) {
        const label = `#${tag}`;
        const tw = targetCtx.measureText(label).width + 24;
        if (tx + tw > cardX + cardW - 280) break;
        drawRoundedRectPath(targetCtx, tx, fy - 26, tw, 36, 18);
        targetCtx.fillStyle = `${paperMeta.accent}18`;
        targetCtx.fill();
        targetCtx.fillStyle = paperMeta.accent;
        targetCtx.fillText(label, tx + 12, fy);
        tx += tw + 12;
      }
    }

    targetCtx.textAlign = 'right';
    targetCtx.fillStyle = '#8C7B6B';
    targetCtx.font = `600 22px "PingFang SC", "Microsoft YaHei", sans-serif`;
    const pageMark = pageNumber
      ? `P.${String(pageNumber).padStart(2, '0')}${suffixMark} · `
      : suffixMark
      ? `${suffixMark.trim()} · `
      : '';
    targetCtx.fillText(`${pageMark}✦ 时光记本 · 手绘日记`, cardX + cardW - 54, fy);
  };

  drawFooter(ctx);
  const pages: string[] = [canvas.toDataURL('image/png')];

  // 6. 自动续页（当超长正文溢出，或照片在第 1 页不够舒展时，自动输出同款水彩底纸的第 2 页「图文续页 / 拍立得画册」！）
  if (overflowLines.length > 0 || (photoCount > 0 && !canFitPhotosOnPage1)) {
    const c2 = document.createElement('canvas');
    c2.width = W;
    c2.height = H;
    const ctx2 = c2.getContext('2d');
    if (ctx2) {
      drawPaperShell(ctx2, W, H, bgImg, paperMeta, moodMeta);

      // 续页精致页眉
      ctx2.textAlign = 'left';
      ctx2.fillStyle = paperMeta.accent;
      ctx2.font = `bold 28px ${fontMeta.canvasFontFamily}`;
      ctx2.fillText(`${displayTitle.slice(0, 18)} · 续页画册`, contentLeft, cardY + 86);
      ctx2.textAlign = 'right';
      ctx2.fillStyle = '#8C7B6B';
      ctx2.font = `600 22px "PingFang SC", "Microsoft YaHei", sans-serif`;
      ctx2.fillText(entry.dateKey, cardX + cardW - 54, cardY + 86);

      ctx2.save();
      ctx2.beginPath();
      ctx2.moveTo(contentLeft, cardY + 108);
      ctx2.lineTo(contentLeft + contentWidth, cardY + 108);
      ctx2.strokeStyle = `${moodMeta.tintBorder}88`;
      ctx2.lineWidth = 2;
      ctx2.setLineDash([8, 6]);
      ctx2.stroke();
      ctx2.restore();

      let cur2Y = cardY + 164;
      if (overflowLines.length > 0) {
        ctx2.textAlign = 'left';
        ctx2.font = `500 ${bodyFontSize}px ${fontMeta.canvasFontFamily}`;
        const maxLinesY = photoCount > 0 ? cardY + 620 : footerTopLimit;
        for (const line of overflowLines) {
          if (cur2Y > maxLinesY) break;
          ctx2.save();
          ctx2.beginPath();
          ctx2.moveTo(contentLeft, cur2Y + 14);
          ctx2.lineTo(contentLeft + contentWidth, cur2Y + 14);
          ctx2.strokeStyle = 'rgba(130, 112, 92, 0.16)';
          ctx2.lineWidth = 1.5;
          ctx2.stroke();
          ctx2.restore();
          if (line) {
            ctx2.save();
            ctx2.fillStyle = fontMeta.inkColor;
            if (fontMeta.isPencil) ctx2.globalAlpha = 0.92;
            ctx2.fillText(line, contentLeft, cur2Y);
            ctx2.restore();
          }
          cur2Y += lineH;
        }
        cur2Y += 20;
      } else {
        cur2Y = cardY + 144;
      }

      if (photoCount > 0 && !canFitPhotosOnPage1) {
        drawPhotoCollageContain(
          ctx2,
          photos,
          loadedPhotos,
          contentLeft,
          cur2Y,
          contentWidth,
          Math.max(420, footerTopLimit - cur2Y),
          paperMeta.tapeColor,
          fontMeta.canvasFontFamily
        );
      }

      drawFooter(ctx2, '(续)');
      pages.push(c2.toDataURL('image/png'));
    }
  }

  return pages;
}

/**
 * 兼容旧单页导出接口：返回首页高清手绘 PNG DataURL
 */
export async function renderDiaryPageToPrintDataUrl(
  entry: DiaryEntry,
  pageNumber?: number
): Promise<string> {
  const pages = await renderDiaryPagesToPrintDataUrls(entry, pageNumber);
  return pages[0];
}

export async function exportDiaryPageImage(
  entry: DiaryEntry,
  pageNumber?: number
): Promise<{ saved: boolean; path?: string; count?: number }> {
  const pages = await renderDiaryPagesToPrintDataUrls(entry, pageNumber);
  let lastRes: { saved: boolean; path?: string } = { saved: false };
  for (let i = 0; i < pages.length; i++) {
    const suffix = pages.length > 1 ? `_p${i + 1}` : '';
    const safeName = `时光记本_手绘日记_${entry.dateKey}${suffix}.png`;
    lastRes = await saveImageToGalleryNative(pages[i], safeName);
  }
  return { ...lastRes, count: pages.length };
}

export type DiaryPrintPaperSize = 'A4' | 'B5' | 'A5' | 'A6';

export interface DiaryPaperSizeSpec {
  id: DiaryPrintPaperSize;
  label: string;
  desc: string;
  widthMm: number;
  heightMm: number;
  cssPageSize: string;
  canvasW: number;
  canvasH: number;
}

export const DIARY_PRINT_PAPER_SIZES: DiaryPaperSizeSpec[] = [
  {
    id: 'A4',
    label: 'A4 经典大幅',
    desc: '210 × 297 mm · 适合彩印装订成册',
    widthMm: 210,
    heightMm: 297,
    cssPageSize: '210mm 297mm',
    canvasW: 1240,
    canvasH: 1754,
  },
  {
    id: 'B5',
    label: 'B5 手账黄金',
    desc: '176 × 250 mm · 校园/手账经典尺寸',
    widthMm: 176,
    heightMm: 250,
    cssPageSize: '176mm 250mm',
    canvasW: 1240,
    canvasH: 1761,
  },
  {
    id: 'A5',
    label: 'A5 便携日记本',
    desc: '148 × 210 mm · 随身实体手账本大小',
    widthMm: 148,
    heightMm: 210,
    cssPageSize: '148mm 210mm',
    canvasW: 1240,
    canvasH: 1759,
  },
  {
    id: 'A6',
    label: 'A6 口袋绘本',
    desc: '105 × 148 mm · 精致明信片/口袋本',
    widthMm: 105,
    heightMm: 148,
    cssPageSize: '105mm 148mm',
    canvasW: 1240,
    canvasH: 1748,
  },
];

export function resolvePrintPaperSpec(paperSize?: DiaryPrintPaperSize): DiaryPaperSizeSpec {
  return (
    DIARY_PRINT_PAPER_SIZES.find((s) => s.id === paperSize) || DIARY_PRINT_PAPER_SIZES[0]
  );
}

export interface DiaryPrintOptions {
  paperSize?: DiaryPrintPaperSize;
  includeCover?: boolean;
  includeToc?: boolean;
  bookTitle?: string;
}

/**
 * 渲染精装手绘封面彩印页（PNG DataURL）：
 * 完整保留童话水彩底图与中央沙漏花环，叠加精致双线鎏金书名牌与珍藏页数日期印章！
 */
export async function renderDiaryCoverToPrintDataUrl(
  entries: DiaryEntry[],
  options: {
    paperSize?: DiaryPrintPaperSize;
    fontStyle?: DiaryFontId;
    bookTitle?: string;
  } = {}
): Promise<string> {
  const spec = resolvePrintPaperSpec(options.paperSize);
  const W = spec.canvasW;
  const H = spec.canvasH;
  await ensureDiaryFontLoaded(options.fontStyle);
  const fontMeta = resolveDiaryFontMeta(options.fontStyle);

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('无法初始化封面彩印画布');

  ctx.fillStyle = '#FDF8EE';
  ctx.fillRect(0, 0, W, H);

  const coverImg = await loadImageSafe(DIARY_COVER_URL);
  if (coverImg) {
    const scale = Math.max(W / coverImg.width, H / coverImg.height);
    const dw = coverImg.width * scale;
    const dh = coverImg.height * scale;
    ctx.drawImage(coverImg, (W - dw) * 0.5, (H - dh) * 0.5, dw, dh);
  }

  // 顶部精装烫金手账书名牌（避开中央沙漏花环与底部草地小屋）
  const plateW = 740;
  const plateH = 264;
  const plateX = (W - plateW) * 0.5;
  const plateY = 174;

  ctx.save();
  drawRoundedRectPath(ctx, plateX, plateY, plateW, plateH, 34);
  ctx.fillStyle = 'rgba(255, 252, 244, 0.88)';
  ctx.shadowColor = 'rgba(116, 78, 36, 0.16)';
  ctx.shadowBlur = 32;
  ctx.shadowOffsetY = 10;
  ctx.fill();
  ctx.restore();

  // 双层鎏金装饰框线
  ctx.save();
  drawRoundedRectPath(ctx, plateX + 10, plateY + 10, plateW - 20, plateH - 20, 26);
  ctx.strokeStyle = '#D5A65A';
  ctx.lineWidth = 3;
  ctx.stroke();

  drawRoundedRectPath(ctx, plateX + 20, plateY + 20, plateW - 40, plateH - 40, 20);
  ctx.strokeStyle = 'rgba(209, 158, 76, 0.55)';
  ctx.lineWidth = 1.5;
  ctx.setLineDash([7, 5]);
  ctx.stroke();
  ctx.restore();

  ctx.textAlign = 'center';
  ctx.fillStyle = '#B07B3C';
  ctx.font = `700 22px "PingFang SC", "Microsoft YaHei", sans-serif`;
  ctx.fillText('✦   T I M E B O O K  ·  M E M O R Y   ✦', W * 0.5, plateY + 72);

  ctx.fillStyle = '#4B3219';
  ctx.font = `bold 74px ${fontMeta.canvasFontFamily}`;
  ctx.fillText((options.bookTitle || '时光日记册').slice(0, 10), W * 0.5, plateY + 162);

  ctx.fillStyle = '#8A6B49';
  ctx.font = `500 26px ${fontMeta.canvasFontFamily}`;
  ctx.fillText('把每一天的心情与烟火画成一页书', W * 0.5, plateY + 216);

  // 底部草地小屋上方：珍藏总篇数 + 时间跨度鎏金印章徽章
  const sortedDates = [...entries]
    .map((e) => e.dateKey)
    .filter(Boolean)
    .sort();
  const rangeStr =
    sortedDates.length >= 2
      ? `${sortedDates[0].replace(/-/g, '.')} — ${sortedDates[sortedDates.length - 1].replace(/-/g, '.')}`
      : sortedDates[0]
      ? sortedDates[0].replace(/-/g, '.')
      : new Date().toISOString().slice(0, 10).replace(/-/g, '.');

  const badgeW = 620;
  const badgeH = 92;
  const badgeX = (W - badgeW) * 0.5;
  const badgeY = H - 354;

  ctx.save();
  drawRoundedRectPath(ctx, badgeX, badgeY, badgeW, badgeH, 46);
  ctx.fillStyle = 'rgba(255, 252, 245, 0.90)';
  ctx.shadowColor = 'rgba(104, 72, 36, 0.14)';
  ctx.shadowBlur = 20;
  ctx.shadowOffsetY = 6;
  ctx.fill();
  ctx.strokeStyle = '#DFBF89';
  ctx.lineWidth = 2.4;
  ctx.stroke();
  ctx.restore();

  ctx.textAlign = 'center';
  ctx.fillStyle = '#5E4020';
  ctx.font = `bold 28px ${fontMeta.canvasFontFamily}`;
  ctx.fillText(`✦ 珍藏 ${entries.length} 篇水彩记忆 ✦`, W * 0.5, badgeY + 42);
  ctx.fillStyle = '#8F714F';
  ctx.font = `600 21px "PingFang SC", "Microsoft YaHei", sans-serif`;
  ctx.fillText(`${rangeStr}  ·  ${spec.id} 精装印制`, W * 0.5, badgeY + 74);

  return canvas.toDataURL('image/png');
}

/**
 * 渲染精装手绘目录页（自动按每页 13 篇分页，附页码圆章、日期、天气/节日与点线引索）
 */
export async function renderDiaryTocToPrintDataUrls(
  entries: DiaryEntry[],
  options: {
    paperSize?: DiaryPrintPaperSize;
    fontStyle?: DiaryFontId;
    bookTitle?: string;
    pageOffsetMap?: number[]; // 每篇日记对应的起始正文页码（默认 1..N）
  } = {}
): Promise<string[]> {
  if (entries.length === 0) return [];
  const spec = resolvePrintPaperSpec(options.paperSize);
  const W = spec.canvasW;
  const H = spec.canvasH;
  await ensureDiaryFontLoaded(options.fontStyle);
  const fontMeta = resolveDiaryFontMeta(options.fontStyle);
  const paperMeta = DIARY_PAPER_META.sunny;
  const moodMeta = DIARY_MOOD_MAP.steady;
  const bgImg = await loadImageSafe(paperMeta.paperUrl);

  const perPage = 13;
  const totalTocPages = Math.max(1, Math.ceil(entries.length / perPage));
  const out: string[] = [];

  for (let p = 0; p < totalTocPages; p++) {
    const slice = entries.slice(p * perPage, (p + 1) * perPage);
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');
    if (!ctx) continue;

    const { cardX, cardY, cardW, cardH } = drawPaperShell(ctx, W, H, bgImg, paperMeta, moodMeta);
    const left = cardX + 64;
    const right = cardX + cardW - 64;
    const innerW = right - left;

    // 目录标题头部
    ctx.textAlign = 'center';
    ctx.fillStyle = '#B07B3C';
    ctx.font = `700 20px "PingFang SC", "Microsoft YaHei", sans-serif`;
    ctx.fillText('—  C O N T E N T S  —', W * 0.5, cardY + 92);

    ctx.fillStyle = '#4B3219';
    ctx.font = `bold 52px ${fontMeta.canvasFontFamily}`;
    ctx.fillText('目   录', W * 0.5, cardY + 154);

    ctx.fillStyle = '#8B7359';
    ctx.font = `500 22px "PingFang SC", "Microsoft YaHei", sans-serif`;
    const sub =
      totalTocPages > 1
        ? `${options.bookTitle || '时光日记册'} · 共收录 ${entries.length} 篇（第 ${p + 1}/${totalTocPages} 页）`
        : `${options.bookTitle || '时光日记册'} · 共收录 ${entries.length} 篇水彩日记`;
    ctx.fillText(sub, W * 0.5, cardY + 194);

    // 优雅装饰分割线
    ctx.save();
    ctx.strokeStyle = 'rgba(194, 134, 62, 0.45)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(left + 40, cardY + 224);
    ctx.lineTo(right - 40, cardY + 224);
    ctx.stroke();
    ctx.restore();

    // 目录条目逐行绘制
    const rowStartY = cardY + 292;
    const rowH = 88;
    slice.forEach((entry, localIdx) => {
      const globalIdx = p * perPage + localIdx;
      const y = rowStartY + localIdx * rowH;
      const pageNum = options.pageOffsetMap?.[globalIdx] ?? globalIdx + 1;
      const ePaper = resolvePaperMeta(entry.paperStyle, entry.weather);
      const eMood = getMoodMeta(entry.mood);
      const holiday = getHolidayInfo(entry.dateKey);

      // 左侧序号圆章
      ctx.save();
      ctx.beginPath();
      ctx.arc(left + 26, y - 8, 22, 0, Math.PI * 2);
      ctx.fillStyle = `${ePaper.accent}1C`;
      ctx.fill();
      ctx.strokeStyle = ePaper.accent;
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();

      ctx.textAlign = 'center';
      ctx.fillStyle = ePaper.accent;
      ctx.font = `bold 20px "PingFang SC", "Microsoft YaHei", sans-serif`;
      ctx.fillText(String(globalIdx + 1).padStart(2, '0'), left + 26, y - 1);

      // 日记标题
      ctx.textAlign = 'left';
      ctx.fillStyle = '#3B2D1F';
      ctx.font = `bold 29px ${fontMeta.canvasFontFamily}`;
      const rawTitle = (entry.title || `${entry.dateKey} 手绘日记`).trim();
      const titleDisplay = rawTitle.length > 18 ? `${rawTitle.slice(0, 18)}…` : rawTitle;
      ctx.fillText(titleDisplay, left + 64, y - 10);

      // 副行：日期 + 天气/心情 + 节日 + 插图数
      ctx.fillStyle = '#87725B';
      ctx.font = `500 19px "PingFang SC", "Microsoft YaHei", sans-serif`;
      const metaParts = [
        entry.dateKey,
        `${ePaper.shortLabel}纸`,
        eMood.shortLabel,
        holiday ? holiday.shortName : '',
        entry.images && entry.images.length > 0 ? `${entry.images.length}图` : '',
      ].filter(Boolean);
      ctx.fillText(metaParts.join(' · '), left + 64, y + 22);

      // 右侧页码
      const pageTag = `P.${String(pageNum).padStart(2, '0')}`;
      ctx.textAlign = 'right';
      ctx.fillStyle = ePaper.accent;
      ctx.font = `bold 26px "PingFang SC", "Microsoft YaHei", sans-serif`;
      ctx.fillText(pageTag, right, y - 8);

      // 标题右侧到页码左侧的点线引索
      const titleW = ctx.measureText(titleDisplay).width;
      const dotStart = Math.min(right - 130, left + 64 + Math.min(titleW, innerW - 220) + 20);
      const dotEnd = right - 92;
      if (dotEnd > dotStart + 24) {
        ctx.save();
        ctx.strokeStyle = 'rgba(166, 138, 102, 0.42)';
        ctx.lineWidth = 2;
        ctx.setLineDash([4, 8]);
        ctx.beginPath();
        ctx.moveTo(dotStart, y - 16);
        ctx.lineTo(dotEnd, y - 16);
        ctx.stroke();
        ctx.restore();
      }

      // 柔和底部分隔虚线
      if (localIdx < slice.length - 1) {
        ctx.save();
        ctx.strokeStyle = 'rgba(176, 150, 118, 0.22)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(left + 64, y + 38);
        ctx.lineTo(right, y + 38);
        ctx.stroke();
        ctx.restore();
      }
    });

    // 页脚落款
    ctx.textAlign = 'center';
    ctx.fillStyle = '#947F68';
    ctx.font = `600 21px "PingFang SC", "Microsoft YaHei", sans-serif`;
    ctx.fillText(`✦ 时光记本 · 目录 (${spec.id}) ✦`, W * 0.5, cardY + cardH - 46);

    out.push(canvas.toDataURL('image/png'));
  }

  return out;
}

export async function printDiaryPagesColor(
  entries: DiaryEntry[],
  jobName = '时光记本·手绘日记',
  options: DiaryPrintOptions = {}
): Promise<{ started: boolean; totalPages: number }> {
  if (entries.length === 0) return { started: false, totalPages: 0 };
  const paperSize: DiaryPrintPaperSize = options.paperSize || 'A4';
  const spec = resolvePrintPaperSpec(paperSize);
  const includeCover = Boolean(options.includeCover);
  const includeToc = Boolean(options.includeToc);
  const defaultFont = entries[0]?.fontStyle;

  // 先渲染所有正文页，顺便统计每篇日记真实的起始页码（精准应对超长图文续页！）
  const bodyPages: string[] = [];
  const pageOffsetMap: number[] = [];
  let runningPageNum = 1;
  for (let i = 0; i < entries.length; i++) {
    pageOffsetMap.push(runningPageNum);
    const entryPages = await renderDiaryPagesToPrintDataUrls(entries[i], runningPageNum);
    bodyPages.push(...entryPages);
    runningPageNum += entryPages.length;
  }

  const rendered: string[] = [];
  if (includeCover) {
    const coverDataUrl = await renderDiaryCoverToPrintDataUrl(entries, {
      paperSize,
      fontStyle: defaultFont,
      bookTitle: options.bookTitle,
    });
    rendered.push(coverDataUrl);
  }
  if (includeToc) {
    const tocPages = await renderDiaryTocToPrintDataUrls(entries, {
      paperSize,
      fontStyle: defaultFont,
      bookTitle: options.bookTitle,
      pageOffsetMap,
    });
    rendered.push(...tocPages);
  }
  rendered.push(...bodyPages);

  const startedNative = await printDiaryImagesNative(rendered, jobName, paperSize);
  if (startedNative) return { started: true, totalPages: rendered.length };

  const win = window.open('', '_blank');
  if (!win) {
    await saveImageToGalleryNative(rendered[0], `${jobName}.png`);
    return { started: true, totalPages: rendered.length };
  }
  const imgsHtml = rendered
    .map((src) => `<div class="page"><img src="${src}" alt="diary page" /></div>`)
    .join('');
  win.document.write(`<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<title>${jobName} (${spec.id})</title>
<style>
  @page { size: ${spec.cssPageSize}; margin: 0; }
  html, body { margin: 0; padding: 0; background: #f3efe8; }
  .page { width: ${spec.widthMm}mm; height: ${spec.heightMm}mm; page-break-after: always; display: flex; align-items: center; justify-content: center; margin: 0 auto; }
  .page:last-child { page-break-after: auto; }
  img { width: 100%; height: 100%; object-fit: contain; display: block; }
  @media print { html, body { background: #fff; } }
</style>
</head>
<body>${imgsHtml}
<script>window.onload = function(){ setTimeout(function(){ window.print(); }, 250); };</script>
</body>
</html>`);
  win.document.close();
  return { started: true, totalPages: rendered.length };
}
