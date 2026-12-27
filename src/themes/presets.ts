import { CustomThemePalette, CustomThemePreset, ThemeId } from '../types/ledger';

export interface ThemePreset {
  id: ThemeId;
  name: string;
  subtitle: string;
  decorTag: string;
  isDark: boolean;
  previewColors: [string, string, string, string]; // bg, surface, primary, secondary
  vars: Record<string, string>;
}

export const THEME_PRESETS: ThemePreset[] = [
  // ==================== 浅色手账治愈系（5套） ====================
  {
    id: 'warm-latte',
    name: '暖杏纸白（默认）',
    subtitle: '护眼奶油纸感 · 琥珀焦糖',
    decorTag: '暖茶叶贴片',
    isDark: false,
    previewColors: ['#F5ECE0', '#FFFDF8', '#C2671E', '#E3923F'],
    vars: {
      '--bg-base': '#F5ECE0',
      '--bg-elevated': '#FFFDF8',
      '--bg-card': 'rgba(255, 253, 248, 0.85)',
      '--bg-card-solid': '#FFFDF8',
      '--bg-input': '#EFE4D6',
      '--text-primary': '#2B1F17',
      '--text-secondary': '#6E5A4B',
      '--text-muted': '#A69282',
      '--border-subtle': 'rgba(194, 103, 30, 0.16)',
      '--border-strong': 'rgba(194, 103, 30, 0.42)',
      '--neon-primary': '#C2671E',
      '--on-neon-primary': '#FFFFFF',
      '--neon-secondary': '#E3923F',
      '--neon-expense': '#D94352',
      '--neon-income': '#15803D',
      '--neon-warn': '#CA8A04',
      '--glow-primary': '0 4px 18px rgba(194, 103, 30, 0.18)',
      '--glow-expense': '0 4px 14px rgba(217, 67, 82, 0.14)',
      '--glow-income': '0 4px 14px rgba(21, 128, 61, 0.15)',
      '--bg-radial-1': 'rgba(227, 146, 63, 0.14)',
      '--bg-radial-2': 'rgba(194, 103, 30, 0.08)',
    },
  },
  {
    id: 'sakura-mist',
    name: '樱花初雪',
    subtitle: '温柔樱花粉底 · 落樱花瓣',
    decorTag: '手绘樱花瓣',
    isDark: false,
    previewColors: ['#FCE7F0', '#FFF9FC', '#DE4E86', '#E884B5'],
    vars: {
      '--bg-base': '#FCE7F0',
      '--bg-elevated': '#FFF9FC',
      '--bg-card': 'rgba(255, 251, 253, 0.83)',
      '--bg-card-solid': '#FFFBFD',
      '--bg-input': '#F8D8E6',
      '--text-primary': '#3B1829',
      '--text-secondary': '#824E67',
      '--text-muted': '#BA89A2',
      '--border-subtle': 'rgba(222, 78, 134, 0.18)',
      '--border-strong': 'rgba(222, 78, 134, 0.44)',
      '--neon-primary': '#DE4E86',
      '--on-neon-primary': '#FFFFFF',
      '--neon-secondary': '#EC82B4',
      '--neon-expense': '#D93B6B',
      '--neon-income': '#108962',
      '--neon-warn': '#D97706',
      '--glow-primary': '0 4px 18px rgba(222, 78, 134, 0.22)',
      '--glow-expense': '0 4px 14px rgba(217, 59, 107, 0.16)',
      '--glow-income': '0 4px 14px rgba(16, 137, 98, 0.16)',
      '--bg-radial-1': 'rgba(244, 134, 180, 0.20)',
      '--bg-radial-2': 'rgba(255, 198, 224, 0.28)',
    },
  },
  {
    id: 'celadon-light',
    name: '天青竹韵',
    subtitle: '清透青瓷浅绿 · 水墨竹叶',
    decorTag: '手绘青竹叶',
    isDark: false,
    previewColors: ['#DFF3EE', '#F7FFFD', '#0E8F7F', '#38B2AC'],
    vars: {
      '--bg-base': '#DFF3EE',
      '--bg-elevated': '#F7FFFD',
      '--bg-card': 'rgba(249, 255, 253, 0.84)',
      '--bg-card-solid': '#F9FFFD',
      '--bg-input': '#CEEBE4',
      '--text-primary': '#10312E',
      '--text-secondary': '#3B6B65',
      '--text-muted': '#74A39D',
      '--border-subtle': 'rgba(14, 143, 127, 0.18)',
      '--border-strong': 'rgba(14, 143, 127, 0.44)',
      '--neon-primary': '#0E8F7F',
      '--on-neon-primary': '#FFFFFF',
      '--neon-secondary': '#38B2AC',
      '--neon-expense': '#D9465D',
      '--neon-income': '#059669',
      '--neon-warn': '#D97706',
      '--glow-primary': '0 4px 18px rgba(14, 143, 127, 0.22)',
      '--glow-expense': '0 4px 14px rgba(217, 70, 93, 0.15)',
      '--glow-income': '0 4px 14px rgba(5, 150, 105, 0.18)',
      '--bg-radial-1': 'rgba(56, 178, 172, 0.16)',
      '--bg-radial-2': 'rgba(14, 143, 127, 0.10)',
    },
  },
  {
    id: 'minimal-frost',
    name: '晴空霜白',
    subtitle: '清透晴空蓝白 · 轻盈云朵',
    decorTag: '晴空小云朵',
    isDark: false,
    previewColors: ['#E8F0FA', '#FFFFFF', '#4457E8', '#38BDF8'],
    vars: {
      '--bg-base': '#E8F0FA',
      '--bg-elevated': '#FFFFFF',
      '--bg-card': 'rgba(255, 255, 255, 0.84)',
      '--bg-card-solid': '#FFFFFF',
      '--bg-input': '#DCE7F6',
      '--text-primary': '#111B33',
      '--text-secondary': '#4A5B7C',
      '--text-muted': '#8CA0BE',
      '--border-subtle': 'rgba(68, 87, 232, 0.14)',
      '--border-strong': 'rgba(68, 87, 232, 0.38)',
      '--neon-primary': '#4457E8',
      '--on-neon-primary': '#FFFFFF',
      '--neon-secondary': '#38BDF8',
      '--neon-expense': '#E04462',
      '--neon-income': '#059669',
      '--neon-warn': '#D97706',
      '--glow-primary': '0 4px 18px rgba(68, 87, 232, 0.20)',
      '--glow-expense': '0 4px 14px rgba(224, 68, 98, 0.16)',
      '--glow-income': '0 4px 14px rgba(5, 150, 105, 0.16)',
      '--bg-radial-1': 'rgba(56, 189, 248, 0.15)',
      '--bg-radial-2': 'rgba(68, 87, 232, 0.09)',
    },
  },
  {
    id: 'mist-gray',
    name: '雾霭浅灰',
    subtitle: '柔和莫兰迪灰 · 简约纸鹤',
    decorTag: '手绘小纸鹤',
    isDark: false,
    previewColors: ['#E2E5EC', '#F7F8FA', '#334155', '#64748B'],
    vars: {
      '--bg-base': '#E2E5EC',
      '--bg-elevated': '#F7F8FA',
      '--bg-card': 'rgba(250, 251, 253, 0.85)',
      '--bg-card-solid': '#FAFBFD',
      '--bg-input': '#D6DBE5',
      '--text-primary': '#1E2430',
      '--text-secondary': '#545F71',
      '--text-muted': '#8A94A6',
      '--border-subtle': 'rgba(51, 65, 85, 0.14)',
      '--border-strong': 'rgba(51, 65, 85, 0.36)',
      '--neon-primary': '#334155',
      '--on-neon-primary': '#FFFFFF',
      '--neon-secondary': '#64748B',
      '--neon-expense': '#D64550',
      '--neon-income': '#0F8A62',
      '--neon-warn': '#CA8A04',
      '--glow-primary': '0 4px 16px rgba(51, 65, 85, 0.16)',
      '--glow-expense': '0 4px 14px rgba(214, 69, 80, 0.14)',
      '--glow-income': '0 4px 14px rgba(15, 138, 98, 0.14)',
      '--bg-radial-1': 'rgba(100, 116, 139, 0.11)',
      '--bg-radial-2': 'rgba(51, 65, 85, 0.07)',
    },
  },

  // ==================== 暗色护眼高级质感系（5套） ====================
  {
    id: 'obsidian-ink',
    name: '鎏金墨黑',
    subtitle: '静谧深墨黑 · 柔润鎏金弯月',
    decorTag: '鎏金弯月星',
    isDark: true,
    previewColors: ['#0B0C10', '#161820', '#E5C478', '#94A3B8'],
    vars: {
      '--bg-base': '#0B0C10',
      '--bg-elevated': '#13151C',
      '--bg-card': 'rgba(22, 24, 32, 0.83)',
      '--bg-card-solid': '#161820',
      '--bg-input': '#1F222E',
      '--text-primary': '#F5F2EB',
      '--text-secondary': '#B0ACA2',
      '--text-muted': '#6F6D68',
      '--border-subtle': 'rgba(229, 196, 120, 0.15)',
      '--border-strong': 'rgba(229, 196, 120, 0.42)',
      '--neon-primary': '#E5C478',
      '--on-neon-primary': '#15130E',
      '--neon-secondary': '#B8C4D9',
      '--neon-expense': '#F47185',
      '--neon-income': '#4ADE80',
      '--neon-warn': '#FBBF24',
      '--glow-primary': '0 0 18px rgba(229, 196, 120, 0.20)',
      '--glow-expense': '0 0 14px rgba(244, 113, 133, 0.24)',
      '--glow-income': '0 0 14px rgba(74, 222, 128, 0.22)',
      '--bg-radial-1': 'rgba(229, 196, 120, 0.08)',
      '--bg-radial-2': 'rgba(148, 163, 184, 0.06)',
    },
  },
  {
    id: 'cyber-neon',
    name: '柔雾星蓝',
    subtitle: '低饱和柔雾炭蓝 · 月光浅星',
    decorTag: '星夜小星球',
    isDark: true,
    previewColors: ['#121620', '#1C2230', '#96B8DF', '#B8A8D8'],
    vars: {
      '--bg-base': '#121620',
      '--bg-elevated': '#181E2B',
      '--bg-card': 'rgba(28, 34, 48, 0.84)',
      '--bg-card-solid': '#1C2230',
      '--bg-input': '#242C3D',
      '--text-primary': '#ECEFF6',
      '--text-secondary': '#A7B4CA',
      '--text-muted': '#6F7E99',
      '--border-subtle': 'rgba(150, 184, 223, 0.15)',
      '--border-strong': 'rgba(150, 184, 223, 0.38)',
      '--neon-primary': '#96B8DF',
      '--on-neon-primary': '#111621',
      '--neon-secondary': '#B8A8D8',
      '--neon-expense': '#E68A9B',
      '--neon-income': '#7ACBA6',
      '--neon-warn': '#E5C07B',
      '--glow-primary': '0 0 18px rgba(150, 184, 223, 0.18)',
      '--glow-expense': '0 0 14px rgba(230, 138, 155, 0.20)',
      '--glow-income': '0 0 14px rgba(122, 203, 166, 0.18)',
      '--bg-radial-1': 'rgba(150, 184, 223, 0.09)',
      '--bg-radial-2': 'rgba(184, 168, 216, 0.08)',
    },
  },
  {
    id: 'aurora-pulse',
    name: '雾松墨绿',
    subtitle: '沉静莫兰迪松绿 · 暖砂萤火',
    decorTag: '夜林流萤枝',
    isDark: true,
    previewColors: ['#111816', '#1B2522', '#95C4AD', '#CBBF9B'],
    vars: {
      '--bg-base': '#111816',
      '--bg-elevated': '#17201D',
      '--bg-card': 'rgba(27, 37, 34, 0.85)',
      '--bg-card-solid': '#1B2522',
      '--bg-input': '#23302C',
      '--text-primary': '#ECF2EE',
      '--text-secondary': '#A3B8AE',
      '--text-muted': '#6D837A',
      '--border-subtle': 'rgba(149, 196, 173, 0.15)',
      '--border-strong': 'rgba(149, 196, 173, 0.38)',
      '--neon-primary': '#95C4AD',
      '--on-neon-primary': '#101A16',
      '--neon-secondary': '#CBBF9B',
      '--neon-expense': '#E4898F',
      '--neon-income': '#83C9A3',
      '--neon-warn': '#E2C382',
      '--glow-primary': '0 0 18px rgba(149, 196, 173, 0.18)',
      '--glow-expense': '0 0 14px rgba(228, 137, 143, 0.18)',
      '--glow-income': '0 0 14px rgba(131, 201, 163, 0.20)',
      '--bg-radial-1': 'rgba(149, 196, 173, 0.08)',
      '--bg-radial-2': 'rgba(203, 191, 155, 0.07)',
    },
  },
  {
    id: 'sunset-vapor',
    name: '暮霭烟棕',
    subtitle: '温柔可可暖灰 · 陶桃暮云',
    decorTag: '落日云归燕',
    isDark: true,
    previewColors: ['#171314', '#241E20', '#DDA88E', '#CCA0AE'],
    vars: {
      '--bg-base': '#171314',
      '--bg-elevated': '#1F1A1C',
      '--bg-card': 'rgba(36, 30, 32, 0.85)',
      '--bg-card-solid': '#241E20',
      '--bg-input': '#2E2629',
      '--text-primary': '#F5EFEA',
      '--text-secondary': '#BFAEA9',
      '--text-muted': '#857370',
      '--border-subtle': 'rgba(221, 168, 142, 0.16)',
      '--border-strong': 'rgba(221, 168, 142, 0.38)',
      '--neon-primary': '#DDA88E',
      '--on-neon-primary': '#1F1410',
      '--neon-secondary': '#CCA0AE',
      '--neon-expense': '#E58A94',
      '--neon-income': '#83C99F',
      '--neon-warn': '#E5C384',
      '--glow-primary': '0 0 18px rgba(221, 168, 142, 0.18)',
      '--glow-expense': '0 0 14px rgba(229, 138, 148, 0.18)',
      '--glow-income': '0 0 14px rgba(131, 201, 159, 0.18)',
      '--bg-radial-1': 'rgba(221, 168, 142, 0.09)',
      '--bg-radial-2': 'rgba(204, 160, 174, 0.08)',
    },
  },
  {
    id: 'matrix-mono',
    name: '暖咖雾茶',
    subtitle: '温润炭咖羊皮 · 燕麦茶绿',
    decorTag: '抹茶咖啡豆',
    isDark: true,
    previewColors: ['#161512', '#22201B', '#CEB792', '#A2B89B'],
    vars: {
      '--bg-base': '#161512',
      '--bg-elevated': '#1D1B17',
      '--bg-card': 'rgba(34, 32, 27, 0.85)',
      '--bg-card-solid': '#22201B',
      '--bg-input': '#2C2922',
      '--text-primary': '#F3F0E9',
      '--text-secondary': '#B5AFA2',
      '--text-muted': '#7D786C',
      '--border-subtle': 'rgba(206, 183, 146, 0.15)',
      '--border-strong': 'rgba(206, 183, 146, 0.38)',
      '--neon-primary': '#CEB792',
      '--on-neon-primary': '#1B1710',
      '--neon-secondary': '#A2B89B',
      '--neon-expense': '#DF8784',
      '--neon-income': '#8AC492',
      '--neon-warn': '#DFBF7E',
      '--glow-primary': '0 0 18px rgba(206, 183, 146, 0.18)',
      '--glow-expense': '0 0 14px rgba(223, 135, 132, 0.18)',
      '--glow-income': '0 0 14px rgba(138, 196, 146, 0.18)',
      '--bg-radial-1': 'rgba(206, 183, 146, 0.09)',
      '--bg-radial-2': 'rgba(162, 184, 155, 0.07)',
    },
  },
];

