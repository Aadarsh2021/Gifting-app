import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  Modal,
  Image,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CommonActions, useFocusEffect, useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { LinearGradient } from '../components/LinearGradient';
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
  Car,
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
  Plane,
} from 'lucide-react-native';
import { COLORS, RADIUS } from '../theme/tokens';
import { AvatarFrameId, EntryRideId, useAppStore } from '../store/useAppStore';
import { useGiftStore } from '../store/useGiftStore';
import { INDIAN_LANGUAGES } from '../data/catalog';
import { RootStackParamList } from '../navigation/RootNavigator';
import VipPerksModal from '../components/VipPerksModal';
import CoinRechargeModal from '../components/CoinRechargeModal';
import UserProfileModal, { PublicProfileData } from '../components/UserProfileModal';
import GiftAnimationOverlay from '../components/GiftAnimationOverlay';
import AppDialog, { AppDialogCard, AppDialogConfig } from '../components/AppDialog';
import { isUuid, supabase } from '../services/supabase';
import { deleteAccountApi, requestUpiPayout, verifySelfieKycApi } from '../services/api';

const MY_AVATAR = 'https://i.pravatar.cc/200?u=indigo-djsir';

const FRAME_CONFIG: Record<
  AvatarFrameId,
  { name: string; cost: number; colors: readonly [string, string, string] }
> = {
  gold: { name: 'Champagne Ring', cost: 0, colors: ['#FDE68A', '#E5A93C', '#F5D08A'] },
  neon: { name: 'Indigo Pulse', cost: 0, colors: ['#818CF8', '#EC4899', '#38BDF8'] },
  royal: { name: 'Velvet Prism', cost: 499, colors: ['#8B5CF6', '#F5D08A', '#DB2777'] },
  emerald: { name: 'Emerald Aura', cost: 799, colors: ['#10B981', '#3B82F6', '#34D399'] },
};

const RIDE_CONFIG: { id: EntryRideId; label: string; cost: number; tag: string }[] = [
  { id: 'Neon Sports Car', label: 'Sports Car', cost: 0, tag: 'Owned' },
  { id: 'Royal Carriage', label: 'Velvet Carriage', cost: 899, tag: '899c' },
  { id: 'Cyber Superbike', label: 'Superbike', cost: 1299, tag: '1,299c' },
  { id: 'Golden Jet', label: 'Golden Jet', cost: 2499, tag: '2,499c' },
];

type ProfileTab = 'Wallet' | 'Wardrobe' | 'Profile';

