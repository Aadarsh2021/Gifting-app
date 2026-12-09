import { create } from 'zustand';
import { SAMPLE_ROOMS } from '../data/catalog';
import { Room } from '../types';

export interface UserProfile {
  id: string;
  uid: number;
  name: string;
  language: string;
  city?: string;
  coins: number;
  points: number;
  wealthLevel: number;
  charmLevel: number;
  vipDaysLeft: number;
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

interface AppState {
  user: UserProfile | null;
  activeLanguage: string;
  rooms: Room[];
  followingIds: string[];
  transactions: WalletTransaction[];
  setActiveLanguage: (lang: string) => void;
  setUser: (user: UserProfile | null) => void;
  updateProfile: (patch: Partial<UserProfile>) => void;
  updateBalances: (coinsDelta: number, pointsDelta?: number) => void;
  addRoom: (room: Room) => void;
  toggleFollow: (targetId: string) => void;
  addTransaction: (tx: Omit<WalletTransaction, 'id' | 'time'>) => void;
}

export const useAppStore = create<AppState>((set) => ({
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
        { ...tx, id: `tx-${Date.now()}`, time: 'Just now' },
        ...state.transactions.slice(0, 29),
      ],
    })),
}));
