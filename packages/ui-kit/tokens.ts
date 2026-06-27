export const colors = {
  primary: '#003087',
  primaryLight: '#1a4fa0',
  accent: '#00A651',
  accentLight: '#33b874',
  bg: '#0D1117',
  bgSecondary: '#161B22',
  bgTertiary: '#21262D',
  surface: '#1C2128',
  border: '#30363D',
  text: '#E6EDF3',
  textSecondary: '#8B949E',
  textMuted: '#6E7681',
  danger: '#F85149',
  warning: '#D29922',
  trust: '#00A651',
} as const;

export const radius = {
  sm: 6,
  md: 10,
  lg: 16,
  full: 9999,
} as const;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
} as const;

export const fontFamily = "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";

export type ThemeColors = typeof colors;
