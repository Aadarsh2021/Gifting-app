export const COLORS = {
  bgPrimary: '#0B0F19',
  bgCard: '#161E2E',
  bgGlass: 'rgba(22, 30, 46, 0.85)',
  accentIndigo: '#4F46E5',
  accentIndigoGlow: '#6366F1',
  primaryContainer: '#2F2E8E',
  accentMagenta: '#EC4899',
  accentMagentaDeep: '#B4136D',
  gold: '#F59E0B',
  goldSoft: '#FFDDB8',
  emerald: '#10B981',
  danger: '#BA1A1A',
  textPrimary: '#F8FAFC',
  textSecondary: '#94A3B8',
  borderSubtle: '#434652',
} as const;

export const APP_THEMES = {
  midnight: {
    name: 'Midnight Sapphire',
    gradient: ['#0A1329', '#111D3B', '#090E1B', '#04050A'],
  },
  plum: {
    name: 'Royal Velvet',
    gradient: ['#280B30', '#1A0720', '#0E0412', '#050207'],
  },
  obsidian: {
    name: 'Obsidian Gold',
    gradient: ['#221A0C', '#140F07', '#0A0804', '#000000'],
  },
  rosegold: {
    name: 'Rose Diamond',
    gradient: ['#2E131C', '#1D0C12', '#0E0509', '#050204'],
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
