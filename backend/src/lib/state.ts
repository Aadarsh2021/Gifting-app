export interface PKSupporter {
  userId: string;
  userName: string;
  points: number;
}

export interface PKScoreEvent {
  team: 'red' | 'blue';
  points: number;
  multiplier: number;
  senderName: string;
  at: number;
}

export interface PKSession {
  roomId: string;
  mode?: 'voice' | 'video' | 'fourway';
  challengerId?: string;
  challengerName?: string;
  opponentId?: string;
  opponentName?: string;
  opponentAvatar?: string;
  redScore: number;
  blueScore: number;
  fourWayScores: [number, number, number, number];
  supporters?: {
    red: PKSupporter[];
    blue: PKSupporter[];
  };
  lastScoreEvent?: PKScoreEvent;
  countdownEndsAt?: number;
  endsAt: number;
  status: 'countdown' | 'running' | 'finished';
}

export interface PKRequest {
  requestId: string;
  roomId: string;
  mode: 'voice' | 'video' | 'fourway';
  challengerId: string;
  challengerName: string;
  challengerAvatar: string;
  targetUserId: string;
  targetName: string;
  targetAvatar: string;
  status: 'requested' | 'accepted' | 'rejected' | 'cancelled' | 'expired';
  createdAt: number;
  expiresAt: number;
}

export interface AuthUserRecord {
  id: string;
  uid: number;
  identifier: string;
  name: string;
  language: string;
  coins: number;
  points: number;
  wealthLevel: number;
  charmLevel: number;
  vipDaysLeft: number;
  isVanityId: boolean;
}

export interface RoomSeat {
  seatNo: number;
  userId: string;
  userName: string;
  avatar: string;
  locked: boolean;
  muted: boolean;
  speaking: boolean;
  coinsEarned: number;
}

export interface RoomListener {
  userId: string;
  userName: string;
  avatar: string;
  joinedAt: number;
}

export interface SeatInvite {
  roomId: string;
  seatNo: number;
  hostId: string;
  hostName: string;
  targetUserId: string;
  expiresAt: number;
}

export interface CheckoutOrderMeta {
  orderId: string;
  userId: string;
  amountPaise: number;
  inrAmount: number;
  coins: number;
  keyId: string;
  userName: string;
  userPhone?: string;
  userEmail?: string;
}

export interface MicRequestItem {
  userId: string;
  userName: string;
  avatar: string;
  requestedAt: number;
}

export const pkSessions = new Map<string, PKSession>();
export const pkRequests = new Map<string, PKRequest>();
export const pkRequestTimers = new Map<string, NodeJS.Timeout>();
export const usersByIdentifier = new Map<string, AuthUserRecord>();
export const roomSeats = new Map<string, RoomSeat[]>();
export const roomHostIds = new Map<string, string>();
export const roomListeners = new Map<string, RoomListener[]>();
export const seatInvites = new Map<string, SeatInvite>();
export const checkoutOrders = new Map<string, CheckoutOrderMeta>();
export const micRequestsByRoom = new Map<string, MicRequestItem[]>();
export const roomThemesByRoom = new Map<string, string>();
export const pendingHostDisconnectTimers = new Map<string, NodeJS.Timeout>();
export const deletingUserIds = new Set<string>();
