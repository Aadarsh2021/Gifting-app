import { RoomOptions, VideoPresets } from 'livekit-client';
import { ProgramItem } from './types';

export const LIVEKIT_ROOM_OPTIONS: RoomOptions = {
  adaptiveStream: true,
  dynacast: true,
  publishDefaults: {
    simulcast: true,
    videoEncoding: {
      maxBitrate: 1_200_000,
      maxFramerate: 30,
    },
    screenShareEncoding: {
      maxBitrate: 1_500_000,
      maxFramerate: 30,
    },
    audioPreset: {
      maxBitrate: 32_000,
    },
    dtx: true,
  },
};

export const LIVEKIT_AUDIO_OPTIONS = { noiseSuppression: true, echoCancellation: true, autoGainControl: true };
export const LIVEKIT_VIDEO_OPTIONS = { resolution: VideoPresets.h720 };

export const SEAT_AVATARS = [
  'https://i.pravatar.cc/120?u=indigo-aarav',
  'https://i.pravatar.cc/120?u=indigo-kabir',
  'https://i.pravatar.cc/120?u=indigo-simran',
  'https://i.pravatar.cc/120?u=indigo-riya',
  'https://i.pravatar.cc/120?u=indigo-karthik',
];

export const ROOM_WALLPAPERS: { name: string; colors: readonly [string, string, string] }[] = [
  { name: 'Obsidian', colors: ['#05060A', '#0D0F18', '#05060A'] },
  { name: 'Champagne', colors: ['#141008', '#261D0D', '#05060A'] },
  { name: 'Velvet Plum', colors: ['#0F0817', '#241238', '#05060A'] },
  { name: 'Emerald Night', colors: ['#04130F', '#0B2B22', '#05060A'] },
];

export const BGM_TRACKS = ['Off', 'Bollywood Lo-Fi', 'Party Bass', 'Sufi Chill'] as const;

export const SFX_TRIGGERS = [
  { label: 'Applause', emoji: '👏' },
  { label: 'Air Horn', emoji: '📣' },
  { label: 'Drumroll', emoji: '🥁' },
] as const;

export const PK_MVPS = [
  { rank: 1, name: 'Aarav', avatar: 'https://i.pravatar.cc/100?u=indigo-aarav', color: '#F5D08A' },
  { rank: 2, name: 'Simran', avatar: 'https://i.pravatar.cc/100?u=indigo-simran', color: '#CBD5E1' },
  { rank: 3, name: 'Riya', avatar: 'https://i.pravatar.cc/100?u=indigo-riya', color: '#FB923C' },
];

export const QUICK_REACTIONS = ['❤️', '🔥', '👏', '😂', '🥳', '😍'] as const;
export const QUICK_CHIPS = ['GG!', 'Sing!', '2x Push!'] as const;

export const INITIAL_PROGRAMS: ProgramItem[] = [
  { id: 'pr-1', label: 'Sing Bollywood Hook', votes: 18 },
  { id: 'pr-2', label: '20 Push-Ups Live', votes: 14 },
  { id: 'pr-3', label: '30s Freestyle Rap', votes: 9 },
  { id: 'pr-4', label: 'Shayari Round', votes: 11 },
];
