import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { AppLanguage, Room } from '../types';
import { isUuid, supabase } from '../services/supabase';
import { endMyLiveRoomsApi, notifyRoomLiveApi, buyVipTierApi, claimVanityIdApi, equipWardrobeItemApi, createCpBondApi, redeemReferralApi } from '../services/api';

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

interface AppState {
  user: UserProfile | null;
  activeLanguage: string;
  rooms: Room[];
  isRoomsLoading: boolean;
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
  lastEconomyError: string | null;
  visitors: VisitorEntry[];
  equippedFrame: AvatarFrameId;
  ownedFrames: AvatarFrameId[];
  equippedRide: EntryRideId;
  ownedRides: EntryRideId[];
  equippedChatBubble: ChatBubbleId;
  ownedChatBubbles: ChatBubbleId[];
  equippedMicWave: MicWaveId;
  ownedMicWaves: MicWaveId[];
  bio: string;
  vibeTags: string[];
  profilePhotos: string[];
  appTheme: 'midnight' | 'plum' | 'obsidian' | 'rosegold';
  setAppTheme: (theme: 'midnight' | 'plum' | 'obsidian' | 'rosegold') => void;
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
    status: 'accepted' | 'rejected' | 'ended' | 'video_request' | 'video_accepted' | 'video_declined';
    at: number;
  } | null;
  setUnreadDmCount: (count: number) => void;
  setDmBanner: (banner: { senderId: string; senderName: string; text: string } | null) => void;
  setIncomingCall: (
    call: {
      callRoomId: string;
      callerUserId: string;
      callerName: string;
      callerAvatar: string;
      mode: 'voice' | 'video';
    } | null,
  ) => void;
  setActiveCallSession: (
    session: {
      callRoomId: string;
      partnerId: string;
      partnerName: string;
      partnerAvatar: string;
      mode: 'voice' | 'video';
    } | null,
  ) => void;
  setCallStatusEvent: (
    ev: {
      callRoomId: string;
      status: 'accepted' | 'rejected' | 'ended' | 'video_request' | 'video_accepted' | 'video_declined';
      at: number;
    } | null,
  ) => void;
  setLastEconomyError: (err: string | null) => void;
  setActiveLanguage: (lang: string) => void;
  setUser: (user: UserProfile | null) => void;
  updateProfile: (patch: Partial<UserProfile>) => void;
  syncProfileToSupabase: (patch: Partial<UserProfile>) => Promise<void>;
  updateBalances: (coinsDelta: number, pointsDelta?: number) => void;
  setCoins: (newBalance: number) => void;
  addRoom: (room: Room) => void;
  fetchRooms: () => Promise<void>;
  createRoom: (room: Room & { seatCount?: number }) => Promise<void>;
  updateRoom: (roomId: string, patch: { title?: string; category?: Room['category'] }) => Promise<void>;
  endRoom: (roomId: string) => Promise<void>;
  endMyLiveRooms: () => Promise<void>;
  hydrateFromSupabase: () => Promise<void>;
  toggleFollow: (targetId: string, targetUserId?: string) => void;
  blockUser: (targetName: string, targetUserId?: string) => Promise<void>;
  unblockUser: (targetName: string, targetUserId?: string) => Promise<void>;
  reportContent: (params: {
    targetName?: string;
    targetUserId?: string;
    roomId?: string;
    reason: string;
    details?: string;
  }) => Promise<{ ok: boolean; error?: string }>;
  addTransaction: (tx: Omit<WalletTransaction, 'id' | 'time'>) => void;
  sendCpProposal: (partner: { userId?: string; name: string; avatar: string }, ringName: string) => Promise<boolean>;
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
  updateBioAndVibes: (bio: string, vibeTags: string[]) => void;
  addProfilePhoto: (uri: string) => void;
  logout: () => void;
}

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

