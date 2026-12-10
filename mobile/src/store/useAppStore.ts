import { create } from 'zustand';
import { SAMPLE_ROOMS } from '../data/catalog';
import { AppLanguage, Room } from '../types';
import { isUuid, supabase } from '../services/supabase';
import { notifyRoomLiveApi } from '../services/api';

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
  blockedUsers: string[];
  blockedUserIds: string[];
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
  syncProfileToSupabase: (patch: Partial<UserProfile>) => Promise<void>;
  updateBalances: (coinsDelta: number, pointsDelta?: number) => void;
  addRoom: (room: Room) => void;
  fetchRooms: () => Promise<void>;
  createRoom: (room: Room & { seatCount?: number }) => Promise<void>;
  hydrateFromSupabase: () => Promise<void>;
  toggleFollow: (targetId: string, targetUserId?: string) => void;
  blockUser: (targetName: string, targetUserId?: string) => Promise<void>;
  unblockUser: (targetName: string) => Promise<void>;
  reportContent: (params: {
    targetName?: string;
    targetUserId?: string;
    roomId?: string;
    reason: string;
    details?: string;
  }) => Promise<{ ok: boolean; error?: string }>;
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

function formatRelTime(iso?: string | null): string {
  if (!iso) return 'Recent';
  const diffMin = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 60000));
  if (diffMin < 1) return 'Just now';
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  return `${Math.floor(diffHr / 24)}d ago`;
}

const VALID_LANGUAGES: readonly AppLanguage[] = [
  'Hindi',
  'Telugu',
  'Tamil',
  'Punjabi',
  'Marathi',
  'Bengali',
  'Gujarati',
  'Kannada',
];

