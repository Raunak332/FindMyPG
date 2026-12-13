/**
 * FindMyPG design system tokens.
 *
 * Direction: calm, trustworthy, "home"-feeling. A deep pine green carries the
 * brand (not the generic purple/blue of SaaS products), paired with warm
 * neutrals and a single typeface (Plus Jakarta Sans) used across a tight scale.
 * Colour is used sparingly: most surfaces are white, hierarchy comes from type
 * weight and spacing, and green is reserved for primary actions and brand moments.
 */
import { Platform, useWindowDimensions, type TextStyle, type ViewStyle } from 'react-native';

// ─── Colour ────────────────────────────────────────────────────────────────

export const palette = {
  pine950: '#062A23',
  pine900: '#0A3D33',
  pine800: '#0C4F42',
  pine700: '#0F6E5A',
  pine600: '#13836B',
  pine100: '#D8ECE5',
  pine50: '#EEF6F3',

  marigold500: '#E8A33D',
  marigold50: '#FDF5E7',

  neutral950: '#141414',
  neutral800: '#2E2E2C',
  neutral600: '#5B5B57',
  neutral500: '#73736E',
  neutral400: '#A3A39E',
  neutral300: '#D6D6D1',
  neutral200: '#E7E7E3',
  neutral100: '#F2F2EF',
  neutral50: '#F8F8F6',
  white: '#FFFFFF',
  black: '#000000',

  green700: '#12703A',
  green50: '#E8F5EC',
  amber700: '#8A5A00',
  amber50: '#FFF5DE',
  red600: '#C2312B',
  red50: '#FDEDEC',
} as const;

export const colors = {
  // Brand
  primary: palette.pine700,
  primaryPressed: palette.pine800,
  primaryDeep: palette.pine900,
  primarySoft: palette.pine50,
  primaryTint: palette.pine100,
  onPrimary: palette.white,
  accent: palette.marigold500,
  accentSoft: palette.marigold50,

  // Surfaces
  background: palette.white,
  surface: palette.white,
  surfaceSubtle: palette.neutral50,
  surfaceMuted: palette.neutral100,
  overlay: 'rgba(20, 20, 20, 0.5)',

  // Text (all of text/textSecondary/textMuted pass WCAG AA on white)
  text: palette.neutral950,
  textSecondary: palette.neutral600,
  textMuted: palette.neutral500,
  textInverse: palette.white,
  textDisabled: palette.neutral400,

  // Lines
  border: palette.neutral200,
  borderStrong: palette.neutral300,
  focusRing: palette.pine600,

  // Status
  success: palette.green700,
  successSoft: palette.green50,
  warning: palette.amber700,
  warningSoft: palette.amber50,
  danger: palette.red600,
  dangerSoft: palette.red50,

  white: palette.white,
  black: palette.black,

  // Legacy aliases kept so older imports keep compiling.
  error: palette.red600,
  errorLight: palette.red50,
  surfaceVariant: palette.neutral100,
} as const;

export type ThemeColors = typeof colors;

// ─── Typography ────────────────────────────────────────────────────────────

export const fontFamily = {
  regular: 'PlusJakartaSans_400Regular',
  medium: 'PlusJakartaSans_500Medium',
  semibold: 'PlusJakartaSans_600SemiBold',
  bold: 'PlusJakartaSans_700Bold',
  extrabold: 'PlusJakartaSans_800ExtraBold',
} as const;

export type FontWeightName = keyof typeof fontFamily;

/**
 * Type scale. Font weight is expressed through the family (not fontWeight),
 * which keeps custom fonts rendering correctly on Android.
 */
