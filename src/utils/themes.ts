import { AppSettings, ColourScheme, CustomColours, ThemeMode } from '../types';

export const COLOUR_SCHEMES: ColourScheme[] = [
  {
    id: 'ocean-blue',
    name: 'Ocean Blue',
    light: {
      bg: '#f8fafc',
      surface: '#ffffff',
      surface2: '#f1f5f9',
      text: '#0f172a',
      textMuted: '#475569',
      primary: '#0369a1',
      primaryContrast: '#ffffff',
      accent: '#0284c7',
      accentContrast: '#ffffff',
      border: '#cbd5e1',
    },
    dark: {
      bg: '#0b1120',
      surface: '#131c31',
      surface2: '#1c2742',
      text: '#f1f5f9',
      textMuted: '#94a3b8',
      primary: '#38bdf8',
      primaryContrast: '#082f49',
      accent: '#0ea5e9',
      accentContrast: '#082f49',
      border: '#253352',
    },
  },
  {
    id: 'forest-green',
    name: 'Forest Green',
    light: {
      bg: '#f6faf7',
      surface: '#ffffff',
      surface2: '#eaf3ec',
      text: '#0f2419',
      textMuted: '#3f5d4b',
      primary: '#15803d',
      primaryContrast: '#ffffff',
      accent: '#059669',
      accentContrast: '#ffffff',
      border: '#c7dfd0',
    },
    dark: {
      bg: '#09150f',
      surface: '#112218',
      surface2: '#183123',
      text: '#ecfdf5',
      textMuted: '#94b8a4',
      primary: '#4ade80',
      primaryContrast: '#052e16',
      accent: '#34d399',
      accentContrast: '#022c22',
      border: '#234230',
    },
  },
  {
    id: 'sunset-orange',
    name: 'Sunset Orange',
    light: {
      bg: '#fffaf5',
      surface: '#ffffff',
      surface2: '#fef1e6',
      text: '#231409',
      textMuted: '#6b4c35',
      primary: '#c2410c',
      primaryContrast: '#ffffff',
      accent: '#d97706',
      accentContrast: '#ffffff',
      border: '#f3d9c3',
    },
    dark: {
      bg: '#170f0a',
      surface: '#241811',
      surface2: '#332218',
      text: '#fff7ed',
      textMuted: '#cbb09c',
      primary: '#fb923c',
      primaryContrast: '#2a0f02',
      accent: '#fbbf24',
      accentContrast: '#271702',
      border: '#442e21',
    },
  },
  {
    id: 'royal-purple',
    name: 'Royal Purple',
    light: {
      bg: '#faf8ff',
      surface: '#ffffff',
      surface2: '#f2edfe',
      text: '#1c1230',
      textMuted: '#584878',
      primary: '#6d28d9',
      primaryContrast: '#ffffff',
      accent: '#7c3aed',
      accentContrast: '#ffffff',
      border: '#ddd3f5',
    },
    dark: {
      bg: '#100c1c',
      surface: '#1a142d',
      surface2: '#261e40',
      text: '#f5f3ff',
      textMuted: '#b3a7d1',
      primary: '#a78bfa',
      primaryContrast: '#1e103d',
      accent: '#c084fc',
      accentContrast: '#240b3d',
      border: '#342a56',
    },
  },
  {
    id: 'rose',
    name: 'Rose',
    light: {
      bg: '#fff8fa',
      surface: '#ffffff',
      surface2: '#fcebf0',
      text: '#270f17',
      textMuted: '#6d4150',
      primary: '#be123c',
      primaryContrast: '#ffffff',
      accent: '#e11d48',
      accentContrast: '#ffffff',
      border: '#f4ced9',
    },
    dark: {
      bg: '#190b10',
      surface: '#261219',
      surface2: '#361a24',
      text: '#fff1f2',
      textMuted: '#cba2af',
      primary: '#fb7185',
      primaryContrast: '#330612',
      accent: '#f43f5e',
      accentContrast: '#ffffff',
      border: '#4a2330',
    },
  },
  {
    id: 'slate',
    name: 'Slate',
    light: {
      bg: '#f8fafc',
      surface: '#ffffff',
      surface2: '#eef2f6',
      text: '#0f172a',
      textMuted: '#475569',
      primary: '#334155',
      primaryContrast: '#ffffff',
      accent: '#475569',
      accentContrast: '#ffffff',
      border: '#cbd5e1',
    },
    dark: {
      bg: '#0f172a',
      surface: '#1e293b',
      surface2: '#273449',
      text: '#f8fafc',
      textMuted: '#94a3b8',
      primary: '#cbd5e1',
      primaryContrast: '#0f172a',
      accent: '#94a3b8',
      accentContrast: '#0f172a',
      border: '#334155',
    },
  },
  {
    id: 'teal',
    name: 'Teal',
    light: {
      bg: '#f4fbfa',
      surface: '#ffffff',
      surface2: '#e4f4f2',
      text: '#0a2524',
      textMuted: '#3b615f',
      primary: '#0f766e',
      primaryContrast: '#ffffff',
      accent: '#0d9488',
      accentContrast: '#ffffff',
      border: '#bfe0dc',
    },
    dark: {
      bg: '#071716',
      surface: '#0f2523',
      surface2: '#163532',
      text: '#f0fdfa',
      textMuted: '#94bdb8',
      primary: '#2dd4bf',
      primaryContrast: '#042f2e',
      accent: '#14b8a6',
      accentContrast: '#042f2e',
      border: '#204945',
    },
  },
  {
    id: 'gold-charcoal',
    name: 'Gold on Charcoal',
    light: {
      bg: '#faf9f5',
      surface: '#ffffff',
      surface2: '#f2efe4',
      text: '#1c1917',
      textMuted: '#57534e',
      primary: '#92400e',
      primaryContrast: '#ffffff',
      accent: '#b45309',
      accentContrast: '#ffffff',
      border: '#dfd9c7',
    },
    dark: {
      bg: '#121212',
      surface: '#1c1c1e',
      surface2: '#28282b',
      text: '#fafaf9',
      textMuted: '#a8a29e',
      primary: '#f59e0b',
      primaryContrast: '#1c1402',
      accent: '#fbbf24',
      accentContrast: '#1c1402',
      border: '#38383d',
    },
  },
  {
    id: 'classic-bw',
    name: 'Classic Black & White',
    light: {
      bg: '#ffffff',
      surface: '#ffffff',
      surface2: '#f4f4f5',
      text: '#09090b',
      textMuted: '#52525b',
      primary: '#18181b',
      primaryContrast: '#ffffff',
      accent: '#3f3f46',
      accentContrast: '#ffffff',
      border: '#d4d4d8',
    },
    dark: {
      bg: '#09090b',
      surface: '#121215',
      surface2: '#1f1f24',
      text: '#fafafa',
      textMuted: '#a1a1aa',
      primary: '#f4f4f5',
      primaryContrast: '#09090b',
      accent: '#d4d4d8',
      accentContrast: '#09090b',
      border: '#2e2e35',
    },
  },
  {
    id: 'nigeria-green-white',
    name: 'Nigeria Green & White',
    light: {
      bg: '#ffffff',
      surface: '#ffffff',
      surface2: '#ecfdf5',
      text: '#052e16',
      textMuted: '#365e46',
      primary: '#008751',
      primaryContrast: '#ffffff',
      accent: '#046c43',
      accentContrast: '#ffffff',
      border: '#bce3cf',
    },
    dark: {
      bg: '#03170d',
      surface: '#072617',
      surface2: '#0d3823',
      text: '#ffffff',
      textMuted: '#9dd1b5',
      primary: '#22c55e',
      primaryContrast: '#02200e',
      accent: '#34d399',
      accentContrast: '#02200e',
      border: '#174f33',
    },
  },
];

