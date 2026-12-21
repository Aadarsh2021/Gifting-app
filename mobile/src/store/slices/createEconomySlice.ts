import {
  buyVipTierApi,
  claimVanityIdApi,
  createCpBondApi,
  equipWardrobeItemApi,
  redeemReferralApi,
} from '../../services/api';
import { AppSliceCreator, EconomySlice } from './types';

function normalizeEconomyError(error: unknown): string {
  const msg = error instanceof Error ? error.message : 'Network error';
  return msg.toLowerCase().includes('network') ? 'Network error. Check your connection.' : msg;
}

function createEconomyIdempotencyKey(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

export const createEconomySlice: AppSliceCreator<EconomySlice> = (set, get) => {
  async function equipWardrobeHelper<T extends string>(
    itemType: 'frame' | 'ride' | 'chat_bubble' | 'mic_wave',
    itemKey: T,
    ownedKey: 'ownedFrames' | 'ownedRides' | 'ownedChatBubbles' | 'ownedMicWaves',
    equippedKey: 'equippedFrame' | 'equippedRide' | 'equippedChatBubble' | 'equippedMicWave',
  ): Promise<boolean> {
    const owned = get()[ownedKey] as T[];
    const isUnlock = !owned.includes(itemKey);
    try {
      const res = await equipWardrobeItemApi(itemType, itemKey, isUnlock);
      set((state) => ({
        lastEconomyError: null,
        user: state.user ? { ...state.user, coins: res.coins } : null,
        [equippedKey]: itemKey,
        [ownedKey]: isUnlock ? [...(state[ownedKey] as T[]), itemKey] : state[ownedKey],
      }));
      return true;
    } catch (error) {
      set({ lastEconomyError: normalizeEconomyError(error) });
      console.error(`Equip ${itemType} failed`, error);
      return false;
    }
  }

  return {
    transactions: [],
    cpPartner: null,
    familyName: '',
    checkInStreak: 0,
    checkedInToday: false,
    lastCheckInDate: '',
    referralCode: '',
    redeemedReferral: false,
    strikes: 0,
    appealStatus: 'none',
    lastEconomyError: null,
    equippedFrame: 'gold',
    ownedFrames: ['gold', 'neon'],
    equippedRide: 'Neon Sports Car',
    ownedRides: ['Neon Sports Car'],
    equippedChatBubble: 'default',
    ownedChatBubbles: ['default'],
    equippedMicWave: 'aurora',
    ownedMicWaves: ['aurora'],
    setLastEconomyError: (err) => set({ lastEconomyError: err }),
    addTransaction: (tx) =>
      set((state) => ({
        transactions: [
          { ...tx, id: `tx-${Date.now()}-${Math.random()}`, time: 'Just now' },
          ...state.transactions.slice(0, 29),
        ],
      })),
    sendCpProposal: async (partner, ringName) => {
      const { user } = get();
      if (!user) return false;
      if (!partner.userId) {
        set({ lastEconomyError: 'Valid partner user ID is required for CP bond creation.' });
        return false;
      }
      try {
        const res = await createCpBondApi(
          partner.userId,
          partner.name,
          ringName,
          createEconomyIdempotencyKey('cp'),
        );
        set((state) => ({
          lastEconomyError: null,
          user: state.user ? { ...state.user, coins: res.coins } : null,
          cpPartner: {
            name: partner.name,
            avatar: partner.avatar,
            ringName,
            level: res.cp?.level ?? 1,
            cpPoints: 0,
          },
        }));
        return true;
      } catch (error) {
        set({ lastEconomyError: normalizeEconomyError(error) });
        console.error('CP proposal failed', error);
        return false;
      }
    },
    breakCpBond: () => set({ cpPartner: null }),
    buyVipTier: async (tier, days) => {
      if (!get().user) return false;
      try {
        const res = await buyVipTierApi(tier, days, createEconomyIdempotencyKey('vip'));
        set((state) => ({
          lastEconomyError: null,
          user: state.user
            ? { ...state.user, coins: res.coins, vipTier: res.vip_tier, vipDaysLeft: days }
            : null,
        }));
        return true;
      } catch (error) {
        set({ lastEconomyError: normalizeEconomyError(error) });
        console.error('VIP Purchase failed', error);
        return false;
      }
    },
    claimVanityId: async (vanityUid) => {
      if (!get().user) return false;
      try {
        const res = await claimVanityIdApi(vanityUid, createEconomyIdempotencyKey('vanity'));
        set((state) => ({
          lastEconomyError: null,
          user: state.user
            ? { ...state.user, coins: res.coins, uid: vanityUid, isVanityId: true }
            : null,
        }));
        return true;
      } catch (error) {
        set({ lastEconomyError: normalizeEconomyError(error) });
        console.error('Vanity claim failed', error);
        return false;
      }
    },
    claimDailyCheckIn: () => 0,
    redeemReferralCode: async (code) => {
      const cleaned = code.trim().toUpperCase();
      if (cleaned.length < 4) {
        set({ lastEconomyError: 'Enter a valid referral code (at least 4 characters).' });
        return false;
      }
      try {
        const res = await redeemReferralApi(cleaned);
        set((state) => ({
          lastEconomyError: null,
          user: state.user ? { ...state.user, coins: res.coins } : null,
          redeemedReferral: true,
        }));
        return true;
      } catch (error) {
        set({ lastEconomyError: normalizeEconomyError(error) });
        console.error('Referral redeem failed', error);
        return false;
      }
    },
    submitSelfieKyc: () =>
      set((state) =>
        state.user ? { user: { ...state.user, kycStatus: 'pending_review' } } : state,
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
    equipFrame: (frame) => equipWardrobeHelper('frame', frame, 'ownedFrames', 'equippedFrame'),
    equipRide: (ride) => equipWardrobeHelper('ride', ride, 'ownedRides', 'equippedRide'),
    equipChatBubble: (bubble) =>
      equipWardrobeHelper('chat_bubble', bubble, 'ownedChatBubbles', 'equippedChatBubble'),
    equipMicWave: (wave) =>
      equipWardrobeHelper('mic_wave', wave, 'ownedMicWaves', 'equippedMicWave'),
  };
};
