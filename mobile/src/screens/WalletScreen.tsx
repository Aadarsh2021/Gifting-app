import React, { useRef, useState, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  Modal,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
  useWindowDimensions,
  RefreshControl,
  ActivityIndicator,
} from 'react-native';
import * as Haptics from 'expo-haptics';
import CachedImage from '../components/CachedImage';
import SkeletonBox from '../components/SkeletonBox';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CommonActions, useFocusEffect, useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { LinearGradient } from '../components/LinearGradient';
import AppBackground from '../components/AppBackground';
import {
  Settings,
  Coins,
  Shield,
  ShieldCheck,
  ChevronRight,
  Zap,
  Crown,
  Trash2,
  X,
  LogOut,
  History,
  UserCheck,
  Sparkles,
  Edit3,
  Copy,
  Check,
  MapPin,
  Heart,
  Gift,
  CalendarCheck,
  Camera,
  Play,
  Plus,
  Eye,
  MessageCircle,
  Radio,
  Palette,
} from 'lucide-react-native';
import { APP_THEMES, COLORS, RADIUS } from '../theme/tokens';
import {
  AvatarFrameId,
  ChatBubbleId,
  EntryRideId,
  MicWaveId,
  useAppStore,
} from '../store/useAppStore';
import { useGiftStore } from '../store/useGiftStore';
import { INDIAN_LANGUAGES } from '../data/catalog';
import { RootStackParamList } from '../navigation/RootNavigator';
import VipPerksModal from '../components/VipPerksModal';
import CoinRechargeModal from '../components/CoinRechargeModal';
import UserProfileModal, { PublicProfileData } from '../components/UserProfileModal';
import GiftAnimationOverlay from '../components/GiftAnimationOverlay';
import Gift3DArtwork from '../components/Gift3DArtwork';
import AppDialog, { AppDialogCard, AppDialogConfig } from '../components/AppDialog';
import { isUuid, supabase } from '../services/supabase';
import { getSocket } from '../services/socket';
import {
  claimDailyCheckInApi,
  claimDailyTaskApi,
  DailyTaskItem,
  deleteAccountApi,
  fetchHostStatsApi,
  fetchRewardsStatusApi,
  HostStatsSummary,
  requestUpiPayout,
  verifySelfieKycApi,
} from '../services/api';
import { pickAndUploadImage } from '../services/mediaUpload';

const FRAME_CONFIG: Record<
  AvatarFrameId,
  { name: string; cost: number; validity: string; colors: readonly [string, string, string] }
> = {
  gold: { name: 'Champagne Ring', cost: 0, validity: 'Permanent', colors: ['#FDE68A', '#E5A93C', '#F5D08A'] },
  neon: { name: 'Indigo Pulse', cost: 0, validity: 'Permanent', colors: ['#818CF8', '#EC4899', '#38BDF8'] },
  royal: { name: 'Velvet Prism', cost: 499, validity: '30d', colors: ['#8B5CF6', '#F5D08A', '#DB2777'] },
  emerald: { name: 'Emerald Aura', cost: 799, validity: '30d', colors: ['#10B981', '#3B82F6', '#34D399'] },
};

const RIDE_CONFIG: { id: EntryRideId; label: string; cost: number; validity: string; tag: string }[] = [
  { id: 'Neon Sports Car', label: 'Sports Car', cost: 0, validity: 'Permanent', tag: 'Owned' },
  { id: 'Royal Carriage', label: 'Velvet Carriage', cost: 899, validity: '30d', tag: '🪙 899' },
  { id: 'Cyber Superbike', label: 'Superbike', cost: 1299, validity: '30d', tag: '🪙 1,299' },
  { id: 'Golden Jet', label: 'Golden Jet', cost: 2499, validity: '30d', tag: '🪙 2,499' },
];

const BUBBLE_CONFIG: {
  id: ChatBubbleId;
  name: string;
  cost: number;
  validity: string;
  bg: string;
  border: string;
  accent: string;
}[] = [
  { id: 'default', name: 'Classic Glass', cost: 0, validity: 'Permanent', bg: 'rgba(255,255,255,0.08)', border: 'rgba(255,255,255,0.16)', accent: '#E2E8F0' },
  { id: 'gold', name: 'Royal Gold', cost: 299, validity: '30d', bg: 'rgba(245,208,138,0.16)', border: 'rgba(245,208,138,0.5)', accent: '#F5D08A' },
  { id: 'neon', name: 'Cyber Indigo', cost: 499, validity: '30d', bg: 'rgba(129,140,248,0.18)', border: 'rgba(129,140,248,0.55)', accent: '#A5B4FC' },
  { id: 'rose', name: 'Velvet Rose', cost: 699, validity: '30d', bg: 'rgba(251,113,133,0.18)', border: 'rgba(251,113,133,0.55)', accent: '#FDA4AF' },
];

const MIC_WAVE_CONFIG: {
  id: MicWaveId;
  name: string;
  cost: number;
  validity: string;
  color: string;
}[] = [
  { id: 'aurora', name: 'Aurora Pulse', cost: 0, validity: 'Permanent', color: '#34D399' },
  { id: 'solar', name: 'Solar Flare', cost: 399, validity: '30d', color: '#F5D08A' },
  { id: 'neon', name: 'Cyber Violet', cost: 599, validity: '30d', color: '#818CF8' },
  { id: 'crimson', name: 'PK Crimson', cost: 899, validity: '30d', color: '#FB7185' },
];

const VIBE_OPTIONS = [
  'Voice Host',
  'PK Ready',
  'Chill Squad',
  'Karaoke',
  'Late Night',
  'Ludo Pro',
  'Shayari',
];

type ProfileTab = 'Wallet' | 'Wardrobe' | 'Profile';
type WardrobeFilter = 'all' | 'owned' | 'shop';

