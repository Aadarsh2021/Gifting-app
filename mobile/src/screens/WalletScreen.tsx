import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  Modal,
  Image,
  StyleSheet,
  Alert,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CommonActions, useNavigation } from '@react-navigation/native';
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
  Award,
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
import { COLORS, RADIUS, SPACING } from '../theme/tokens';
import { AvatarFrameId, EntryRideId, useAppStore } from '../store/useAppStore';
import { useGiftStore } from '../store/useGiftStore';
import { INDIAN_LANGUAGES } from '../data/catalog';
import { RootStackParamList } from '../navigation/RootNavigator';
import VipPerksModal from '../components/VipPerksModal';
import CoinRechargeModal from '../components/CoinRechargeModal';
import UserProfileModal, { PublicProfileData } from '../components/UserProfileModal';
import GiftAnimationOverlay from '../components/GiftAnimationOverlay';

const MY_AVATAR = 'https://i.pravatar.cc/200?u=indigo-djsir';

const FRAME_CONFIG: Record<
  AvatarFrameId,
  { name: string; cost: number; colors: readonly [string, string, string] }
> = {
  gold: { name: 'Golden Crown', cost: 0, colors: ['#F59E0B', '#EC4899', '#F59E0B'] },
  neon: { name: 'Neon Pulse', cost: 0, colors: ['#6366F1', '#EC4899', '#38BDF8'] },
  royal: { name: 'Royal Prism', cost: 499, colors: ['#8B5CF6', '#FDE047', '#DB2777'] },
  emerald: { name: 'Emerald Aura', cost: 799, colors: ['#10B981', '#3B82F6', '#34D399'] },
};

const RIDE_CONFIG: { id: EntryRideId; cost: number; tag: string }[] = [
  { id: 'Neon Sports Car', cost: 0, tag: 'Owned' },
  { id: 'Royal Carriage', cost: 899, tag: '899c' },
  { id: 'Cyber Superbike', cost: 1299, tag: '1,299c' },
  { id: 'Golden Jet', cost: 2499, tag: '2,499c' },
];

type ProfileTab = 'Overview' | 'Wardrobe' | 'Gallery';

