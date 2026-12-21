import { StateCreator } from 'zustand';
import { Room } from '../../types';

export type AvatarFrameId = 'gold' | 'neon' | 'royal' | 'emerald';
export type EntryRideId =
  | 'Neon Sports Car'
  | 'Royal Carriage'
  | 'Cyber Superbike'
  | 'Golden Jet';
export type ChatBubbleId = 'default' | 'gold' | 'neon' | 'rose';
export type MicWaveId = 'aurora' | 'solar' | 'neon' | 'crimson';

export interface UserProfile {
  id: string;
  uid: number;
  name: string;
  language: string;
  city?: string;
  avatar?: string;
  gender?: 'Male' | 'Female' | 'Other';
  coins: number;
  points: number;
  wealthLevel: number;
  charmLevel: number;
  vipDaysLeft: number;
  vipTier?: number;
  isVanityId: boolean;
  kycStatus?: string;
}

export interface WalletTransaction {
  id: string;
  title: string;
  amount: string;
  kind: 'credit' | 'debit' | 'payout';
  time: string;
}

export interface CpPartner {
  name: string;
  avatar: string;
  ringName: string;
  level: number;
  cpPoints: number;
}

export interface VisitorEntry {
  name: string;
  avatar: string;
  time: string;
  source: string;
}

export interface CallsUiSlice {
  activeLanguage: string;
  appTheme: 'midnight' | 'plum' | 'obsidian' | 'rosegold';
  unreadDmCount: number;
  dmBanner: { senderId: string; senderName: string; text: string } | null;
  incomingCall: {
    callRoomId: string;
    callerUserId: string;
    callerName: string;
    callerAvatar: string;
    mode: 'voice' | 'video';
  } | null;
  activeCallSession: {
    callRoomId: string;
    partnerId: string;
    partnerName: string;
    partnerAvatar: string;
    mode: 'voice' | 'video';
  } | null;
  callStatusEvent: {
    callRoomId: string;
    status:
      | 'accepted'
      | 'rejected'
      | 'ended'
      | 'busy'
      | 'missed'
      | 'video_request'
      | 'video_accepted'
      | 'video_declined';
    at: number;
  } | null;
  soundEnabled: boolean;
  hapticsEnabled: boolean;
  notificationsEnabled: boolean;
  dmNotificationsEnabled: boolean;
  setAppTheme: (theme: 'midnight' | 'plum' | 'obsidian' | 'rosegold') => void;
  setActiveLanguage: (lang: string) => void;
  setSoundEnabled: (enabled: boolean) => void;
  setHapticsEnabled: (enabled: boolean) => void;
  setNotificationsEnabled: (enabled: boolean) => void;
  setDmNotificationsEnabled: (enabled: boolean) => void;
  setUnreadDmCount: (count: number) => void;
  setDmBanner: (banner: { senderId: string; senderName: string; text: string } | null) => void;
  setIncomingCall: (call: CallsUiSlice['incomingCall']) => void;
  setActiveCallSession: (session: CallsUiSlice['activeCallSession']) => void;
  setCallStatusEvent: (ev: CallsUiSlice['callStatusEvent']) => void;
}

export interface RoomsSlice {
  rooms: Room[];
  isRoomsLoading: boolean;
  roomsError: string | null;
  addRoom: (room: Room) => void;
  fetchRooms: () => Promise<void>;
  createRoom: (room: Omit<Room, 'id'> & { id?: string; seatCount?: number }) => Promise<Room>;
  updateRoom: (roomId: string, patch: { title?: string; category?: Room['category'] }) => Promise<void>;
  endRoom: (roomId: string) => Promise<void>;
  endMyLiveRooms: () => Promise<void>;
}

export interface SocialSlice {
  followingIds: string[];
  blockedUsers: string[];
  blockedUserIds: string[];
  visitors: VisitorEntry[];
  bio: string;
  vibeTags: string[];
  profilePhotos: string[];
  lastSocialError: string | null;
  setLastSocialError: (err: string | null) => void;
  toggleFollow: (targetId: string, targetUserId?: string) => Promise<boolean>;
  blockUser: (targetName: string, targetUserId?: string) => Promise<boolean>;
  unblockUser: (targetName: string, targetUserId?: string) => Promise<boolean>;
  reportContent: (params: {
    targetName?: string;
    targetUserId?: string;
    roomId?: string;
    reason: string;
    details?: string;
  }) => Promise<{ ok: boolean; error?: string }>;
  updateBioAndVibes: (bio: string, vibeTags: string[]) => void;
  addProfilePhoto: (uri: string) => void;
}

export interface EconomySlice {
  transactions: WalletTransaction[];
  cpPartner: CpPartner | null;
  familyName: string;
  checkInStreak: number;
  checkedInToday: boolean;
  lastCheckInDate?: string;
  referralCode: string;
  redeemedReferral: boolean;
  strikes: number;
  appealStatus: 'none' | 'submitted' | 'cleared';
  lastEconomyError: string | null;
  equippedFrame: AvatarFrameId;
  ownedFrames: AvatarFrameId[];
  equippedRide: EntryRideId;
  ownedRides: EntryRideId[];
  equippedChatBubble: ChatBubbleId;
  ownedChatBubbles: ChatBubbleId[];
  equippedMicWave: MicWaveId;
  ownedMicWaves: MicWaveId[];
  setLastEconomyError: (err: string | null) => void;
  addTransaction: (tx: Omit<WalletTransaction, 'id' | 'time'>) => void;
  sendCpProposal: (
    partner: { userId?: string; name: string; avatar: string },
    ringName: string,
  ) => Promise<boolean>;
  breakCpBond: () => void;
  buyVipTier: (tier: number, days: number) => Promise<boolean>;
  claimVanityId: (vanityUid: number) => Promise<boolean>;
  claimDailyCheckIn: () => number;
  redeemReferralCode: (code: string) => Promise<boolean>;
  submitSelfieKyc: () => void;
  submitAppeal: (reason: string) => void;
  setFamilyName: (name: string) => void;
  equipFrame: (frame: AvatarFrameId, unlockCost?: number) => Promise<boolean>;
  equipRide: (ride: EntryRideId, unlockCost?: number) => Promise<boolean>;
  equipChatBubble: (bubble: ChatBubbleId, unlockCost?: number) => Promise<boolean>;
  equipMicWave: (wave: MicWaveId, unlockCost?: number) => Promise<boolean>;
}

export interface ProfileAuthSlice {
  user: UserProfile | null;
  setUser: (user: UserProfile | null) => void;
  updateProfile: (patch: Partial<UserProfile>) => void;
  syncProfileToSupabase: (patch: Partial<UserProfile>) => Promise<void>;
  updateBalances: (coinsDelta: number, pointsDelta?: number) => void;
  setCoins: (newBalance: number) => void;
  hydrateFromSupabase: () => Promise<void>;
  logout: () => void;
}

export type AppState = CallsUiSlice & RoomsSlice & SocialSlice & EconomySlice & ProfileAuthSlice;
export type AppSliceCreator<T> = StateCreator<AppState, [], [], T>;
