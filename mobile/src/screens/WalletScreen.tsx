import React, { useRef, useState, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  RefreshControl,
  ActivityIndicator,
  Modal,
} from 'react-native';
import * as Haptics from 'expo-haptics';
import CachedImage from '../components/CachedImage';
import SkeletonBox from '../components/SkeletonBox';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { LinearGradient } from '../components/LinearGradient';
import AppBackground from '../components/AppBackground';
import { RoyalAvatarFrame } from '../components/RoyalAvatarFrame';
import {
  Settings,
  Coins,
  Shield,
  ShieldCheck,
  ChevronRight,
  Zap,
  Crown,
  History,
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
  X,
} from 'lucide-react-native';
import {
  AvatarFrameId,
  ChatBubbleId,
  EntryRideId,
  MicWaveId,
  useAppStore,
} from '../store/useAppStore';
import { useGiftStore } from '../store/useGiftStore';
import { RootStackParamList } from '../navigation/RootNavigator';
import VipPerksModal from '../components/VipPerksModal';
import CoinRechargeModal from '../components/CoinRechargeModal';
import UserProfileModal, { PublicProfileData } from '../components/UserProfileModal';
import GiftAnimationOverlay from '../components/GiftAnimationOverlay';
import Gift3DArtwork from '../components/Gift3DArtwork';
import AppDialog, { AppDialogConfig } from '../components/AppDialog';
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
  createMomentApi,
  requestUpiPayout,
} from '../services/api';
import { pickAndUploadImage } from '../services/mediaUpload';
import {
  BUBBLE_CONFIG,
  FRAME_CONFIG,
  MIC_WAVE_CONFIG,
  ProfileTab,
  RIDE_CONFIG,
  WardrobeFilter,
} from './Wallet/constants';
import { walletStyles as styles } from './Wallet/styles';
import { EditProfileModal } from './Wallet/components/EditProfileModal';
import { SettingsModal, ThemeChooserModal } from './Wallet/components/SettingsAndThemeModals';
import {
  FollowingRoomsModal,
  ReferralModal,
  SelfieKycModal,
  TransactionLedgerModal,
} from './Wallet/components/WalletUtilityModals';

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
  const [wardrobeVisible, setWardrobeVisible] = useState(false);
  const [rewardsVisible, setRewardsVisible] = useState(false);
  const [payoutVisible, setPayoutVisible] = useState(false);
  const [achievementsVisible, setAchievementsVisible] = useState(false);
  const [likesCount, setLikesCount] = useState<number | null>(null);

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
        setNextCheckInDay(res.nextCheckInDay ?? null);
        setNextCheckInReward(res.nextCheckInReward ?? null);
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
  const [nextCheckInDay, setNextCheckInDay] = useState<number | null>(null);
  const [nextCheckInReward, setNextCheckInReward] = useState<number | null>(null);
  const [busyRewardKey, setBusyRewardKey] = useState<string | null>(null);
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
          setNextCheckInDay(res.nextCheckInDay ?? null);
          setNextCheckInReward(res.nextCheckInReward ?? null);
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
              .select('media_url, likes_count')
              .eq('user_id', currentUserId)
              .order('created_at', { ascending: false })
              .limit(50),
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
                  mRes.data
                    .map((r) => String(r.media_url || ''))
                    .filter(Boolean)
                    .slice(0, 9),
                );
                const totalLikes = mRes.data.reduce(
                  (sum, r) => sum + Number((r as { likes_count?: number }).likes_count ?? 0),
                  0,
                );
                setLikesCount(totalLikes);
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
    navigation.navigate('Settings');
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
          paddingBottom: Math.max(insets.bottom + 28, 36),
        }}
        showsVerticalScrollIndicator={false}
      >
        {/* Premium Profile Header */}
        <View style={[styles.topHeader, { paddingHorizontal: horizontalPad, paddingTop: Math.max(insets.top + 8, 16), paddingBottom: 8, justifyContent: 'flex-end', zIndex: 10, minHeight: 44 }]}>
          <TouchableOpacity
            style={styles.iconBtn}
            onPress={openSettings}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            accessibilityRole="button"
            accessibilityLabel="Settings"
          >
            <Settings size={22} color="#CBD5E1" />
          </TouchableOpacity>
        </View>

        <View style={{ alignItems: 'center', marginTop: 4 }}>
          <TouchableOpacity activeOpacity={0.9} onPress={openEditProfile} style={{ position: 'relative', alignItems: 'center' }}>
            <RoyalAvatarFrame
              size={104}
              variant={
                equippedFrame === 'royal' || equippedFrame === 'neon'
                  ? 'purple'
                  : equippedFrame === 'emerald'
                    ? 'silver'
                    : 'gold'
              }
              showCrown={vipTier > 0 || equippedFrame === 'royal' || equippedFrame === 'gold'}
              showLaurels
            >
              {user?.avatar && !avatarFailed ? (
                <CachedImage
                  source={user.avatar}
                  style={[styles.avatarImg, { width: 100, height: 100, borderRadius: 50 }]}
                  contentFit="cover"
                  onError={() => setAvatarFailed(true)}
                />
              ) : (
                <Text style={[styles.avatarText, { fontSize: 34 }]}>
                  {displayName.slice(0, 2).toUpperCase()}
                </Text>
              )}
            </RoyalAvatarFrame>

            {/* Single Wealth Level Badge Overlapping Avatar */}
            <View style={{ position: 'absolute', bottom: -6, alignSelf: 'center', backgroundColor: '#F5D08A', paddingHorizontal: 12, paddingVertical: 3, borderRadius: 12, borderWidth: 2, borderColor: '#05050A' }}>
              <Text style={{ color: '#05050A', fontSize: 12, fontWeight: '800' }}>Lv.{wealthLv}</Text>
            </View>
          </TouchableOpacity>

          <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 18, gap: 6 }}>
            <Text style={{ color: '#FBF6EC', fontSize: 24, fontWeight: '700' }}>{displayName}</Text>
            {user?.gender === 'Female' ? (
              <Text style={{ color: '#F472B6', fontSize: 16 }}>♀</Text>
            ) : user?.gender === 'Male' ? (
              <Text style={{ color: '#38BDF8', fontSize: 16 }}>♂</Text>
            ) : null}
          </View>

          <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 4, gap: 8 }}>
            <Text style={{ color: '#94A3B8', fontSize: 14 }}>ID: {displayId}</Text>
            <TouchableOpacity onPress={handleCopyId} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
              {copiedId ? <Check size={14} color="#34D399" /> : <Copy size={14} color="#94A3B8" />}
            </TouchableOpacity>
          </View>

          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 14 }}>
            <LinearGradient colors={['rgba(147,51,234,0.22)', 'rgba(30,17,50,0.45)']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={{ flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderRadius: 12, borderColor: 'rgba(192,132,252,0.4)', paddingHorizontal: 10, paddingVertical: 4 }}>
              <Text style={{ color: '#E9D5FF', fontSize: 11, fontWeight: '700' }}>Charm Lv.{charmLv}</Text>
            </LinearGradient>
            {vipTier > 0 ? (
              <TouchableOpacity activeOpacity={0.85} onPress={() => setVipVisible(true)}>
                <LinearGradient colors={['rgba(245,208,138,0.92)', 'rgba(217,119,6,0.92)']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={{ flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderRadius: 12, borderColor: '#F5D08A', paddingHorizontal: 12, paddingVertical: 4 }}>
                  <Text style={{ color: '#05050A', fontWeight: '800', fontSize: 11 }}>VIP {vipTier}</Text>
                </LinearGradient>
              </TouchableOpacity>
            ) : null}
          </View>

          <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 28, gap: 36 }}>
            <View style={{ alignItems: 'center' }}>
              <Text style={{ color: '#FBF6EC', fontSize: 18, fontWeight: '700' }}>{followersCount >= 1000 ? (followersCount / 1000).toFixed(1) + 'K' : followersCount}</Text>
              <Text style={{ color: '#94A3B8', fontSize: 13, marginTop: 2 }}>Followers</Text>
            </View>
            <View style={{ width: 1, height: 24, backgroundColor: 'rgba(255,255,255,0.1)' }} />
            <View style={{ alignItems: 'center' }}>
              <Text style={{ color: '#FBF6EC', fontSize: 18, fontWeight: '700' }}>{followingIds.length}</Text>
              <Text style={{ color: '#94A3B8', fontSize: 13, marginTop: 2 }}>Following</Text>
            </View>
            <View style={{ width: 1, height: 24, backgroundColor: 'rgba(255,255,255,0.1)' }} />
            <View style={{ alignItems: 'center' }}>
              <Text style={{ color: '#FBF6EC', fontSize: 18, fontWeight: '700' }}>
                {likesCount === null ? '—' : formatCompactCoins(likesCount)}
              </Text>
              <Text style={{ color: '#94A3B8', fontSize: 13, marginTop: 2 }}>Likes</Text>
            </View>
          </View>
        </View>

        <View style={{ marginTop: 32, paddingHorizontal: horizontalPad, gap: 12 }}>
          {/* Menu Items */}
          <TouchableOpacity activeOpacity={0.85} style={styles.menuCard} onPress={() => navigation.navigate('WalletRecharge')}>
            <View style={styles.menuLeft}>
              <View style={{ width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(245,208,138,0.15)' }}>
                <Coins size={18} color="#F5D08A" />
              </View>
              <Text style={styles.menuTitle}>My Wallet</Text>
            </View>
            <View style={styles.menuRight}>
              <Text style={{ color: '#F5D08A', fontSize: 15, fontWeight: '700' }}>{formatCompactCoins(user?.coins ?? 0)}</Text>
              <ChevronRight size={18} color="#64748B" />
            </View>
          </TouchableOpacity>

          <TouchableOpacity activeOpacity={0.85} style={styles.menuCard} onPress={() => navigation.navigate('GiftsStore')}>
            <View style={styles.menuLeft}>
              <View style={{ width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(251,113,133,0.15)' }}>
                <Gift size={18} color="#FB7185" />
              </View>
              <Text style={styles.menuTitle}>My Gifts</Text>
            </View>
            <View style={styles.menuRight}>
              <ChevronRight size={18} color="#64748B" />
            </View>
          </TouchableOpacity>

          <TouchableOpacity activeOpacity={0.85} style={styles.menuCard} onPress={() => setWardrobeVisible(true)}>
            <View style={styles.menuLeft}>
              <View style={{ width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(234,179,8,0.15)' }}>
                <Crown size={18} color="#EAB308" />
              </View>
              <Text style={styles.menuTitle}>Wardrobe &amp; Effects</Text>
            </View>
            <View style={styles.menuRight}>
              <Text style={styles.menuSub} numberOfLines={1}>{FRAME_CONFIG[equippedFrame]?.name ?? 'Royal'}</Text>
              <ChevronRight size={18} color="#64748B" />
            </View>
          </TouchableOpacity>

          <TouchableOpacity activeOpacity={0.85} style={styles.menuCard} onPress={() => setRewardsVisible(true)}>
            <View style={styles.menuLeft}>
              <View style={{ width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(16,185,129,0.15)' }}>
                <CalendarCheck size={18} color="#10B981" />
              </View>
              <Text style={styles.menuTitle}>Daily Check-In &amp; Tasks</Text>
            </View>
            <View style={styles.menuRight}>
              <Text style={styles.menuSub}>
                {(serverCheckedIn ?? checkedInToday) ? 'Done' : `Day ${(serverStreak ?? checkInStreak) + 1}`}
              </Text>
              <ChevronRight size={18} color="#64748B" />
            </View>
          </TouchableOpacity>

          <TouchableOpacity activeOpacity={0.85} style={styles.menuCard} onPress={() => setPayoutVisible(true)}>
            <View style={styles.menuLeft}>
              <View style={{ width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(245,208,138,0.15)' }}>
                <Zap size={18} color="#F5D08A" />
              </View>
              <Text style={styles.menuTitle}>Host Stats &amp; UPI Payout</Text>
            </View>
            <View style={styles.menuRight}>
              <Text style={{ color: '#F5D08A', fontSize: 14, fontWeight: '700' }}>₹{inrValue}</Text>
              <ChevronRight size={18} color="#64748B" />
            </View>
          </TouchableOpacity>

          <TouchableOpacity activeOpacity={0.85} style={styles.menuCard} onPress={() => setAchievementsVisible(true)}>
            <View style={styles.menuLeft}>
              <View style={{ width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(147,51,234,0.18)' }}>
                <ShieldCheck size={18} color="#C084FC" />
              </View>
              <Text style={styles.menuTitle}>Achievements &amp; Gift Wall</Text>
            </View>
            <View style={styles.menuRight}>
              <Text style={styles.menuSub}>{hostStats?.totalGiftsCount ?? 0} gifts</Text>
              <ChevronRight size={18} color="#64748B" />
            </View>
          </TouchableOpacity>

          <TouchableOpacity activeOpacity={0.85} style={styles.menuCard} onPress={() => (navigation.navigate as any)('MainTabs', { screen: 'Moments' })}>
            <View style={styles.menuLeft}>
              <View style={{ width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(167,139,250,0.15)' }}>
                <Sparkles size={18} color="#A78BFA" />
              </View>
              <Text style={styles.menuTitle}>My Moments</Text>
            </View>
            <View style={styles.menuRight}>
              <ChevronRight size={18} color="#64748B" />
            </View>
          </TouchableOpacity>

          <TouchableOpacity activeOpacity={0.85} style={styles.menuCard} onPress={openEditProfile}>
            <View style={styles.menuLeft}>
              <View style={{ width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(148,163,184,0.15)' }}>
                <Edit3 size={18} color="#94A3B8" />
              </View>
              <Text style={styles.menuTitle}>Edit Profile</Text>
            </View>
            <View style={styles.menuRight}>
              <ChevronRight size={18} color="#64748B" />
            </View>
          </TouchableOpacity>
        </View>
      </ScrollView>

      <VipPerksModal visible={vipVisible} onClose={() => setVipVisible(false)} />
      <CoinRechargeModal visible={rechargeVisible} onClose={() => setRechargeVisible(false)} />

      <EditProfileModal
        visible={editProfileVisible}
        onClose={() => setEditProfileVisible(false)}
        modalMaxWidth={modalMaxWidth}
        height={height}
        horizontalPad={horizontalPad}
        bottomInset={insets.bottom}
        draftName={draftName}
        setDraftName={setDraftName}
        draftCity={draftCity}
        setDraftCity={setDraftCity}
        draftLang={draftLang}
        setDraftLang={setDraftLang}
        draftBio={draftBio}
        setDraftBio={setDraftBio}
        draftVibes={draftVibes}
        setDraftVibes={setDraftVibes}
        onSave={saveProfile}
        sheetDialog={sheetDialog}
        onCloseSheetDialog={() => setSheetDialog(null)}
      />

      <SettingsModal
        visible={settingsVisible}
        onClose={() => setSettingsVisible(false)}
        modalMaxWidth={modalMaxWidth}
        height={height}
        horizontalPad={horizontalPad}
        bottomInset={insets.bottom}
        vipDaysLeft={user?.vipDaysLeft ?? 30}
        kycStatus={user?.kycStatus}
        onOpenEditProfile={() => {
          setSettingsVisible(false);
          setTimeout(openEditProfile, 250);
        }}
        onOpenThemeChooser={() => {
          setSettingsVisible(false);
          setTimeout(() => setThemeModalVisible(true), 250);
        }}
        onOpenVip={() => {
          setSettingsVisible(false);
          setTimeout(() => setVipVisible(true), 250);
        }}
        onOpenKyc={() => {
          setSettingsVisible(false);
          setTimeout(() => setKycVisible(true), 250);
        }}
        onLogout={resetToAuth}
        onDeleteAccount={deleteAccount}
      />
      <ThemeChooserModal visible={themeModalVisible} onClose={() => setThemeModalVisible(false)} />
      <SelfieKycModal
        visible={kycVisible}
        onClose={() => setKycVisible(false)}
        userId={user?.id}
        kycStatus={user?.kycStatus}
        strikes={strikes}
        appealNote={appealNote}
        setAppealNote={setAppealNote}
        appealStatus={appealStatus}
        onUpdateKycStatus={(kycStatus) => updateProfile({ kycStatus })}
        onSubmitSelfieKyc={submitSelfieKyc}
        onSubmitAppeal={submitAppeal}
        setDialog={setDialog}
        sheetDialog={sheetDialog}
        setSheetDialog={setSheetDialog}
        modalMaxWidth={modalMaxWidth}
        height={height}
        horizontalPad={horizontalPad}
        bottomInset={insets.bottom}
      />
      <UserProfileModal visible={!!viewedProfile} profile={viewedProfile} onClose={() => setViewedProfile(null)} />

      {/* Wardrobe & Effects Modal */}
      <Modal visible={wardrobeVisible} transparent animationType="slide" onRequestClose={() => setWardrobeVisible(false)}>
        <View style={styles.backdrop}>
          <View style={[styles.sheet, { maxWidth: modalMaxWidth, maxHeight: Math.min(Math.round(height * 0.85), 620), paddingHorizontal: horizontalPad, paddingBottom: Math.max(insets.bottom + 20, 28) }]}>
            <View style={styles.sheetHeader}>
              <Text style={styles.sheetTitle}>Wardrobe &amp; Effects</Text>
              <TouchableOpacity onPress={() => setWardrobeVisible(false)} style={styles.closeBtn}>
                <X size={16} color="#94A3B8" />
              </TouchableOpacity>
            </View>
            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: 14, paddingBottom: 16 }}>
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

              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.wardrobeCatRow}>
                {([
                  { id: 'frames', label: 'Frames' },
                  { id: 'rides', label: 'Rides' },
                  { id: 'bubbles', label: 'Chat Bubbles' },
                  { id: 'waves', label: 'Mic Waves' },
                ] as const).map((cat) => {
                  const active = wardrobeCategory === cat.id;
                  return (
                    <TouchableOpacity
                      key={cat.id}
                      onPress={() => setWardrobeCategory(cat.id)}
                      style={[styles.wardrobeCatChip, active && styles.wardrobeCatChipActive]}
                    >
                      <Text style={[styles.wardrobeCatText, active && styles.wardrobeCatTextActive]}>{cat.label}</Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>

              <View style={styles.wardrobeFilterRow}>
                <View style={styles.wardrobeFilterPills}>
                  {(['all', 'owned', 'shop'] as const).map((f) => {
                    const active = wardrobeFilter === f;
                    return (
                      <TouchableOpacity
                        key={f}
                        onPress={() => setWardrobeFilter(f)}
                        style={[styles.filterPill, active && styles.filterPillActive]}
                      >
                        <Text style={[styles.filterPillText, active && styles.filterPillTextActive]}>
                          {f === 'all' ? 'All' : f === 'owned' ? 'Owned' : 'Shop'}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
                <View style={styles.wardrobeCoinChip}>
                  <Text style={styles.wardrobeCoinText} numberOfLines={1}>🪙 {formatCompactCoins(user?.coins ?? 0)}</Text>
                </View>
              </View>

              {wardrobeCategory === 'frames' && (() => {
                const items = (Object.keys(FRAME_CONFIG) as AvatarFrameId[]).filter((fid) => {
                  const owned = ownedFrames.includes(fid);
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
                        {items.map((fid) => {
                          const cfg = FRAME_CONFIG[fid];
                          const owned = ownedFrames.includes(fid);
                          const equipped = equippedFrame === fid;
                          return (
                            <TouchableOpacity
                              key={fid}
                              onPress={() => void handleSelectFrame(fid)}
                              style={[styles.wardrobeCard, { width: wardrobeCardWidth }, equipped && styles.wardrobeCardActive]}
                            >
                              <LinearGradient colors={cfg.colors} style={[styles.avatarRing, { width: 46, height: 46, borderRadius: 23 }]}>
                                <View style={[styles.avatarInner, { width: 40, height: 40, borderRadius: 20 }]}>
                                  <Text style={[styles.avatarText, { fontSize: 13 }]}>{displayName.slice(0, 1).toUpperCase()}</Text>
                                </View>
                              </LinearGradient>
                              <Text style={styles.wardrobeItemName} numberOfLines={1}>{cfg.name}</Text>
                              <View style={[styles.wardrobePill, equipped && styles.wardrobePillEquipped]}>
                                <Text style={[styles.wardrobePillText, equipped && { color: '#05060A' }]}>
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
                          return (
                            <TouchableOpacity
                              key={ride.id}
                              onPress={() => void handleSelectRide(ride.id, ride.label, ride.cost)}
                              style={[styles.wardrobeCard, { width: wardrobeCardWidth }, equipped && styles.wardrobeCardActive]}
                            >
                              <Text style={styles.wardrobeItemName} numberOfLines={1}>{ride.label}</Text>
                              <View style={[styles.wardrobePill, equipped && styles.wardrobePillEquipped]}>
                                <Text style={[styles.wardrobePillText, equipped && { color: '#05060A' }]}>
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
                              onPress={() => void handleSelectBubble(bubble.id, bubble.name, bubble.cost)}
                              style={[styles.wardrobeCard, { width: wardrobeCardWidth }, equipped && styles.wardrobeCardActive]}
                            >
                              <View style={[styles.bubblePreview, { backgroundColor: bubble.bg, borderColor: bubble.border }]}>
                                <Text style={[styles.bubblePreviewText, { color: bubble.accent }]}>Hey! 🎙️</Text>
                              </View>
                              <Text style={styles.wardrobeItemName} numberOfLines={1}>{bubble.name}</Text>
                              <View style={[styles.wardrobePill, equipped && styles.wardrobePillEquipped]}>
                                <Text style={[styles.wardrobePillText, equipped && { color: '#05060A' }]}>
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
                              onPress={() => void handleSelectMicWave(wave.id, wave.name, wave.cost)}
                              style={[styles.wardrobeCard, { width: wardrobeCardWidth }, equipped && styles.wardrobeCardActive]}
                            >
                              <Radio size={20} color={wave.color} />
                              <Text style={styles.wardrobeItemName} numberOfLines={1}>{wave.name}</Text>
                              <View style={[styles.wardrobePill, equipped && styles.wardrobePillEquipped]}>
                                <Text style={[styles.wardrobePillText, equipped && { color: '#05060A' }]}>
                                  {equipped ? 'Equipped' : owned ? 'Equip' : `🪙 ${wave.cost}`}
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
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Daily Check-In & Tasks Modal */}
      <Modal visible={rewardsVisible} transparent animationType="slide" onRequestClose={() => setRewardsVisible(false)}>
        <View style={styles.backdrop}>
          <View style={[styles.sheet, { maxWidth: modalMaxWidth, maxHeight: Math.min(Math.round(height * 0.8), 580), paddingHorizontal: horizontalPad, paddingBottom: Math.max(insets.bottom + 20, 28) }]}>
            <View style={styles.sheetHeader}>
              <Text style={styles.sheetTitle}>Daily Check-In &amp; Tasks</Text>
              <TouchableOpacity onPress={() => setRewardsVisible(false)} style={styles.closeBtn}>
                <X size={16} color="#94A3B8" />
              </TouchableOpacity>
            </View>
            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: 14, paddingBottom: 16 }}>
              <View style={styles.quickActionGrid}>
                <TouchableOpacity
                  activeOpacity={0.86}
                  disabled={busyRewardKey !== null}
                  style={[styles.quickActionCard, (serverCheckedIn ?? checkedInToday) && styles.quickActionDone]}
                  onPress={async () => {
                    if (busyRewardKey !== null) return;
                    if (serverCheckedIn ?? checkedInToday) {
                      setDialog({ title: 'Already Claimed', message: 'Come back tomorrow for your next check-in.', tone: 'info', confirmLabel: 'OK' });
                      return;
                    }
                    setBusyRewardKey('checkin');
                    try {
                      const res = await claimDailyCheckInApi();
                      setServerStreak(res.checkInStreak);
                      setServerCheckedIn(true);
                      const nextDay = res.checkInStreak >= 7 ? 1 : res.checkInStreak + 1;
                      setNextCheckInDay(nextDay);
                      setNextCheckInReward(nextDay === 7 ? 500 : 50 * nextDay);
                      if (user) setUser({ ...user, coins: res.coins });
                      addTransaction({ title: `Day ${res.checkInStreak} Check-In Bonus`, amount: `+${res.reward} Coins`, kind: 'credit' });
                      setDialog({ title: 'Daily Check-In', message: `+${res.reward} coins added (Day ${res.checkInStreak} streak).`, tone: 'success', confirmLabel: 'Nice' });
                    } catch (err) {
                      void hydrateFromSupabase();
                      setDialog({
                        title: 'Daily Check-In Unavailable',
                        message: err instanceof Error ? err.message : 'Unable to claim daily check-in right now.',
                        tone: 'danger',
                        confirmLabel: 'OK',
                      });
                    } finally {
                      setBusyRewardKey(null);
                    }
                  }}
                >
                  <CalendarCheck size={17} color={(serverCheckedIn ?? checkedInToday) ? '#34D399' : '#F5D08A'} />
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={styles.quickActionTitle} numberOfLines={1}>
                      {(serverCheckedIn ?? checkedInToday)
                        ? `Day ${serverStreak ?? checkInStreak} done`
                        : `Day ${nextCheckInDay ?? ((serverStreak ?? checkInStreak) >= 7 ? 1 : (serverStreak ?? checkInStreak) + 1)} check-in`}
                    </Text>
                    <Text style={styles.quickActionSub} numberOfLines={1}>
                      {(serverCheckedIn ?? checkedInToday)
                        ? 'Streak active'
                        : `+${nextCheckInReward ?? (((serverStreak ?? checkInStreak) + 1) === 7 ? 500 : 50 * ((serverStreak ?? checkInStreak) >= 7 ? 1 : (serverStreak ?? checkInStreak) + 1))} coins`}
                    </Text>
                  </View>
                </TouchableOpacity>

                <TouchableOpacity
                  activeOpacity={0.86}
                  style={styles.quickActionCard}
                  onPress={() => {
                    setRewardsVisible(false);
                    setTimeout(() => setReferralVisible(true), 220);
                  }}
                >
                  <Gift size={17} color="#F5D08A" />
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={styles.quickActionTitle} numberOfLines={1}>Invite &amp; earn</Text>
                    <Text style={styles.quickActionSub} numberOfLines={1}>{redeemedReferral ? 'Claimed' : '+250 coins'}</Text>
                  </View>
                </TouchableOpacity>
              </View>

              {dailyTasks.length > 0 ? (
                <View style={styles.tasksCard}>
                  <View style={styles.earningsHeader}>
                    <Text style={styles.earningsTitle}>Daily missions</Text>
                    <Text style={styles.rateNote}>Resets daily</Text>
                  </View>
                  {dailyTasks.map((task) => {
                    const isCompleted = task.claimedToday || task.completedToday !== false;
                    const isBusy = busyRewardKey === `task:${task.id}`;
                    return (
                    <View key={task.id} style={styles.taskRow}>
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text style={styles.taskTitle} numberOfLines={1}>{task.title}</Text>
                        <Text style={styles.taskReward}>
                          +{task.reward} coins • {task.progress ?? (task.claimedToday ? task.target : 0)}/{task.target}
                        </Text>
                      </View>
                      <TouchableOpacity
                        disabled={task.claimedToday || isBusy}
                        onPress={async () => {
                          if (busyRewardKey !== null) return;
                          setBusyRewardKey(`task:${task.id}`);
                          try {
                            const res = await claimDailyTaskApi(task.id);
                            setDailyTasks((prev) => prev.map((item) => item.id === task.id ? { ...item, claimedToday: true, completedToday: true, progress: item.target } : item));
                            if (user) setUser({ ...user, coins: res.coins });
                            addTransaction({ title: task.title, amount: `+${res.reward} Coins`, kind: 'credit' });
                            setDialog({ title: 'Mission Complete', message: `+${res.reward} free coins credited!`, tone: 'success', confirmLabel: 'Awesome' });
                          } catch (err) {
                            setDialog({ title: 'Mission', message: err instanceof Error ? err.message : 'Try again', tone: 'info', confirmLabel: 'OK' });
                          } finally {
                            setBusyRewardKey(null);
                          }
                        }}
                        style={[styles.taskClaimBtn, task.claimedToday && styles.taskClaimedBtn, (!isCompleted && !task.claimedToday) && { opacity: 0.65 }]}
                      >
                        <Text style={[styles.taskClaimText, task.claimedToday && { color: '#34D399' }]}>
                          {task.claimedToday ? 'Done ✓' : isCompleted ? 'Claim' : 'In Progress'}
                        </Text>
                      </TouchableOpacity>
                    </View>
                  );
                  })}
                </View>
              ) : (
                <Text style={styles.emptyListText}>No daily tasks available right now.</Text>
              )}
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Host Stats & UPI Payout Modal */}
      <Modal visible={payoutVisible} transparent animationType="slide" onRequestClose={() => setPayoutVisible(false)}>
        <View style={styles.backdrop}>
          <View style={[styles.sheet, { maxWidth: modalMaxWidth, maxHeight: Math.min(Math.round(height * 0.82), 560), paddingHorizontal: horizontalPad, paddingBottom: Math.max(insets.bottom + 20, 28) }]}>
            <View style={styles.sheetHeader}>
              <Text style={styles.sheetTitle}>Host Stats &amp; UPI Payout</Text>
              <TouchableOpacity onPress={() => setPayoutVisible(false)} style={styles.closeBtn}>
                <X size={16} color="#94A3B8" />
              </TouchableOpacity>
            </View>
            <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 14, paddingBottom: 16 }}>
              <View style={styles.earningsCard}>
                <View style={styles.earningsHeader}>
                  <Text style={styles.earningsTitle}>Host earnings &amp; stats</Text>
                  <Text style={styles.rateNote}>10,000 pts = ₹80</Text>
                </View>
                <Text style={styles.amountValue}>₹{inrValue}</Text>
                <View style={styles.hostStatsGrid}>
                  <View style={styles.hostStatBox}>
                    <Text style={styles.hostStatVal}>{(hostStats?.todayDiamonds ?? 0).toLocaleString()}</Text>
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
                <TouchableOpacity activeOpacity={0.9} style={styles.withdrawBtn} onPress={handleWithdraw} disabled={payoutBusy}>
                  {payoutBusy ? (
                    <ActivityIndicator size="small" color="#05060A" />
                  ) : (
                    <>
                      <Zap size={16} color="#05060A" />
                      <Text style={styles.withdrawText}>Withdraw to UPI (Min ₹100)</Text>
                    </>
                  )}
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.payoutFooter}
                  onPress={() => {
                    setPayoutVisible(false);
                    setTimeout(() => setTxVisible(true), 220);
                  }}
                >
                  <Text style={styles.payoutNote} numberOfLines={1}>{lastPayoutText}</Text>
                  <Text style={styles.payoutSettled}>History →</Text>
                </TouchableOpacity>
              </View>
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Achievements & Gift Wall Modal */}
      <Modal visible={achievementsVisible} transparent animationType="slide" onRequestClose={() => setAchievementsVisible(false)}>
        <View style={styles.backdrop}>
          <View style={[styles.sheet, { maxWidth: modalMaxWidth, maxHeight: Math.min(Math.round(height * 0.8), 540), paddingHorizontal: horizontalPad, paddingBottom: Math.max(insets.bottom + 20, 28) }]}>
            <View style={styles.sheetHeader}>
              <Text style={styles.sheetTitle}>Achievements &amp; Gift Wall</Text>
              <TouchableOpacity onPress={() => setAchievementsVisible(false)} style={styles.closeBtn}>
                <X size={16} color="#94A3B8" />
              </TouchableOpacity>
            </View>
            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: 14, paddingBottom: 16 }}>
              <View style={styles.hostStatsGrid}>
                <View style={styles.hostStatBox}>
                  <Text style={styles.hostStatVal}>Lv.{wealthLv}</Text>
                  <Text style={styles.hostStatLabel}>Wealth</Text>
                </View>
                <View style={styles.hostStatBox}>
                  <Text style={styles.hostStatVal}>Lv.{charmLv}</Text>
                  <Text style={styles.hostStatLabel}>Charm</Text>
                </View>
                <View style={styles.hostStatBox}>
                  <Text style={styles.hostStatVal}>{vipTier > 0 ? `VIP ${vipTier}` : 'Free'}</Text>
                  <Text style={styles.hostStatLabel}>Status</Text>
                </View>
              </View>

              <View style={styles.giftWallCard}>
                <View style={styles.wardrobeHeaderRow}>
                  <Text style={styles.giftWallTitle}>Gift Wall</Text>
                  <Text style={styles.rateNote}>{hostStats?.totalGiftsCount ?? 0} total received</Text>
                </View>
                <View style={styles.giftWallRow}>
                  {giftWallItems.map((g) => (
                    <View key={g.name} style={styles.giftWallItem}>
                      <Gift3DArtwork
                        giftId={g.name === 'Rose' ? 1 : g.name === 'Crown' ? 4 : g.name === 'Castle' ? 7 : 6}
                        size={36}
                      />
                      <Text style={styles.giftWallName} numberOfLines={1}>{g.name}</Text>
                      <Text style={styles.giftWallCount}>×{g.count}</Text>
                    </View>
                  ))}
                </View>
              </View>

              <TouchableOpacity
                activeOpacity={0.85}
                style={styles.menuCard}
                onPress={() => {
                  setAchievementsVisible(false);
                  setTimeout(() => setVipVisible(true), 220);
                }}
              >
                <View style={styles.menuLeft}>
                  <Crown size={18} color="#F5D08A" />
                  <Text style={styles.menuTitle}>View VIP Perks</Text>
                </View>
                <View style={styles.menuRight}>
                  <ChevronRight size={18} color="#64748B" />
                </View>
              </TouchableOpacity>
            </ScrollView>
          </View>
        </View>
      </Modal>

      <TransactionLedgerModal
        visible={txVisible}
        onClose={() => setTxVisible(false)}
        transactions={transactions}
        modalMaxWidth={modalMaxWidth}
        height={height}
        horizontalPad={horizontalPad}
        bottomInset={insets.bottom}
      />

      <ReferralModal
        visible={referralVisible}
        onClose={() => setReferralVisible(false)}
        referralCode={referralCode}
        friendCode={friendCode}
        setFriendCode={setFriendCode}
        redeemedReferral={redeemedReferral}
        onRedeem={redeemReferralCode}
        setDialog={setDialog}
        sheetDialog={sheetDialog}
        setSheetDialog={setSheetDialog}
        modalMaxWidth={modalMaxWidth}
        height={height}
        horizontalPad={horizontalPad}
        bottomInset={insets.bottom}
      />

      <AppDialog dialog={dialog} onClose={() => setDialog(null)} />
      <GiftAnimationOverlay />
    </View>
  );

}
