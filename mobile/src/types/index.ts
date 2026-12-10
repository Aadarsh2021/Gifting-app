export type AppLanguage =
  | 'Hindi'
  | 'Telugu'
  | 'Tamil'
  | 'Punjabi'
  | 'Marathi'
  | 'Bengali'
  | 'Gujarati'
  | 'Kannada';

export type RoomCategory = 'Video' | 'Party' | 'PK' | 'Game';
export type VideoLayoutMode = 'solo' | 'grid' | 'panel';

export interface Room {
  id: string;
  hostId?: string;
  title: string;
  lang: AppLanguage;
  host: string;
  listeners: number;
  category: RoomCategory;
  videoLayout?: VideoLayoutMode;
  maxSeats?: number;
  isFamilyOnly?: boolean;
  coverImage?: string;
  hostAvatar?: string;
  speakerAvatars?: string[];
}

export type GiftTab = 'Popular' | 'Lucky 2x-50x' | 'Luxury' | 'VIP';

export interface GiftDef {
  id: number;
  name: string;
  tab: GiftTab;
  coinCost: number;
  isLucky: boolean;
  maxMultiplier: number;
}

export interface GiftEvent {
  id: string;
  giftId: number;
  name: string;
  comboCount?: number;
  coinsSpent: number;
  hostPoints: number;
  luckyBonus: number;
  multiplier: number;
  senderName: string;
  recipientName?: string;
  roomId: string;
}

export interface ChatMessage {
  id: string;
  user: string;
  userId?: string;
  vipBadge?: string;
  text: string;
  kind: 'chat' | 'gift' | 'system';
}

export interface SeatInfo {
  seatNo: number;
  label: string;
  occupied: boolean;
  locked: boolean;
  muted: boolean;
  speaking: boolean;
  coinsEarned?: number;
}

export type PKMode = 'voice' | 'video' | 'fourway';

export interface FourWaySquad {
  id: string;
  name: string;
  avatar: string;
  score: number;
}

export interface PKBattleState {
  status: 'idle' | 'running' | 'finished';
  mode: PKMode;
  opponentName: string;
  redScore: number;
  blueScore: number;
  fourWaySquads: FourWaySquad[];
  fourWayTargetIdx: number;
  secondsLeft: number;
  is2xBuff: boolean;
  winner: 'red' | 'blue' | 'draw' | null;
}