export default function WalletScreen() {
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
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
    addProfilePhoto,
  } = useAppStore();
  const { triggerEntrance } = useGiftStore();

  const [activeTab, setActiveTab] = useState<ProfileTab>('Wallet');
  const [vipVisible, setVipVisible] = useState(false);
  const [rechargeVisible, setRechargeVisible] = useState(false);
  const [settingsVisible, setSettingsVisible] = useState(false);
  const [txVisible, setTxVisible] = useState(false);
  const [referralVisible, setReferralVisible] = useState(false);
  const [kycVisible, setKycVisible] = useState(false);
  const [listModal, setListModal] = useState<'following' | 'rooms' | null>(null);
  const [viewedProfile, setViewedProfile] = useState<PublicProfileData | null>(null);
  const [avatarFailed, setAvatarFailed] = useState(false);
  const [copiedId, setCopiedId] = useState(false);
  const [dialog, setDialog] = useState<AppDialogConfig | null>(null);
  const [sheetDialog, setSheetDialog] = useState<AppDialogConfig | null>(null);

  const [upiId, setUpiId] = useState('aarav.mehta@okicici');
  const [lastPayout, setLastPayout] = useState('Last payout: ₹1,200 (IMPS)');
  const [friendCode, setFriendCode] = useState('');
  const [appealNote, setAppealNote] = useState('');
  const [payoutBusy, setPayoutBusy] = useState(false);

  // Edit profile form state
  const [draftName, setDraftName] = useState(user?.name || 'DJ Sir');
  const [draftCity, setDraftCity] = useState(user?.city || 'Mumbai, IN');
  const [draftLang, setDraftLang] = useState(user?.language || 'Hindi');

  useFocusEffect(
    React.useCallback(() => {
      void hydrateFromSupabase();
    }, [hydrateFromSupabase]),
  );

  const isCompact = width < 360;
  const isTablet = width >= 600;
  const horizontalPad = isTablet ? 24 : isCompact ? 14 : 16;
  const shellWidth = Math.min(width, 680);
  const innerWidth = shellWidth - horizontalPad * 2;
  const wardrobeCardWidth = Math.floor((innerWidth - 36) / 2);
  const photoTileSize = Math.floor((innerWidth - 42) / 3);
  const modalMaxWidth = isTablet ? 560 : 500;

  const inrValue = user ? ((user.points / 10000) * 80).toFixed(2) : '0.00';
  const inrNumeric = Number(inrValue);
  const wealthLv = user?.wealthLevel ?? 18;
  const charmLv = user?.charmLevel ?? 14;
  const wealthPct = Math.min(100, Math.max(74, wealthLv * 4));
  const charmPct = Math.min(100, Math.max(62, charmLv * 4));
  const displayName = user?.name || 'DJ Sir';
  const vipTier = user?.vipTier ?? 4;
  const displayId = String(user?.uid ?? 7777);
  const activeFrameColors = FRAME_CONFIG[equippedFrame]?.colors ?? FRAME_CONFIG.gold.colors;

  const openSettings = () => {
    setDraftName(user?.name || 'DJ Sir');
    setDraftCity(user?.city || 'Mumbai, IN');
    setDraftLang(user?.language || 'Hindi');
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
    setSettingsVisible(false);
  };

  const handleCopyId = () => {
    setCopiedId(true);
    setTimeout(() => setCopiedId(false), 1800);
  };

  const resetToAuth = async () => {
    setSettingsVisible(false);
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
        setLastPayout(`Last payout: ₹${Number(res.inrAmount).toFixed(2)} (${cleanUpi})`);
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
    setLastPayout(`Last payout: ₹${inrValue} (${cleanUpi})`);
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

  const handleSelectFrame = (frameId: AvatarFrameId) => {
    const cfg = FRAME_CONFIG[frameId];
    const ok = equipFrame(frameId, cfg.cost);
    if (!ok) {
      setDialog({
        title: 'Insufficient Coins',
        message: `Need ${cfg.cost.toLocaleString()} coins for ${cfg.name}.`,
        tone: 'danger',
        confirmLabel: 'OK',
      });
    }
  };

  const handleSelectRide = (rideId: EntryRideId, label: string, cost: number) => {
    const ok = equipRide(rideId, cost);
    if (!ok) {
      setDialog({
        title: 'Insufficient Coins',
        message: `Need ${cost.toLocaleString()} coins for ${label}.`,
        tone: 'danger',
        confirmLabel: 'OK',
      });
    }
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
      <ScrollView
        style={styles.container}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{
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
              accessibilityLabel="Edit profile and settings"
            >
              <Settings size={16} color="#CBD5E1" />
            </TouchableOpacity>
          </View>
        </View>

        {/* Clean Identity Block */}
        <View style={[styles.heroProfileRow, { paddingHorizontal: horizontalPad }]}>
          <TouchableOpacity
            activeOpacity={0.9}
            onPress={() => setActiveTab('Wardrobe')}
            style={styles.avatarWrap}
          >
            <LinearGradient colors={activeFrameColors} style={styles.avatarRing}>
              <View style={styles.avatarInner}>
                {!avatarFailed ? (
                  <Image
                    source={{ uri: user?.avatar || MY_AVATAR }}
                    style={styles.avatarImg}
                    resizeMode="cover"
                    onError={() => setAvatarFailed(true)}
                  />
                ) : (
                  <Text style={styles.avatarText}>{displayName.slice(0, 2).toUpperCase()}</Text>
                )}
              </View>
            </LinearGradient>
          </TouchableOpacity>

          <View style={styles.profileMeta}>
            <View style={styles.nameEditRow}>
              <Text style={[styles.profileName, isCompact && { fontSize: 19 }]} numberOfLines={1}>
                {displayName}
              </Text>
              <TouchableOpacity onPress={openSettings} style={styles.editPill}>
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
            <Text style={styles.statValue}>1,284</Text>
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
          {(['Wallet', 'Wardrobe', 'Profile'] as const).map((tab) => {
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

        <View style={[styles.bodyWrap, { paddingHorizontal: horizontalPad }]}>
          {activeTab === 'Wallet' ? (
            <>
              {/* Premium Credit-Card Style Coins Balance */}
              <LinearGradient
                colors={['#1F130B', '#11131D']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={styles.coinsCard}
              >
                <View style={StyleSheet.absoluteFillObject} pointerEvents="none">
                   {/* Fake card chip / texture glow */}
                   <View style={styles.cardChipGlow} />
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={styles.coinsLabel}>INDIGO WALLET</Text>
                  <View style={styles.coinsRow}>
                    <Coins size={26} color="#F5D08A" />
                    <Text style={[styles.coinsValue, isCompact && { fontSize: 24 }]}>
                      {(user?.coins ?? 14850).toLocaleString()}
                    </Text>
                  </View>
                </View>
                <TouchableOpacity activeOpacity={0.9} onPress={() => setRechargeVisible(true)}>
                  <LinearGradient
                    colors={['#FDE68A', '#E5A93C']}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 0 }}
                    style={styles.rechargeBtn}
                  >
                    <Text style={styles.rechargeText}>+ Top Up</Text>
                  </LinearGradient>
                </TouchableOpacity>
              </LinearGradient>

              {/* Daily Check-in + Refer (Treasure Chest Vibe) */}
              <View style={styles.quickActionGrid}>
                <TouchableOpacity
                  activeOpacity={0.86}
                  style={[styles.quickActionCard, checkedInToday && styles.quickActionDone]}
                  onPress={() => {
                    const earned = claimDailyCheckIn();
                    if (earned > 0) {
                      setDialog({
                        title: 'Daily Check-In',
                        message: `+${earned} coins added (Day ${checkInStreak + 1}).`,
                        tone: 'success',
                        confirmLabel: 'Nice',
                      });
                    } else {
                      setDialog({
                        title: 'Already Claimed',
                        message: 'Come back tomorrow for your next check-in.',
                        tone: 'info',
                        confirmLabel: 'OK',
                      });
                    }
                  }}
                >
                  <CalendarCheck size={17} color={checkedInToday ? '#34D399' : '#F5D08A'} />
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={styles.quickActionTitle} numberOfLines={1}>
                      {checkedInToday ? `Day ${checkInStreak} done` : `Day ${checkInStreak + 1} check-in`}
                    </Text>
                    <Text style={styles.quickActionSub} numberOfLines={1}>
                      {checkedInToday
                        ? 'Streak active'
                        : `+${Math.min(500, 50 * (checkInStreak + 1))} coins`}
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

              {/* Host Earnings & UPI Payout */}
              <View style={styles.earningsCard}>
                <View style={styles.earningsHeader}>
                  <Text style={styles.earningsTitle}>Host earnings</Text>
                  <Text style={styles.rateNote}>10,000 pts = ₹80</Text>
                </View>

                <Text style={styles.amountValue}>₹{inrValue}</Text>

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
                    {lastPayout}
                  </Text>
                  <Text style={styles.payoutSettled}>History →</Text>
                </TouchableOpacity>
              </View>

              {/* Account Utility List */}
              <View style={styles.menuCard}>
                <TouchableOpacity style={styles.menuRow} onPress={() => setVipVisible(true)}>
                  <View style={styles.menuLeft}>
                    <Crown size={16} color="#F5D08A" />
                    <Text style={styles.menuTitle}>VIP &amp; Vanity ID</Text>
                  </View>
                  <View style={styles.menuRight}>
                    <Text style={styles.menuSub}>{user?.vipDaysLeft ?? 30}d left</Text>
                    <ChevronRight size={16} color="#64748B" />
                  </View>
                </TouchableOpacity>

                <TouchableOpacity style={styles.menuRow} onPress={() => setKycVisible(true)}>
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
                  onPress={deleteAccount}
                >
                  <View style={styles.menuLeft}>
                    <Trash2 size={16} color="#F87171" />
                    <Text style={[styles.menuTitle, { color: '#F87171' }]}>Delete account</Text>
                  </View>
                  <ChevronRight size={16} color="#64748B" />
                </TouchableOpacity>
              </View>
            </>
          ) : activeTab === 'Wardrobe' ? (
            <View style={styles.wardrobeWrap}>
              {/* Avatar Frames */}
              <View style={styles.wardrobeSection}>
                <Text style={styles.wardrobeTitle}>Avatar frames</Text>
                <View style={styles.wardrobeGrid}>
                  {(Object.keys(FRAME_CONFIG) as AvatarFrameId[]).map((frameId) => {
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
                        <LinearGradient colors={cfg.colors} style={styles.framePreviewRing}>
                          <View style={styles.framePreviewCore} />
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
                            {equipped ? 'Equipped' : owned ? 'Equip' : `${cfg.cost}c`}
                          </Text>
                        </View>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>

              {/* Entry Rides */}
              <View style={styles.wardrobeSection}>
                <View style={styles.wardrobeHeaderRow}>
                  <Text style={styles.wardrobeTitle}>Entry rides</Text>
                  <TouchableOpacity style={styles.previewRideBtn} onPress={previewRideEntrance}>
                    <Play size={11} color="#05060A" />
                    <Text style={styles.previewRideText}>Preview</Text>
                  </TouchableOpacity>
                </View>

                <View style={styles.wardrobeGrid}>
                  {RIDE_CONFIG.map((ride) => {
                    const owned = ownedRides.includes(ride.id);
                    const equipped = equippedRide === ride.id;
                    const Icon =
                      ride.id === 'Golden Jet'
                        ? Plane
                        : ride.id === 'Cyber Superbike'
                          ? Zap
                          : ride.id === 'Royal Carriage'
                            ? Crown
                            : Car;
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
                        <View style={styles.rideIconCircle}>
                          <Icon size={19} color="#F5D08A" />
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
              </View>
            </View>
          ) : (
            <View style={styles.galleryWrap}>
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

              {/* Family */}
              <TouchableOpacity
                activeOpacity={0.85}
                style={styles.familyCard}
                onPress={() => setVipVisible(true)}
              >
                <View style={styles.familyLeft}>
                  <View style={styles.familyBadge}>
                    <Shield size={18} color="#F5D08A" />
                  </View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={styles.familyTitle} numberOfLines={1}>
                      {familyName}
                    </Text>
                    <Text style={styles.familySub} numberOfLines={1}>
                      Rank #3 · 42 members · 1.84M pts
                    </Text>
                  </View>
                </View>
                <ChevronRight size={18} color="#64748B" />
              </TouchableOpacity>

              {/* CP Partner */}
              <TouchableOpacity
                activeOpacity={0.85}
                style={styles.familyCard}
                onPress={() =>
                  cpPartner
                    ? setViewedProfile({ name: cpPartner.name, avatar: cpPartner.avatar })
                    : setListModal('following')
                }
              >
                <View style={styles.familyLeft}>
                  <View style={styles.familyBadge}>
                    <Heart size={18} color="#FB7185" />
                  </View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={styles.familyTitle} numberOfLines={1}>
                      {cpPartner ? `${cpPartner.name} (CP Lv.${cpPartner.level})` : 'No CP partner'}
                    </Text>
                    <Text style={styles.familySub} numberOfLines={1}>
                      {cpPartner
                        ? `${cpPartner.ringName} · ${cpPartner.cpPoints.toLocaleString()} pts`
                        : 'Open a user profile to propose CP'}
                    </Text>
                  </View>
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
                    style={styles.unfollowBtn}
                  >
                    <Text style={styles.unfollowText}>Unbind</Text>
                  </TouchableOpacity>
                ) : (
                  <ChevronRight size={18} color="#64748B" />
                )}
              </TouchableOpacity>

              {/* Highlights Photo Grid */}
              <View style={styles.wardrobeSection}>
                <View style={styles.wardrobeHeaderRow}>
                  <Text style={styles.wardrobeTitle}>Highlights ({profilePhotos.length})</Text>
                  <TouchableOpacity
                    style={styles.addPhotoBtn}
                    onPress={() =>
                      addProfilePhoto(`https://picsum.photos/seed/indigo-${Date.now()}/400/400`)
                    }
                  >
                    <Plus size={12} color="#05060A" />
                    <Text style={styles.addPhotoText}>Add</Text>
                  </TouchableOpacity>
                </View>

                <View style={styles.photoGrid}>
                  {profilePhotos.map((uri, idx) => (
                    <View
                      key={`${uri}-${idx}`}
                      style={[styles.photoTile, { width: photoTileSize, height: photoTileSize }]}
                    >
                      <Image source={{ uri }} style={styles.photoImg} resizeMode="cover" />
                    </View>
                  ))}
                </View>
              </View>
            </View>
          )}
        </View>
      </ScrollView>

      <VipPerksModal visible={vipVisible} onClose={() => setVipVisible(false)} />
      <CoinRechargeModal visible={rechargeVisible} onClose={() => setRechargeVisible(false)} />

      {/* Settings & Edit Profile Modal */}
      <Modal
        visible={settingsVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setSettingsVisible(false)}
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
                onPress={() => setSettingsVisible(false)}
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
            </ScrollView>

            <TouchableOpacity style={styles.saveBtn} onPress={saveProfile}>
              <Text style={styles.saveBtnText}>Save changes</Text>
            </TouchableOpacity>

            <TouchableOpacity style={styles.logoutBtn} onPress={resetToAuth}>
              <LogOut size={15} color="#F87171" />
              <Text style={styles.logoutText}>Log out</Text>
            </TouchableOpacity>
          </View>
          {sheetDialog ? <AppDialogCard {...sheetDialog} onClose={() => setSheetDialog(null)} /> : null}
        </KeyboardAvoidingView>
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
              onPress={() => {
                const ok = redeemReferralCode(friendCode);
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
    </View>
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
    width: 22,
    borderRadius: 2,
    backgroundColor: '#F5D08A',
  },
  bodyWrap: { gap: 13 },
  coinsCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    borderRadius: 20,
    borderWidth: 1.5,
    borderColor: 'rgba(245, 208, 138, 0.2)',
    padding: 22,
    shadowColor: '#F5D08A',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.15,
    shadowRadius: 12,
    elevation: 8,
    overflow: 'hidden',
  },
  cardChipGlow: {
    position: 'absolute',
    top: -30,
    right: -20,
    width: 100,
    height: 100,
    borderRadius: 50,
    backgroundColor: 'rgba(245, 208, 138, 0.1)',
  },
  coinsLabel: { color: '#F5D08A', fontSize: 11.5, fontWeight: '800', letterSpacing: 1 },
  coinsRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 4 },
  coinsValue: { color: '#F8FAFC', fontSize: 28, fontWeight: '900', letterSpacing: -0.5 },
  rechargeBtn: { paddingHorizontal: 20, paddingVertical: 12, borderRadius: RADIUS.full, shadowColor: '#F5D08A', shadowOpacity: 0.3, shadowRadius: 6, elevation: 4 },
  rechargeText: { color: '#05060A', fontSize: 13.5, fontWeight: '900' },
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
  wardrobeWrap: { gap: 14 },
  wardrobeSection: {
    backgroundColor: '#11131D',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.06)',
    padding: 14,
    gap: 12,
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
  wardrobeGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  wardrobeCard: {
    backgroundColor: '#171A26',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'transparent',
    padding: 13,
    alignItems: 'center',
    gap: 7,
  },
  wardrobeCardActive: { borderColor: 'rgba(245,208,138,0.55)', backgroundColor: 'rgba(245,208,138,0.08)' },
  framePreviewRing: { width: 44, height: 44, borderRadius: 22, padding: 3, alignItems: 'center', justifyContent: 'center' },
  framePreviewCore: { width: '100%', height: '100%', borderRadius: 19, backgroundColor: '#11131D' },
  rideIconCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#11131D',
    alignItems: 'center',
    justifyContent: 'center',
  },
  wardrobeItemName: { color: '#F8FAFC', fontSize: 12.5, fontWeight: '700' },
  wardrobePill: {
    backgroundColor: '#11131D',
    paddingHorizontal: 11,
    paddingVertical: 4,
    borderRadius: RADIUS.full,
  },
  wardrobePillEquipped: { backgroundColor: '#F5D08A' },
  wardrobePillText: { color: '#CBD5E1', fontSize: 11, fontWeight: '700' },
  galleryWrap: { gap: 12 },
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
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.8)', justifyContent: 'flex-end' },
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
});
