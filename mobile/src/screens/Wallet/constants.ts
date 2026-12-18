import type { AvatarFrameId, ChatBubbleId, EntryRideId, MicWaveId } from '../../store/useAppStore';

export type ProfileTab = 'Wallet' | 'Wardrobe' | 'Profile';
export type WardrobeFilter = 'all' | 'owned' | 'shop';

export const FRAME_CONFIG: Record<
  AvatarFrameId,
  { name: string; cost: number; validity: string; colors: readonly [string, string, string] }
> = {
  gold: { name: 'Champagne Ring', cost: 0, validity: 'Permanent', colors: ['#FDE68A', '#E5A93C', '#F5D08A'] },
  neon: { name: 'Indigo Pulse', cost: 0, validity: 'Permanent', colors: ['#818CF8', '#EC4899', '#38BDF8'] },
  royal: { name: 'Velvet Prism', cost: 499, validity: '30d', colors: ['#8B5CF6', '#F5D08A', '#DB2777'] },
  emerald: { name: 'Emerald Aura', cost: 799, validity: '30d', colors: ['#10B981', '#3B82F6', '#34D399'] },
};

export const RIDE_CONFIG: { id: EntryRideId; label: string; cost: number; validity: string; tag: string }[] = [
  { id: 'Neon Sports Car', label: 'Sports Car', cost: 0, validity: 'Permanent', tag: 'Owned' },
  { id: 'Royal Carriage', label: 'Velvet Carriage', cost: 899, validity: '30d', tag: '🪙 899' },
  { id: 'Cyber Superbike', label: 'Superbike', cost: 1299, validity: '30d', tag: '🪙 1,299' },
  { id: 'Golden Jet', label: 'Golden Jet', cost: 2499, validity: '30d', tag: '🪙 2,499' },
];

export const BUBBLE_CONFIG: {
  id: ChatBubbleId;
  name: string;
  cost: number;
  validity: string;
  bg: string;
  border: string;
  accent: string;
}[] = [
  { id: 'default', name: 'Classic Glass', cost: 0, validity: 'Permanent', bg: 'rgba(255,255,255,0.08)', border: 'rgba(255,255,255,0.16)', accent: '#E2E8F0' },
  { id: 'gold', name: 'Royal Gold', cost: 299, validity: '30d', bg: 'rgba(245,208,138,0.16)', border: 'rgba(245,208,138,0.5)', accent: '#F5D08A' },
  { id: 'neon', name: 'Cyber Indigo', cost: 499, validity: '30d', bg: 'rgba(129,140,248,0.18)', border: 'rgba(129,140,248,0.55)', accent: '#A5B4FC' },
  { id: 'rose', name: 'Velvet Rose', cost: 699, validity: '30d', bg: 'rgba(251,113,133,0.18)', border: 'rgba(251,113,133,0.55)', accent: '#FDA4AF' },
];

export const MIC_WAVE_CONFIG: {
  id: MicWaveId;
  name: string;
  cost: number;
  validity: string;
  color: string;
}[] = [
  { id: 'aurora', name: 'Aurora Pulse', cost: 0, validity: 'Permanent', color: '#34D399' },
  { id: 'solar', name: 'Solar Flare', cost: 399, validity: '30d', color: '#F5D08A' },
  { id: 'neon', name: 'Cyber Violet', cost: 599, validity: '30d', color: '#818CF8' },
  { id: 'crimson', name: 'PK Crimson', cost: 899, validity: '30d', color: '#FB7185' },
];

export const VIBE_OPTIONS = [
  'Voice Host',
  'PK Ready',
  'Chill Squad',
  'Karaoke',
  'Late Night',
  'Ludo Pro',
  'Shayari',
];
