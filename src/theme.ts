import { useColorScheme } from 'react-native';

const brand = {
  primary: '#E8543F',
  primaryDark: '#C63D2B',
  accent: '#F5A623',
  /** Gistwheel brand blue, used for community content and links. */
  community: '#176BC7',
  success: '#2E9E6B',
  danger: '#D64545',
};

export const lightTheme = {
  dark: false,
  background: '#F7F7F8',
  surface: '#FFFFFF',
  surfaceAlt: '#F1F2F4',
  text: '#111827',
  textMuted: '#6B7280',
  border: '#E5E7EB',
  ...brand,
};

export const darkTheme = {
  dark: true,
  background: '#0F1115',
  surface: '#191C22',
  surfaceAlt: '#242831',
  text: '#F3F4F6',
  textMuted: '#9CA3AF',
  border: '#2E333D',
  ...brand,
};

export type AppTheme = typeof lightTheme;

export function useAppTheme(): AppTheme {
  const scheme = useColorScheme();
  return scheme === 'dark' ? darkTheme : lightTheme;
}

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
};

export const radius = {
  sm: 8,
  md: 12,
  lg: 16,
  pill: 999,
};
