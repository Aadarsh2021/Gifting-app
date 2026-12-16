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
                        void createMomentApi({
                          content: 'Profile highlight photo',
                          mediaUrl: res.url,
                          authorName: displayName,
                          authorAvatar: user.avatar,
                        }).catch((err) => {
                          console.warn('[WalletScreen] highlight photo API failed:', err);
                        });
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
        onOpenEditProfile={openEditProfile}
        onOpenThemeChooser={() => setThemeModalVisible(true)}
        onOpenVip={() => setVipVisible(true)}
        onOpenKyc={() => setKycVisible(true)}
        onDeleteAccount={deleteAccount}
        onLogout={resetToAuth}
      />

      <TransactionLedgerModal
        visible={txVisible}
        onClose={() => setTxVisible(false)}
        transactions={transactions}
        modalMaxWidth={modalMaxWidth}
        height={height}
        horizontalPad={horizontalPad}
        bottomInset={insets.bottom}
      />

      <FollowingRoomsModal
        listModal={listModal}
        onClose={() => setListModal(null)}
        followingIds={followingIds}
        rooms={rooms}
        onToggleFollow={toggleFollow}
        onViewProfile={setViewedProfile}
        onJoinRoom={(rm) =>
          navigation.navigate('VoiceRoom', {
            roomId: rm.id,
            title: rm.title,
            hostName: rm.host,
            category: rm.category,
          })
        }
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
