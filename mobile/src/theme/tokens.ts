import { Platform, TextStyle, ViewStyle } from 'react-native';

/**
 * Indigo Royal Luxury Design System Tokens
 * Identity: Midnight Black + Royal Indigo + Champagne Gold ("Quiet Luxury")
 *
 * Proportion rule:
 *   - Obsidian / Midnight surfaces dominate (~72%)
 *   - Royal Indigo / Imperial Purple establish brand identity (~20%)
 *   - Champagne Gold is reserved for key CTAs, VIP/verified highlights, active states (~8%)
 *
 * Contrast note (verified mathematically, WCAG AA 4.5:1):
 *   - textPrimary (#F4EFE5) on bgPrimary (#09090D) => 17.34:1 (AAA)
 *   - textSecondary (#A6A1AD) on bgPrimary (#09090D) => 7.88:1 (AAA)
 *   - gold (#D8B875) on bgPrimary (#09090D) => 10.44:1 (AAA)
 *   - bgPrimary (#09090D) on gold (#D8B875) => 10.44:1 (AAA)
 *   - textMuted (#77717F) on bgCard (#14131B) => 3.91:1 (decorative/disabled only)
 *   - textMutedAccessible (#8A8494) on bgCard (#14131B) => 5.10:1 (AA readable captions)
 */
export const COLORS = {
  // Primary Obsidian & Midnight Backgrounds
  bgPrimary: '#09090D',
  bgObsidian: '#0E0D13',

  // Surface Hierarchy
  bgCard: '#14131B',
  bgCardElevated: '#1D1A25',
  bgSurfaceSecondary: '#24202E',
  bgGlass: 'rgba(14, 13, 19, 0.88)',

  // Brand Royal Indigo & Imperial Purple
  brandIndigo: '#34245F',
  brandPurple: '#6846A5',
  surfacePurple: '#1E1535',
  surfacePurpleDeep: '#120C21',
  surfaceBurgundy: '#281322',
  primaryContainer: '#34245F',

  // Legacy-compatible Accent aliases
  accentIndigo: '#6846A5',
  accentIndigoGlow: '#8B6CD1',
  neonPurple: '#6846A5',
  neonPurpleGlow: '#B79CF0',
  accentMagenta: '#D46A92',
  accentMagentaDeep: '#9D2D59',

  // Luxury Champagne Gold Accents (use sparingly)
  gold: '#D8B875',
  goldBright: '#E8D6A8',
  goldSoft: '#D8B875',
  goldDeep: '#AA8746',
  goldSubtle: 'rgba(216, 184, 117, 0.12)',
  goldBorder: 'rgba(216, 184, 117, 0.28)',
  goldBorderStrong: 'rgba(216, 184, 117, 0.64)',

  // Semantic Colours (accessible on Midnight surfaces)
  emerald: '#34D399',
  success: '#34D399',
  successSubtle: 'rgba(52, 211, 153, 0.14)',
  warning: '#FBBF24',
  warningSubtle: 'rgba(251, 191, 36, 0.14)',
  danger: '#F87171',
  error: '#F87171',
  errorSubtle: 'rgba(248, 113, 113, 0.14)',
  live: '#EF4444',
  liveSubtle: 'rgba(239, 68, 68, 0.16)',
  offline: '#77717F',

  // Typography & Borders
  textPrimary: '#F4EFE5',
  textSecondary: '#A6A1AD',
  textMuted: '#77717F',
  textMutedAccessible: '#8A8494',
  textOnGold: '#09090D',
  borderSubtle: 'rgba(244, 239, 229, 0.08)',
  borderStrong: 'rgba(244, 239, 229, 0.16)',
  borderPurple: 'rgba(104, 70, 165, 0.36)',
} as const;

export const GRADIENTS = {
  goldHighlight: ['#E8D6A8', '#D8B875', '#AA8746'] as const,
  goldButton: ['#E8D6A8', '#D8B875'] as const,
  purpleBanner: ['#34245F', '#1D1533', '#0E0D13'] as const,
  burgundyCard: ['#2A1324', '#180E1E', '#0E0D13'] as const,
  obsidianCard: ['#1D1A25', '#14131B'] as const,
  royalCard: ['#241B3E', '#14131B'] as const,
  palaceStage: ['#1B132C', '#120E1D', '#09090D'] as const,
  podiumTop1: ['#3B2969', '#221740', '#14131B'] as const,
  podiumTop2: ['#252242', '#17152B', '#14131B'] as const,
  podiumTop3: ['#3C271B', '#231712', '#14131B'] as const,
} as const;

export const APP_THEMES = {
  midnight: {
    name: 'Royal Obsidian',
    gradient: ['#181129', '#100D1B', '#0B0A10', '#09090D'],
  },
  plum: {
    name: 'Imperial Velvet',
    gradient: ['#261233', '#160C20', '#0D0A12', '#09090D'],
  },
  obsidian: {
    name: 'Obsidian Gold',
    gradient: ['#21180B', '#141008', '#0C0A08', '#09090D'],
  },
  rosegold: {
    name: 'Burgundy Rose',
    gradient: ['#2A121F', '#190C14', '#0E0A0E', '#09090D'],
  },
  emerald: {
    name: 'Emerald Crown',
    gradient: ['#0A211B', '#071612', '#080D0B', '#09090D'],
  },
} as const;