export default function WalletScreen() {
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const scrollRef = useRef<ScrollView>(null);
  const {
    user,
    rooms,
    followingIds,
    transactions,
    cpPartner,
    familyName,
    checkInStreak,
    checkedInToday,
    referralCode,
    redeemedReferral,
    strikes,
    appealStatus,
    equippedFrame,
    ownedFrames,
    equippedRide,
    ownedRides,
    equippedChatBubble,
    ownedChatBubbles,
    equippedMicWave,
    ownedMicWaves,
    lastEconomyError,
    bio,
    vibeTags,
    profilePhotos,
    updateBalances,
    updateProfile,
    syncProfileToSupabase,
    hydrateFromSupabase,
    setUser,
    toggleFollow,
    addTransaction,
    breakCpBond,
    claimDailyCheckIn,
    redeemReferralCode,
    submitSelfieKyc,
    submitAppeal,
    equipFrame,
    equipRide,
    equipChatBubble,
    equipMicWave,
    updateBioAndVibes,
    addProfilePhoto,
    setLastEconomyError,
  } = useAppStore();
  const { triggerEntrance } = useGiftStore();

  const [activeTab, setActiveTab] = useState<ProfileTab>('Profile');
  const [vipVisible, setVipVisible] = useState(false);
  const [rechargeVisible, setRechargeVisible] = useState(false);
  const [settingsVisible, setSettingsVisible] = useState(false);
  const [editProfileVisible, setEditProfileVisible] = useState(false);
  const [themeModalVisible, setThemeModalVisible] = useState(false);
  const [txVisible, setTxVisible] = useState(false);
  const [referralVisible, setReferralVisible] = useState(false);
  const [kycVisible, setKycVisible] = useState(false);
  const [listModal, setListModal] = useState<'following' | 'rooms' | null>(null);
  const [viewedProfile, setViewedProfile] = useState<PublicProfileData | null>(null);
  const [avatarFailed, setAvatarFailed] = useState(false);
  const [copiedId, setCopiedId] = useState(false);
  const [dialog, setDialog] = useState<AppDialogConfig | null>(null);
  const [sheetDialog, setSheetDialog] = useState<AppDialogConfig | null>(null);

  const [upiId, setUpiId] = useState('');
  const [sessionLastPayout, setSessionLastPayout] = useState<string | null>(null);
  const [friendCode, setFriendCode] = useState('');
  const [appealNote, setAppealNote] = useState('');
  const [payoutBusy, setPayoutBusy] = useState(false);
  const [serverStreak, setServerStreak] = useState<number | null>(null);
  const [serverCheckedIn, setServerCheckedIn] = useState<boolean | null>(null);
  const [equippingId, setEquippingId] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const handleRefresh = useCallback(async () => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setRefreshing(true);
    try {
      await hydrateFromSupabase();
      const [res, stats] = await Promise.all([
        fetchRewardsStatusApi().catch(() => null),
        fetchHostStatsApi().catch(() => null),
      ]);
      if (res) {
        setServerStreak(res.checkInStreak);
        setServerCheckedIn(res.checkedInToday);
        setDailyTasks(res.tasks || []);
      }
      if (stats) {
        setHostStats(stats);
      }
    } finally {
      setRefreshing(false);
    }
  }, [hydrateFromSupabase]);
  const [dailyTasks, setDailyTasks] = useState<DailyTaskItem[]>([]);
  const [hostStats, setHostStats] = useState<HostStatsSummary | null>(null);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [followersCount, setFollowersCount] = useState(0);
  const [giftWallCounts, setGiftWallCounts] = useState({
    rose: 0,
    crown: 0,
    castle: 0,
    car: 0,
  });
  const [remotePhotos, setRemotePhotos] = useState<string[] | null>(null);
  const [wardrobeFilter, setWardrobeFilter] = useState<WardrobeFilter>('all');
  const [wardrobeCategory, setWardrobeCategory] = useState<'frames' | 'rides' | 'bubbles' | 'waves'>('frames');
  const [bodyWrapY, setBodyWrapY] = useState(0);
  const [earningsY, setEarningsY] = useState(0);

  // Edit profile form state
  const [draftName, setDraftName] = useState(user?.name || 'Indigo User');
  const [draftCity, setDraftCity] = useState(user?.city || 'Mumbai, IN');
  const [draftLang, setDraftLang] = useState(user?.language || 'Hindi');
  const [draftBio, setDraftBio] = useState(bio);
  const [draftVibes, setDraftVibes] = useState<string[]>(vibeTags);

  useFocusEffect(
    React.useCallback(() => {
      void hydrateFromSupabase();
      fetchRewardsStatusApi()
        .then((res) => {
          setServerStreak(res.checkInStreak);
          setServerCheckedIn(res.checkedInToday);
          setDailyTasks(res.tasks || []);
        })
        .catch(() => undefined);
      fetchHostStatsApi()
        .then((stats) => setHostStats(stats))
        .catch(() => undefined);

      const currentUserId = useAppStore.getState().user?.id;
      if (supabase && currentUserId && isUuid(currentUserId)) {
        Promise.all([
          supabase
            .from('follows')
            .select('follower_id', { count: 'exact', head: true })
            .eq('target_user_id', currentUserId),
          supabase
            .from('gift_transactions')
            .select('gift_id')
            .eq('receiver_id', currentUserId)
            .limit(300),
          supabase
            .from('moments')
            .select('media_url')
            .eq('user_id', currentUserId)
            .not('media_url', 'is', null)
            .order('created_at', { ascending: false })
            .limit(9),
        ])
          .then(([fRes, gRes, mRes]) => {
            if (typeof fRes.count === 'number') {
              setFollowersCount(fRes.count);
            }
            if (gRes.data) {
              const counts = { rose: 0, crown: 0, castle: 0, car: 0 };
              for (const row of gRes.data) {
                const gid = Number(row.gift_id);
                if (gid === 1) counts.rose += 1;
                else if (gid === 4) counts.crown += 1;
                else if (gid === 7) counts.castle += 1;
                else if (gid === 6) counts.car += 1;
              }
              setGiftWallCounts(counts);
            }
            if (mRes.data) {
              setRemotePhotos(
                mRes.data.map((r) => String(r.media_url || '')).filter(Boolean),
              );
            }
          })
          .catch(() => undefined);
      }
    }, [hydrateFromSupabase]),
  );

  const isCompact = width < 360;
  const isTablet = width >= 600;
  const horizontalPad = isTablet ? 24 : isCompact ? 14 : 16;
  const shellWidth = Math.min(width, 680);
  const innerWidth = shellWidth - horizontalPad * 2;
  // wardrobeSection has padding 14*2 + border 1*2 = 30px; wardrobeGrid gap = 8px (+ 6px safety margin)
  const wardrobeCardWidth = Math.max(120, Math.floor((innerWidth - 44) / 2));
  const photoTileSize = Math.max(82, Math.floor((innerWidth - 48) / 3));
  const modalMaxWidth = isTablet ? 560 : 500;
  const formatCompactCoins = (n: number) => {
    if (n >= 1_000_000) return `${(Math.floor(n / 100_000) / 10).toFixed(1).replace(/\.0$/, '')}M`;
    if (n >= 100_000) return `${Math.floor(n / 1_000)}K`;
    return n.toLocaleString();
  };

  const inrValue = user ? ((user.points / 10000) * 80).toFixed(2) : '0.00';
  const inrNumeric = Number(inrValue);
  const diamondsTotal = hostStats?.totalDiamonds ?? Math.floor((user?.points ?? 0));
  const wealthLv = user?.wealthLevel ?? 1;
  const charmLv = user?.charmLevel ?? 1;
  const wealthPct = Math.min(100, Math.max(12, wealthLv * 4));
  const charmPct = Math.min(100, Math.max(12, charmLv * 4));
  const displayName = user?.name || 'Indigo User';
  const vipTier = user?.vipTier ?? 0;
  const displayId = user?.uid ? String(user.uid) : '—';
  const activeFrameColors = FRAME_CONFIG[equippedFrame]?.colors ?? FRAME_CONFIG.gold.colors;
  const latestPayoutTx = transactions.find((t) => t.kind === 'payout');
  const lastPayoutText =
    sessionLastPayout ??
    (latestPayoutTx ? `Last payout: ${latestPayoutTx.amount} (${latestPayoutTx.time})` : 'No payouts yet');
  const highlightPhotos = remotePhotos !== null
    ? Array.from(new Set([...profilePhotos, ...remotePhotos])).slice(0, 9)
    : profilePhotos;
  const joinedClubRoom = familyName
    ? rooms.find((r) => (r.host || r.title) === familyName)
    : undefined;
  const giftWallItems = [
    { emoji: '🌹', name: 'Rose', count: String(giftWallCounts.rose) },
    { emoji: '👑', name: 'Crown', count: String(giftWallCounts.crown) },
    { emoji: '🏰', name: 'Castle', count: String(giftWallCounts.castle) },
    { emoji: '🏎️', name: 'Sports Car', count: String(giftWallCounts.car) },
  ];

  const openEditProfile = () => {
    setDraftName(user?.name || 'Indigo User');
    setDraftCity(user?.city || 'Mumbai, IN');
    setDraftLang(user?.language || 'Hindi');
    setDraftBio(bio);
    setDraftVibes(vibeTags);
    setEditProfileVisible(true);
  };

  const openSettings = () => {
    setSettingsVisible(true);
  };

  const saveProfile = () => {
    const cleanName = draftName.trim();
    if (cleanName.length < 2) {
      setSheetDialog({
        title: 'Invalid Name',
        message: 'Please enter at least 2 characters.',
        tone: 'danger',
        confirmLabel: 'OK',
      });
      return;
    }
    void syncProfileToSupabase({
      name: cleanName,
      city: draftCity.trim() || 'India',
      language: draftLang,
    });
    updateBioAndVibes(draftBio, draftVibes);
    setEditProfileVisible(false);
  };

  const handleCopyId = () => {
    setCopiedId(true);
    setTimeout(() => setCopiedId(false), 1800);
  };

  const resetToAuth = async () => {
    setSettingsVisible(false);
    try {
      await useAppStore.getState().endMyLiveRooms();
      getSocket().disconnect();
    } catch {
      // Ignore live room cleanup error on logout
    }
    try {
      await supabase?.auth.signOut();
    } catch {
      // Ignore signout error when offline
    }
    setUser(null);
    navigation.dispatch(
      CommonActions.reset({
        index: 0,
        routes: [{ name: 'Auth' }],
      }),
    );
  };

  const handleWithdraw = async () => {
    if (payoutBusy) return;
    if (!/^[a-zA-Z0-9._-]{2,}@[a-zA-Z]{2,}$/.test(upiId.trim())) {
      setDialog({
        title: 'Invalid UPI ID',
        message: 'Enter a valid UPI ID (e.g. name@okicici).',
        tone: 'danger',
        confirmLabel: 'OK',
      });
      return;
    }
    if ((user?.kycStatus ?? 'pending') !== 'verified') {
      setDialog({
        title: 'Selfie KYC Required',
        message: 'Complete Selfie KYC & Safety verification before withdrawing via UPI.',
        tone: 'gold',
        confirmLabel: 'OK',
      });
      return;
    }
    if (inrNumeric < 100) {
      setDialog({
        title: 'Minimum ₹100',
        message: `Current earnings: ₹${inrValue}. Earn ₹${(100 - inrNumeric).toFixed(2)} more to withdraw.`,
        tone: 'info',
        confirmLabel: 'OK',
      });
      return;
    }

    const cleanUpi = upiId.trim();
    if (user && isUuid(user.id)) {
      setPayoutBusy(true);
      try {
        const res = await requestUpiPayout(cleanUpi);
        const currentPoints = user.points ?? 0;
        const delta = (res.points ?? 0) - currentPoints;
        updateBalances(0, delta);
        addTransaction({
          title: `Host Payout (${cleanUpi})`,
          amount: `₹${Number(res.inrAmount).toFixed(2)}`,
          kind: 'payout',
        });
        setSessionLastPayout(`Last payout: ₹${Number(res.inrAmount).toFixed(2)} (${cleanUpi})`);
        setDialog({
          title: 'Payout Requested',
          message: `₹${Number(res.inrAmount).toFixed(2)} queued for IMPS transfer to ${cleanUpi}.`,
          tone: 'success',
          confirmLabel: 'Done',
        });
      } catch (err) {
        setDialog({
          title: 'Payout Failed',
          message: err instanceof Error ? err.message : 'Could not submit payout request.',
          tone: 'danger',
          confirmLabel: 'OK',
        });
      } finally {
        setPayoutBusy(false);
      }
      return;
    }

    const pointsToDeduct = user?.points ?? 0;
    updateBalances(0, -pointsToDeduct);
    addTransaction({
      title: `Host Payout (${cleanUpi})`,
      amount: `₹${inrValue}`,
      kind: 'payout',
    });
    setSessionLastPayout(`Last payout: ₹${inrValue} (${cleanUpi})`);
    setDialog({
      title: 'Payout Sent',
      message: `₹${inrValue} transferred via IMPS to ${cleanUpi}.`,
      tone: 'success',
      confirmLabel: 'Done',
    });
  };

  const performDeleteAccount = async () => {
    if (user && isUuid(user.id)) {
      try {
        await deleteAccountApi();
      } catch (err) {
        setDialog({
          title: 'Deletion Failed',
          message: err instanceof Error ? err.message : 'Could not delete account right now.',
          tone: 'danger',
          confirmLabel: 'OK',
        });
        return;
      }
    }
    await resetToAuth();
  };

  const deleteAccount = () => {
    setDialog({
      title: 'Delete Account',
      message: 'This permanently deletes your Indigo account and data. This cannot be undone.',
      tone: 'danger',
      cancelLabel: 'Cancel',
      confirmLabel: 'Delete',
      onConfirm: () => {
        void performDeleteAccount();
      },
    });
  };

  const handleSelectFrame = async (frameId: AvatarFrameId) => {
    const cfg = FRAME_CONFIG[frameId];
    const ok = await equipFrame(frameId, cfg.cost);
    if (!ok) {
      const errMsg = useAppStore.getState().lastEconomyError;
      const isNetwork = errMsg?.toLowerCase().includes('network');
      setDialog({
        title: isNetwork ? 'Connection Error' : 'Insufficient Coins',
        message: isNetwork
          ? 'Could not reach the server. Check your internet and try again.'
          : (errMsg || `Need ${cfg.cost.toLocaleString()} coins for ${cfg.name}.`),
        tone: 'danger',
        confirmLabel: 'OK',
      });
      setLastEconomyError(null);
    }
  };

  const handleSelectRide = async (rideId: EntryRideId, label: string, cost: number) => {
    const ok = await equipRide(rideId, cost);
    if (!ok) {
      const errMsg = useAppStore.getState().lastEconomyError;
      const isNetwork = errMsg?.toLowerCase().includes('network');
      setDialog({
        title: isNetwork ? 'Connection Error' : 'Insufficient Coins',
        message: isNetwork
          ? 'Could not reach the server. Check your internet and try again.'
          : (errMsg || `Need ${cost.toLocaleString()} coins for ${label}.`),
        tone: 'danger',
        confirmLabel: 'OK',
      });
      setLastEconomyError(null);
    }
  };

  const handleSelectBubble = async (bubbleId: ChatBubbleId, label: string, cost: number) => {
    const ok = await equipChatBubble(bubbleId, cost);
    if (!ok) {
      const errMsg = useAppStore.getState().lastEconomyError;
      const isNetwork = errMsg?.toLowerCase().includes('network');
      setDialog({
        title: isNetwork ? 'Connection Error' : 'Insufficient Coins',
        message: isNetwork
          ? 'Could not reach the server. Check your internet and try again.'
          : (errMsg || `Need ${cost.toLocaleString()} coins for ${label}.`),
        tone: 'danger',
        confirmLabel: 'OK',
      });
      setLastEconomyError(null);
    }
  };

  const handleSelectMicWave = async (waveId: MicWaveId, label: string, cost: number) => {
    const ok = await equipMicWave(waveId, cost);
    if (!ok) {
      const errMsg = useAppStore.getState().lastEconomyError;
      const isNetwork = errMsg?.toLowerCase().includes('network');
      setDialog({
        title: isNetwork ? 'Connection Error' : 'Insufficient Coins',
        message: isNetwork
          ? 'Could not reach the server. Check your internet and try again.'
          : (errMsg || `Need ${cost.toLocaleString()} coins for ${label}.`),
        tone: 'danger',
        confirmLabel: 'OK',
      });
      setLastEconomyError(null);
    }
  };

  const openPublicPreview = () => {
    setViewedProfile({
      userId: user?.id,
      name: displayName,
      avatar: user?.avatar,
      uid: user?.uid,
      vipLevel: vipTier,
      wealthLevel: wealthLv,
      charmLevel: charmLv,
      family: familyName || 'Independent Host',
      city: user?.city || 'Mumbai, IN',
      language: user?.language || 'Hindi',
      bio,
      followers: followersCount.toLocaleString(),
      giftsReceived: String(hostStats?.totalGiftsCount ?? 0),
      vibeTags,
      giftWall: giftWallItems,
      photos: highlightPhotos,
    });
  };

  const previewRideEntrance = () => {
    triggerEntrance({
      userName: displayName,
      vipTier,
      rideName: equippedRide,
    });
  };

  return (
    <View style={styles.screen}>
      <AppBackground />
      <ScrollView
        ref={scrollRef}
        style={styles.container}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handleRefresh}
            tintColor="#F5D08A"
            colors={['#F5D08A']}
          />
        }
        contentContainerStyle={{
          width: '100%',
          paddingTop: Math.max(insets.top + 8, 16),
          paddingBottom: Math.max(insets.bottom + 28, 36),
          gap: 14,
        }}
        showsVerticalScrollIndicator={false}
      >
        {/* Top Utility Bar */}
        <View style={[styles.topHeader, { paddingHorizontal: horizontalPad }]}>
          <TouchableOpacity style={styles.vipTopPill} onPress={() => setVipVisible(true)}>
            <Crown size={12} color="#05060A" />
            <Text style={styles.vipTopText}>VIP {vipTier}</Text>
          </TouchableOpacity>
          <View style={styles.headerBtns}>
            <TouchableOpacity
              style={styles.iconBtn}
              onPress={openPublicPreview}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              accessibilityRole="button"
              accessibilityLabel="Preview public profile"
            >
              <Eye size={16} color="#CBD5E1" />
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.iconBtn}
              onPress={() => setTxVisible(true)}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              accessibilityRole="button"
              accessibilityLabel="Transaction history"
            >
              <History size={16} color="#CBD5E1" />
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.iconBtn}
              onPress={openSettings}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              accessibilityRole="button"
              accessibilityLabel="Settings"
            >
              <Settings size={16} color="#CBD5E1" />
            </TouchableOpacity>
          </View>
        </View>

        {/* Clean Identity Block */}
        <View style={[styles.heroProfileRow, { paddingHorizontal: horizontalPad }]}>
          <TouchableOpacity
            activeOpacity={0.9}
            onPress={async () => {
              if (!user?.id || uploadingPhoto) return;
              setUploadingPhoto(true);
              const res = await pickAndUploadImage(user.id, 'avatars');
              setUploadingPhoto(false);
              if (res.url) {
                setAvatarFailed(false);
                setUser({ ...user, avatar: res.url });
                if (supabase && isUuid(user.id)) {
                  await supabase.from('users').update({ avatar_url: res.url }).eq('id', user.id);
                }
                setDialog({
                  title: 'Avatar Updated',
                  message: 'Your profile photo is now live across rooms and chat.',
                  tone: 'success',
                  confirmLabel: 'Nice',
                });
              } else if (res.error) {
                setDialog({
                  title: 'Avatar Upload',
                  message: res.error,
                  tone: 'info',
                  confirmLabel: 'OK',
                });
              }
            }}
            style={styles.avatarWrap}
          >
            <LinearGradient colors={activeFrameColors} style={styles.avatarRing}>
              <View style={styles.avatarInner}>
                {user?.avatar && !avatarFailed ? (
                  <CachedImage
                    source={user.avatar}
                    style={styles.avatarImg}
                    contentFit="cover"
                    onError={() => setAvatarFailed(true)}
                  />
                ) : (
                  <Text style={styles.avatarText}>{displayName.slice(0, 2).toUpperCase()}</Text>
                )}
              </View>
            </LinearGradient>
            <View style={styles.avatarCamBadge}>
              <Camera size={11} color="#05060A" />
            </View>
          </TouchableOpacity>

          <View style={styles.profileMeta}>
            <View style={styles.nameEditRow}>
              <Text style={[styles.profileName, isCompact && { fontSize: 19 }]} numberOfLines={1}>
                {displayName}
              </Text>
              <TouchableOpacity onPress={openEditProfile} style={styles.editPill}>
                <Edit3 size={11} color="#CBD5E1" />
                <Text style={styles.editPillText}>Edit</Text>
              </TouchableOpacity>
            </View>

            <View style={styles.profileSubRow}>
              <TouchableOpacity
                onPress={handleCopyId}
                style={styles.idPill}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              >
                <Text style={styles.idPillText}>
                  {copiedId ? `Copied #${displayId}` : `ID ${displayId}`}
                </Text>
                {copiedId ? <Check size={10} color="#F5D08A" /> : <Copy size={10} color="#F5D08A" />}
              </TouchableOpacity>
              <View style={styles.locPill}>
                <MapPin size={11} color="#64748B" />
                <Text style={styles.locationText} numberOfLines={1}>
                  {user?.language ?? 'Hindi'} · {user?.city ?? 'Mumbai, IN'}
                </Text>
              </View>
            </View>
          </View>
        </View>

        {/* Minimalist Stats Row */}
        <View style={[styles.statsBar, { marginHorizontal: horizontalPad }]}>
          <View style={styles.statCol}>
            <Text style={styles.statValue}>{followersCount.toLocaleString()}</Text>
            <Text style={styles.statLabel}>Followers</Text>
          </View>
          <View style={styles.statDivider} />
          <TouchableOpacity style={styles.statCol} onPress={() => setListModal('following')}>
            <Text style={styles.statValue}>{followingIds.length}</Text>
            <Text style={styles.statLabel}>Following</Text>
          </TouchableOpacity>
          <View style={styles.statDivider} />
          <TouchableOpacity style={styles.statCol} onPress={() => setListModal('rooms')}>
            <Text style={styles.statValue}>{rooms.length}</Text>
            <Text style={styles.statLabel}>Rooms</Text>
          </TouchableOpacity>
        </View>

        {/* Clean Underline Tabs */}
        <View style={[styles.tabBar, { paddingHorizontal: horizontalPad }]}>
          {(['Profile', 'Wallet', 'Wardrobe'] as const).map((tab) => {
            const active = activeTab === tab;
            return (
              <TouchableOpacity
                key={tab}
                onPress={() => setActiveTab(tab)}
                style={styles.tabBtn}
                activeOpacity={0.85}
              >
                <Text style={[styles.tabText, active && styles.tabTextActive]}>{tab}</Text>
                <View style={[styles.tabUnderline, !active && { opacity: 0 }]} />
              </TouchableOpacity>
            );
          })}
        </View>

        <View
          style={[styles.bodyWrap, { paddingHorizontal: horizontalPad }]}
          onLayout={(e) => setBodyWrapY(e.nativeEvent.layout.y)}
        >
          {activeTab === 'Wallet' ? (
            <>
              {/* Dual Balance Hero Strip (Coins + Recharge | Diamonds/Earnings + Withdraw) */}
              <View style={styles.heroDualRow}>
                <LinearGradient
                  colors={['#25170B', '#11131D']}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={styles.heroDualCard}
                >
                  <View style={styles.heroDualHeader}>
                    <Text style={styles.heroDualLabel}>🪙 COINS</Text>
                    <Coins size={14} color="#F5D08A" />
                  </View>
                  <Text
                    style={styles.heroDualValue}
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    minimumFontScale={0.65}
                  >
                    {(user?.coins ?? 0).toLocaleString()}
                  </Text>
                  <Text style={styles.heroDualSub} numberOfLines={1}>
                    Gifts · VIP · Games
                  </Text>
                  <TouchableOpacity activeOpacity={0.9} onPress={() => setRechargeVisible(true)}>
                    <LinearGradient
                      colors={['#FDE68A', '#E5A93C']}
                      start={{ x: 0, y: 0 }}
                      end={{ x: 1, y: 0 }}
                      style={styles.heroRechargeBtn}
                    >
                      <Text style={styles.heroRechargeText}>+ Recharge</Text>
                    </LinearGradient>
                  </TouchableOpacity>
                </LinearGradient>

                <LinearGradient
                  colors={['#0B211A', '#11131D']}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={[styles.heroDualCard, { borderColor: 'rgba(52, 211, 153, 0.28)' }]}
                >
                  <View style={styles.heroDualHeader}>
                    <Text style={[styles.heroDualLabel, { color: '#34D399' }]}>💎 EARNINGS</Text>
                    <Zap size={14} color="#34D399" />
                  </View>
                  <Text
                    style={styles.heroDualValue}
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    minimumFontScale={0.65}
                  >
                    ₹{inrValue}
                  </Text>
                  <Text style={styles.heroDualSub} numberOfLines={1}>
                    💎 {diamondsTotal.toLocaleString()} pts
                  </Text>
                  <TouchableOpacity
                    activeOpacity={0.9}
                    onPress={() =>
                      scrollRef.current?.scrollTo({
                        y: Math.max(0, bodyWrapY + earningsY - 12),
                        animated: true,
                      })
                    }
                    style={styles.heroWithdrawBtn}
                  >
                    <Text style={styles.heroWithdrawText}>Withdraw</Text>
                  </TouchableOpacity>
                </LinearGradient>
              </View>

              {/* Daily Check-in + Refer (Treasure Chest Vibe) */}
              <View style={styles.quickActionGrid}>
                <TouchableOpacity
                  activeOpacity={0.86}
                  style={[
                    styles.quickActionCard,
                    (serverCheckedIn ?? checkedInToday) && styles.quickActionDone,
                  ]}
                  onPress={async () => {
                    if (serverCheckedIn ?? checkedInToday) {
                      setDialog({
                        title: 'Already Claimed',
                        message: 'Come back tomorrow for your next check-in.',
                        tone: 'info',
                        confirmLabel: 'OK',
                      });
                      return;
                    }
                    try {
                      const res = await claimDailyCheckInApi();
                      setServerStreak(res.checkInStreak);
                      setServerCheckedIn(true);
                      if (user) {
                        setUser({ ...user, coins: res.coins });
                      }
                      addTransaction({
                        title: `Day ${res.checkInStreak} Check-In Bonus`,
                        amount: `+${res.reward} Coins`,
                        kind: 'credit',
                      });
                      setDialog({
                        title: 'Daily Check-In',
                        message: `+${res.reward} coins added (Day ${res.checkInStreak} streak).`,
                        tone: 'success',
                        confirmLabel: 'Nice',
                      });
                    } catch {
                      const earned = claimDailyCheckIn();
                      if (earned > 0) {
                        setDialog({
                          title: 'Daily Check-In',
                          message: `+${earned} coins added (Day ${checkInStreak + 1}).`,
                          tone: 'success',
                          confirmLabel: 'Nice',
                        });
                      }
                    }
                  }}
                >
                  <CalendarCheck
                    size={17}
                    color={(serverCheckedIn ?? checkedInToday) ? '#34D399' : '#F5D08A'}
                  />
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={styles.quickActionTitle} numberOfLines={1}>
                      {(serverCheckedIn ?? checkedInToday)
                        ? `Day ${serverStreak ?? checkInStreak} done`
                        : `Day ${(serverStreak ?? checkInStreak) + 1} check-in`}
                    </Text>
                    <Text style={styles.quickActionSub} numberOfLines={1}>
                      {(serverCheckedIn ?? checkedInToday)
                        ? 'Streak active'
                        : `+${Math.min(500, 50 * ((serverStreak ?? checkInStreak) + 1))} coins`}
                    </Text>
                  </View>
                </TouchableOpacity>

                <TouchableOpacity
                  activeOpacity={0.86}
                  style={styles.quickActionCard}
                  onPress={() => setReferralVisible(true)}
                >
                  <Gift size={17} color="#F5D08A" />
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={styles.quickActionTitle} numberOfLines={1}>
                      Invite &amp; earn
                    </Text>
                    <Text style={styles.quickActionSub} numberOfLines={1}>
                      {redeemedReferral ? 'Claimed' : '+250 coins'}
                    </Text>
                  </View>
                </TouchableOpacity>
              </View>

              {/* Daily Tasks (Free Coins Retention) */}
              {dailyTasks.length > 0 ? (
                <View style={styles.tasksCard}>
                  <View style={styles.earningsHeader}>
                    <Text style={styles.earningsTitle}>Daily missions</Text>
                    <Text style={styles.rateNote}>Resets daily</Text>
                  </View>
                  {dailyTasks.map((task) => (
                    <View key={task.id} style={styles.taskRow}>
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text style={styles.taskTitle} numberOfLines={1}>
                          {task.title}
                        </Text>
                        <Text style={styles.taskReward}>+{task.reward} coins</Text>
                      </View>
                      <TouchableOpacity
                        disabled={task.claimedToday}
                        onPress={async () => {
                          try {
                            const res = await claimDailyTaskApi(task.id);
                            setDailyTasks((prev) =>
                              prev.map((item) =>
                                item.id === task.id ? { ...item, claimedToday: true } : item,
                              ),
                            );
                            if (user) {
                              setUser({ ...user, coins: res.coins });
                            }
                            addTransaction({
                              title: task.title,
                              amount: `+${res.reward} Coins`,
                              kind: 'credit',
                            });
                            setDialog({
                              title: 'Mission Complete',
                              message: `+${res.reward} free coins credited!`,
                              tone: 'success',
                              confirmLabel: 'Awesome',
                            });
                          } catch (err) {
                            setDialog({
                              title: 'Mission',
                              message: err instanceof Error ? err.message : 'Try again',
                              tone: 'info',
                              confirmLabel: 'OK',
                            });
                          }
                        }}
                        style={[styles.taskClaimBtn, task.claimedToday && styles.taskClaimedBtn]}
                      >
                        <Text
                          style={[
                            styles.taskClaimText,
                            task.claimedToday && { color: '#34D399' },
                          ]}
                        >
                          {task.claimedToday ? 'Done ✓' : 'Claim'}
                        </Text>
                      </TouchableOpacity>
                    </View>
                  ))}
                </View>
              ) : null}

              {/* Host Earnings & Live Stats Summary */}
              <View
                style={styles.earningsCard}
                onLayout={(e) => setEarningsY(e.nativeEvent.layout.y)}
              >
                <View style={styles.earningsHeader}>
                  <Text style={styles.earningsTitle}>Host earnings &amp; stats</Text>
                  <Text style={styles.rateNote}>10,000 pts = ₹80</Text>
                </View>

                <Text style={styles.amountValue}>₹{inrValue}</Text>

                <View style={styles.hostStatsGrid}>
                  <View style={styles.hostStatBox}>
                    <Text style={styles.hostStatVal}>
                      {(hostStats?.todayDiamonds ?? 0).toLocaleString()}
                    </Text>
                    <Text style={styles.hostStatLabel}>Today 💎</Text>
                  </View>
                  <View style={styles.hostStatBox}>
                    <Text style={styles.hostStatVal}>{hostStats?.totalLiveMinutes ?? 0}m</Text>
                    <Text style={styles.hostStatLabel}>Live Time</Text>
                  </View>
                  <View style={styles.hostStatBox}>
                    <Text style={styles.hostStatVal}>{hostStats?.totalGiftsCount ?? 0}</Text>
                    <Text style={styles.hostStatLabel}>Gifts Rx</Text>
                  </View>
                </View>

                <View style={styles.upiInputBox}>
                  <Text style={styles.upiPrefix}>UPI</Text>
                  <TextInput
                    value={upiId}
                    onChangeText={setUpiId}
                    placeholder="name@okicici"
                    placeholderTextColor="#5C6478"
                    autoCapitalize="none"
                    style={styles.upiInput}
                  />
                </View>

                <TouchableOpacity activeOpacity={0.9} style={styles.withdrawBtn} onPress={handleWithdraw}>
                  <Zap size={16} color="#05060A" />
                  <Text style={styles.withdrawText}>Withdraw to UPI (Min ₹100)</Text>
                </TouchableOpacity>

                <TouchableOpacity style={styles.payoutFooter} onPress={() => setTxVisible(true)}>
                  <Text style={styles.payoutNote} numberOfLines={1}>
                    {lastPayoutText}
                  </Text>
                  <Text style={styles.payoutSettled}>History →</Text>
                </TouchableOpacity>
              </View>
            </>
          ) : activeTab === 'Wardrobe' ? (
            <View style={styles.wardrobeWrap}>
              {/* Competitor-Style Live Equipped Look Showcase */}
              <LinearGradient
                colors={['rgba(129,140,248,0.14)', 'rgba(245,208,138,0.08)', '#11131D']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={styles.wardrobeShowcaseCard}
              >
                <View style={styles.wardrobeShowcaseLeft}>
                  <LinearGradient colors={activeFrameColors} style={styles.wardrobeShowcaseRing}>
                    <View style={styles.wardrobeShowcaseInner}>
                      {user?.avatar && !avatarFailed ? (
                        <CachedImage source={user.avatar} style={styles.avatarImg} contentFit="cover" />
                      ) : (
                        <Text style={styles.wardrobeShowcaseInitial}>{displayName.slice(0, 2).toUpperCase()}</Text>
                      )}
                    </View>
                  </LinearGradient>
                  <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
                    <Text style={styles.wardrobeShowcaseTitle} numberOfLines={1}>
                      {FRAME_CONFIG[equippedFrame]?.name ?? 'Royal Gold'} Look
                    </Text>
                    <Text style={styles.wardrobeShowcaseSub} numberOfLines={1}>
                      Ride: {equippedRide} · Wave: {MIC_WAVE_CONFIG.find((w) => w.id === equippedMicWave)?.name ?? 'Aurora'}
                    </Text>
                  </View>
                </View>
                <TouchableOpacity style={styles.previewRideBtn} onPress={previewRideEntrance}>
                  <Play size={11} color="#05060A" />
                  <Text style={styles.previewRideText}>Preview</Text>
                </TouchableOpacity>
              </LinearGradient>

              {/* Category Sub-Tabs (Frames / Rides / Bubbles / Mic Waves) */}
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.wardrobeCatRow}
              >
                {([
                  { id: 'frames', label: 'Frames' },
                  { id: 'rides', label: 'Entry Rides' },
                  { id: 'bubbles', label: 'Bubbles' },
                  { id: 'waves', label: 'Mic Waves' },
                ] as const).map((cat) => {
                  const active = wardrobeCategory === cat.id;
                  return (
                    <TouchableOpacity
                      key={cat.id}
                      onPress={() => setWardrobeCategory(cat.id)}
                      style={[styles.wardrobeCatChip, active && styles.wardrobeCatChipActive]}
                    >
                      <Text style={[styles.wardrobeCatText, active && styles.wardrobeCatTextActive]}>
                        {cat.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>

              {/* Owned / Shop Filter + Coin Balance */}
              <View style={styles.wardrobeFilterRow}>
                <View style={styles.wardrobeFilterPills}>
                  {([
                    { id: 'all', label: 'All' },
                    { id: 'owned', label: 'Owned' },
                    { id: 'shop', label: 'Shop' },
                  ] as const).map((f) => {
                    const active = wardrobeFilter === f.id;
                    return (
                      <TouchableOpacity
                        key={f.id}
                        onPress={() => setWardrobeFilter(f.id)}
                        style={[styles.filterPill, active && styles.filterPillActive]}
                      >
                        <Text style={[styles.filterPillText, active && styles.filterPillTextActive]}>
                          {f.label}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
                <TouchableOpacity
                  style={styles.wardrobeCoinChip}
                  onPress={() => setRechargeVisible(true)}
                  activeOpacity={0.85}
                >
                  <Text style={styles.wardrobeCoinText} numberOfLines={1}>
                    🪙 {formatCompactCoins(user?.coins ?? 0)} +
                  </Text>
                </TouchableOpacity>
              </View>

              {/* Avatar Frames */}
              {wardrobeCategory === 'frames' && (() => {
                const items = (Object.keys(FRAME_CONFIG) as AvatarFrameId[]).filter((id) => {
                  const owned = ownedFrames.includes(id);
                  if (wardrobeFilter === 'owned') return owned;
                  if (wardrobeFilter === 'shop') return !owned;
                  return true;
                });
                return (
                  <View style={styles.wardrobeSection}>
                    {items.length === 0 ? (
                      <Text style={styles.wardrobeEmptyText}>
                        {wardrobeFilter === 'shop' ? 'All avatar frames owned!' : 'No frames owned yet.'}
                      </Text>
                    ) : (
                      <View style={styles.wardrobeGrid}>
                        {items.map((frameId) => {
                          const cfg = FRAME_CONFIG[frameId];
                          const owned = ownedFrames.includes(frameId);
                          const equipped = equippedFrame === frameId;
                          return (
                            <TouchableOpacity
                              key={frameId}
                              onPress={() => handleSelectFrame(frameId)}
                              style={[
                                styles.wardrobeCard,
                                { width: wardrobeCardWidth },
                                equipped && styles.wardrobeCardActive,
                              ]}
                            >
                              <View style={styles.validityBadge}>
                                <Text style={styles.validityText}>{cfg.validity}</Text>
                              </View>
                              <LinearGradient colors={cfg.colors} style={styles.framePreviewRing}>
                                <View style={styles.framePreviewCore}>
                                  {user?.avatar && !avatarFailed ? (
                                    <CachedImage source={user.avatar} style={styles.avatarImg} contentFit="cover" />
                                  ) : (
                                    <Text style={styles.framePreviewInitial}>{displayName.slice(0, 1).toUpperCase()}</Text>
                                  )}
                                </View>
                              </LinearGradient>
                              <Text style={styles.wardrobeItemName} numberOfLines={1}>
                                {cfg.name}
                              </Text>
                              <View style={[styles.wardrobePill, equipped && styles.wardrobePillEquipped]}>
                                <Text
                                  style={[
                                    styles.wardrobePillText,
                                    equipped && { color: '#05060A' },
                                  ]}
                                >
                                  {equipped ? 'Equipped' : owned ? 'Equip' : `🪙 ${cfg.cost}`}
                                </Text>
                              </View>
                            </TouchableOpacity>
                          );
                        })}
                      </View>
                    )}
                  </View>
                );
              })()}

              {/* Entry Rides */}
              {wardrobeCategory === 'rides' && (() => {
                const items = RIDE_CONFIG.filter((r) => {
                  const owned = ownedRides.includes(r.id);
                  if (wardrobeFilter === 'owned') return owned;
                  if (wardrobeFilter === 'shop') return !owned;
                  return true;
                });
                return (
                  <View style={styles.wardrobeSection}>
                    {items.length === 0 ? (
                      <Text style={styles.wardrobeEmptyText}>
                        {wardrobeFilter === 'shop' ? 'All entry rides owned!' : 'No rides owned yet.'}
                      </Text>
                    ) : (
                      <View style={styles.wardrobeGrid}>
                        {items.map((ride) => {
                          const owned = ownedRides.includes(ride.id);
                          const equipped = equippedRide === ride.id;
                          const rideGiftId =
                            ride.id === 'Golden Jet'
                              ? 8
                              : ride.id === 'Royal Carriage'
                                ? 4
                                : ride.id === 'Neon Sports Car'
                                  ? 6
                                  : null;
                          return (
                            <TouchableOpacity
                              key={ride.id}
                              onPress={() => handleSelectRide(ride.id, ride.label, ride.cost)}
                              style={[
                                styles.wardrobeCard,
                                { width: wardrobeCardWidth },
                                equipped && styles.wardrobeCardActive,
                              ]}
                            >
                              <View style={styles.validityBadge}>
                                <Text style={styles.validityText}>{ride.validity}</Text>
                              </View>
                              <View style={styles.rideIconCircle}>
                                {rideGiftId ? (
                                  <Gift3DArtwork giftId={rideGiftId} size={36} />
                                ) : (
                                  <Zap size={20} color="#38BDF8" />
                                )}
                              </View>
                              <Text style={styles.wardrobeItemName} numberOfLines={1}>
                                {ride.label}
                              </Text>
                              <View style={[styles.wardrobePill, equipped && styles.wardrobePillEquipped]}>
                                <Text
                                  style={[
                                    styles.wardrobePillText,
                                    equipped && { color: '#05060A' },
                                  ]}
                                >
                                  {equipped ? 'Active' : owned ? 'Equip' : ride.tag}
                                </Text>
                              </View>
                            </TouchableOpacity>
                          );
                        })}
                      </View>
                    )}
                  </View>
                );
              })()}

              {/* Chat Bubbles */}
              {wardrobeCategory === 'bubbles' && (() => {
                const items = BUBBLE_CONFIG.filter((b) => {
                  const owned = ownedChatBubbles.includes(b.id);
                  if (wardrobeFilter === 'owned') return owned;
                  if (wardrobeFilter === 'shop') return !owned;
                  return true;
                });
                return (
                  <View style={styles.wardrobeSection}>
                    {items.length === 0 ? (
                      <Text style={styles.wardrobeEmptyText}>
                        {wardrobeFilter === 'shop' ? 'All chat bubbles owned!' : 'No chat bubbles owned yet.'}
                      </Text>
                    ) : (
                      <View style={styles.wardrobeGrid}>
                        {items.map((bubble) => {
                          const owned = ownedChatBubbles.includes(bubble.id);
                          const equipped = equippedChatBubble === bubble.id;
                          return (
                            <TouchableOpacity
                              key={bubble.id}
                              onPress={() => handleSelectBubble(bubble.id, bubble.name, bubble.cost)}
                              style={[
                                styles.wardrobeCard,
                                { width: wardrobeCardWidth },
                                equipped && styles.wardrobeCardActive,
                              ]}
                            >
                              <View style={styles.validityBadge}>
                                <Text style={styles.validityText}>{bubble.validity}</Text>
                              </View>
                              <View
                                style={[
                                  styles.bubblePreview,
                                  { backgroundColor: bubble.bg, borderColor: bubble.border },
                                ]}
                              >
                                <Text style={[styles.bubblePreviewText, { color: bubble.accent }]}>
                                  Hey! 🎙️
                                </Text>
                              </View>
                              <Text style={styles.wardrobeItemName} numberOfLines={1}>
                                {bubble.name}
                              </Text>
                              <View style={[styles.wardrobePill, equipped && styles.wardrobePillEquipped]}>
                                <Text
                                  style={[
                                    styles.wardrobePillText,
                                    equipped && { color: '#05060A' },
                                  ]}
                                >
                                  {equipped ? 'Equipped' : owned ? 'Equip' : `🪙 ${bubble.cost}`}
                                </Text>
                              </View>
                            </TouchableOpacity>
                          );
                        })}
                      </View>
                    )}
                  </View>
                );
              })()}

              {/* Mic Waves / Seat Rings */}
              {wardrobeCategory === 'waves' && (() => {
                const items = MIC_WAVE_CONFIG.filter((w) => {
                  const owned = ownedMicWaves.includes(w.id);
                  if (wardrobeFilter === 'owned') return owned;
                  if (wardrobeFilter === 'shop') return !owned;
                  return true;
                });
                return (
                  <View style={styles.wardrobeSection}>
                    {items.length === 0 ? (
                      <Text style={styles.wardrobeEmptyText}>
                        {wardrobeFilter === 'shop' ? 'All mic waves owned!' : 'No mic waves owned yet.'}
                      </Text>
                    ) : (
                      <View style={styles.wardrobeGrid}>
                        {items.map((wave) => {
                          const owned = ownedMicWaves.includes(wave.id);
                          const equipped = equippedMicWave === wave.id;
                          return (
                            <TouchableOpacity
                              key={wave.id}
                              onPress={() => handleSelectMicWave(wave.id, wave.name, wave.cost)}
                              style={[
                                styles.wardrobeCard,
                                { width: wardrobeCardWidth },
                                equipped && styles.wardrobeCardActive,
                              ]}
                            >
                              <View style={styles.validityBadge}>
                                <Text style={styles.validityText}>{wave.validity}</Text>
                              </View>
                              <View style={[styles.waveOuterRing, { borderColor: `${wave.color}55` }]}>
                                <View style={[styles.waveInnerRing, { borderColor: wave.color }]}>
                                  <View style={[styles.waveDot, { backgroundColor: wave.color }]} />
                                </View>
                              </View>
                              <Text style={styles.wardrobeItemName} numberOfLines={1}>
                                {wave.name}
                              </Text>
                              <View style={[styles.wardrobePill, equipped && styles.wardrobePillEquipped]}>
                                <Text
                                  style={[
                                    styles.wardrobePillText,
                                    equipped && { color: '#05060A' },
                                  ]}
                                >
                                  {equipped ? 'Active' : owned ? 'Equip' : `🪙 ${wave.cost}`}
                                </Text>
                              </View>
                            </TouchableOpacity>
                          );
                        })}
                      </View>
                    )}
                  </View>
                );
              })()}
            </View>
          ) : (
            <View style={styles.galleryWrap}>
              {/* 2-Column Showcase Row (Club/Family + CP Partner) */}
              <View style={styles.showcaseRow}>
                <TouchableOpacity
                  activeOpacity={0.85}
                  style={styles.showcaseCard}
                  onPress={() => setVipVisible(true)}
                >
                  <View style={styles.showcaseTop}>
                    <View style={styles.familyBadge}>
                      <Shield size={16} color="#F5D08A" />
                    </View>
                    <ChevronRight size={15} color="#64748B" />
                  </View>
                  <Text style={styles.showcaseTitle} numberOfLines={1}>
                    {familyName || 'Join Club'}
                  </Text>
                  <Text style={styles.showcaseSub} numberOfLines={1}>
                    {familyName
                      ? joinedClubRoom
                        ? `${joinedClubRoom.listeners} live`
                        : 'Active Club'
                      : 'VIP & Squads'}
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  activeOpacity={0.85}
                  style={styles.showcaseCard}
                  onPress={() =>
                    cpPartner
                      ? setViewedProfile({ name: cpPartner.name, avatar: cpPartner.avatar })
                      : setListModal('following')
                  }
                >
                  <View style={styles.showcaseTop}>
                    <View style={styles.familyBadge}>
                      <Heart size={16} color="#FB7185" />
                    </View>
                    {cpPartner ? (
                      <TouchableOpacity
                        onPress={() =>
                          setDialog({
                            title: 'Unbind CP?',
                            message: `Remove CP bond with ${cpPartner.name}?`,
                            tone: 'danger',
                            cancelLabel: 'Cancel',
                            confirmLabel: 'Unbind',
                            onConfirm: breakCpBond,
                          })
                        }
                        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                      >
                        <Text style={styles.unbindMiniText}>Unbind</Text>
                      </TouchableOpacity>
                    ) : (
                      <ChevronRight size={15} color="#64748B" />
                    )}
                  </View>
                  <Text style={styles.showcaseTitle} numberOfLines={1}>
                    {cpPartner ? `${cpPartner.name}` : 'CP Partner'}
                  </Text>
                  <Text style={styles.showcaseSub} numberOfLines={1}>
                    {cpPartner ? `Lv.${cpPartner.level} · ${cpPartner.ringName}` : 'Tap to pair'}
                  </Text>
                </TouchableOpacity>
              </View>

              {/* Bio & Vibe Tags */}
              <View style={styles.bioCard}>
                <View style={styles.wardrobeHeaderRow}>
                  <Text style={styles.wardrobeTitle}>About &amp; Vibes</Text>
                  <TouchableOpacity style={styles.editPill} onPress={openEditProfile}>
                    <Edit3 size={11} color="#CBD5E1" />
                    <Text style={styles.editPillText}>Edit</Text>
                  </TouchableOpacity>
                </View>
                <Text style={styles.bioBodyText}>{bio}</Text>
                <View style={styles.vibeTagRow}>
                  {vibeTags.map((tag) => (
                    <View key={tag} style={styles.vibeTag}>
                      <Text style={styles.vibeTagText}>{tag}</Text>
                    </View>
                  ))}
                </View>
              </View>

              {/* Level Progress */}
              <View style={styles.xpGridRow}>
                <View style={styles.xpCard}>
                  <View style={styles.xpHeaderRow}>
                    <View style={styles.xpTitleRow}>
                      <Sparkles size={13} color="#F5D08A" />
                      <Text style={[styles.xpLabel, { color: '#F5D08A' }]}>Wealth {wealthLv}</Text>
                    </View>
                    <Text style={styles.xpPct}>{wealthPct}%</Text>
                  </View>
                  <View style={styles.track}>
                    <View style={[styles.fill, { width: `${wealthPct}%`, backgroundColor: '#F5D08A' }]} />
                  </View>
                </View>

                <View style={styles.xpCard}>
                  <View style={styles.xpHeaderRow}>
                    <View style={styles.xpTitleRow}>
                      <Crown size={13} color="#FB7185" />
                      <Text style={[styles.xpLabel, { color: '#FB7185' }]}>Charm {charmLv}</Text>
                    </View>
                    <Text style={styles.xpPct}>{charmPct}%</Text>
                  </View>
                  <View style={styles.track}>
                    <View style={[styles.fill, { width: `${charmPct}%`, backgroundColor: '#FB7185' }]} />
                  </View>
                </View>
              </View>

              {/* Gift Wall */}
              <View style={styles.giftWallCard}>
                <View style={styles.wardrobeHeaderRow}>
                  <Text style={styles.giftWallTitle}>Gift Wall</Text>
                  <Text style={styles.rateNote}>{hostStats?.totalGiftsCount ?? 0} total received</Text>
                </View>
                <View style={styles.giftWallRow}>
                  {giftWallItems.map((g) => (
                    <View key={g.name} style={styles.giftWallItem}>
                      <Text style={{ fontSize: 20 }}>{g.emoji}</Text>
                      <Text style={styles.giftWallName} numberOfLines={1}>
                        {g.name}
                      </Text>
                      <Text style={styles.giftWallCount}>x{g.count}</Text>
                    </View>
                  ))}
                </View>
              </View>

              {/* Highlights Photo Grid */}
              <View style={styles.wardrobeSection}>
                <View style={styles.wardrobeHeaderRow}>
                  <Text style={styles.wardrobeTitle}>Highlights ({highlightPhotos.length})</Text>
                  <TouchableOpacity
                    style={styles.addPhotoBtn}
                    onPress={async () => {
                      if (!user?.id || uploadingPhoto) return;
                      setUploadingPhoto(true);
                      const res = await pickAndUploadImage(user.id, 'moments');
                      setUploadingPhoto(false);
                      if (res.url) {
                        addProfilePhoto(res.url);
                        setRemotePhotos((prev) => [res.url!, ...(prev || [])]);
                        if (supabase && isUuid(user.id)) {
                          void supabase.from('moments').insert({
                            user_id: user.id,
                            author_name: displayName,
                            author_avatar: user.avatar ?? null,
                            content: 'Profile highlight photo',
                            media_url: res.url,
                            likes_count: 1,
                          });
                        }
                      } else if (res.error) {
                        setDialog({
                          title: 'Photo Upload',
                          message: res.error,
                          tone: 'info',
                          confirmLabel: 'OK',
                        });
                      }
                    }}
                  >
                    <Plus size={12} color="#05060A" />
                    <Text style={styles.addPhotoText}>{uploadingPhoto ? '...' : 'Add'}</Text>
                  </TouchableOpacity>
                </View>

                {highlightPhotos.length === 0 ? (
                  <Text style={styles.wardrobeEmptyText}>
                    No highlight photos yet — tap + Add to upload one.
                  </Text>
                ) : (
                  <View style={styles.photoGrid}>
                    {highlightPhotos.map((uri, idx) => (
                      <View
                        key={`${uri}-${idx}`}
                        style={[styles.photoTile, { width: photoTileSize, height: photoTileSize }]}
                      >
                        <CachedImage source={uri} style={styles.photoImg} contentFit="cover" />
                      </View>
                    ))}
                  </View>
                )}
              </View>
            </View>
          )}
        </View>
      </ScrollView>

      <VipPerksModal visible={vipVisible} onClose={() => setVipVisible(false)} />
      <CoinRechargeModal visible={rechargeVisible} onClose={() => setRechargeVisible(false)} />

      {/* Dedicated Edit Profile Modal */}
      <Modal
        visible={editProfileVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setEditProfileVisible(false)}
      >
        <KeyboardAvoidingView
          style={styles.backdrop}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <View
            style={[
              styles.sheet,
              {
                maxWidth: modalMaxWidth,
                maxHeight: Math.min(Math.round(height * 0.84), 560),
                paddingHorizontal: horizontalPad,
                paddingBottom: Math.max(insets.bottom + 16, 24),
              },
            ]}
          >
            <View style={styles.handle} />
            <View style={styles.sheetHeader}>
              <Text style={styles.sheetTitle}>Edit profile</Text>
              <TouchableOpacity
                onPress={() => setEditProfileVisible(false)}
                style={styles.closeBtn}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              >
                <X size={16} color={COLORS.textSecondary} />
              </TouchableOpacity>
            </View>

            <ScrollView
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              style={{ flexGrow: 0 }}
              contentContainerStyle={{ gap: 11 }}
            >
              <Text style={styles.fieldLabel}>Stage name</Text>
              <TextInput
                value={draftName}
                onChangeText={setDraftName}
                placeholder="Stage name"
                placeholderTextColor="#5C6478"
                style={styles.fieldInput}
              />

              <Text style={styles.fieldLabel}>City</Text>
              <TextInput
                value={draftCity}
                onChangeText={setDraftCity}
                placeholder="Mumbai, IN"
                placeholderTextColor="#5C6478"
                style={styles.fieldInput}
              />

              <Text style={styles.fieldLabel}>Language</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
                {INDIAN_LANGUAGES.map((lang) => {
                  const active = draftLang === lang;
                  return (
                    <TouchableOpacity
                      key={lang}
                      onPress={() => setDraftLang(lang)}
                      style={[styles.langChip, active && styles.langChipActive]}
                    >
                      <Text style={[styles.langChipText, active && { color: '#05060A' }]}>
                        {lang}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>

              <Text style={styles.fieldLabel}>Bio</Text>
              <TextInput
                value={draftBio}
                onChangeText={setDraftBio}
                placeholder="Tell people about your rooms & vibes..."
                placeholderTextColor="#5C6478"
                multiline
                maxLength={140}
                style={[styles.fieldInput, { minHeight: 68, textAlignVertical: 'top' }]}
              />

              <Text style={styles.fieldLabel}>Vibe tags (up to 5)</Text>
              <View style={styles.vibeTagRow}>
                {VIBE_OPTIONS.map((tag) => {
                  const selected = draftVibes.includes(tag);
                  return (
                    <TouchableOpacity
                      key={tag}
                      onPress={() =>
                        setDraftVibes((prev) =>
                          prev.includes(tag)
                            ? prev.filter((t) => t !== tag)
                            : prev.length < 5
                              ? [...prev, tag]
                              : prev,
                        )
                      }
                      style={[styles.langChip, selected && styles.langChipActive]}
                    >
                      <Text style={[styles.langChipText, selected && { color: '#05060A' }]}>
                        {tag}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </ScrollView>

            <TouchableOpacity style={[styles.saveBtn, { marginTop: 12 }]} onPress={saveProfile}>
              <Text style={styles.saveBtnText}>Save changes</Text>
            </TouchableOpacity>
          </View>
          {sheetDialog ? <AppDialogCard {...sheetDialog} onClose={() => setSheetDialog(null)} /> : null}
        </KeyboardAvoidingView>
      </Modal>

      {/* Dedicated App Settings Modal */}
      <Modal
        visible={settingsVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setSettingsVisible(false)}
      >
        <View style={styles.backdrop}>
          <View
            style={[
              styles.sheet,
              {
                maxWidth: modalMaxWidth,
                maxHeight: Math.min(Math.round(height * 0.8), 520),
                paddingHorizontal: horizontalPad,
                paddingBottom: Math.max(insets.bottom + 16, 24),
              },
            ]}
          >
            <View style={styles.handle} />
            <View style={styles.sheetHeader}>
              <Text style={styles.sheetTitle}>Settings</Text>
              <TouchableOpacity
                onPress={() => setSettingsVisible(false)}
                style={styles.closeBtn}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              >
                <X size={16} color={COLORS.textSecondary} />
              </TouchableOpacity>
            </View>

            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
              <View style={styles.menuCard}>
                <TouchableOpacity
                  style={styles.menuRow}
                  onPress={() => {
                    setSettingsVisible(false);
                    openEditProfile();
                  }}
                >
                  <View style={styles.menuLeft}>
                    <Edit3 size={16} color="#CBD5E1" />
                    <Text style={styles.menuTitle}>Edit Profile</Text>
                  </View>
                  <ChevronRight size={16} color="#64748B" />
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.menuRow}
                  onPress={() => {
                    setSettingsVisible(false);
                    setThemeModalVisible(true);
                  }}
                >
                  <View style={styles.menuLeft}>
                    <Palette size={16} color="#818CF8" />
                    <Text style={styles.menuTitle}>App Theme</Text>
                  </View>
                  <ChevronRight size={16} color="#64748B" />
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.menuRow}
                  onPress={() => {
                    setSettingsVisible(false);
                    setVipVisible(true);
                  }}
                >
                  <View style={styles.menuLeft}>
                    <Crown size={16} color="#F5D08A" />
                    <Text style={styles.menuTitle}>VIP &amp; Vanity ID</Text>
                  </View>
                  <View style={styles.menuRight}>
                    <Text style={styles.menuSub}>{user?.vipDaysLeft ?? 30}d left</Text>
                    <ChevronRight size={16} color="#64748B" />
                  </View>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.menuRow}
                  onPress={() => {
                    setSettingsVisible(false);
                    setKycVisible(true);
                  }}
                >
                  <View style={styles.menuLeft}>
                    <ShieldCheck size={16} color="#34D399" />
                    <Text style={styles.menuTitle}>Selfie KYC &amp; Safety</Text>
                  </View>
                  <View style={styles.menuRight}>
                    <Text style={[styles.menuSub, { color: '#34D399' }]}>
                      {user?.kycStatus === 'verified' ? 'Verified' : 'Verify'}
                    </Text>
                    <ChevronRight size={16} color="#64748B" />
                  </View>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.menuRow, { borderBottomWidth: 0 }]}
                  onPress={() => {
                    setSettingsVisible(false);
                    deleteAccount();
                  }}
                >
                  <View style={styles.menuLeft}>
                    <Trash2 size={16} color="#F87171" />
                    <Text style={[styles.menuTitle, { color: '#F87171' }]}>Delete account</Text>
                  </View>
                  <ChevronRight size={16} color="#64748B" />
                </TouchableOpacity>
              </View>

              <TouchableOpacity style={styles.logoutBtn} onPress={resetToAuth}>
                <LogOut size={15} color="#F87171" />
                <Text style={styles.logoutText}>Log out</Text>
              </TouchableOpacity>
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Transaction Ledger Modal */}
      <Modal
        visible={txVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setTxVisible(false)}
      >
        <View style={styles.backdrop}>
          <View
            style={[
              styles.sheet,
              {
                maxWidth: modalMaxWidth,
                maxHeight: Math.min(Math.round(height * 0.78), 540),
                paddingHorizontal: horizontalPad,
                paddingBottom: Math.max(insets.bottom + 16, 24),
              },
            ]}
          >
            <View style={styles.handle} />
            <View style={styles.sheetHeader}>
              <Text style={styles.sheetTitle}>History</Text>
              <TouchableOpacity
                onPress={() => setTxVisible(false)}
                style={styles.closeBtn}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              >
                <X size={16} color={COLORS.textSecondary} />
              </TouchableOpacity>
            </View>
            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
              {transactions.map((tx) => (
                <View key={tx.id} style={styles.txRow}>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={styles.txTitle} numberOfLines={1}>
                      {tx.title}
                    </Text>
                    <Text style={styles.txTime}>{tx.time}</Text>
                  </View>
                  <Text
                    style={[
                      styles.txAmt,
                      tx.kind === 'credit' && { color: '#F5D08A' },
                      tx.kind === 'payout' && { color: '#34D399' },
                      tx.kind === 'debit' && { color: '#FB7185' },
                    ]}
                  >
                    {tx.amount}
                  </Text>
                </View>
              ))}
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Following / Live Rooms Inspector Modal */}
      <Modal
        visible={!!listModal}
        transparent
        animationType="slide"
        onRequestClose={() => setListModal(null)}
      >
        <View style={styles.backdrop}>
          <View
            style={[
              styles.sheet,
              {
                maxWidth: modalMaxWidth,
                maxHeight: Math.min(Math.round(height * 0.78), 540),
                paddingHorizontal: horizontalPad,
                paddingBottom: Math.max(insets.bottom + 16, 24),
              },
            ]}
          >
            <View style={styles.handle} />
            <View style={styles.sheetHeader}>
              <Text style={styles.sheetTitle}>
                {listModal === 'following'
                  ? `Following (${followingIds.length})`
                  : `Live rooms (${rooms.length})`}
              </Text>
              <TouchableOpacity
                onPress={() => setListModal(null)}
                style={styles.closeBtn}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              >
                <X size={16} color={COLORS.textSecondary} />
              </TouchableOpacity>
            </View>
            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
              {listModal === 'following' ? (
                followingIds.length === 0 ? (
                  <Text style={styles.emptyListText}>You aren&apos;t following anyone yet.</Text>
                ) : (
                  followingIds.map((person) => (
                    <View key={person} style={styles.txRow}>
                      <TouchableOpacity
                        style={styles.personRow}
                        onPress={() => {
                          setListModal(null);
                          setViewedProfile({ name: person });
                        }}
                      >
                        <UserCheck size={16} color="#34D399" />
                        <Text style={styles.txTitle} numberOfLines={1}>
                          {person}
                        </Text>
                      </TouchableOpacity>
                      <TouchableOpacity style={styles.unfollowBtn} onPress={() => toggleFollow(person)}>
                        <Text style={styles.unfollowText}>Unfollow</Text>
                      </TouchableOpacity>
                    </View>
                  ))
                )
              ) : (
                rooms.map((rm) => (
                  <TouchableOpacity
                    key={rm.id}
                    style={styles.txRow}
                    onPress={() => {
                      setListModal(null);
                      navigation.navigate('VoiceRoom', {
                        roomId: rm.id,
                        title: rm.title,
                        hostName: rm.host,
                        category: rm.category,
                      });
                    }}
                  >
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={styles.txTitle} numberOfLines={1}>
                        {rm.title}
                      </Text>
                      <Text style={styles.txTime} numberOfLines={1}>
                        {rm.host} · {rm.lang} · {rm.listeners} listening
                      </Text>
                    </View>
                    <Text style={styles.joinLink}>Join →</Text>
                  </TouchableOpacity>
                ))
              )}
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Referral Rewards Modal */}
      <Modal
        visible={referralVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setReferralVisible(false)}
      >
        <KeyboardAvoidingView
          style={styles.backdrop}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <View
            style={[
              styles.sheet,
              {
                maxWidth: modalMaxWidth,
                maxHeight: Math.min(Math.round(height * 0.78), 460),
                paddingHorizontal: horizontalPad,
                paddingBottom: Math.max(insets.bottom + 16, 24),
              },
            ]}
          >
            <View style={styles.handle} />
            <View style={styles.sheetHeader}>
              <Text style={styles.sheetTitle}>Invite &amp; earn</Text>
              <TouchableOpacity
                onPress={() => setReferralVisible(false)}
                style={styles.closeBtn}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              >
                <X size={16} color={COLORS.textSecondary} />
              </TouchableOpacity>
            </View>

            <ScrollView
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              style={{ flexGrow: 0 }}
              contentContainerStyle={{ gap: 12 }}
            >
              <View style={styles.txRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.txTime}>Your invite code</Text>
                  <Text style={[styles.txTitle, { color: '#F5D08A', fontSize: 16 }]}>
                    {referralCode}
                  </Text>
                </View>
                <TouchableOpacity
                  style={styles.unfollowBtn}
                  onPress={() =>
                    setSheetDialog({
                      title: 'Code Ready',
                      message: `Share ${referralCode} with friends to earn +250 coins each.`,
                      tone: 'gold',
                      confirmLabel: 'Got it',
                    })
                  }
                >
                  <Text style={styles.unfollowText}>Share</Text>
                </TouchableOpacity>
              </View>

              <Text style={styles.fieldLabel}>Redeem a friend&apos;s code</Text>
              <TextInput
                value={friendCode}
                onChangeText={setFriendCode}
                placeholder="e.g. INDIGO101"
                placeholderTextColor="#5C6478"
                autoCapitalize="characters"
                style={styles.fieldInput}
              />
            </ScrollView>

            <TouchableOpacity
              style={[styles.saveBtn, redeemedReferral && { opacity: 0.55 }]}
              disabled={redeemedReferral}
              onPress={async () => {
                const ok = await redeemReferralCode(friendCode);
                if (!ok) {
                  setSheetDialog({
                    title: 'Invalid Code',
                    message: 'Enter at least 4 characters.',
                    tone: 'danger',
                    confirmLabel: 'OK',
                  });
                  return;
                }
                setReferralVisible(false);
                setDialog({
                  title: 'Bonus Added',
                  message: '+250 coins credited to your wallet.',
                  tone: 'success',
                  confirmLabel: 'Nice',
                });
              }}
            >
              <Text style={styles.saveBtnText}>
                {redeemedReferral ? 'Bonus claimed' : 'Claim +250 coins'}
              </Text>
            </TouchableOpacity>
          </View>
          {sheetDialog ? <AppDialogCard {...sheetDialog} onClose={() => setSheetDialog(null)} /> : null}
        </KeyboardAvoidingView>
      </Modal>

      {/* Selfie KYC & Safety Appeal Modal */}
      <Modal
        visible={kycVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setKycVisible(false)}
      >
        <KeyboardAvoidingView
          style={styles.backdrop}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <View
            style={[
              styles.sheet,
              {
                maxWidth: modalMaxWidth,
                maxHeight: Math.min(Math.round(height * 0.82), 520),
                paddingHorizontal: horizontalPad,
                paddingBottom: Math.max(insets.bottom + 16, 24),
              },
            ]}
          >
            <View style={styles.handle} />
            <View style={styles.sheetHeader}>
              <Text style={styles.sheetTitle}>KYC &amp; Safety</Text>
              <TouchableOpacity
                onPress={() => setKycVisible(false)}
                style={styles.closeBtn}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              >
                <X size={16} color={COLORS.textSecondary} />
              </TouchableOpacity>
            </View>

            <ScrollView
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              style={{ flexGrow: 0 }}
              contentContainerStyle={{ gap: 11 }}
            >
              <View style={styles.txRow}>
                <Camera size={18} color="#34D399" />
                <View style={{ flex: 1 }}>
                  <Text style={styles.txTitle}>
                    Selfie verification · {user?.kycStatus === 'verified' ? 'Verified' : 'Pending'}
                  </Text>
                  <Text style={styles.txTime}>Required for UPI payouts</Text>
                </View>
                {user?.kycStatus !== 'verified' ? (
                  <TouchableOpacity
                    style={styles.unfollowBtn}
                    onPress={async () => {
                      if (user && isUuid(user.id)) {
                        try {
                          const res = await verifySelfieKycApi();
                          updateProfile({ kycStatus: res.kycStatus });
                          setSheetDialog({
                            title: res.kycStatus === 'verified' ? 'Verified' : 'Submitted',
                            message:
                              res.kycStatus === 'verified'
                                ? 'Selfie verification complete.'
                                : 'Selfie KYC submitted for review.',
                            tone: res.kycStatus === 'verified' ? 'success' : 'info',
                            confirmLabel: 'Done',
                          });
                          return;
                        } catch (err) {
                          setSheetDialog({
                            title: 'Verification Failed',
                            message:
                              err instanceof Error ? err.message : 'Could not verify KYC right now.',
                            tone: 'danger',
                            confirmLabel: 'OK',
                          });
                          return;
                        }
                      }
                      submitSelfieKyc();
                      setSheetDialog({
                        title: 'Verified',
                        message: 'Selfie verification complete.',
                        tone: 'success',
                        confirmLabel: 'Done',
                      });
                    }}
                  >
                    <Text style={styles.joinLink}>Verify</Text>
                  </TouchableOpacity>
                ) : null}
              </View>

              <View style={styles.txRow}>
                <ShieldCheck size={18} color="#F5D08A" />
                <View style={{ flex: 1 }}>
                  <Text style={styles.txTitle}>Account strikes · {strikes}/3</Text>
                  <Text style={styles.txTime}>Appeal any moderation decision</Text>
                </View>
              </View>

              <Text style={styles.fieldLabel}>Submit appeal</Text>
              <TextInput
                value={appealNote}
                onChangeText={setAppealNote}
                placeholder="Describe what happened..."
                placeholderTextColor="#5C6478"
                style={styles.fieldInput}
              />
            </ScrollView>

            <TouchableOpacity
              style={styles.saveBtn}
              onPress={() => {
                if (!appealNote.trim()) {
                  setSheetDialog({
                    title: 'Enter Details',
                    message: 'Please describe your appeal reason.',
                    tone: 'danger',
                    confirmLabel: 'OK',
                  });
                  return;
                }
                submitAppeal(appealNote);
                setAppealNote('');
                setKycVisible(false);
                setDialog({
                  title: 'Appeal Submitted',
                  message: 'We will review it within 24 hours.',
                  tone: 'success',
                  confirmLabel: 'Done',
                });
              }}
            >
              <Text style={styles.saveBtnText}>
                {appealStatus === 'submitted' ? 'Appeal in review' : 'Submit appeal'}
              </Text>
            </TouchableOpacity>
          </View>
          {sheetDialog ? <AppDialogCard {...sheetDialog} onClose={() => setSheetDialog(null)} /> : null}
        </KeyboardAvoidingView>
      </Modal>

      <UserProfileModal
        visible={!!viewedProfile}
        profile={viewedProfile}
        onClose={() => setViewedProfile(null)}
      />
      <AppDialog dialog={dialog} onClose={() => setDialog(null)} />
      <GiftAnimationOverlay />
      <ThemeChooserModal visible={themeModalVisible} onClose={() => setThemeModalVisible(false)} />
    </View>
  );
}

function ThemeChooserModal({
  visible,
  onClose,
}: {
  visible: boolean;
  onClose: () => void;
}) {
  const insets = useSafeAreaInsets();
  const { height, width } = useWindowDimensions();
  const isCompact = width < 360;
  const { appTheme, setAppTheme } = useAppStore();

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <TouchableOpacity style={StyleSheet.absoluteFillObject} activeOpacity={1} onPress={onClose} />
        <View
          style={[
            styles.sheet,
            {
              paddingHorizontal: isCompact ? 16 : 20,
              paddingBottom: Math.max(insets.bottom + 16, 24),
            },
          ]}
        >
          <View style={styles.handle} />
          <Text style={[styles.sheetTitle, { marginBottom: 20, marginTop: 10, textAlign: 'center' }]}>Choose App Theme</Text>
          <Text style={{ color: '#94A3B8', textAlign: 'center', marginBottom: 24, fontSize: 13 }}>Change the entire look and feel of the app.</Text>

          <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 16 }}>
            {Object.entries(APP_THEMES).map(([key, themeDef]) => {
              const isActive = appTheme === key;
              return (
                <TouchableOpacity
                  key={key}
                  onPress={() => {
                    setAppTheme(key as any);
                  }}
                  activeOpacity={0.8}
                  style={{
                    width: '45%',
                    backgroundColor: '#11131D',
                    borderRadius: 16,
                    padding: 16,
                    alignItems: 'center',
                    borderWidth: 2,
                    borderColor: isActive ? '#F5D08A' : 'transparent'
                  }}
                >
                  <LinearGradient
                    colors={themeDef.gradient as any}
                    style={{ width: 48, height: 48, borderRadius: 24, marginBottom: 12, borderWidth: 1, borderColor: 'rgba(255,255,255,0.2)' }}
                  />
                  <Text style={{ color: isActive ? '#F5D08A' : '#F8FAFC', fontSize: 13, fontWeight: '700', textAlign: 'center' }}>
                    {themeDef.name}
                  </Text>
                  {isActive && <Text style={{ color: '#F5D08A', fontSize: 12, marginTop: 4 }}>✓ Active</Text>}
                </TouchableOpacity>
              );
            })}
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#05060A' },
  container: { flex: 1, width: '100%', maxWidth: 680, alignSelf: 'center' },
  topHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  vipTopPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#F5D08A',
    paddingHorizontal: 11,
    paddingVertical: 5.5,
    borderRadius: RADIUS.full,
  },
  vipTopText: { color: '#05060A', fontSize: 11.5, fontWeight: '800' },
  headerBtns: { flexDirection: 'row', gap: 8 },
  iconBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#11131D',
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroProfileRow: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  avatarWrap: { width: 72, height: 72, alignItems: 'center', justifyContent: 'center' },
  avatarRing: { width: 72, height: 72, borderRadius: 36, padding: 2.5, alignItems: 'center', justifyContent: 'center' },
  avatarInner: {
    width: '100%',
    height: '100%',
    borderRadius: 34,
    backgroundColor: '#171A26',
    borderWidth: 2,
    borderColor: '#05060A',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  avatarImg: { width: '100%', height: '100%' },
  avatarText: { color: '#F8FAFC', fontSize: 21, fontWeight: '800' },
  profileMeta: { flex: 1, gap: 6, minWidth: 0 },
  nameEditRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  profileName: { color: '#F8FAFC', fontSize: 22, fontWeight: '800', letterSpacing: -0.4, flexShrink: 1 },
  editPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#11131D',
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: RADIUS.full,
  },
  editPillText: { color: '#CBD5E1', fontSize: 11, fontWeight: '600' },
  profileSubRow: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  idPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#11131D',
    paddingHorizontal: 9,
    paddingVertical: 3.5,
    borderRadius: RADIUS.full,
  },
  idPillText: { color: '#F5D08A', fontSize: 11, fontWeight: '700' },
  locPill: { flexDirection: 'row', alignItems: 'center', gap: 4, flexShrink: 1 },
  locationText: { color: '#64748B', fontSize: 12, fontWeight: '500' },
  statsBar: {
    flexDirection: 'row',
    backgroundColor: '#0D0F18',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.06)',
    paddingVertical: 12,
    alignItems: 'center',
  },
  statCol: { flex: 1, alignItems: 'center' },
  statValue: { color: '#F8FAFC', fontSize: 16.5, fontWeight: '800' },
  statLabel: { color: '#64748B', fontSize: 11, marginTop: 2, fontWeight: '500' },
  statDivider: { width: 1, height: 24, backgroundColor: 'rgba(255,255,255,0.07)' },
  tabBar: {
    flexDirection: 'row',
    gap: 24,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.06)',
  },
  tabBtn: { paddingTop: 4, alignItems: 'center' },
  tabText: { color: '#64748B', fontSize: 14.5, fontWeight: '600' },
  tabTextActive: { color: '#F8FAFC', fontWeight: '700' },
  tabUnderline: {
    marginTop: 7,
    height: 2.5,
    width: '100%',
    borderRadius: 2,
    backgroundColor: '#F5D08A',
  },
  bodyWrap: { gap: 13, width: '100%' },
  quickActionGrid: { flexDirection: 'row', gap: 12 },
  quickActionCard: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#11131D',
    padding: 16,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
  },
  quickActionDone: { backgroundColor: 'rgba(52, 211, 153, 0.05)', borderColor: 'rgba(52, 211, 153, 0.2)' },
  quickActionTitle: { color: '#F8FAFC', fontSize: 13.5, fontWeight: '800' },
  quickActionSub: { color: '#94A3B8', fontSize: 11.5, fontWeight: '600', marginTop: 2 },
  earningsCard: {
    backgroundColor: '#11131D',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.07)',
    padding: 18,
    gap: 12,
  },
  earningsHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  earningsTitle: { color: '#94A3B8', fontSize: 12.5, fontWeight: '600' },
  rateNote: { color: '#64748B', fontSize: 11.5, fontWeight: '500' },
  amountValue: { color: '#F8FAFC', fontSize: 28, fontWeight: '800', letterSpacing: -0.5 },
  upiInputBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#171A26',
    borderRadius: 14,
    paddingHorizontal: 13,
    paddingVertical: 11,
  },
  upiPrefix: { color: '#64748B', fontSize: 12, fontWeight: '700' },
  upiInput: { flex: 1, color: '#F8FAFC', fontSize: 13.5, fontWeight: '600', padding: 0 },
  withdrawBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    backgroundColor: '#34D399',
    paddingVertical: 13,
    borderRadius: RADIUS.full,
  },
  withdrawText: { color: '#05060A', fontSize: 13.5, fontWeight: '800' },
  payoutFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.06)',
    gap: 8,
  },
  payoutNote: { color: '#64748B', fontSize: 12, flex: 1 },
  payoutSettled: { color: '#F5D08A', fontSize: 12, fontWeight: '700' },
  menuCard: {
    backgroundColor: '#11131D',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.06)',
    paddingHorizontal: 16,
  },
  menuRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 15,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.05)',
  },
  menuLeft: { flexDirection: 'row', alignItems: 'center', gap: 11 },
  menuTitle: { color: '#F8FAFC', fontSize: 14, fontWeight: '600' },
  menuRight: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  menuSub: { color: '#64748B', fontSize: 12, fontWeight: '600' },
  wardrobeWrap: { gap: 14, width: '100%' },
  wardrobeSection: {
    width: '100%',
    backgroundColor: '#11131D',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.06)',
    padding: 14,
    gap: 12,
    overflow: 'hidden',
  },
  wardrobeHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  wardrobeTitle: { color: '#F8FAFC', fontSize: 14.5, fontWeight: '700' },
  previewRideBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#F5D08A',
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: RADIUS.full,
  },
  previewRideText: { color: '#05060A', fontSize: 11.5, fontWeight: '800' },
  wardrobeGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, width: '100%' },
  wardrobeCard: {
    position: 'relative',
    backgroundColor: '#171A26',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'transparent',
    paddingTop: 22,
    paddingBottom: 12,
    paddingHorizontal: 10,
    alignItems: 'center',
    gap: 7,
  },
  wardrobeCardActive: { borderColor: 'rgba(245,208,138,0.55)', backgroundColor: 'rgba(245,208,138,0.08)' },
  framePreviewRing: { width: 48, height: 48, borderRadius: 24, padding: 3, alignItems: 'center', justifyContent: 'center' },
  framePreviewCore: { width: '100%', height: '100%', borderRadius: 21, backgroundColor: '#11131D', overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  framePreviewInitial: { color: '#F8FAFC', fontSize: 16, fontWeight: '800' },
  wardrobeShowcaseCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    padding: 12,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: 'rgba(245,208,138,0.22)',
  },
  wardrobeShowcaseLeft: { flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1, minWidth: 0 },
  wardrobeShowcaseRing: { width: 46, height: 46, borderRadius: 23, padding: 2.5 },
  wardrobeShowcaseInner: { width: '100%', height: '100%', borderRadius: 21, backgroundColor: '#11131D', overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  wardrobeShowcaseInitial: { color: '#F8FAFC', fontSize: 15, fontWeight: '800' },
  wardrobeShowcaseTitle: { color: '#F8FAFC', fontSize: 13.5, fontWeight: '800' },
  wardrobeShowcaseSub: { color: '#94A3B8', fontSize: 11.5, fontWeight: '600' },
  wardrobeCatRow: { gap: 8 },
  wardrobeCatChip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: RADIUS.full,
    backgroundColor: '#11131D',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
  },
  wardrobeCatChipActive: { backgroundColor: '#F5D08A', borderColor: '#F5D08A' },
  wardrobeCatText: { color: '#94A3B8', fontSize: 12, fontWeight: '700' },
  wardrobeCatTextActive: { color: '#05060A', fontWeight: '900' },
  showcaseRow: { flexDirection: 'row', gap: 10 },
  showcaseCard: {
    flex: 1,
    backgroundColor: '#11131D',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.06)',
    padding: 12,
    gap: 6,
  },
  showcaseTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  showcaseTitle: { color: '#F8FAFC', fontSize: 13.5, fontWeight: '800' },
  showcaseSub: { color: '#94A3B8', fontSize: 11.5, fontWeight: '600' },
  unbindMiniText: { color: '#F87171', fontSize: 11, fontWeight: '800' },
  rideIconCircle: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: '#11131D',
    alignItems: 'center',
    justifyContent: 'center',
  },
  wardrobeItemName: { color: '#F8FAFC', fontSize: 12.5, fontWeight: '700', textAlign: 'center' },
  wardrobePill: {
    backgroundColor: '#11131D',
    paddingHorizontal: 12,
    paddingVertical: 4.5,
    borderRadius: RADIUS.full,
  },
  wardrobePillEquipped: { backgroundColor: '#F5D08A' },
  wardrobePillText: { color: '#CBD5E1', fontSize: 11, fontWeight: '700' },
  galleryWrap: { gap: 12, width: '100%' },
  xpGridRow: { flexDirection: 'row', gap: 10 },
  xpCard: {
    flex: 1,
    gap: 7,
    backgroundColor: '#11131D',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.06)',
    padding: 13,
  },
  xpHeaderRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  xpTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  xpLabel: { fontSize: 12, fontWeight: '700' },
  xpPct: { color: '#64748B', fontSize: 11, fontWeight: '600' },
  track: { height: 7, borderRadius: RADIUS.full, backgroundColor: '#1D2130', overflow: 'hidden' },
  fill: { height: '100%', borderRadius: RADIUS.full },
  familyCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    backgroundColor: '#11131D',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.06)',
    padding: 14,
  },
  familyLeft: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12, minWidth: 0 },
  familyBadge: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: '#171A26',
    alignItems: 'center',
    justifyContent: 'center',
  },
  familyTitle: { color: '#F8FAFC', fontSize: 14.5, fontWeight: '700' },
  familySub: { color: '#64748B', fontSize: 11.5, marginTop: 2 },
  addPhotoBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#F5D08A',
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: RADIUS.full,
  },
  addPhotoText: { color: '#05060A', fontSize: 11.5, fontWeight: '800' },
  photoGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  photoTile: {
    borderRadius: 12,
    overflow: 'hidden',
    backgroundColor: '#171A26',
  },
  photoImg: { width: '100%', height: '100%' },
  backdrop: { flex: 1, backgroundColor: 'rgba(11, 15, 25, 0.85)', justifyContent: 'flex-end' },
  handle: {
    width: 38,
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(255,255,255,0.18)',
    alignSelf: 'center',
  },
  sheet: {
    width: '100%',
    alignSelf: 'center',
    backgroundColor: '#11131D',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderTopWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
    paddingTop: 10,
    gap: 12,
  },
  sheetHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  sheetTitle: { color: '#F8FAFC', fontSize: 17, fontWeight: '700' },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#171A26',
    alignItems: 'center',
    justifyContent: 'center',
  },
  fieldLabel: { color: '#94A3B8', fontSize: 12, fontWeight: '600' },
  fieldInput: {
    backgroundColor: '#171A26',
    color: '#F8FAFC',
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 11,
    fontSize: 14,
  },
  langChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: RADIUS.full,
    backgroundColor: '#171A26',
  },
  langChipActive: { backgroundColor: '#F5D08A' },
  langChipText: { color: '#94A3B8', fontSize: 12, fontWeight: '600' },
  saveBtn: {
    backgroundColor: '#F5D08A',
    paddingVertical: 13,
    borderRadius: RADIUS.full,
    alignItems: 'center',
    marginTop: 2,
  },
  saveBtnText: { color: '#05060A', fontSize: 14, fontWeight: '800' },
  logoutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: 'rgba(248,113,113,0.1)',
    paddingVertical: 12,
    borderRadius: RADIUS.full,
  },
  logoutText: { color: '#F87171', fontSize: 13.5, fontWeight: '700' },
  txRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#171A26',
    padding: 13,
    borderRadius: 14,
    gap: 10,
  },
  txTitle: { color: '#F8FAFC', fontSize: 13.5, fontWeight: '700' },
  txTime: { color: '#64748B', fontSize: 11.5, marginTop: 2 },
  txAmt: { fontSize: 13, fontWeight: '800' },
  emptyListText: { color: '#64748B', fontSize: 13, textAlign: 'center', paddingVertical: 20 },
  personRow: { flexDirection: 'row', alignItems: 'center', gap: 9, flex: 1, minWidth: 0 },
  unfollowBtn: {
    backgroundColor: '#11131D',
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: RADIUS.full,
  },
  unfollowText: { color: '#CBD5E1', fontSize: 11.5, fontWeight: '600' },
  joinLink: { color: '#F5D08A', fontSize: 12.5, fontWeight: '700' },
  avatarCamBadge: {
    position: 'absolute',
    right: -2,
    bottom: -2,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: '#F5D08A',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#0A0D16',
  },
  tasksCard: {
    backgroundColor: '#131622',
    borderRadius: 18,
    padding: 15,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.06)',
    gap: 10,
  },
  taskRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    backgroundColor: '#171A26',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 12,
  },
  taskTitle: { color: '#F8FAFC', fontSize: 13, fontWeight: '700' },
  taskReward: { color: '#F5D08A', fontSize: 11, fontWeight: '600', marginTop: 2 },
  taskClaimBtn: {
    backgroundColor: '#F5D08A',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: RADIUS.full,
  },
  taskClaimedBtn: {
    backgroundColor: 'rgba(52,211,153,0.14)',
    borderWidth: 1,
    borderColor: 'rgba(52,211,153,0.35)',
  },
  taskClaimText: { color: '#05060A', fontSize: 11.5, fontWeight: '800' },
  hostStatsGrid: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 4,
  },
  hostStatBox: {
    flex: 1,
    backgroundColor: '#171A26',
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 8,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.05)',
  },
  hostStatVal: { color: '#F8FAFC', fontSize: 15, fontWeight: '800' },
  hostStatLabel: { color: '#94A3B8', fontSize: 10.5, fontWeight: '600', marginTop: 2 },
  heroDualRow: { flexDirection: 'row', gap: 10 },
  heroDualCard: {
    flex: 1,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: 'rgba(245, 208, 138, 0.25)',
    padding: 14,
    gap: 5,
  },
  heroDualHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  heroDualLabel: { color: '#F5D08A', fontSize: 10.5, fontWeight: '800', letterSpacing: 0.7 },
  heroDualValue: { color: '#F8FAFC', fontSize: 22, fontWeight: '900', letterSpacing: -0.4, marginTop: 2 },
  heroDualSub: { color: '#94A3B8', fontSize: 11, fontWeight: '600', marginBottom: 6 },
  heroRechargeBtn: {
    paddingVertical: 9,
    borderRadius: RADIUS.full,
    alignItems: 'center',
  },
  heroRechargeText: { color: '#05060A', fontSize: 12.5, fontWeight: '900' },
  heroWithdrawBtn: {
    backgroundColor: '#34D399',
    paddingVertical: 9,
    borderRadius: RADIUS.full,
    alignItems: 'center',
  },
  heroWithdrawText: { color: '#05060A', fontSize: 12.5, fontWeight: '900' },
  wardrobeFilterRow: {
    width: '100%',
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  wardrobeFilterPills: { flexDirection: 'row', gap: 6, flexShrink: 0 },
  filterPill: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: RADIUS.full,
    backgroundColor: '#11131D',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.06)',
  },
  filterPillActive: {
    backgroundColor: '#F5D08A',
    borderColor: '#F5D08A',
  },
  filterPillText: { color: '#94A3B8', fontSize: 12, fontWeight: '700' },
  filterPillTextActive: { color: '#05060A', fontWeight: '800' },
  wardrobeCoinChip: {
    backgroundColor: '#11131D',
    borderWidth: 1,
    borderColor: 'rgba(245,208,138,0.28)',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: RADIUS.full,
    flexShrink: 1,
    maxWidth: '100%',
  },
  wardrobeCoinText: { color: '#F5D08A', fontSize: 11.5, fontWeight: '800' },
  wardrobeEmptyText: { color: '#64748B', fontSize: 12.5, textAlign: 'center', paddingVertical: 12 },
  validityBadge: {
    position: 'absolute',
    top: 8,
    right: 8,
    backgroundColor: 'rgba(255,255,255,0.07)',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: RADIUS.full,
  },
  validityText: { color: '#94A3B8', fontSize: 9.5, fontWeight: '700' },
  bubblePreview: {
    height: 44,
    paddingHorizontal: 12,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bubblePreviewText: { fontSize: 12, fontWeight: '700' },
  waveOuterRing: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  waveInnerRing: {
    width: 30,
    height: 30,
    borderRadius: 15,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  waveDot: { width: 10, height: 10, borderRadius: 5 },
  previewPublicBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#F5D08A',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 16,
  },
  previewPublicLeft: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  previewPublicText: { color: '#05060A', fontSize: 13.5, fontWeight: '800' },
  bioCard: {
    backgroundColor: '#11131D',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.06)',
    padding: 14,
    gap: 10,
  },
  bioBodyText: { color: '#CBD5E1', fontSize: 13.5, lineHeight: 20, fontWeight: '500' },
  vibeTagRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  vibeTag: {
    backgroundColor: '#171A26',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADIUS.full,
  },
  vibeTagText: { color: '#CBD5E1', fontSize: 11, fontWeight: '700' },
  giftWallCard: {
    backgroundColor: '#11131D',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.06)',
    gap: 10,
  },
  giftWallTitle: { color: '#F5D08A', fontSize: 13, fontWeight: '800' },
  giftWallRow: { flexDirection: 'row', gap: 8 },
  giftWallItem: {
    flex: 1,
    backgroundColor: '#171A26',
    borderRadius: 12,
    paddingVertical: 9,
    paddingHorizontal: 4,
    alignItems: 'center',
    gap: 2,
  },
  giftWallName: { color: '#CBD5E1', fontSize: 10, fontWeight: '600' },
  giftWallCount: { color: '#F5D08A', fontSize: 10.5, fontWeight: '800' },
});