export default function WalletScreen() {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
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

  const [activeTab, setActiveTab] = useState<ProfileTab>('Overview');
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

  const [upiId, setUpiId] = useState('aarav.mehta@okicici');
  const [lastPayout, setLastPayout] = useState('Last Payout: ₹1,200 (IMPS 18s)');
  const [friendCode, setFriendCode] = useState('');
  const [appealNote, setAppealNote] = useState('');

  // Edit profile form state
  const [draftName, setDraftName] = useState(user?.name || 'DJ Sir');
  const [draftCity, setDraftCity] = useState(user?.city || 'Mumbai, IN');
  const [draftLang, setDraftLang] = useState(user?.language || 'Hindi');

  const inrValue = user ? ((user.points / 10000) * 80).toFixed(2) : '0.00';
  const inrNumeric = Number(inrValue);
  const wealthLv = user?.wealthLevel ?? 18;
  const charmLv = user?.charmLevel ?? 14;
  const wealthPct = Math.min(100, Math.max(74, wealthLv * 4));
  const charmPct = Math.min(100, Math.max(62, charmLv * 4));
  const displayName = user?.name || 'DJ Sir';
  const vipTier = user?.vipTier ?? 4;
  const displayId = String(user?.uid ?? 7777);
  const isTablet = width >= 600;
  const horizontalPad = isTablet ? 24 : width < 360 ? 12 : 16;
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
      Alert.alert('Invalid Name', 'Please enter at least 2 characters.');
      return;
    }
    updateProfile({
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

  const resetToAuth = () => {
    setSettingsVisible(false);
    setUser(null);
    navigation.dispatch(
      CommonActions.reset({
        index: 0,
        routes: [{ name: 'Auth' }],
      }),
    );
  };

  const handleWithdraw = () => {
    if (!upiId.includes('@')) {
      Alert.alert('Invalid UPI ID', 'Please enter a valid UPI ID (e.g. name@okicici).');
      return;
    }
    if (inrNumeric < 100) {
      Alert.alert(
        'Minimum ₹100 Required',
        `Current host earnings: ₹${inrValue}. Earn ₹${(100 - inrNumeric).toFixed(2)} more to withdraw.`,
      );
      return;
    }
    const pointsToDeduct = user?.points ?? 0;
    updateBalances(0, -pointsToDeduct);
    addTransaction({
      title: `Host Payout (${upiId})`,
      amount: `₹${inrValue}`,
      kind: 'payout',
    });
    setLastPayout(`Last Payout: ₹${inrValue} (${upiId})`);
    Alert.alert('Instant UPI Payout Sent', `₹${inrValue} transferred via IMPS to ${upiId}!`);
  };

  const deleteAccount = () => {
    Alert.alert(
      'Delete Account (DPDP)',
      'This will permanently delete your account and personal data under DPDP rules. This action cannot be undone.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Request Deletion',
          style: 'destructive',
          onPress: resetToAuth,
        },
      ],
    );
  };

  const handleSelectFrame = (frameId: AvatarFrameId) => {
    const cfg = FRAME_CONFIG[frameId];
    const ok = equipFrame(frameId, cfg.cost);
    if (!ok) {
      Alert.alert('Insufficient Coins', `Need ${cfg.cost.toLocaleString()} Coins to unlock ${cfg.name}.`);
    }
  };

  const handleSelectRide = (rideId: EntryRideId, cost: number) => {
    const ok = equipRide(rideId, cost);
    if (!ok) {
      Alert.alert('Insufficient Coins', `Need ${cost.toLocaleString()} Coins to unlock ${rideId}.`);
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
        contentContainerStyle={{
          paddingBottom: Math.max(insets.bottom + 28, 36),
          gap: 14,
        }}
        showsVerticalScrollIndicator={false}
      >
        {/* Luxury Gradient Hero Header */}
        <LinearGradient
          colors={['#312E81', '#6D28D9', '#9D174D']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={[
            styles.heroBanner,
            {
              paddingTop: Math.max(insets.top + 12, 20),
              paddingHorizontal: horizontalPad,
            },
          ]}
        >
          <View style={styles.topHeader}>
            <TouchableOpacity style={styles.svipTopPill} onPress={() => setVipVisible(true)}>
              <Crown size={12} color="#2A1700" />
              <Text style={styles.svipTopText}>SVIP {vipTier} • ACTIVE</Text>
            </TouchableOpacity>
            <View style={styles.headerBtns}>
              <TouchableOpacity
                style={styles.glassIconBtn}
                onPress={() => setTxVisible(true)}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                accessibilityRole="button"
                accessibilityLabel="Transaction history"
              >
                <History size={16} color="#FFFFFF" />
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.glassIconBtn}
                onPress={openSettings}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                accessibilityRole="button"
                accessibilityLabel="Edit profile and settings"
              >
                <Settings size={16} color="#FFFFFF" />
              </TouchableOpacity>
            </View>
          </View>

          <View style={styles.heroProfileRow}>
            <TouchableOpacity activeOpacity={0.9} onPress={() => setActiveTab('Wardrobe')} style={styles.avatarWrap}>
              <LinearGradient colors={activeFrameColors} style={styles.avatarRing}>
                <View style={styles.avatarInner}>
                  {!avatarFailed ? (
                    <Image
                      source={{ uri: MY_AVATAR }}
                      style={styles.avatarImg}
                      resizeMode="cover"
                      onError={() => setAvatarFailed(true)}
                    />
                  ) : (
                    <Text style={styles.avatarText}>{displayName.slice(0, 2).toUpperCase()}</Text>
                  )}
                </View>
              </LinearGradient>
              <View style={styles.vipOverlapBadge}>
                <Crown size={9} color="#2A1700" />
                <Text style={styles.vipOverlapText}>VIP {vipTier}</Text>
              </View>
            </TouchableOpacity>

            <View style={styles.profileMeta}>
              <View style={styles.nameEditRow}>
                <Text style={styles.profileName} numberOfLines={1}>{displayName}</Text>
                <TouchableOpacity onPress={openSettings} style={styles.editPill}>
                  <Edit3 size={11} color="#FFFFFF" />
                  <Text style={styles.editPillText}>Edit</Text>
                </TouchableOpacity>
              </View>

              <View style={styles.profileSubRow}>
                <TouchableOpacity
                  onPress={handleCopyId}
                  style={styles.idPill}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                  accessibilityRole="button"
                  accessibilityLabel={`Copy user ID ${displayId}`}
                >
                  <Text style={styles.idPillText}>{copiedId ? `Copied #${displayId}` : `ID: ${displayId}`}</Text>
                  {copiedId ? <Check size={10} color="#2A1700" /> : <Copy size={10} color="#2A1700" />}
                </TouchableOpacity>
                <View style={styles.locPill}>
                  <MapPin size={10} color="rgba(255,255,255,0.85)" />
                  <Text style={styles.locationText}>
                    {user?.language ?? 'Hindi'} • {user?.city ?? 'Mumbai, IN'}
                  </Text>
                </View>
              </View>
            </View>
          </View>

          {/* Frosted Social Stats Strip */}
          <View style={styles.heroStatsBar}>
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
              <Text style={styles.statLabel}>Live Rooms</Text>
            </TouchableOpacity>
          </View>
        </LinearGradient>

        <View style={[styles.bodyWrap, { paddingHorizontal: horizontalPad }]}>
          {/* Nobility Medals & Perks Strip */}
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.medalRow}>
            <TouchableOpacity style={styles.medalPill} onPress={() => setActiveTab('Wardrobe')}>
              <Car size={13} color={COLORS.gold} />
              <Text style={styles.medalText}>{equippedRide}</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.medalPill} onPress={() => setVipVisible(true)}>
              <Award size={13} color={COLORS.accentMagenta} />
              <Text style={styles.medalText}>PK Champion</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.medalPillEmerald} onPress={() => setKycVisible(true)}>
              <ShieldCheck size={13} color={COLORS.emerald} />
              <Text style={[styles.medalText, { color: COLORS.emerald }]}>
                {user?.kycStatus === 'verified' ? 'Selfie KYC • 0 Strikes' : 'Verify Selfie KYC'}
              </Text>
            </TouchableOpacity>
          </ScrollView>

          {/* 3-Tab Profile Switcher */}
          <View style={styles.profileTabBar}>
            {(['Overview', 'Wardrobe', 'Gallery'] as const).map((tab) => {
              const active = activeTab === tab;
              return (
                <TouchableOpacity
                  key={tab}
                  onPress={() => setActiveTab(tab)}
                  style={[styles.profileTabBtn, active && styles.profileTabBtnActive]}
                >
                  <Text style={[styles.profileTabText, active && styles.profileTabTextActive]}>{tab}</Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {activeTab === 'Overview' ? (
            <>
              {/* Daily Check-In + Instant Referral Strip */}
              <View style={styles.quickActionGrid}>
                <TouchableOpacity
                  activeOpacity={0.88}
                  style={[styles.quickActionCard, checkedInToday && styles.quickActionDone]}
                  onPress={() => {
                    const earned = claimDailyCheckIn();
                    if (earned > 0) {
                      Alert.alert('Daily Check-In Claimed!', `+${earned} Coins added (Day ${checkInStreak + 1} Streak)!`);
                    } else {
                      Alert.alert('Already Claimed', 'Come back tomorrow to keep your 7-day coin streak!');
                    }
                  }}
                >
                  <CalendarCheck size={17} color={checkedInToday ? COLORS.emerald : COLORS.gold} />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.quickActionTitle}>
                      {checkedInToday ? `Day ${checkInStreak} Claimed` : `Day ${checkInStreak + 1} Check-In`}
                    </Text>
                    <Text style={styles.quickActionSub}>
                      {checkedInToday ? 'Streak active' : `+${Math.min(500, 50 * (checkInStreak + 1))} Free Coins`}
                    </Text>
                  </View>
                </TouchableOpacity>

                <TouchableOpacity
                  activeOpacity={0.88}
                  style={styles.quickActionCard}
                  onPress={() => setReferralVisible(true)}
                >
                  <Gift size={17} color={COLORS.accentMagenta} />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.quickActionTitle}>Refer &amp; Earn</Text>
                    <Text style={styles.quickActionSub}>
                      {redeemedReferral ? 'Reward Credited' : '+250 Instant Coins'}
                    </Text>
                  </View>
                </TouchableOpacity>
              </View>

              {/* 2-Column Wealth & Charm Level Cards */}
              <View style={styles.xpGridRow}>
                <View style={styles.xpCard}>
                  <View style={styles.xpHeaderRow}>
                    <View style={styles.xpTitleRow}>
                      <Sparkles size={13} color={COLORS.gold} />
                      <Text style={[styles.xpLabel, { color: COLORS.gold }]}>Wealth Lv.{wealthLv}</Text>
                    </View>
                    <Text style={styles.xpPct}>{wealthPct}%</Text>
                  </View>
                  <View style={styles.track}>
                    <View style={[styles.fill, { width: `${wealthPct}%`, backgroundColor: COLORS.gold }]} />
                  </View>
                </View>

                <View style={styles.xpCard}>
                  <View style={styles.xpHeaderRow}>
                    <View style={styles.xpTitleRow}>
                      <Crown size={13} color={COLORS.accentMagenta} />
                      <Text style={[styles.xpLabel, { color: COLORS.accentMagenta }]}>Charm Lv.{charmLv}</Text>
                    </View>
                    <Text style={styles.xpPct}>{charmPct}%</Text>
                  </View>
                  <View style={styles.track}>
                    <View style={[styles.fill, { width: `${charmPct}%`, backgroundColor: COLORS.accentMagenta }]} />
                  </View>
                </View>
              </View>

              {/* Gradient Coins Wallet Card */}
              <LinearGradient
                colors={['#1E1B4B', '#312E81']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={styles.coinsCard}
              >
                <View>
                  <Text style={styles.coinsLabel}>Indigo Coins Balance</Text>
                  <View style={styles.coinsRow}>
                    <Coins size={24} color={COLORS.gold} />
                    <Text style={styles.coinsValue}>{(user?.coins ?? 14850).toLocaleString()}</Text>
                  </View>
                </View>
                <TouchableOpacity activeOpacity={0.9} onPress={() => setRechargeVisible(true)}>
                  <LinearGradient
                    colors={[COLORS.gold, '#D97706']}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 0 }}
                    style={styles.rechargeBtn}
                  >
                    <Text style={styles.rechargeText}>+ Top Up</Text>
                  </LinearGradient>
                </TouchableOpacity>
              </LinearGradient>

              {/* Host Earnings (75% Split) Card */}
              <View style={styles.earningsCard}>
                <View style={styles.earningsHeader}>
                  <Text style={styles.earningsTitle}>Host Earnings (75% Fair Split)</Text>
                  <View style={styles.kycBadge}>
                    <ShieldCheck size={13} color={COLORS.emerald} />
                    <Text style={styles.kycText}>IMPS Ready</Text>
                  </View>
                </View>

                <View style={styles.amountRow}>
                  <Text style={styles.amountValue}>₹{inrValue}</Text>
                  <Text style={styles.rateNote}>10,000 pts = ₹80</Text>
                </View>

                <View style={styles.upiInputBox}>
                  <Text style={styles.upiPrefix}>UPI:</Text>
                  <TextInput
                    value={upiId}
                    onChangeText={setUpiId}
                    placeholder="yourname@okicici"
                    placeholderTextColor={COLORS.textSecondary}
                    autoCapitalize="none"
                    style={styles.upiInput}
                  />
                </View>

                <TouchableOpacity activeOpacity={0.9} style={styles.withdrawBtn} onPress={handleWithdraw}>
                  <Zap size={17} color={COLORS.bgPrimary} />
                  <Text style={styles.withdrawText}>Instant UPI Withdraw (Min ₹100)</Text>
                </TouchableOpacity>

                <TouchableOpacity style={styles.payoutFooter} onPress={() => setTxVisible(true)}>
                  <Text style={styles.payoutNote} numberOfLines={1}>{lastPayout}</Text>
                  <Text style={styles.payoutSettled}>View History →</Text>
                </TouchableOpacity>
              </View>

              {/* VIP Perks & DPDP Account Actions */}
              <View style={styles.footerActions}>
                <TouchableOpacity style={styles.vipPerksBtn} onPress={() => setVipVisible(true)}>
                  <Crown size={15} color={COLORS.gold} />
                  <Text style={styles.vipPerksText} numberOfLines={1}>
                    VIP Perks ({user?.vipDaysLeft ?? 30}d)
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity style={styles.deleteBtn} onPress={deleteAccount}>
                  <Trash2 size={14} color="#F87171" />
                  <Text style={styles.deleteText} numberOfLines={1}>Delete (DPDP)</Text>
                </TouchableOpacity>
              </View>
            </>
          ) : activeTab === 'Wardrobe' ? (
            <View style={styles.wardrobeWrap}>
              {/* Avatar Frames Backpack */}
              <View style={styles.wardrobeSection}>
                <Text style={styles.wardrobeTitle}>Avatar Frames</Text>
                <View style={styles.wardrobeGrid}>
                  {(Object.keys(FRAME_CONFIG) as AvatarFrameId[]).map((frameId) => {
                    const cfg = FRAME_CONFIG[frameId];
                    const owned = ownedFrames.includes(frameId);
                    const equipped = equippedFrame === frameId;
                    return (
                      <TouchableOpacity
                        key={frameId}
                        onPress={() => handleSelectFrame(frameId)}
                        style={[styles.wardrobeCard, equipped && styles.wardrobeCardActive]}
                      >
                        <LinearGradient colors={cfg.colors} style={styles.framePreviewRing}>
                          <View style={styles.framePreviewCore} />
                        </LinearGradient>
                        <Text style={styles.wardrobeItemName} numberOfLines={1}>{cfg.name}</Text>
                        <View style={[styles.wardrobePill, equipped && styles.wardrobePillEquipped]}>
                          <Text style={[styles.wardrobePillText, equipped && { color: COLORS.bgPrimary }]}>
                            {equipped ? 'Equipped' : owned ? 'Equip' : `${cfg.cost}c`}
                          </Text>
                        </View>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>

              {/* Entry Rides Backpack */}
              <View style={styles.wardrobeSection}>
                <View style={styles.wardrobeHeaderRow}>
                  <Text style={styles.wardrobeTitle}>VIP Entry Rides</Text>
                  <TouchableOpacity style={styles.previewRideBtn} onPress={previewRideEntrance}>
                    <Play size={11} color="#2A1700" />
                    <Text style={styles.previewRideText}>Preview Ride</Text>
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
                        onPress={() => handleSelectRide(ride.id, ride.cost)}
                        style={[styles.wardrobeCard, equipped && styles.wardrobeCardActive]}
                      >
                        <View style={styles.rideIconCircle}>
                          <Icon size={20} color={COLORS.gold} />
                        </View>
                        <Text style={styles.wardrobeItemName} numberOfLines={1}>{ride.id}</Text>
                        <View style={[styles.wardrobePill, equipped && styles.wardrobePillEquipped]}>
                          <Text style={[styles.wardrobePillText, equipped && { color: COLORS.bgPrimary }]}>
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
              {/* Family Guild Card */}
              <TouchableOpacity activeOpacity={0.85} style={styles.familyCard} onPress={() => setVipVisible(true)}>
                <View style={styles.familyLeft}>
                  <LinearGradient colors={[COLORS.accentIndigoGlow, COLORS.accentMagenta]} style={styles.familyBadge}>
                    <Shield size={20} color="#FFFFFF" />
                  </LinearGradient>
                  <View>
                    <Text style={styles.familyTitle}>Family: {familyName}</Text>
                    <Text style={styles.familySub}>Rank #3 • 42 Members • 1.84M Combat Pts</Text>
                  </View>
                </View>
                <ChevronRight size={20} color={COLORS.textSecondary} />
              </TouchableOpacity>

              {/* CP (Couple) Bonding Card */}
              <TouchableOpacity
                activeOpacity={0.85}
                style={styles.cpCard}
                onPress={() =>
                  cpPartner
                    ? setViewedProfile({ name: cpPartner.name, avatar: cpPartner.avatar })
                    : setListModal('following')
                }
              >
                <View style={styles.familyLeft}>
                  <LinearGradient colors={['#DB2777', '#F43F5E']} style={styles.familyBadge}>
                    <Heart size={20} color="#FFFFFF" />
                  </LinearGradient>
                  <View>
                    <Text style={styles.familyTitle}>
                      {cpPartner ? `CP Partner: ${cpPartner.name} (Lv.${cpPartner.level})` : 'No CP Bond Yet'}
                    </Text>
                    <Text style={styles.familySub}>
                      {cpPartner
                        ? `${cpPartner.ringName} • ${cpPartner.cpPoints.toLocaleString()} CP Pts`
                        : 'Tap any user profile → Propose CP to bond!'}
                    </Text>
                  </View>
                </View>
                {cpPartner ? (
                  <TouchableOpacity
                    onPress={() =>
                      Alert.alert('Unbind CP?', `Remove CP bond with ${cpPartner.name}?`, [
                        { text: 'Cancel', style: 'cancel' },
                        { text: 'Unbind', style: 'destructive', onPress: breakCpBond },
                      ])
                    }
                    style={styles.unfollowBtn}
                  >
                    <Text style={styles.unfollowText}>Unbind</Text>
                  </TouchableOpacity>
                ) : (
                  <ChevronRight size={20} color={COLORS.textSecondary} />
                )}
              </TouchableOpacity>

              {/* Highlights Photo Grid */}
              <View style={styles.wardrobeSection}>
                <View style={styles.wardrobeHeaderRow}>
                  <Text style={styles.wardrobeTitle}>Room Highlights ({profilePhotos.length})</Text>
                  <TouchableOpacity
                    style={styles.addPhotoBtn}
                    onPress={() =>
                      addProfilePhoto(`https://picsum.photos/seed/indigo-${Date.now()}/400/400`)
                    }
                  >
                    <Plus size={12} color="#FFFFFF" />
                    <Text style={styles.addPhotoText}>Add Highlight</Text>
                  </TouchableOpacity>
                </View>

                <View style={styles.photoGrid}>
                  {profilePhotos.map((uri, idx) => (
                    <View key={`${uri}-${idx}`} style={styles.photoTile}>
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
      <Modal visible={settingsVisible} transparent animationType="slide" onRequestClose={() => setSettingsVisible(false)}>
        <View style={styles.backdrop}>
          <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom + 16, 24) }]}>
            <View style={styles.sheetHeader}>
              <Text style={styles.sheetTitle}>Edit Profile &amp; Settings</Text>
              <TouchableOpacity
                onPress={() => setSettingsVisible(false)}
                style={styles.closeBtn}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                accessibilityRole="button"
                accessibilityLabel="Close settings"
              >
                <X size={16} color={COLORS.textSecondary} />
              </TouchableOpacity>
            </View>

            <Text style={styles.fieldLabel}>Stage Name</Text>
            <TextInput
              value={draftName}
              onChangeText={setDraftName}
              placeholder="Stage Name"
              placeholderTextColor={COLORS.textSecondary}
              style={styles.fieldInput}
            />

            <Text style={styles.fieldLabel}>City / Region</Text>
            <TextInput
              value={draftCity}
              onChangeText={setDraftCity}
              placeholder="Mumbai, IN"
              placeholderTextColor={COLORS.textSecondary}
              style={styles.fieldInput}
            />

            <Text style={styles.fieldLabel}>Primary Language</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
              {INDIAN_LANGUAGES.map((lang) => {
                const active = draftLang === lang;
                return (
                  <TouchableOpacity
                    key={lang}
                    onPress={() => setDraftLang(lang)}
                    style={[styles.langChip, active && styles.langChipActive]}
                  >
                    <Text style={[styles.langChipText, active && { color: '#FFFFFF' }]}>{lang}</Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>

            <TouchableOpacity style={styles.saveBtn} onPress={saveProfile}>
              <Text style={styles.saveBtnText}>Save Profile</Text>
            </TouchableOpacity>

            <TouchableOpacity style={styles.logoutBtn} onPress={resetToAuth}>
              <LogOut size={15} color="#F87171" />
              <Text style={styles.logoutText}>Log Out</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Transaction Ledger Modal */}
      <Modal visible={txVisible} transparent animationType="slide" onRequestClose={() => setTxVisible(false)}>
        <View style={styles.backdrop}>
          <View style={[styles.sheet, { maxHeight: '75%', paddingBottom: Math.max(insets.bottom + 16, 24) }]}>
            <View style={styles.sheetHeader}>
              <Text style={styles.sheetTitle}>Transaction History</Text>
              <TouchableOpacity
                onPress={() => setTxVisible(false)}
                style={styles.closeBtn}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                accessibilityRole="button"
                accessibilityLabel="Close transaction history"
              >
                <X size={16} color={COLORS.textSecondary} />
              </TouchableOpacity>
            </View>
            <ScrollView contentContainerStyle={{ gap: 8 }}>
              {transactions.map((tx) => (
                <View key={tx.id} style={styles.txRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.txTitle}>{tx.title}</Text>
                    <Text style={styles.txTime}>{tx.time}</Text>
                  </View>
                  <Text
                    style={[
                      styles.txAmt,
                      tx.kind === 'credit' && { color: COLORS.gold },
                      tx.kind === 'payout' && { color: COLORS.emerald },
                      tx.kind === 'debit' && { color: COLORS.accentMagenta },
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
      <Modal visible={!!listModal} transparent animationType="slide" onRequestClose={() => setListModal(null)}>
        <View style={styles.backdrop}>
          <View style={[styles.sheet, { maxHeight: '75%', paddingBottom: Math.max(insets.bottom + 16, 24) }]}>
            <View style={styles.sheetHeader}>
              <Text style={styles.sheetTitle}>
                {listModal === 'following' ? `Following (${followingIds.length})` : `Active Rooms (${rooms.length})`}
              </Text>
              <TouchableOpacity
                onPress={() => setListModal(null)}
                style={styles.closeBtn}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                accessibilityRole="button"
                accessibilityLabel="Close list"
              >
                <X size={16} color={COLORS.textSecondary} />
              </TouchableOpacity>
            </View>
            <ScrollView contentContainerStyle={{ gap: 8 }}>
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
                        <UserCheck size={16} color={COLORS.emerald} />
                        <Text style={styles.txTitle}>{person}</Text>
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
                    <View style={{ flex: 1 }}>
                      <Text style={styles.txTitle}>{rm.title}</Text>
                      <Text style={styles.txTime}>{rm.host} • {rm.lang} • {rm.listeners} listening</Text>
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
      <Modal visible={referralVisible} transparent animationType="slide" onRequestClose={() => setReferralVisible(false)}>
        <View style={styles.backdrop}>
          <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom + 16, 24) }]}>
            <View style={styles.sheetHeader}>
              <Text style={styles.sheetTitle}>Instant Referral Rewards</Text>
              <TouchableOpacity
                onPress={() => setReferralVisible(false)}
                style={styles.closeBtn}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                accessibilityRole="button"
                accessibilityLabel="Close referral rewards"
              >
                <X size={16} color={COLORS.textSecondary} />
              </TouchableOpacity>
            </View>

            <View style={styles.txRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.txTime}>Your Invite Code (Share for +250c)</Text>
                <Text style={[styles.txTitle, { color: COLORS.gold, fontSize: 16 }]}>{referralCode}</Text>
              </View>
              <TouchableOpacity
                style={styles.unfollowBtn}
                onPress={() => Alert.alert('Code Copied!', `Share ${referralCode} with friends!`)}
              >
                <Text style={styles.unfollowText}>Share</Text>
              </TouchableOpacity>
            </View>

            <Text style={styles.fieldLabel}>Have a Friend&apos;s Referral Code?</Text>
            <TextInput
              value={friendCode}
              onChangeText={setFriendCode}
              placeholder="e.g. INDIGO101"
              placeholderTextColor={COLORS.textSecondary}
              autoCapitalize="characters"
              style={styles.fieldInput}
            />

            <TouchableOpacity
              style={[styles.saveBtn, redeemedReferral && { opacity: 0.55 }]}
              disabled={redeemedReferral}
              onPress={() => {
                const ok = redeemReferralCode(friendCode);
                if (!ok) {
                  Alert.alert('Invalid Code', 'Enter at least 4 characters (1-time bonus).');
                  return;
                }
                setReferralVisible(false);
                Alert.alert('Referral Credited!', '+250 Coins instantly added to your wallet!');
              }}
            >
              <Text style={styles.saveBtnText}>
                {redeemedReferral ? 'Referral Bonus Already Claimed' : 'Claim +250 Coins'}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Selfie KYC & 3-Strike Appeal SLA Modal */}
      <Modal visible={kycVisible} transparent animationType="slide" onRequestClose={() => setKycVisible(false)}>
        <View style={styles.backdrop}>
          <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom + 16, 24) }]}>
            <View style={styles.sheetHeader}>
              <Text style={styles.sheetTitle}>Selfie KYC &amp; Safety Appeal</Text>
              <TouchableOpacity
                onPress={() => setKycVisible(false)}
                style={styles.closeBtn}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                accessibilityRole="button"
                accessibilityLabel="Close safety appeal"
              >
                <X size={16} color={COLORS.textSecondary} />
              </TouchableOpacity>
            </View>

            <View style={styles.txRow}>
              <Camera size={18} color={COLORS.emerald} />
              <View style={{ flex: 1 }}>
                <Text style={styles.txTitle}>
                  Selfie Face Auth: {user?.kycStatus === 'verified' ? 'Verified ✓' : 'Pending'}
                </Text>
                <Text style={styles.txTime}>Required for ₹100 Instant UPI Host Payouts</Text>
              </View>
              {user?.kycStatus !== 'verified' ? (
                <TouchableOpacity
                  style={styles.unfollowBtn}
                  onPress={() => {
                    submitSelfieKyc();
                    Alert.alert('Selfie KYC Verified', 'You are now approved for Instant UPI payouts!');
                  }}
                >
                  <Text style={styles.joinLink}>Verify Now</Text>
                </TouchableOpacity>
              ) : null}
            </View>

            <View style={styles.txRow}>
              <ShieldCheck size={18} color={COLORS.gold} />
              <View style={{ flex: 1 }}>
                <Text style={styles.txTitle}>3-Strike Fair Policy • {strikes}/3 Strikes</Text>
                <Text style={styles.txTime}>
                  Speaker-level warnings only — NO unfair device locks!
                </Text>
              </View>
            </View>

            <Text style={styles.fieldLabel}>Human Appeal (24h SLA)</Text>
            <TextInput
              value={appealNote}
              onChangeText={setAppealNote}
              placeholder="Explain if a warning/mute was unfair..."
              placeholderTextColor={COLORS.textSecondary}
              style={styles.fieldInput}
            />

            <TouchableOpacity
              style={styles.saveBtn}
              onPress={() => {
                if (!appealNote.trim()) {
                  Alert.alert('Enter Details', 'Please describe your appeal reason.');
                  return;
                }
                submitAppeal(appealNote);
                setAppealNote('');
                setKycVisible(false);
                Alert.alert('Appeal Submitted', 'Human review team SLA: within 24 hours.');
              }}
            >
              <Text style={styles.saveBtnText}>
                {appealStatus === 'submitted' ? 'Appeal In Review (24h SLA)' : 'Submit Human Appeal'}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      <UserProfileModal
        visible={!!viewedProfile}
        profile={viewedProfile}
        onClose={() => setViewedProfile(null)}
      />
      <GiftAnimationOverlay />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: COLORS.bgPrimary },
  container: { flex: 1, width: '100%', maxWidth: 760, alignSelf: 'center' },
  heroBanner: {
    paddingBottom: 18,
    borderBottomLeftRadius: 28,
    borderBottomRightRadius: 28,
    gap: 16,
  },
  topHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  svipTopPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.gold,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADIUS.full,
  },
  svipTopText: { color: '#2A1700', fontSize: 10.5, fontWeight: '900', letterSpacing: 0.4 },
  headerBtns: { flexDirection: 'row', gap: 8 },
  glassIconBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: 'rgba(11, 15, 25, 0.35)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.22)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroProfileRow: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  avatarWrap: { width: 82, height: 82, alignItems: 'center', justifyContent: 'center' },
  avatarRing: { width: 78, height: 78, borderRadius: 39, padding: 3, alignItems: 'center', justifyContent: 'center' },
  avatarInner: {
    width: '100%',
    height: '100%',
    borderRadius: 36,
    backgroundColor: COLORS.bgCard,
    borderWidth: 2,
    borderColor: COLORS.bgPrimary,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  avatarImg: { width: '100%', height: '100%' },
  avatarText: { color: COLORS.textPrimary, fontSize: 22, fontWeight: '800' },
  vipOverlapBadge: {
    position: 'absolute',
    bottom: -3,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: COLORS.gold,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: RADIUS.full,
    borderWidth: 1.5,
    borderColor: COLORS.bgPrimary,
  },
  vipOverlapText: { color: '#2A1700', fontSize: 10, fontWeight: '900' },
  profileMeta: { flex: 1, gap: 6 },
  nameEditRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  profileName: { color: '#FFFFFF', fontSize: 21, fontWeight: '800', flexShrink: 1 },
  editPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(255,255,255,0.18)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADIUS.full,
  },
  editPillText: { color: '#FFFFFF', fontSize: 10.5, fontWeight: '700' },
  profileSubRow: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  idPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: COLORS.gold,
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: RADIUS.full,
  },
  idPillText: { color: '#2A1700', fontSize: 11, fontWeight: '900' },
  locPill: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  locationText: { color: 'rgba(255,255,255,0.86)', fontSize: 12, fontWeight: '600' },
  heroStatsBar: {
    flexDirection: 'row',
    backgroundColor: 'rgba(11, 15, 25, 0.45)',
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.16)',
    paddingVertical: 11,
    alignItems: 'center',
  },
  statCol: { flex: 1, alignItems: 'center' },
  statValue: { color: '#FFFFFF', fontSize: 16.5, fontWeight: '800' },
  statLabel: { color: 'rgba(255,255,255,0.75)', fontSize: 11, marginTop: 1, fontWeight: '600' },
  statDivider: { width: 1, height: 26, backgroundColor: 'rgba(255,255,255,0.18)' },
  bodyWrap: { gap: 13 },
  medalRow: { gap: 8 },
  medalPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: COLORS.bgCard,
    borderWidth: 1,
    borderColor: 'rgba(245,158,11,0.32)',
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: RADIUS.full,
  },
  medalPillEmerald: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(16,185,129,0.12)',
    borderWidth: 1,
    borderColor: 'rgba(16,185,129,0.4)',
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: RADIUS.full,
  },
  medalText: { color: COLORS.textPrimary, fontSize: 11.5, fontWeight: '700' },
  profileTabBar: {
    flexDirection: 'row',
    backgroundColor: COLORS.bgCard,
    borderRadius: RADIUS.full,
    padding: 4,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
  },
  profileTabBtn: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: RADIUS.full,
    alignItems: 'center',
  },
  profileTabBtnActive: { backgroundColor: COLORS.accentIndigo },
  profileTabText: { color: COLORS.textSecondary, fontSize: 12.5, fontWeight: '700' },
  profileTabTextActive: { color: '#FFFFFF', fontWeight: '800' },
  wardrobeWrap: { gap: 14 },
  wardrobeSection: {
    backgroundColor: COLORS.bgCard,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
    padding: 13,
    gap: 10,
  },
  wardrobeHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  wardrobeTitle: { color: COLORS.textPrimary, fontSize: 14.5, fontWeight: '800' },
  previewRideBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: COLORS.gold,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADIUS.full,
  },
  previewRideText: { color: '#2A1700', fontSize: 11, fontWeight: '900' },
  wardrobeGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  wardrobeCard: {
    width: '48.6%',
    backgroundColor: COLORS.bgPrimary,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
    padding: 12,
    alignItems: 'center',
    gap: 7,
  },
  wardrobeCardActive: { borderColor: COLORS.gold, backgroundColor: 'rgba(245,158,11,0.12)' },
  framePreviewRing: { width: 46, height: 46, borderRadius: 23, padding: 3, alignItems: 'center', justifyContent: 'center' },
  framePreviewCore: { width: '100%', height: '100%', borderRadius: 20, backgroundColor: COLORS.bgCard },
  rideIconCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(245,158,11,0.14)',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(245,158,11,0.35)',
  },
  wardrobeItemName: { color: COLORS.textPrimary, fontSize: 12.5, fontWeight: '800' },
  wardrobePill: {
    backgroundColor: 'rgba(99,102,241,0.2)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: RADIUS.full,
  },
  wardrobePillEquipped: { backgroundColor: COLORS.gold },
  wardrobePillText: { color: COLORS.textPrimary, fontSize: 11, fontWeight: '800' },
  galleryWrap: { gap: 12 },
  addPhotoBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: COLORS.accentIndigo,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADIUS.full,
  },
  addPhotoText: { color: '#FFFFFF', fontSize: 11, fontWeight: '800' },
  photoGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  photoTile: {
    width: '31.5%',
    aspectRatio: 1,
    borderRadius: RADIUS.sm,
    overflow: 'hidden',
    backgroundColor: COLORS.bgPrimary,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
  },
  photoImg: { width: '100%', height: '100%' },
  xpGridRow: { flexDirection: 'row', gap: 10 },
  xpCard: {
    flex: 1,
    gap: 7,
    backgroundColor: COLORS.bgCard,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
    padding: 13,
  },
  xpHeaderRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  xpTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  xpLabel: { fontSize: 11.5, fontWeight: '800' },
  xpPct: { color: COLORS.textSecondary, fontSize: 11, fontWeight: '700' },
  track: { height: 8, borderRadius: RADIUS.full, backgroundColor: '#2C303B', overflow: 'hidden' },
  fill: { height: '100%', borderRadius: RADIUS.full },
  quickActionGrid: { flexDirection: 'row', gap: 10 },
  quickActionCard: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: COLORS.bgCard,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: 'rgba(245, 158, 11, 0.32)',
    padding: 12,
  },
  quickActionDone: { borderColor: 'rgba(16, 185, 129, 0.4)' },
  quickActionTitle: { color: COLORS.textPrimary, fontSize: 12.5, fontWeight: '800' },
  quickActionSub: { color: COLORS.textSecondary, fontSize: 10.5, marginTop: 1 },
  familyCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: COLORS.bgCard,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: 'rgba(99, 102, 241, 0.42)',
    padding: SPACING.lg,
  },
  cpCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: COLORS.bgCard,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: 'rgba(236, 72, 153, 0.42)',
    padding: SPACING.lg,
  },
  familyLeft: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  familyBadge: { width: 44, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  familyTitle: { color: COLORS.textPrimary, fontSize: 15, fontWeight: '800' },
  familySub: { color: COLORS.textSecondary, fontSize: 11.5, marginTop: 2 },
  coinsCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: 'rgba(245, 158, 11, 0.45)',
    padding: SPACING.lg,
  },
  coinsLabel: { color: 'rgba(248,250,252,0.78)', fontSize: 12, fontWeight: '600' },
  coinsRow: { flexDirection: 'row', alignItems: 'center', gap: 7, marginTop: 4 },
  coinsValue: { color: COLORS.goldSoft, fontSize: 25, fontWeight: '900' },
  rechargeBtn: { paddingHorizontal: 16, paddingVertical: 10, borderRadius: RADIUS.full },
  rechargeText: { color: '#2A1700', fontSize: 12.5, fontWeight: '900' },
  earningsCard: {
    backgroundColor: COLORS.bgCard,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: 'rgba(16, 185, 129, 0.4)',
    padding: SPACING.lg,
    gap: 12,
  },
  earningsHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  earningsTitle: { color: COLORS.textPrimary, fontSize: 15, fontWeight: '800', flexShrink: 1 },
  kycBadge: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: 'rgba(16,185,129,0.14)', paddingHorizontal: 8, paddingVertical: 3, borderRadius: RADIUS.full },
  kycText: { color: COLORS.emerald, fontSize: 10.5, fontWeight: '800' },
  amountRow: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' },
  amountValue: { color: COLORS.textPrimary, fontSize: 29, fontWeight: '900' },
  rateNote: { color: COLORS.textSecondary, fontSize: 12 },
  upiInputBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.bgPrimary,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  upiPrefix: { color: COLORS.textSecondary, fontSize: 12, fontWeight: '700' },
  upiInput: { flex: 1, color: COLORS.textPrimary, fontSize: 13, fontWeight: '600', padding: 0 },
  withdrawBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: COLORS.emerald,
    paddingVertical: 13,
    borderRadius: RADIUS.full,
  },
  withdrawText: { color: COLORS.bgPrimary, fontSize: 14, fontWeight: '800' },
  payoutFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.1)',
    gap: 8,
  },
  payoutNote: { color: COLORS.textSecondary, fontSize: 12, flex: 1 },
  payoutSettled: { color: COLORS.emerald, fontSize: 12, fontWeight: '800' },
  footerActions: { flexDirection: 'row', gap: 10 },
  vipPerksBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: COLORS.bgCard,
    borderWidth: 1,
    borderColor: 'rgba(245, 158, 11, 0.38)',
    borderRadius: RADIUS.md,
    paddingVertical: 12,
    paddingHorizontal: 8,
  },
  vipPerksText: { color: COLORS.gold, fontSize: 12, fontWeight: '800' },
  deleteBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: 'rgba(186, 26, 26, 0.1)',
    borderWidth: 1,
    borderColor: 'rgba(186, 26, 26, 0.4)',
    borderRadius: RADIUS.md,
    paddingVertical: 12,
    paddingHorizontal: 8,
  },
  deleteText: { color: '#F87171', fontSize: 12, fontWeight: '700' },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.72)', justifyContent: 'flex-end' },
  sheet: {
    width: '100%',
    maxWidth: 520,
    alignSelf: 'center',
    backgroundColor: COLORS.bgCard,
    borderTopLeftRadius: RADIUS.lg,
    borderTopRightRadius: RADIUS.lg,
    padding: SPACING.lg,
    gap: 12,
  },
  sheetHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  sheetTitle: { color: COLORS.textPrimary, fontSize: 17, fontWeight: '800' },
  closeBtn: { width: 30, height: 30, borderRadius: 15, backgroundColor: COLORS.bgPrimary, alignItems: 'center', justifyContent: 'center' },
  fieldLabel: { color: COLORS.textSecondary, fontSize: 12, fontWeight: '700' },
  fieldInput: {
    backgroundColor: COLORS.bgPrimary,
    color: COLORS.textPrimary,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
  },
  langChip: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: RADIUS.full, backgroundColor: COLORS.bgPrimary, borderWidth: 1, borderColor: COLORS.borderSubtle },
  langChipActive: { backgroundColor: COLORS.accentIndigo, borderColor: COLORS.accentIndigoGlow },
  langChipText: { color: COLORS.textSecondary, fontSize: 12, fontWeight: '700' },
  saveBtn: { backgroundColor: COLORS.accentIndigo, paddingVertical: 13, borderRadius: RADIUS.full, alignItems: 'center', marginTop: 4 },
  saveBtnText: { color: '#FFFFFF', fontSize: 14, fontWeight: '800' },
  logoutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderWidth: 1,
    borderColor: 'rgba(186,26,26,0.45)',
    backgroundColor: 'rgba(186,26,26,0.1)',
    paddingVertical: 12,
    borderRadius: RADIUS.full,
  },
  logoutText: { color: '#F87171', fontSize: 13.5, fontWeight: '700' },
  txRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: COLORS.bgPrimary,
    padding: 12,
    borderRadius: RADIUS.md,
    gap: 10,
  },
  txTitle: { color: COLORS.textPrimary, fontSize: 13.5, fontWeight: '700' },
  txTime: { color: COLORS.textSecondary, fontSize: 11, marginTop: 2 },
  txAmt: { fontSize: 13, fontWeight: '800' },
  emptyListText: { color: COLORS.textSecondary, fontSize: 13, textAlign: 'center', paddingVertical: 20 },
  personRow: { flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 },
  unfollowBtn: { borderWidth: 1, borderColor: COLORS.borderSubtle, paddingHorizontal: 10, paddingVertical: 5, borderRadius: RADIUS.full },
  unfollowText: { color: COLORS.textSecondary, fontSize: 11.5, fontWeight: '700' },
  joinLink: { color: COLORS.emerald, fontSize: 12.5, fontWeight: '800' },
});