export const SPACING = {
  xxs: 2,
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
  section: 24,
  screenX: 16,
  screenXTablet: 24,
  cardPad: 16,
  cardPadCompact: 12,
  modalPad: 22,
} as const;

export const RADIUS = {
  xs: 6,
  sm: 10,
  md: 16,
  lg: 22,
  xl: 28,
  full: 9999,
} as const;

export const SIZES = {
  touchTargetMin: 44,
  headerHeight: 56,
  tabBarHeight: 58,
  buttonSm: 38,
  buttonMd: 46,
  buttonLg: 52,
  iconSm: 14,
  iconMd: 18,
  iconLg: 22,
  iconXl: 28,
  avatarSm: 32,
  avatarMd: 42,
  avatarLg: 56,
  avatarXl: 72,
  contentMaxWidth: 680,
} as const;

const SYSTEM_FONT = Platform.select({
  ios: 'System',
  android: 'sans-serif',
  default: 'System',
});

export const TYPOGRAPHY: Record<string, TextStyle> = {
  displayLarge: {
    fontFamily: SYSTEM_FONT,
    fontSize: 32,
    lineHeight: 38,
    fontWeight: '800',
    letterSpacing: -0.6,
    color: COLORS.textPrimary,
  },
  displayMedium: {
    fontFamily: SYSTEM_FONT,
    fontSize: 26,
    lineHeight: 32,
    fontWeight: '800',
    letterSpacing: -0.4,
    color: COLORS.textPrimary,
  },
  h1: {
    fontFamily: SYSTEM_FONT,
    fontSize: 22,
    lineHeight: 28,
    fontWeight: '800',
    letterSpacing: -0.3,
    color: COLORS.textPrimary,
  },
  h2: {
    fontFamily: SYSTEM_FONT,
    fontSize: 18,
    lineHeight: 24,
    fontWeight: '700',
    letterSpacing: -0.2,
    color: COLORS.textPrimary,
  },
  h3: {
    fontFamily: SYSTEM_FONT,
    fontSize: 16,
    lineHeight: 22,
    fontWeight: '700',
    letterSpacing: -0.1,
    color: COLORS.textPrimary,
  },
  subheading: {
    fontFamily: SYSTEM_FONT,
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '600',
    color: COLORS.textSecondary,
  },
  bodyLarge: {
    fontFamily: SYSTEM_FONT,
    fontSize: 15,
    lineHeight: 22,
    fontWeight: '400',
    color: COLORS.textPrimary,
  },
  bodyMedium: {
    fontFamily: SYSTEM_FONT,
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '400',
    color: COLORS.textPrimary,
  },
  bodySmall: {
    fontFamily: SYSTEM_FONT,
    fontSize: 12.5,
    lineHeight: 18,
    fontWeight: '400',
    color: COLORS.textSecondary,
  },
  caption: {
    fontFamily: SYSTEM_FONT,
    fontSize: 11.5,
    lineHeight: 16,
    fontWeight: '500',
    color: COLORS.textMutedAccessible,
  },
  overline: {
    fontFamily: SYSTEM_FONT,
    fontSize: 10.5,
    lineHeight: 14,
    fontWeight: '700',
    letterSpacing: 1.1,
    textTransform: 'uppercase',
    color: COLORS.gold,
  },
  button: {
    fontFamily: SYSTEM_FONT,
    fontSize: 14,
    lineHeight: 18,
    fontWeight: '700',
    letterSpacing: 0.2,
  },
  numeric: {
    fontFamily: SYSTEM_FONT,
    fontSize: 14,
    lineHeight: 18,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
    color: COLORS.textPrimary,
  },
  walletBalance: {
    fontFamily: SYSTEM_FONT,
    fontSize: 28,
    lineHeight: 34,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
    letterSpacing: -0.5,
    color: COLORS.goldBright,
  },
};

export const ELEVATION: Record<'none' | 'card' | 'floating' | 'goldGlow', ViewStyle> = {
  none: {},
  card: {
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.32,
    shadowRadius: 12,
    elevation: 4,
  },
  floating: {
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.48,
    shadowRadius: 20,
    elevation: 10,
  },
  goldGlow: {
    shadowColor: COLORS.gold,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.22,
    shadowRadius: 12,
    elevation: 6,
  },
};

/**
 * Motion tokens tuned for smooth, restrained "quiet luxury" feel
 * and consistent performance on low-end Android devices.
 */
export const MOTION = {
  pressMs: 110,
  tabSwitchMs: 180,
  fadeMs: 220,
  modalMs: 240,
  sheetMs: 280,
  skeletonMs: 800,
  pressScale: 0.97,
} as const;