export const useAppStore = create<AppState>()(
  persist(
    (set, get) => ({
      user: null,
      activeLanguage: 'All',
  rooms: [],
  isRoomsLoading: true,
  followingIds: [],
  blockedUsers: [],
  blockedUserIds: [],
  transactions: [],
  cpPartner: null,
  familyName: '',
  checkInStreak: 0,
  checkedInToday: false,
  lastCheckInDate: '',
  referralCode: 'INDIGO7777',
  redeemedReferral: false,
  strikes: 0,
  appealStatus: 'none',
  lastEconomyError: null,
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
  appTheme: 'midnight',
  setAppTheme: (theme) => set({ appTheme: theme }),
  unreadDmCount: 0,
  dmBanner: null,
  incomingCall: null,
  activeCallSession: null,
  callStatusEvent: null,
  setUnreadDmCount: (unreadDmCount) => set({ unreadDmCount }),
  setDmBanner: (dmBanner) => set({ dmBanner }),
  setIncomingCall: (incomingCall) => set({ incomingCall }),
  setActiveCallSession: (activeCallSession) => set({ activeCallSession }),
  setCallStatusEvent: (callStatusEvent) => set({ callStatusEvent }),
  setLastEconomyError: (err) => set({ lastEconomyError: err }),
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
  setCoins: (newBalance) =>
    set((state) =>
      state.user
        ? { user: { ...state.user, coins: Math.max(0, Math.floor(newBalance)) } }
        : state,
    ),
  addRoom: (room) =>
    set((state) => ({
      rooms: [room, ...state.rooms.filter((r) => r.id !== room.id)],
    })),
  fetchRooms: async () => {
    if (!supabase) {
      set({ isRoomsLoading: false });
      return;
    }
    set({ isRoomsLoading: true });
    try {
      const { data, error } = await supabase
        .from('rooms')
        .select('*')
        .eq('is_live', true)
        .order('listeners_count', { ascending: false })
        .limit(40);
      if (error || !data) return;
      const remoteRooms = data.map((row) => mapSupabaseRoom(row as Record<string, unknown>));
      set({ rooms: remoteRooms });
    } catch {
      // Graceful offline fallback keeps current rooms
    } finally {
      set({ isRoomsLoading: false });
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
          mode: normalized.category === 'Video' || normalized.category === 'Game' ? 'video' : 'voice',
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
  updateRoom: async (roomId, patch) => {
    const currentUser = get().user;
    set((state) => ({
      rooms: state.rooms.map((r) =>
        r.id === roomId
          ? {
              ...r,
              ...(patch.title !== undefined ? { title: patch.title } : {}),
              ...(patch.category !== undefined ? { category: patch.category } : {}),
            }
          : r,
      ),
    }));
    if (supabase && currentUser && isUuid(currentUser.id)) {
      const dbPatch: Record<string, unknown> = {};
      if (patch.title !== undefined) dbPatch.title = patch.title;
      if (patch.category !== undefined) {
        dbPatch.category = patch.category;
        dbPatch.mode = patch.category === 'Video' || patch.category === 'Game' ? 'video' : 'voice';
      }
      if (Object.keys(dbPatch).length > 0) {
        await supabase.from('rooms').update(dbPatch).eq('id', roomId).eq('host_id', currentUser.id);
      }
    }
  },
  endRoom: async (roomId) => {
    const currentUser = get().user;
    set((state) => ({
      rooms: state.rooms.filter((r) => r.id !== roomId),
    }));
    if (supabase && currentUser && isUuid(currentUser.id)) {
      await supabase
        .from('rooms')
        .update({ is_live: false })
        .eq('id', roomId)
        .eq('host_id', currentUser.id);
    }
  },
  endMyLiveRooms: async () => {
    const currentUser = get().user;
    if (!currentUser) return;
    set((state) => ({
      rooms: state.rooms.filter((r) => r.hostId !== currentUser.id),
    }));
    if (supabase && isUuid(currentUser.id)) {
      await supabase
        .from('rooms')
        .update({ is_live: false })
        .eq('host_id', currentUser.id)
        .eq('is_live', true);
    }
    await endMyLiveRoomsApi().catch(() => undefined);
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
            vipTier: Number(row.vip_tier ?? (vipDaysLeft > 0 ? 4 : 0)),
            isVanityId: Boolean(row.is_vanity_id),
            kycStatus: String(row.kyc_status || 'pending'),
          },
          equippedFrame: (row.equipped_frame as AvatarFrameId) || 'gold',
          equippedRide: (row.equipped_ride as EntryRideId) || 'Neon Sports Car',
          equippedChatBubble: (row.equipped_chat_bubble as ChatBubbleId) || 'default',
          equippedMicWave: (row.equipped_mic_wave as MicWaveId) || 'aurora',
          referralCode: row.referral_code ? String(row.referral_code) : get().referralCode,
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

      // Fetch user inventory and cp bond
      const [inventoryRes, cpRes] = await Promise.all([
        supabase.from('user_inventory').select('item_type, item_key').eq('user_id', authUser.id),
        supabase.from('cp_bonds').select('partner_id, ring_name, level, status').eq('user_id', authUser.id).eq('status', 'active').maybeSingle()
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
            level: cpRes.data.level || 1,
            cpPoints: 0,
          }
        });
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
  unblockUser: async (targetName, targetUserId) => {
    const cleanName = targetName.trim();
    set((state) => ({
      blockedUsers: state.blockedUsers.filter((n) => n !== cleanName),
      blockedUserIds: targetUserId
        ? state.blockedUserIds.filter((id) => id !== targetUserId)
        : state.blockedUserIds,
    }));
    const currentUser = get().user;
    if (!supabase || !currentUser || !isUuid(currentUser.id)) return;
    await supabase
      .from('blocked_users')
      .delete()
      .eq('blocker_id', currentUser.id)
      .eq('blocked_name', cleanName);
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
  sendCpProposal: async (partner, ringName) => {
    const { user } = get();
    if (!user) return false;
    if (!partner.userId) {
      console.warn('sendCpProposal requires partner.userId for server API');
      return false;
    }
    try {
      const res = await createCpBondApi(partner.userId, partner.name, ringName);
      set((state) => ({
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
      console.error('CP proposal failed', error);
      return false;
    }
  },
  breakCpBond: () => set({ cpPartner: null }),
  buyVipTier: async (tier, days) => {
    if (!get().user) return false;
    try {
      const res = await buyVipTierApi(tier, days);
      set((state) => ({
        lastEconomyError: null,
        user: state.user ? {
          ...state.user,
          coins: res.coins,
          vipTier: res.vip_tier,
          vipDaysLeft: days
        } : null
      }));
      return true;
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Network error';
      set({ lastEconomyError: msg.toLowerCase().includes('network') ? 'Network error. Check your connection.' : msg });
      console.error('VIP Purchase failed', error);
      return false;
    }
  },

  claimVanityId: async (vanityUid) => {
    if (!get().user) return false;
    try {
      const res = await claimVanityIdApi(vanityUid);
      set((state) => ({
        lastEconomyError: null,
        user: state.user ? {
          ...state.user,
          coins: res.coins,
          uid: vanityUid,
          isVanityId: true
        } : null
      }));
      return true;
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Network error';
      set({ lastEconomyError: msg.toLowerCase().includes('network') ? 'Network error. Check your connection.' : msg });
      console.error('Vanity claim failed', error);
      return false;
    }
  },
  claimDailyCheckIn: () => {
    const today = new Date().toISOString().slice(0, 10);
    const { checkedInToday, lastCheckInDate, checkInStreak, updateBalances, addTransaction } = get() as typeof get extends () => infer S ? S & { lastCheckInDate?: string } : never;
    const alreadyToday = checkedInToday && (!lastCheckInDate || lastCheckInDate === today);
    if (alreadyToday) return 0;
    const nextStreak = checkInStreak >= 7 ? 1 : checkInStreak + 1;
    const reward = nextStreak === 7 ? 500 : 50 * nextStreak;
    updateBalances(reward, 0);
    set({ checkInStreak: nextStreak, checkedInToday: true, lastCheckInDate: today } as never);
    addTransaction({
      title: `Day ${nextStreak} Check-In Bonus`,
      amount: `+${reward} Coins`,
      kind: 'credit',
    });
    return reward;
  },
  redeemReferralCode: async (code) => {
    const cleaned = code.trim().toUpperCase();
    if (cleaned.length < 4) return false;
    try {
      const res = await redeemReferralApi(cleaned);
      set((state) => ({
        user: state.user ? { ...state.user, coins: res.coins } : null,
        redeemedReferral: true,
      }));
      return true;
    } catch (error) {
      console.error('Referral redeem failed', error);
      return false;
    }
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
  equipFrame: async (frame, _unlockCost = 0) => {
    const { ownedFrames } = get();
    const isUnlock = !ownedFrames.includes(frame);
    try {
      const res = await equipWardrobeItemApi('frame', frame, isUnlock);
      set((state) => ({
        lastEconomyError: null,
        user: state.user ? { ...state.user, coins: res.coins } : null,
        equippedFrame: frame,
        ownedFrames: isUnlock ? [...state.ownedFrames, frame] : state.ownedFrames,
      }));
      return true;
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Network error';
      set({ lastEconomyError: msg.toLowerCase().includes('network') ? 'Network error. Check your connection.' : msg });
      console.error('Equip frame failed', error);
      return false;
    }
  },
  equipRide: async (ride, _unlockCost = 0) => {
    const { ownedRides } = get();
    const isUnlock = !ownedRides.includes(ride);
    try {
      const res = await equipWardrobeItemApi('ride', ride, isUnlock);
      set((state) => ({
        lastEconomyError: null,
        user: state.user ? { ...state.user, coins: res.coins } : null,
        equippedRide: ride,
        ownedRides: isUnlock ? [...state.ownedRides, ride] : state.ownedRides,
      }));
      return true;
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Network error';
      set({ lastEconomyError: msg.toLowerCase().includes('network') ? 'Network error. Check your connection.' : msg });
      console.error('Equip ride failed', error);
      return false;
    }
  },
  equipChatBubble: async (bubble, _unlockCost = 0) => {
    const { ownedChatBubbles } = get();
    const isUnlock = !ownedChatBubbles.includes(bubble);
    try {
      const res = await equipWardrobeItemApi('chat_bubble', bubble, isUnlock);
      set((state) => ({
        lastEconomyError: null,
        user: state.user ? { ...state.user, coins: res.coins } : null,
        equippedChatBubble: bubble,
        ownedChatBubbles: isUnlock ? [...state.ownedChatBubbles, bubble] : state.ownedChatBubbles,
      }));
      return true;
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Network error';
      set({ lastEconomyError: msg.toLowerCase().includes('network') ? 'Network error. Check your connection.' : msg });
      console.error('Equip bubble failed', error);
      return false;
    }
  },
  equipMicWave: async (wave, _unlockCost = 0) => {
    const { ownedMicWaves } = get();
    const isUnlock = !ownedMicWaves.includes(wave);
    try {
      const res = await equipWardrobeItemApi('mic_wave', wave, isUnlock);
      set((state) => ({
        lastEconomyError: null,
        user: state.user ? { ...state.user, coins: res.coins } : null,
        equippedMicWave: wave,
        ownedMicWaves: isUnlock ? [...state.ownedMicWaves, wave] : state.ownedMicWaves,
      }));
      return true;
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Network error';
      set({ lastEconomyError: msg.toLowerCase().includes('network') ? 'Network error. Check your connection.' : msg });
      console.error('Equip mic wave failed', error);
      return false;
    }
  },
  updateBioAndVibes: (bio, vibeTags) =>
    set({
      bio: bio.trim() || 'Active Indigo voice host & party squad member.',
      vibeTags: vibeTags.length > 0 ? vibeTags.slice(0, 5) : ['Voice Host'],
    }),
  addProfilePhoto: (uri) =>
    set((state) => ({
      profilePhotos: [uri, ...state.profilePhotos.slice(0, 8)],
    })),
  logout: () => {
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
      redeemedReferral: false,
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
  }
}),
    {
      name: 'app-storage',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (state) => ({
        user: state.user,
        appTheme: state.appTheme,
        activeLanguage: state.activeLanguage,
        followingIds: state.followingIds,
        blockedUsers: state.blockedUsers,
        blockedUserIds: state.blockedUserIds,
        cpPartner: state.cpPartner,
        familyName: state.familyName,
        checkInStreak: state.checkInStreak,
        checkedInToday: state.checkedInToday,
        redeemedReferral: state.redeemedReferral,
        equippedFrame: state.equippedFrame,
        ownedFrames: state.ownedFrames,
        equippedRide: state.equippedRide,
        ownedRides: state.ownedRides,
        equippedChatBubble: state.equippedChatBubble,
        ownedChatBubbles: state.ownedChatBubbles,
        equippedMicWave: state.equippedMicWave,
        ownedMicWaves: state.ownedMicWaves,
        bio: state.bio,
        vibeTags: state.vibeTags,
        profilePhotos: state.profilePhotos,
      }),
    }
  )
);
