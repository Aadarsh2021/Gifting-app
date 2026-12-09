import { create } from 'zustand';
import { SAMPLE_ROOMS } from '../data/catalog';
import { Room } from '../types';

export type AvatarFrameId = 'gold' | 'neon' | 'royal' | 'emerald';
export type EntryRideId =
  | 'Neon Sports Car'
  | 'Royal Carriage'
  | 'Cyber Superbike'
  | 'Golden Jet';

export interface UserProfile {
  id: string;
  uid: number;
  name: string;
  language: string;
  city?: string;
  avatar?: string;
  gender?: 'Male' | 'Female' | 'Other';
  birthYear?: number;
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

interface AppState {
  user: UserProfile | null;
  activeLanguage: string;
  rooms: Room[];
  followingIds: string[];
  transactions: WalletTransaction[];
  cpPartner: CpPartner | null;
  familyName: string;
  checkInStreak: number;
  checkedInToday: boolean;
  referralCode: string;
  redeemedReferral: boolean;
  strikes: number;
  appealStatus: 'none' | 'submitted' | 'cleared';
  visitors: VisitorEntry[];
  equippedFrame: AvatarFrameId;
  ownedFrames: AvatarFrameId[];
  equippedRide: EntryRideId;
  ownedRides: EntryRideId[];
  profilePhotos: string[];
  setActiveLanguage: (lang: string) => void;
  setUser: (user: UserProfile | null) => void;
  updateProfile: (patch: Partial<UserProfile>) => void;
  updateBalances: (coinsDelta: number, pointsDelta?: number) => void;
  addRoom: (room: Room) => void;
  toggleFollow: (targetId: string) => void;
  addTransaction: (tx: Omit<WalletTransaction, 'id' | 'time'>) => void;
  sendCpProposal: (partner: { name: string; avatar: string }, ringName: string, cost: number) => boolean;
  breakCpBond: () => void;
  buyVipTier: (tier: number, cost: number, days: number) => boolean;
  claimVanityId: (vanityUid: number, cost: number) => boolean;
  claimDailyCheckIn: () => number;
  redeemReferralCode: (code: string) => boolean;
  submitSelfieKyc: () => void;
  submitAppeal: (reason: string) => void;
  setFamilyName: (name: string) => void;
  equipFrame: (frame: AvatarFrameId, unlockCost?: number) => boolean;
  equipRide: (ride: EntryRideId, unlockCost?: number) => boolean;
  addProfilePhoto: (uri: string) => void;
}

export const useAppStore = create<AppState>((set, get) => ({
  user: {
    id: 'demo-user',
    uid: 7777,
    name: 'DJ Sir',
    language: 'Hindi',
    city: 'Mumbai, IN',
    coins: 5000,
    points: 12500,
    wealthLevel: 8,
    charmLevel: 5,
    vipDaysLeft: 30,
    vipTier: 4,
    isVanityId: true,
    kycStatus: 'verified',
  },
  activeLanguage: 'All',
  rooms: SAMPLE_ROOMS,
  followingIds: ['Ananya', 'Kabir'],
  transactions: [
    { id: 'tx-1', title: 'Host Payout (IMPS 18s)', amount: '₹1,200', kind: 'payout', time: 'Yesterday' },
    { id: 'tx-2', title: 'Welcome Bonus Coins', amount: '+5,000 Coins', kind: 'credit', time: 'Today' },
  ],
  cpPartner: {
    name: 'Ananya',
    avatar: 'https://i.pravatar.cc/150?u=indigo-ananya',
    ringName: 'Royal Diamond Ring',
    level: 3,
    cpPoints: 1840,
  },
  familyName: 'Royal Royals',
  checkInStreak: 3,
  checkedInToday: false,
  referralCode: 'INDIGO7777',
  redeemedReferral: false,
  strikes: 0,
  appealStatus: 'none',
  visitors: [
    { name: 'Ananya', avatar: 'https://i.pravatar.cc/150?u=indigo-ananya', time: '2m ago', source: 'Voice Room' },
    { name: 'Kabir', avatar: 'https://i.pravatar.cc/150?u=indigo-kabir', time: '14m ago', source: 'PK Arena' },
    { name: 'Simran', avatar: 'https://i.pravatar.cc/150?u=indigo-simran', time: '1h ago', source: 'Moments' },
    { name: 'Riya', avatar: 'https://i.pravatar.cc/150?u=indigo-riya', time: '3h ago', source: 'Leaderboard' },
  ],
  equippedFrame: 'gold',
  ownedFrames: ['gold', 'neon'],
  equippedRide: 'Neon Sports Car',
  ownedRides: ['Neon Sports Car'],
  profilePhotos: [
    'https://picsum.photos/seed/indigo-stage-1/400/400',
    'https://picsum.photos/seed/indigo-studio-2/400/400',
    'https://picsum.photos/seed/indigo-party-3/400/400',
    'https://picsum.photos/seed/indigo-pk-4/400/400',
  ],
  setActiveLanguage: (lang) => set({ activeLanguage: lang }),
  setUser: (user) => set({ user }),
  updateProfile: (patch) =>
    set((state) => (state.user ? { user: { ...state.user, ...patch } } : state)),
  updateBalances: (coinsDelta, pointsDelta = 0) =>
    set((state) =>
      state.user
        ? {
            user: {
              ...state.user,
              coins: Math.max(0, state.user.coins + coinsDelta),
              points: Math.max(0, state.user.points + pointsDelta),
            },
          }
        : state,
    ),
  addRoom: (room) =>
    set((state) => ({
      rooms: [room, ...state.rooms.filter((r) => r.id !== room.id)],
    })),
  toggleFollow: (targetId) =>
    set((state) => ({
      followingIds: state.followingIds.includes(targetId)
        ? state.followingIds.filter((id) => id !== targetId)
        : [...state.followingIds, targetId],
    })),
  addTransaction: (tx) =>
    set((state) => ({
      transactions: [
        { ...tx, id: `tx-${Date.now()}-${Math.random()}`, time: 'Just now' },
        ...state.transactions.slice(0, 29),
      ],
    })),
  sendCpProposal: (partner, ringName, cost) => {
    const { user, updateBalances, addTransaction } = get();
    if (!user || user.coins < cost) return false;
    updateBalances(-cost, 0);
    set({
      cpPartner: {
        name: partner.name,
        avatar: partner.avatar,
        ringName,
        level: 1,
        cpPoints: cost,
      },
    });
    addTransaction({
      title: `CP Bond (${partner.name})`,
      amount: `-${cost.toLocaleString()} Coins`,
      kind: 'debit',
    });
    return true;
  },
  breakCpBond: () => set({ cpPartner: null }),
  buyVipTier: (tier, cost, days) => {
    const { user, updateBalances, addTransaction } = get();
    if (!user || user.coins < cost) return false;
    updateBalances(-cost, 0);
    set((state) =>
      state.user
        ? {
            user: {
              ...state.user,
              vipTier: tier,
              vipDaysLeft: (state.user.vipDaysLeft || 0) + days,
            },
          }
        : state,
    );
    addTransaction({
      title: `VIP Tier ${tier} (${days}d)`,
      amount: `-${cost.toLocaleString()} Coins`,
      kind: 'debit',
    });
    return true;
  },
  claimVanityId: (vanityUid, cost) => {
    const { user, updateBalances, addTransaction } = get();
    if (!user || user.coins < cost) return false;
    updateBalances(-cost, 0);
    set((state) =>
      state.user
        ? {
            user: {
              ...state.user,
              uid: vanityUid,
              isVanityId: true,
            },
          }
        : state,
    );
    addTransaction({
      title: `Vanity ID #${vanityUid}`,
      amount: `-${cost.toLocaleString()} Coins`,
      kind: 'debit',
    });
    return true;
  },
  claimDailyCheckIn: () => {
    const { checkedInToday, checkInStreak, updateBalances, addTransaction } = get();
    if (checkedInToday) return 0;
    const nextStreak = checkInStreak >= 7 ? 1 : checkInStreak + 1;
    const reward = nextStreak === 7 ? 500 : 50 * nextStreak;
    updateBalances(reward, 0);
    set({ checkInStreak: nextStreak, checkedInToday: true });
    addTransaction({
      title: `Day ${nextStreak} Check-In Bonus`,
      amount: `+${reward} Coins`,
      kind: 'credit',
    });
    return reward;
  },
  redeemReferralCode: (code) => {
    const { redeemedReferral, updateBalances, addTransaction } = get();
    const cleaned = code.trim().toUpperCase();
    if (redeemedReferral || cleaned.length < 4) return false;
    const bonus = 250;
    updateBalances(bonus, 0);
    set({ redeemedReferral: true });
    addTransaction({
      title: `Referral Bonus (${cleaned})`,
      amount: `+${bonus} Coins`,
      kind: 'credit',
    });
    return true;
  },
  submitSelfieKyc: () =>
    set((state) =>
      state.user ? { user: { ...state.user, kycStatus: 'verified' } } : state,
    ),
  submitAppeal: (reason) => {
    const { addTransaction } = get();
    if (!reason.trim()) return;
    set({ appealStatus: 'submitted' });
    addTransaction({
      title: 'Appeal Submitted (24h SLA)',
      amount: 'Under Review',
      kind: 'credit',
    });
  },
  setFamilyName: (name) => set({ familyName: name.trim() || 'Royal Royals' }),
  equipFrame: (frame, unlockCost = 0) => {
    const { ownedFrames, user, updateBalances, addTransaction } = get();
    if (ownedFrames.includes(frame)) {
      set({ equippedFrame: frame });
      return true;
    }
    if (!user || user.coins < unlockCost) return false;
    if (unlockCost > 0) {
      updateBalances(-unlockCost, 0);
      addTransaction({
        title: `Avatar Frame (${frame.toUpperCase()})`,
        amount: `-${unlockCost.toLocaleString()} Coins`,
        kind: 'debit',
      });
    }
    set({ ownedFrames: [...ownedFrames, frame], equippedFrame: frame });
    return true;
  },
  equipRide: (ride, unlockCost = 0) => {
    const { ownedRides, user, updateBalances, addTransaction } = get();
    if (ownedRides.includes(ride)) {
      set({ equippedRide: ride });
      return true;
    }
    if (!user || user.coins < unlockCost) return false;
    if (unlockCost > 0) {
      updateBalances(-unlockCost, 0);
      addTransaction({
        title: `Entry Ride (${ride})`,
        amount: `-${unlockCost.toLocaleString()} Coins`,
        kind: 'debit',
      });
    }
    set({ ownedRides: [...ownedRides, ride], equippedRide: ride });
    return true;
  },
  addProfilePhoto: (uri) =>
    set((state) => ({
      profilePhotos: [uri, ...state.profilePhotos.slice(0, 8)],
    })),
}));