// ==================== 自定义 5 色主题智能衍生工具 ====================

function parseHexRgb(hex: string, fallback: [number, number, number]): [number, number, number] {
  const clean = (hex || '').trim().replace(/^#/, '');
  if (/^[0-9a-fA-F]{3}$/.test(clean)) {
    return [
      parseInt(clean[0] + clean[0], 16),
      parseInt(clean[1] + clean[1], 16),
      parseInt(clean[2] + clean[2], 16),
    ];
  }
  if (/^[0-9a-fA-F]{6}$/.test(clean)) {
    return [
      parseInt(clean.slice(0, 2), 16),
      parseInt(clean.slice(2, 4), 16),
      parseInt(clean.slice(4, 6), 16),
    ];
  }
  return fallback;
}

function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)));
  return (
    '#' +
    [clamp(r), clamp(g), clamp(b)]
      .map((v) => v.toString(16).padStart(2, '0'))
      .join('')
  );
}

function mixHex(a: string, b: string, weightB: number): string {
  const [ar, ag, ab] = parseHexRgb(a, [245, 236, 224]);
  const [br, bg, bb] = parseHexRgb(b, [30, 30, 30]);
  const w = Math.max(0, Math.min(1, weightB));
  return rgbToHex(ar * (1 - w) + br * w, ag * (1 - w) + bg * w, ab * (1 - w) + bb * w);
}