export function hexToRgb(hex: string): { r: number; g: number; b: number } | null {
  const cleaned = hex.replace('#', '').trim();
  if (/^[0-9a-fA-F]{3}$/.test(cleaned)) {
    const r = parseInt(cleaned[0] + cleaned[0], 16);
    const g = parseInt(cleaned[1] + cleaned[1], 16);
    const b = parseInt(cleaned[2] + cleaned[2], 16);
    return { r, g, b };
  }
  if (/^[0-9a-fA-F]{6}$/.test(cleaned)) {
    const r = parseInt(cleaned.slice(0, 2), 16);
    const g = parseInt(cleaned.slice(2, 4), 16);
    const b = parseInt(cleaned.slice(4, 6), 16);
    return { r, g, b };
  }
  return null;
}

export function getRelativeLuminance(hex: string): number {
  const rgb = hexToRgb(hex);
  if (!rgb) return 0;
  const toLinear = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * toLinear(rgb.r) + 0.7152 * toLinear(rgb.g) + 0.0722 * toLinear(rgb.b);
}

export function getContrastRatio(hexA: string, hexB: string): number {
  const lumA = getRelativeLuminance(hexA);
  const lumB = getRelativeLuminance(hexB);
  const lighter = Math.max(lumA, lumB);
  const darker = Math.min(lumA, lumB);
  return (lighter + 0.05) / (darker + 0.05);
}

export function pickContrastText(bgHex: string): string {
  const whiteContrast = getContrastRatio('#ffffff', bgHex);
  const darkContrast = getContrastRatio('#09090b', bgHex);
  return whiteContrast >= darkContrast ? '#ffffff' : '#09090b';
}

export function hexToRgba(hex: string, alpha: number): string {
  const rgb = hexToRgb(hex);
  if (!rgb) return `rgba(3, 105, 161, ${alpha})`;
  return `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${alpha})`;
}

export function suggestAccessibleText(bgHex: string, currentTextHex: string): string {
  if (getContrastRatio(bgHex, currentTextHex) >= 4.5) return currentTextHex;
  const lum = getRelativeLuminance(bgHex);
  return lum > 0.35 ? '#0f172a' : '#f8fafc';
}

