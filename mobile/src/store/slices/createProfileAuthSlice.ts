import { updateProfileApi } from '../../services/api';
import { disconnectSocket } from '../../services/socket';
import { isUuid, signOutSupabase, supabase } from '../../services/supabase';
import {
  AppSliceCreator,
  AvatarFrameId,
  ChatBubbleId,
  EntryRideId,
  MicWaveId,
  ProfileAuthSlice,
  WalletTransaction,
} from './types';

function formatRelTime(iso?: string | null): string {
  if (!iso) return 'Recent';
  const ts = new Date(iso).getTime();
  if (!Number.isFinite(ts)) return 'Recent';
  const diffMin = Math.max(0, Math.floor((Date.now() - ts) / 60000));
  if (diffMin < 1) return 'Just now';
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  return `${Math.floor(diffHr / 24)}d ago`;
}

export const createProfileAuthSlice: AppSliceCreator<ProfileAuthSlice> = (set, get) => ({
  user: null,
  setUser: (user) => set({ user }),
  updateProfile: (patch) =>
    set((state) => (state.user ? { user: { ...state.user, ...patch } } : state)),
  syncProfileToSupabase: async (patch) => {
    set((state) => (state.user ? { user: { ...state.user, ...patch } } : state));
    const currentUser = get().user;
    if (!currentUser || !isUuid(currentUser.id)) return;
    try {
      await updateProfileApi({
        name: patch.name,
        language: patch.language,
        city: patch.city,
        avatar: patch.avatar,
        gender: patch.gender,
      });
    } catch (err) {
      console.warn('[syncProfileToSupabase] API failed:', err);
    }
  },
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
  setCoins: (newBalance) =>
    set((state) =>
      state.user
        ? { user: { ...state.user, coins: Math.max(0, Math.floor(newBalance)) } }
        : state,
    ),
  hydrateFromSupabase: async () => {
    if (!supabase) return;
    try {
      const { data: sessionRes } = await supabase.auth.getSession();
      const authUser = sessionRes.session?.user;
      if (!authUser || !isUuid(authUser.id)) {
        await get().fetchRooms();
        return;
      }

      const [userRes, followsRes, blocksRes, ordersRes, payoutsRes, giftsRes] = await Promise.all([
        supabase.from('users').select('*').eq('id', authUser.id).maybeSingle(),
        supabase.from('follows').select('target_name, target_user_id').eq('follower_id', authUser.id),
        supabase.from('blocked_users').select('blocked_name, blocked_id').eq('blocker_id', authUser.id),
        supabase
          .from('coin_orders')
          .select('id, coins, inr_amount, status, created_at')
          .eq('user_id', authUser.id)
          .eq('status', 'paid')
          .order('created_at', { ascending: false })
          .limit(10),
        supabase
          .from('payout_requests')
          .select('id, upi_id, inr_amount, status, created_at')
          .eq('user_id', authUser.id)
          .order('created_at', { ascending: false })
          .limit(10),
        supabase
          .from('gift_transactions')
          .select('id, sender_id, receiver_id, coins_spent, points_credited, created_at')
          .or(`sender_id.eq.${authUser.id},receiver_id.eq.${authUser.id}`)
          .order('created_at', { ascending: false })
          .limit(10),
      ]);

      const row = userRes.data as Record<string, unknown> | null;
      if (row) {
        const vipExp = row.vip_expires_at ? new Date(String(row.vip_expires_at)).getTime() : 0;
        const vipDaysLeft =
          vipExp > Date.now() ? Math.max(1, Math.ceil((vipExp - Date.now()) / 86_400_000)) : 0;
        const wealthXp = Number(row.wealth_xp ?? 0);
        const charmXp = Number(row.charm_xp ?? 0);
        set({
          user: {
            id: String(row.id),
            uid: Number(row.uid ?? 100000),
            name: String(row.name || 'Indigo User'),
            language: String(row.language || 'Hindi'),
            city: row.city ? String(row.city) : 'Mumbai, IN',
            avatar: row.avatar_url ? String(row.avatar_url) : undefined,
            gender:
              row.gender === 'Female' || row.gender === 'Other' || row.gender === 'Male'
                ? row.gender
                : undefined,
            coins: Number(row.coins ?? 0),
            points: Number(row.points ?? 0),
            wealthLevel: Math.max(1, Math.floor(wealthXp / 1000) + 1),
            charmLevel: Math.max(1, Math.floor(charmXp / 1000) + 1),
            vipDaysLeft,
            vipTier: Number(row.vip_tier ?? (vipDaysLeft > 0 ? 4 : 0)),
            isVanityId: Boolean(row.is_vanity_id),
            kycStatus: String(row.kyc_status || 'pending'),
          },
          equippedFrame: (row.equipped_frame as AvatarFrameId) || 'gold',
          equippedRide: (row.equipped_ride as EntryRideId) || 'Neon Sports Car',
          equippedChatBubble: (row.equipped_chat_bubble as ChatBubbleId) || 'default',
          equippedMicWave: (row.equipped_mic_wave as MicWaveId) || 'aurora',
          referralCode: row.referral_code ? String(row.referral_code) : '',
        });
      }

      if (followsRes.data) {
        set({ followingIds: followsRes.data.map((f) => String(f.target_name)) });
      }

      if (blocksRes.data) {
        set({
          blockedUsers: blocksRes.data.map((b) => String(b.blocked_name)),
          blockedUserIds: blocksRes.data
            .map((b) => (b.blocked_id ? String(b.blocked_id) : ''))
            .filter(Boolean),
        });
      }

      const remoteTx: { sortAt: number; tx: WalletTransaction }[] = [];
      for (const o of ordersRes.data ?? []) {
        remoteTx.push({
          sortAt: new Date(String(o.created_at)).getTime(),
          tx: {
            id: `ord-${o.id}`,
            title: `UPI Top-Up (₹${Number(o.inr_amount)})`,
            amount: `+${Number(o.coins).toLocaleString()} Coins`,
            kind: 'credit',
            time: formatRelTime(String(o.created_at)),
          },
        });
      }
      for (const p of payoutsRes.data ?? []) {
        remoteTx.push({
          sortAt: new Date(String(p.created_at)).getTime(),
          tx: {
            id: `pay-${p.id}`,
            title: `Host Payout (${p.upi_id})`,
            amount: `₹${Number(p.inr_amount).toFixed(2)}`,
            kind: 'payout',
            time: formatRelTime(String(p.created_at)),
          },
        });
      }
      for (const g of giftsRes.data ?? []) {
        const isSender = g.sender_id === authUser.id;
        remoteTx.push({
          sortAt: new Date(String(g.created_at)).getTime(),
          tx: {
            id: `gift-${g.id}`,
            title: isSender ? 'Room Gift Sent' : 'Gift Earnings',
            amount: isSender
              ? `-${Number(g.coins_spent).toLocaleString()} Coins`
              : `+${Number(g.points_credited).toLocaleString()} Pts`,
            kind: isSender ? 'debit' : 'credit',
            time: formatRelTime(String(g.created_at)),
          },
        });
      }
      if (remoteTx.length > 0) {
        remoteTx.sort((a, b) => b.sortAt - a.sortAt);
        set({ transactions: remoteTx.slice(0, 30).map((item) => item.tx) });
      }

      const [inventoryRes, cpRes] = await Promise.all([
        supabase.from('user_inventory').select('item_type, item_key').eq('user_id', authUser.id),
        supabase
          .from('cp_bonds')
          .select('partner_id, ring_name, status')
          .eq('user_id', authUser.id)
          .eq('status', 'active')
          .maybeSingle(),
      ]);

      if (inventoryRes.data) {
        const frames = new Set<AvatarFrameId>(['gold', 'neon']);
        const rides = new Set<EntryRideId>(['Neon Sports Car']);
        const bubbles = new Set<ChatBubbleId>(['default']);
        const waves = new Set<MicWaveId>(['aurora']);

        for (const item of inventoryRes.data) {
          if (item.item_type === 'frame' && item.item_key) frames.add(item.item_key as AvatarFrameId);
          if (item.item_type === 'ride' && item.item_key) rides.add(item.item_key as EntryRideId);
          if (item.item_type === 'chat_bubble' && item.item_key) bubbles.add(item.item_key as ChatBubbleId);
          if (item.item_type === 'mic_wave' && item.item_key) waves.add(item.item_key as MicWaveId);
        }

        set({
          ownedFrames: Array.from(frames),
          ownedRides: Array.from(rides),
          ownedChatBubbles: Array.from(bubbles),
          ownedMicWaves: Array.from(waves),
        });
      }

      if (cpRes.data) {
        set({
          cpPartner: {
            name: 'CP Partner',
            avatar: `https://i.pravatar.cc/150?u=${cpRes.data.partner_id}`,
            ringName: cpRes.data.ring_name || 'Silver Promise',
            level: 1,
            cpPoints: 0,
          },
        });
      }

      await get().fetchRooms();
    } catch {
      // Graceful offline fallback
    }
  },
  logout: () => {
    disconnectSocket();
    void signOutSupabase();
    set({
      user: null,
      rooms: [],
      transactions: [],
      followingIds: [],
      blockedUsers: [],
      blockedUserIds: [],
      cpPartner: null,
      familyName: '',
      checkInStreak: 0,
      checkedInToday: false,
      lastCheckInDate: '',
      referralCode: '',
      redeemedReferral: false,
      lastEconomyError: null,
      lastSocialError: null,
      strikes: 0,
      appealStatus: 'none',
      visitors: [],
      equippedFrame: 'gold',
      ownedFrames: ['gold', 'neon'],
      equippedRide: 'Neon Sports Car',
      ownedRides: ['Neon Sports Car'],
      equippedChatBubble: 'default',
      ownedChatBubbles: ['default'],
      equippedMicWave: 'aurora',
      ownedMicWaves: ['aurora'],
      bio: 'Active Indigo voice host & party squad member.',
      vibeTags: ['Voice Host', 'PK Ready', 'Chill Squad'],
      profilePhotos: [],
    });
  },
});