function hexToRgba(hex: string, alpha: number): string {
  const [r, g, b] = parseHexRgb(hex, [194, 103, 30]);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export function getRelativeLuminance(hex: string): number {
  const [r, g, b] = parseHexRgb(hex, [245, 236, 224]).map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function isColorDark(hex: string): boolean {
  return getRelativeLuminance(hex) < 0.34;
}

export function suggestReadableTextColor(bgHex: string): string {
  return isColorDark(bgHex) ? '#F3F1EC' : '#26201B';
}

export function buildCssVarsFromCustomPalette(palette: CustomThemePalette): {
  isDark: boolean;
  vars: Record<string, string>;
} {
  const bgBase = palette.bgBase || '#F5ECE0';
  const bgCard = palette.bgCard || '#FFFDF8';
  const primary = palette.primary || '#C2671E';
  const secondary = palette.secondary || '#E3923F';
  const textColor = palette.textColor || suggestReadableTextColor(bgCard);

  const dark = isColorDark(bgBase);
  const bgInput = dark
    ? mixHex(bgCard, '#FFFFFF', 0.08)
    : mixHex(bgBase, bgCard, 0.32);
  const textSecondary = mixHex(textColor, bgCard, dark ? 0.30 : 0.36);
  const textMuted = mixHex(textColor, bgCard, dark ? 0.52 : 0.56);
  const onPrimary = isColorDark(primary) ? '#FFFFFF' : '#1A1612';

  const vars: Record<string, string> = {
    '--bg-base': bgBase,
    '--bg-elevated': bgCard,
    '--bg-card': hexToRgba(bgCard, dark ? 0.85 : 0.86),
    '--bg-card-solid': bgCard,
    '--bg-input': bgInput,
    '--text-primary': textColor,
    '--text-secondary': textSecondary,
    '--text-muted': textMuted,
    '--border-subtle': hexToRgba(primary, dark ? 0.17 : 0.16),
    '--border-strong': hexToRgba(primary, dark ? 0.42 : 0.40),
    '--neon-primary': primary,
    '--on-neon-primary': onPrimary,
    '--neon-secondary': secondary,
    '--neon-expense': dark ? '#E88592' : '#D94352',
    '--neon-income': dark ? '#7CCCA0' : '#15803D',
    '--neon-warn': dark ? '#E5C178' : '#CA8A04',
    '--glow-primary': dark
      ? `0 0 18px ${hexToRgba(primary, 0.22)}`
      : `0 4px 18px ${hexToRgba(primary, 0.20)}`,
    '--glow-expense': dark
      ? '0 0 14px rgba(232, 133, 146, 0.20)'
      : '0 4px 14px rgba(217, 67, 82, 0.15)',
    '--glow-income': dark
      ? '0 0 14px rgba(124, 204, 160, 0.20)'
      : '0 4px 14px rgba(21, 128, 61, 0.15)',
    '--bg-radial-1': hexToRgba(primary, dark ? 0.10 : 0.13),
    '--bg-radial-2': hexToRgba(secondary, dark ? 0.09 : 0.12),
  };

  return { isDark: dark, vars };
}

export function applyTheme(
  themeId: ThemeId,
  showNeonGlow = true,
  customTheme?: CustomThemePreset | null
): ThemePreset {
  const root = document.documentElement;
  if (customTheme) {
    const built = buildCssVarsFromCustomPalette(customTheme.palette);
    Object.entries(built.vars).forEach(([key, val]) => {
      root.style.setProperty(key, val);
    });
    root.setAttribute('data-theme', customTheme.id);
    root.setAttribute('data-glow', showNeonGlow ? 'on' : 'off');
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', customTheme.palette.bgBase);
    }
    try {
      localStorage.setItem(
        'timebook_boot_theme_v1',
        JSON.stringify({
          bgBase: customTheme.palette.bgBase,
          textPrimary: built.vars['--text-primary'],
          textMuted: built.vars['--text-muted'],
          neonPrimary: customTheme.palette.primary,
          neonSecondary: customTheme.palette.secondary,
        })
      );
    } catch {
      // ignore storage errors
    }
    return {
      id: (customTheme.decorStyle !== 'none' ? customTheme.decorStyle : themeId) as ThemeId,
      name: customTheme.name,
      subtitle: '我的自定义 5 色风格',
      decorTag: customTheme.decorStyle === 'none' ? '纯净极简' : '手绘贴片',
      isDark: built.isDark,
      previewColors: [
        customTheme.palette.bgBase,
        customTheme.palette.bgCard,
        customTheme.palette.primary,
        customTheme.palette.secondary,
      ],
      vars: built.vars,
    };
  }

  const preset = THEME_PRESETS.find((t) => t.id === themeId) || THEME_PRESETS[0];
  Object.entries(preset.vars).forEach(([key, val]) => {
    root.style.setProperty(key, val);
  });
  root.setAttribute('data-theme', preset.id);
  root.setAttribute('data-glow', showNeonGlow ? 'on' : 'off');
  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) {
    metaTheme.setAttribute('content', preset.vars['--bg-base']);
  }
  try {
    localStorage.setItem(
      'timebook_boot_theme_v1',
      JSON.stringify({
        bgBase: preset.vars['--bg-base'],
        textPrimary: preset.vars['--text-primary'],
        textMuted: preset.vars['--text-muted'],
        neonPrimary: preset.vars['--neon-primary'],
        neonSecondary: preset.vars['--neon-secondary'],
      })
    );
  } catch {
    // ignore storage errors
  }
  return preset;
}