export function mixHex(hex1: string, hex2: string, weight1: number): string {
  const a = hexToRgb(hex1);
  const b = hexToRgb(hex2);
  if (!a || !b) return hex1;
  const w2 = 1 - weight1;
  const r = Math.round(a.r * weight1 + b.r * w2);
  const g = Math.round(a.g * weight1 + b.g * w2);
  const bl = Math.round(a.b * weight1 + b.b * w2);
  const toHex = (n: number) => n.toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(bl)}`;
}

export function resolveEffectiveDark(mode: ThemeMode): boolean {
  if (mode === 'dark') return true;
  if (mode === 'light') return false;
  if (mode === 'high-contrast') {
    return typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches;
  }
  return typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches;
}

export function buildThemeVars(settings: AppSettings): {
  isDark: boolean;
  isHighContrast: boolean;
  vars: Record<string, string>;
} {
  const isDark = resolveEffectiveDark(settings.themeMode);
  const isHighContrast = settings.themeMode === 'high-contrast';

  const scheme = COLOUR_SCHEMES.find((s) => s.id === settings.schemeId) ?? COLOUR_SCHEMES[0];
  let palette = isDark ? { ...scheme.dark } : { ...scheme.light };

  if (settings.useCustomColours) {
    const c: CustomColours = settings.customColours;
    const bgLum = getRelativeLuminance(c.background);
    const customDark = bgLum < 0.25;
    palette = {
      bg: c.background,
      surface: c.surface,
      surface2: mixHex(c.surface, c.text, 0.92),
      text: c.text,
      textMuted: mixHex(c.text, c.surface, 0.7),
      primary: c.primary,
      primaryContrast: pickContrastText(c.primary),
      accent: c.accent,
      accentContrast: pickContrastText(c.accent),
      border: mixHex(c.text, c.surface, customDark ? 0.22 : 0.16),
    };
  }

  if (isHighContrast) {
    if (isDark) {
      palette = {
        bg: '#000000',
        surface: '#0a0a0a',
        surface2: '#1a1a1a',
        text: '#ffffff',
        textMuted: '#e5e5e5',
        primary: '#facc15',
        primaryContrast: '#000000',
        accent: '#38bdf8',
        accentContrast: '#000000',
        border: '#ffffff',
      };
    } else {
      palette = {
        bg: '#ffffff',
        surface: '#ffffff',
        surface2: '#f4f4f5',
        text: '#000000',
        textMuted: '#18181b',
        primary: '#000080',
        primaryContrast: '#ffffff',
        accent: '#7c0038',
        accentContrast: '#ffffff',
        border: '#000000',
      };
    }
  }

  const effectiveDark = isHighContrast
    ? isDark
    : settings.useCustomColours
      ? getRelativeLuminance(palette.bg) < 0.25
      : isDark;

  const vars: Record<string, string> = {
    '--vm-bg': palette.bg,
    '--vm-surface': palette.surface,
    '--vm-surface-2': palette.surface2,
    '--vm-text': palette.text,
    '--vm-text-muted': palette.textMuted,
    '--vm-primary': palette.primary,
    '--vm-primary-contrast': palette.primaryContrast,
    '--vm-accent': palette.accent,
    '--vm-accent-contrast': palette.accentContrast,
    '--vm-border': palette.border,
    '--vm-ring': hexToRgba(palette.primary, 0.4),
    '--vm-primary-soft': hexToRgba(palette.primary, effectiveDark ? 0.16 : 0.1),
    '--vm-accent-soft': hexToRgba(palette.accent, effectiveDark ? 0.18 : 0.12),
  };

  return { isDark: effectiveDark, isHighContrast, vars };
}

export function applyThemeToDocument(settings: AppSettings): void {
  if (typeof document === 'undefined') return;
  const { isDark, isHighContrast, vars } = buildThemeVars(settings);
  const root = document.documentElement;

  root.classList.toggle('dark', isDark);
  root.classList.toggle('high-contrast', isHighContrast);
  root.classList.toggle('reduce-motion', settings.reduceAnimations);
  root.setAttribute('data-colour-style', settings.colourStyle);
  root.setAttribute('data-density', settings.density);

  for (const [k, v] of Object.entries(vars)) {
    root.style.setProperty(k, v);
  }
  root.style.setProperty('--vm-ui-scale', String(settings.uiScale / 100));

  const themeMeta = document.querySelector('meta[name="theme-color"]');
  if (themeMeta && vars['--vm-bg']) {
    themeMeta.setAttribute('content', vars['--vm-bg']);
  }

  try {
    localStorage.setItem(
      'voicemark_boot_theme_v1',
      JSON.stringify({
        isDark,
        isHighContrast,
        vars,
        scale: settings.uiScale,
      }),
    );
  } catch {
    // Ignore storage block
  }
}
