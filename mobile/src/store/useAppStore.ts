import { create } from 'zustand';

export interface UserProfile {
  id: string;
  uid: number;
  name: string;
  language: string;
  coins: number;
  points: number;
  wealthLevel: number;
  charmLevel: number;
  vipDaysLeft: number;
  isVanityId: boolean;
  kycStatus?: string;
}

interface AppState {
  user: UserProfile | null;
  activeLanguage: string;
  setActiveLanguage: (lang: string) => void;
  setUser: (user: UserProfile | null) => void;
  updateBalances: (coinsDelta: number, pointsDelta?: number) => void;
}

export const useAppStore = create<AppState>((set) => ({
  user: {
    id: 'demo-user',
    uid: 7777,
    name: 'DJ Sir',
    language: 'Hindi',
    coins: 5000,
    points: 12500,
    wealthLevel: 8,
    charmLevel: 5,
    vipDaysLeft: 30,
    isVanityId: true,
    kycStatus: 'pending',
  },
  activeLanguage: 'All',
  setActiveLanguage: (lang) => set({ activeLanguage: lang }),
  setUser: (user) => set({ user }),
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
}));
