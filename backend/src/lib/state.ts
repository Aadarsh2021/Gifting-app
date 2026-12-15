export interface PKSession {
  roomId: string;
  mode?: 'voice' | 'video' | 'fourway';
  opponentName?: string;
  redScore: number;
  blueScore: number;
  fourWayScores: [number, number, number, number];
  endsAt: number;
  status: 'running' | 'finished';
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
