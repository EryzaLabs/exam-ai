import { Platform } from 'react-native';
import { useMemo } from 'react';
import { useTheme } from '@/context/theme-context';

export interface ChalkboardColorTokens {
  bg: string;
  surface: string;
  surface2: string;
  line: string;
  text: string;
  muted: string;
  accent: string;
  accentText: string;
  accentHover: string;
  success: string;
  successBg: string;
  danger: string;
  dangerBg: string;
  hero: string;
  white: string;
  cardBorder: string;
}

export const ChalkboardTokens = {
  light: {
    bg: '#f2f5f3',
    surface: '#ffffff',
    surface2: '#e9efeb',
    line: '#d5dfd9',
    text: '#16241f',
    muted: '#5b6e65',
    accent: '#e0a800',
    accentText: '#1b1500',
    accentHover: '#c99700',
    success: '#2f8f62',
    successBg: '#eaf5f0',
    danger: '#c0392b',
    dangerBg: '#fdf0ee',
    hero: '#e7efe9',
    white: '#ffffff',
    cardBorder: '#d5dfd9',
  },
  dark: {
    bg: '#101c18',
    surface: '#182822',
    surface2: '#20342d',
    line: '#2b4239',
    text: '#edf2ea',
    muted: '#9bb0a5',
    accent: '#f2c94c',
    accentText: '#1b1500',
    accentHover: '#e0b83b',
    success: '#5fcf9a',
    successBg: '#122e23',
    danger: '#ff8a7a',
    dangerBg: '#331815',
    hero: '#1c3029',
    white: '#ffffff',
    cardBorder: '#2b4239',
  },
} as const;

export const ChalkboardTypography = {
  headingFamily: 'AstraSerif, Newsreader, Georgia, "Noto Sans Devanagari", "Times New Roman", serif',
  bodyFamily: 'Astra, Inter, "Noto Sans Devanagari", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
  baseSize: 16,
  minSize: 13.5,
};

export const ChalkboardRadii = {
  card: Platform.OS === 'web' ? 17 : 14,
  button: 10,
  pill: 9999,
  input: 8,
};

export function useChalkboardTheme() {
  const { isDark, toggleTheme, setTheme, colors: palette } = useTheme();

  const colors = useMemo(() => {
    const base = isDark ? ChalkboardTokens.dark : ChalkboardTokens.light;
    if (Platform.OS !== 'web') return base;
    return { ...base, ...palette, dangerBg: palette.errorBg };
  }, [isDark, palette]);

  return {
    isDark,
    toggleTheme,
    setTheme,
    colors,
    typography: ChalkboardTypography,
    radii: ChalkboardRadii,
  };
}
