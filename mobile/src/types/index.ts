export type AppLanguage =
  | 'Hindi'
  | 'Telugu'
  | 'Tamil'
  | 'Punjabi'
  | 'Marathi'
  | 'Bengali'
  | 'Gujarati'
  | 'Kannada';

export interface Room {
  id: string;
  title: string;
  lang: AppLanguage;
  host: string;
  listeners: number;
  category: 'Party' | 'PK' | 'Game';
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
  roomId: string;
}

export interface ChatMessage {
  id: string;
  user: string;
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
}

export interface PKBattleState {
  status: 'idle' | 'running' | 'finished';
  mode: 'voice' | 'video';
  opponentName: string;
  redScore: number;
  blueScore: number;
  secondsLeft: number;
  is2xBuff: boolean;
  winner: 'red' | 'blue' | 'draw' | null;
}
