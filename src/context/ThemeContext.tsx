import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';

export type ThemeId = 'v8-afterbell' | 'v8-dawn' | 'v8-apricot' | 'v8-mint';
export type AppIconVariant = 'light' | 'dark' | 'glass';

export interface ThemeMeta {
  id: ThemeId;
  name: string;
  tag: string;
  scheme: 'light';
  swatches: [string, string, string, string];
  defaultAccent: string;
}

/* 4 Cohesive Low-Saturation Soft-Glow Palettes Centered on 铃后 AFTERBELL Brand DNA */
export const THEME_PRESETS: ThemeMeta[] = [
  {
    id: 'v8-afterbell',
    name: '暮光日落',
    tag: '品牌默认',
    scheme: 'light',
    swatches: ['#6C5CE7', '#8FA8FF', '#FFD9A8', '#F7F6FB'],
    defaultAccent: '#6C5CE7',
  },
  {
    id: 'v8-dawn',
    name: '晨雾冰蓝',
    tag: '透光蓝',
    scheme: 'light',
    swatches: ['#5B73E8', '#8FA8FF', '#D9E7FF', '#F5F8FD'],
    defaultAccent: '#5B73E8',
  },
  {
    id: 'v8-apricot',
    name: '破晓暖杏',
    tag: '温润护眼',
    scheme: 'light',
    swatches: ['#8466D8', '#E2A36F', '#FFD9A8', '#FAF7F3'],
    defaultAccent: '#8466D8',
  },
  {
    id: 'v8-mint',
    name: '青瓷微光',
    tag: '经典延展',
    scheme: 'light',
    swatches: ['#5C957F', '#8FA8FF', '#D7EFE5', '#F4F8F6'],
    defaultAccent: '#5C957F',
  },
];

export const APP_ICON_VARIANTS: { id: AppIconVariant; label: string; desc: string }[] = [
  { id: 'light', label: '白底柔光', desc: '浅色主图标' },
  { id: 'dark', label: '深靛星夜', desc: '深色渐变版' },
  { id: 'glass', label: '磨砂玻璃', desc: '玻璃拟态版' },
];

export const CURATED_ACCENTS: { label: string; hex: string }[] = [
  { label: '铃后蓝紫', hex: '#6C5CE7' },
  { label: '天际浅蓝', hex: '#5E80F2' },
  { label: '暮霞鸢尾', hex: '#866BE8' },
  { label: '暖橙日落', hex: '#D98E4E' },
  { label: '青瓷薄荷', hex: '#5C957F' },
  { label: '深靛墨蓝', hex: '#3B4882' },
];

const STORAGE_KEY = 'afterbell_v8_brand_theme_pref';

interface StoredPref {
  themeId: ThemeId;
  customAccent: string | null;
  iconVariant: AppIconVariant;
}

function hexToRgb(hex: string): [number, number, number] | null {
  const clean = hex.replace('#', '').trim();
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return null;
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ];
}

function getReadableContrast(hex: string): string {
  const rgb = hexToRgb(hex);
  if (!rgb) return '#FFFFFF';
  const [r, g, b] = rgb.map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return lum > 0.52 ? '#232946' : '#FFFFFF';
}

interface ThemeContextValue {
  themeId: ThemeId;
  activeTheme: ThemeMeta;
  customAccent: string | null;
  iconVariant: AppIconVariant;
  setThemeId: (id: ThemeId) => void;
  setCustomAccent: (hex: string | null) => void;
  setIconVariant: (variant: AppIconVariant) => void;
  resetAppearance: () => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

export const ThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [pref, setPref] = useState<StoredPref>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<StoredPref>;
        if (THEME_PRESETS.some((t) => t.id === parsed.themeId)) {
          return {
            themeId: parsed.themeId as ThemeId,
            customAccent: typeof parsed.customAccent === 'string' ? parsed.customAccent : null,
            iconVariant:
              parsed.iconVariant === 'light' || parsed.iconVariant === 'dark' || parsed.iconVariant === 'glass'
                ? parsed.iconVariant
                : 'light',
          };
        }
      }
    } catch {
      // ignore
    }
    return { themeId: 'v8-afterbell', customAccent: null, iconVariant: 'light' };
  });

  const activeTheme = useMemo(
    () => THEME_PRESETS.find((t) => t.id === pref.themeId) || THEME_PRESETS[0],
    [pref.themeId]
  );

  useEffect(() => {
    const root = document.documentElement;
    root.setAttribute('data-theme', pref.themeId);
    root.setAttribute('data-scheme', 'light');

    const metaColor = document.querySelector('meta[name="theme-color"]');
    if (metaColor) metaColor.setAttribute('content', activeTheme.swatches[3]);

    if (pref.customAccent) {
      const rgb = hexToRgb(pref.customAccent);
      if (rgb) {
        const rgbStr = `${rgb[0]}, ${rgb[1]}, ${rgb[2]}`;
        root.style.setProperty('--accent', pref.customAccent);
        root.style.setProperty('--accent-rgb', rgbStr);
        root.style.setProperty('--accent-soft', `rgba(${rgbStr}, 0.11)`);
        root.style.setProperty('--accent-soft-hover', `rgba(${rgbStr}, 0.17)`);
        root.style.setProperty('--accent-border', `rgba(${rgbStr}, 0.28)`);
        root.style.setProperty('--accent-contrast', getReadableContrast(pref.customAccent));
        root.style.setProperty('--hero-graphic-stroke', pref.customAccent);
        root.style.setProperty(
          '--btn-primary-bg',
          `linear-gradient(128deg, ${pref.customAccent} 0%, rgba(${rgbStr}, 0.84) 100%)`
        );
      }
    } else {
      root.style.removeProperty('--accent');
      root.style.removeProperty('--accent-rgb');
      root.style.removeProperty('--accent-soft');
      root.style.removeProperty('--accent-soft-hover');
      root.style.removeProperty('--accent-border');
      root.style.removeProperty('--accent-contrast');
      root.style.removeProperty('--hero-graphic-stroke');
      root.style.removeProperty('--btn-primary-bg');
    }

    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(pref));
    } catch {
      // ignore
    }
  }, [pref, activeTheme]);

  const value = useMemo<ThemeContextValue>(
    () => ({
      themeId: pref.themeId,
      activeTheme,
      customAccent: pref.customAccent,
      iconVariant: pref.iconVariant,
      setThemeId: (id) => setPref((p) => ({ ...p, themeId: id })),
      setCustomAccent: (hex) => setPref((p) => ({ ...p, customAccent: hex })),
      setIconVariant: (iconVariant) => setPref((p) => ({ ...p, iconVariant })),
      resetAppearance: () => setPref({ themeId: 'v8-afterbell', customAccent: null, iconVariant: 'light' }),
    }),
    [pref, activeTheme]
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
};

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used inside ThemeProvider');
  return ctx;
}