function mapSupabaseRoom(row: Record<string, unknown>): Room {
  const categoryRaw = String(row.category || 'Party');
  const category: Room['category'] =
    categoryRaw === 'Video' || categoryRaw === 'PK' || categoryRaw === 'Game'
      ? categoryRaw
      : 'Party';
  const layoutRaw = row.video_layout ? String(row.video_layout) : undefined;
  const videoLayout =
    layoutRaw === 'solo' || layoutRaw === 'grid' || layoutRaw === 'panel'
      ? layoutRaw
      : undefined;
  const hostAvatar = row.host_avatar ? String(row.host_avatar) : undefined;
  const langRaw = String(row.language || 'Hindi');
  const lang: AppLanguage = VALID_LANGUAGES.includes(langRaw as AppLanguage)
    ? (langRaw as AppLanguage)
    : 'Hindi';

  return {
    id: String(row.id),
    hostId: row.host_id ? String(row.host_id) : undefined,
    title: String(row.title || 'Indigo Live Room'),
    lang,
    host: String(row.host_name || 'Host'),
    listeners: Number(row.listeners_count ?? 1),
    category,
    videoLayout,
    maxSeats: Number(row.max_seats ?? 12),
    isFamilyOnly: Boolean(row.is_family_only),
    coverImage: row.cover_url ? String(row.cover_url) : undefined,
    hostAvatar,
    speakerAvatars: hostAvatar ? [hostAvatar] : undefined,
  };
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
  blockedUsers: [],
  blockedUserIds: [],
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
  syncProfileToSupabase: async (patch) => {
    set((state) => (state.user ? { user: { ...state.user, ...patch } } : state));
    const currentUser = get().user;
    if (!supabase || !currentUser || !isUuid(currentUser.id)) return;
    const dbPatch: Record<string, unknown> = {};
    if (patch.name !== undefined) dbPatch.name = patch.name;
    if (patch.language !== undefined) dbPatch.language = patch.language;
    if (patch.city !== undefined) dbPatch.city = patch.city;
    if (patch.avatar !== undefined) dbPatch.avatar_url = patch.avatar;
    if (patch.gender !== undefined) dbPatch.gender = patch.gender;
    if (Object.keys(dbPatch).length === 0) return;
    await supabase.from('users').update(dbPatch).eq('id', currentUser.id);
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
  addRoom: (room) =>
    set((state) => ({
      rooms: [room, ...state.rooms.filter((r) => r.id !== room.id)],
    })),
  fetchRooms: async () => {
    if (!supabase) return;
    try {
      const { data, error } = await supabase
        .from('rooms')
        .select('*')
        .eq('is_live', true)
        .order('listeners_count', { ascending: false })
        .limit(40);
      if (error || !data || data.length === 0) return;
      const remoteRooms = data.map((row) => mapSupabaseRoom(row as Record<string, unknown>));
      const remoteIds = new Set(remoteRooms.map((r) => r.id));
      const merged = [
        ...remoteRooms,
        ...SAMPLE_ROOMS.filter((sample) => !remoteIds.has(sample.id)),
      ];
      set({ rooms: merged });
    } catch {
      // Graceful offline fallback keeps current rooms
    }
  },
  createRoom: async (room) => {
    const currentUser = get().user;
    const hostName = room.host || currentUser?.name || 'Host';
    const hostAvatar = room.hostAvatar || currentUser?.avatar;
    const normalized: Room = {
      ...room,
      host: hostName,
      hostId: currentUser && isUuid(currentUser.id) ? currentUser.id : room.hostId,
      hostAvatar,
    };
    get().addRoom(normalized);

    if (supabase && currentUser && isUuid(currentUser.id)) {
      try {
        await supabase.from('rooms').upsert({
          id: normalized.id,
          host_id: currentUser.id,
          host_name: hostName,
          host_avatar: hostAvatar ?? null,
          title: normalized.title,
          category: normalized.category,
          language: normalized.lang,
          mode: normalized.category === 'Video' ? 'video' : 'voice',
          video_layout: normalized.videoLayout ?? null,
          max_seats: room.seatCount ?? normalized.maxSeats ?? 12,
          is_live: true,
          is_family_only: Boolean(normalized.isFamilyOnly),
          listeners_count: Math.max(1, normalized.listeners || 1),
          cover_url: normalized.coverImage ?? null,
        });
        void notifyRoomLiveApi({
          roomId: normalized.id,
          title: normalized.title,
          hostName,
        });
      } catch {
        // Offline graceful fallback
      }
    }
  },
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
            vipTier: vipDaysLeft > 0 ? 4 : undefined,
            isVanityId: Boolean(row.is_vanity_id),
            kycStatus: String(row.kyc_status || 'pending'),
          },
        });
      }

      if (followsRes.data) {
        set({
          followingIds: followsRes.data.map((f) => String(f.target_name)),
        });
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

      await get().fetchRooms();
    } catch {
      // Graceful offline fallback
    }
  },
  toggleFollow: (targetId, targetUserId) => {
    const currentlyFollowing = get().followingIds.includes(targetId);
    set((state) => ({
      followingIds: currentlyFollowing
        ? state.followingIds.filter((id) => id !== targetId)
        : [...state.followingIds, targetId],
    }));

    const currentUser = get().user;
    if (!supabase || !currentUser || !isUuid(currentUser.id)) return;
    if (currentlyFollowing) {
      void supabase
        .from('follows')
        .delete()
        .eq('follower_id', currentUser.id)
        .eq('target_name', targetId);
    } else {
      void supabase.from('follows').upsert({
        follower_id: currentUser.id,
        target_user_id: isUuid(targetUserId) ? targetUserId : null,
        target_name: targetId,
      });
    }
  },
  blockUser: async (targetName, targetUserId) => {
    const cleanName = targetName.trim();
    if (!cleanName) return;
    set((state) => ({
      blockedUsers: state.blockedUsers.includes(cleanName)
        ? state.blockedUsers
        : [...state.blockedUsers, cleanName],
      blockedUserIds:
        targetUserId && isUuid(targetUserId) && !state.blockedUserIds.includes(targetUserId)
          ? [...state.blockedUserIds, targetUserId]
          : state.blockedUserIds,
      followingIds: state.followingIds.filter((f) => f !== cleanName),
    }));

    const currentUser = get().user;
    if (!supabase || !currentUser || !isUuid(currentUser.id)) return;
    try {
      await Promise.all([
        supabase.from('blocked_users').upsert({
          blocker_id: currentUser.id,
          blocked_id: isUuid(targetUserId) ? targetUserId : null,
          blocked_name: cleanName,
        }),
        supabase
          .from('follows')
          .delete()
          .eq('follower_id', currentUser.id)
          .eq('target_name', cleanName),
      ]);
    } catch {
      // Local block still active if offline
    }
  },
  unblockUser: async (targetName) => {
    set((state) => ({
      blockedUsers: state.blockedUsers.filter((n) => n !== targetName),
    }));
    const currentUser = get().user;
    if (!supabase || !currentUser || !isUuid(currentUser.id)) return;
    await supabase
      .from('blocked_users')
      .delete()
      .eq('blocker_id', currentUser.id)
      .eq('blocked_name', targetName);
  },
  reportContent: async ({ targetName, targetUserId, roomId, reason, details }) => {
    const currentUser = get().user;
    if (!supabase || !currentUser || !isUuid(currentUser.id)) {
      return { ok: true };
    }
    try {
      const { error } = await supabase.from('reports').insert({
        reporter_id: currentUser.id,
        target_user_id: isUuid(targetUserId) ? targetUserId : null,
        target_name: targetName ?? null,
        room_id: roomId ?? null,
        reason,
        details: details?.trim() || null,
      });
      if (error) return { ok: false, error: error.message };
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : 'Report failed' };
    }
  },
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