export const typography = {
  display: { fontFamily: fontFamily.extrabold, fontSize: 32, lineHeight: 38, letterSpacing: -0.8 },
  h1: { fontFamily: fontFamily.bold, fontSize: 26, lineHeight: 32, letterSpacing: -0.5 },
  h2: { fontFamily: fontFamily.bold, fontSize: 20, lineHeight: 26, letterSpacing: -0.3 },
  h3: { fontFamily: fontFamily.semibold, fontSize: 17, lineHeight: 22, letterSpacing: -0.2 },
  body: { fontFamily: fontFamily.regular, fontSize: 15, lineHeight: 22 },
  bodyStrong: { fontFamily: fontFamily.semibold, fontSize: 15, lineHeight: 22 },
  label: { fontFamily: fontFamily.semibold, fontSize: 14, lineHeight: 20 },
  small: { fontFamily: fontFamily.regular, fontSize: 13, lineHeight: 18 },
  smallStrong: { fontFamily: fontFamily.semibold, fontSize: 13, lineHeight: 18 },
  caption: { fontFamily: fontFamily.medium, fontSize: 12, lineHeight: 16 },
  overline: {
    fontFamily: fontFamily.bold,
    fontSize: 11,
    lineHeight: 14,
    letterSpacing: 0.8,
    textTransform: 'uppercase',
  },
  price: { fontFamily: fontFamily.bold, fontSize: 17, lineHeight: 22, letterSpacing: -0.2 },
  priceLarge: { fontFamily: fontFamily.extrabold, fontSize: 22, lineHeight: 28, letterSpacing: -0.4 },
} satisfies Record<string, TextStyle>;

export type TypographyVariant = keyof typeof typography;

// ─── Spacing, radius, elevation ────────────────────────────────────────────

/** 4-pt spacing scale. Use `space[4]` (16) rather than raw numbers. */
export const space = {
  0: 0,
  0.5: 2,
  1: 4,
  1.5: 6,
  2: 8,
  3: 12,
  4: 16,
  5: 20,
  6: 24,
  8: 32,
  10: 40,
  12: 48,
  16: 64,
} as const;

/** Named spacing aliases (legacy-compatible). */
export const spacing = {
  xs: space[1],
  sm: space[2],
  md: space[4],
  lg: space[6],
  xl: space[8],
} as const;

export const radius = {
  xs: 6,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  full: 9999,
} as const;

function shadow(y: number, blur: number, opacity: number, elevation: number): ViewStyle {
  return Platform.select<ViewStyle>({
    android: { elevation },
    default: {
      shadowColor: '#0F1A17',
      shadowOffset: { width: 0, height: y },
      shadowOpacity: opacity,
      shadowRadius: blur,
    },
  });
}

export const shadows = {
  none: {} as ViewStyle,
  sm: shadow(1, 3, 0.08, 1),
  md: shadow(4, 14, 0.1, 4),
  lg: shadow(12, 32, 0.16, 12),
} as const;

export const motion = {
  fast: 120,
  base: 200,
  slow: 320,
} as const;

// ─── Layout & responsive ───────────────────────────────────────────────────

export const breakpoints = {
  tablet: 768,
  desktop: 1024,
  wide: 1280,
} as const;

export const layout = {
  maxContentWidth: 1200,
  maxReadableWidth: 720,
  maxFormWidth: 440,
  gutterMobile: space[5],
  gutterTablet: space[8],
  tabBarHeight: 60,
} as const;

export function useResponsive() {
  const { width, height } = useWindowDimensions();
  const isTablet = width >= breakpoints.tablet;
  const isDesktop = width >= breakpoints.desktop;
  const isWide = width >= breakpoints.wide;
  const gutter = isTablet ? layout.gutterTablet : layout.gutterMobile;
  const contentWidth = Math.min(width, layout.maxContentWidth);
  const gridColumns = isWide ? 4 : isDesktop ? 3 : width >= 640 ? 2 : 1;
  return { width, height, isTablet, isDesktop, isWide, gutter, contentWidth, gridColumns };
}

/** Kept for existing call sites; the app currently ships a single light theme. */
export function useTheme() {
  return { colors, isDark: false, spacing, space, typography, radius, shadows };
}
