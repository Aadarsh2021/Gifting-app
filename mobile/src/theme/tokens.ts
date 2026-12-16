/**
 * Indigo Design System Tokens — Royal Obsidian, Deep Purple & Metallic Gold.
 * Proportion rule: Deep Obsidian/Black is dominant (~70%), Dark Burgundy/Purple is
 * secondary (~20%), and Metallic Gold is reserved for borders, crowns, and key highlights (~10%).
 */
export const COLORS = {
  // Dominant Obsidian / Deep Black surfaces
  bgPrimary: '#05050A',
  bgObsidian: '#07060D',
  bgCard: '#0E0B16',
  bgCardElevated: '#161124',
  bgGlass: 'rgba(13, 10, 22, 0.86)',

  // Secondary Deep Purple & Burgundy surfaces
  surfacePurple: '#1E1132',
  surfacePurpleDeep: '#120920',
  surfaceBurgundy: '#281022',
  primaryContainer: '#2E1A47',

  // Accents
  accentIndigo: '#6366F1',
  accentIndigoGlow: '#818CF8',
  neonPurple: '#9333EA',
  neonPurpleGlow: '#C084FC',
  accentMagenta: '#EC4899',
  accentMagentaDeep: '#B4136D',

  // Metallic Gold highlights (borders, crowns, badges, key CTAs)
  gold: '#EAB308',
  goldBright: '#FDE047',
  goldSoft: '#F5D08A',
  goldDeep: '#B45309',
  goldBorder: 'rgba(245, 208, 138, 0.34)',
  goldBorderStrong: 'rgba(245, 208, 138, 0.72)',

  // Semantic
  emerald: '#10B981',
  danger: '#EF4444',

  // Typography & subtle borders
  textPrimary: '#F8FAFC',
  textSecondary: '#94A3B8',
  textMuted: '#64748B',
  borderSubtle: 'rgba(255, 255, 255, 0.08)',
  borderPurple: 'rgba(168, 85, 247, 0.28)',
} as const;

export const GRADIENTS = {
  goldHighlight: ['#FDE68A', '#F5D08A', '#D97706'] as const,
  purpleBanner: ['#2A1144', '#1A0B2E', '#0D0716'] as const,
  burgundyCard: ['#2A1024', '#170B1E', '#0B0712'] as const,
  obsidianCard: ['#130F1E', '#0A0811'] as const,
  palaceStage: ['#1B0F24', '#140B1A', '#07050B'] as const,
  podiumTop1: ['#581C87', '#2E1065', '#130924'] as const,
  podiumTop2: ['#312E81', '#1E1B4B', '#0F0D24'] as const,
  podiumTop3: ['#7C2D12', '#431407', '#170804'] as const,
} as const;

export const APP_THEMES = {
  midnight: {
    name: 'Royal Obsidian',
    gradient: ['#120A20', '#0B0714', '#06050A', '#030306'],
  },
  plum: {
    name: 'Imperial Velvet',
    gradient: ['#260A30', '#16071E', '#0B0410', '#050207'],
  },
  obsidian: {
    name: 'Obsidian Gold',
    gradient: ['#1F1609', '#120C05', '#080603', '#030201'],
  },
  rosegold: {
    name: 'Burgundy Rose',
    gradient: ['#2B101C', '#190911', '#0C0509', '#050204'],
  },
  emerald: {
    name: 'Emerald Crown',
    gradient: ['#071F18', '#04130F', '#020A07', '#010403'],
  },
} as const;

export const SPACING = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
} as const;

export const RADIUS = {
  sm: 10,
  md: 16,
  lg: 24,
  full: 9999,
} as const;
