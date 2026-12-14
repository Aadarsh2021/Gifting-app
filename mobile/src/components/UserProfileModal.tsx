import React, { useEffect, useState } from 'react';
import {
  Modal,
  View,
  Text,
  TouchableOpacity,
  Image,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  Animated,
  Platform,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from './LinearGradient';
import {
  X,
  Crown,
  Shield,
  Gift,
  Heart,
  UserPlus,
  UserCheck,
  MapPin,
  Sparkles,
  Award,
  Mic,
  Swords,
  ShieldCheck,
  Flag,
  ShieldBan,
  MessageCircle,
  Copy,
  Check,
  Flame,
  Edit3,
} from 'lucide-react-native';
import { useNavigation } from '@react-navigation/native';
import { RADIUS } from '../theme/tokens';
import { useAppStore } from '../store/useAppStore';
import { AppDialogCard, AppDialogConfig } from './AppDialog';
import ReportModal from './ReportModal';
import { isUuid, supabase } from '../services/supabase';

export interface PublicProfileData {
  name: string;
  userId?: string;
  avatar?: string;
  uid?: number;
  vipLevel?: number;
  wealthLevel?: number;
  charmLevel?: number;
  family?: string;
  city?: string;
  language?: string;
  bio?: string;
  followers?: string;
  giftsReceived?: string;
  vibeTags?: string[];
  giftWall?: { emoji: string; name: string; count: string }[];
  photos?: string[];
}

const PRESET_PROFILES: Record<string, Omit<PublicProfileData, 'name'>> = {
  Ananya: {
    avatar: 'https://i.pravatar.cc/200?u=indigo-riya',
    uid: 1001,
    vipLevel: 5,
    wealthLevel: 24,
    charmLevel: 31,
    family: 'Velvet Club',
    city: 'Mumbai, IN',
    language: 'Hindi',
    bio: 'Midnight Bollywood Host • 1v1 PK Champion • Tap Follow for daily live jams.',
    followers: '18.4k',
    giftsReceived: '420k',
  },
  Aarav: {
    avatar: 'https://i.pravatar.cc/200?u=indigo-aarav',
    uid: 2048,
    vipLevel: 6,
    wealthLevel: 28,
    charmLevel: 19,
    family: 'Mumbai Mavericks',
    city: 'Delhi, IN',
    language: 'Hindi',
    bio: 'Karaoke lover & Greedy strategist. Always down for a 3-min PK battle.',
    followers: '12.1k',
    giftsReceived: '315k',
  },
  Kabir: {
    avatar: 'https://i.pravatar.cc/200?u=indigo-kabir',
    uid: 3309,
    vipLevel: 5,
    wealthLevel: 22,
    charmLevel: 25,
    family: 'Neon Squad',
    city: 'Bengaluru, IN',
    language: 'Hindi',
    bio: 'Family Leader • Top PK Striker • 2x Buff Specialist.',
    followers: '9.6k',
    giftsReceived: '264k',
  },
  Simran: {
    avatar: 'https://i.pravatar.cc/200?u=indigo-simran',
    uid: 4412,
    vipLevel: 4,
    wealthLevel: 17,
    charmLevel: 27,
    family: 'Desi Beats',
    city: 'Chandigarh, IN',
    language: 'Punjabi',
    bio: 'Punjabi Beats & Ludo Squad Host. Join room for good vibes.',
    followers: '14.8k',
    giftsReceived: '298k',
  },
  Riya: {
    avatar: 'https://i.pravatar.cc/200?u=indigo-riya2',
    uid: 5120,
    vipLevel: 4,
    wealthLevel: 15,
    charmLevel: 22,
    family: 'Midnight Kings',
    city: 'Hyderabad, IN',
    language: 'Telugu',
    bio: 'Shayari, acoustic covers & chill late-night voice hangouts.',
    followers: '7.9k',
    giftsReceived: '142k',
  },
};

function formatCompactCount(val: number): string {
  if (!Number.isFinite(val) || val <= 0) return '0';
  if (val >= 1_000_000) return `${(val / 1_000_000).toFixed(1)}M`;
  if (val >= 1_000) return `${(val / 1_000).toFixed(1)}k`;
  return String(Math.floor(val));
}

function buildProfile(
  input: PublicProfileData,
): Omit<Required<PublicProfileData>, 'userId' | 'vibeTags' | 'giftWall' | 'photos'> & {
  userId?: string;
  vibeTags?: string[];
  giftWall?: { emoji: string; name: string; count: string }[];
  photos?: string[];
} {
  const cleanName = input.name.replace(/\s*\[.*?\]\s*/g, '').trim() || input.name;
  const preset = PRESET_PROFILES[cleanName] ?? {};
  const isReal = Boolean(input.userId && isUuid(input.userId));
  const hash = cleanName.split('').reduce((acc, ch) => acc + ch.charCodeAt(0), 0);

  return {
    name: cleanName,
    userId: input.userId,
    avatar: input.avatar || preset.avatar || `https://i.pravatar.cc/200?u=${encodeURIComponent(cleanName)}`,
    uid: input.uid ?? preset.uid ?? 100000 + (hash % 899999),
    vipLevel: input.vipLevel ?? preset.vipLevel ?? (isReal ? 0 : 3 + (hash % 4)),
    wealthLevel: input.wealthLevel ?? preset.wealthLevel ?? (isReal ? 1 : 12 + (hash % 18)),
    charmLevel: input.charmLevel ?? preset.charmLevel ?? (isReal ? 1 : 10 + (hash % 20)),
    family: input.family ?? preset.family ?? (isReal ? 'Independent Host' : 'Velvet Club'),
    city: input.city ?? preset.city ?? 'India',
    language: input.language ?? preset.language ?? 'Hindi',
    bio: input.bio ?? preset.bio ?? (isReal ? 'Exploring Indigo live voice rooms & squads.' : 'Active Indigo voice host & party squad member.'),
    followers: input.followers ?? preset.followers ?? (isReal ? '0' : `${(2 + (hash % 15)).toFixed(1)}k`),
    giftsReceived: input.giftsReceived ?? preset.giftsReceived ?? (isReal ? '0' : `${40 + (hash % 180)}k`),
    vibeTags: input.vibeTags,
    giftWall: input.giftWall,
    photos: input.photos,
  };
}

interface Props {
  visible: boolean;
  profile: PublicProfileData | null;
  onClose: () => void;
  onSendGift?: (recipientName: string) => void;
}

const CP_RINGS = [
  { name: 'Silver Promise', cost: 199 },
  { name: 'Velvet Diamond', cost: 999 },
  { name: 'Eternal Crown', cost: 2999 },
];

export default function UserProfileModal({ visible, profile, onClose, onSendGift }: Props) {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<any>();
  const { width, height } = useWindowDimensions();
  const {
    user: currentUser,
    followingIds,
    toggleFollow,
    blockedUsers,
    blockUser,
    unblockUser,
    cpPartner,
    sendCpProposal,
  } = useAppStore();
  const [imgFailed, setImgFailed] = useState(false);
  const [ringMenuOpen, setRingMenuOpen] = useState(false);
  const [copiedUid, setCopiedUid] = useState(false);
  const [activeTab, setActiveTab] = useState<'Profile' | 'Moments' | 'Badges'>('Profile');
  const [dialog, setDialog] = useState<AppDialogConfig | null>(null);
  const [reportOpen, setReportOpen] = useState(false);
  const [liveUserMeta, setLiveUserMeta] = useState<{
    uid?: number;
    avatar?: string;
    city?: string;
    language?: string;
    gender?: string;
    wealthLevel?: number;
    charmLevel?: number;
    vipLevel?: number;
    kycStatus?: string;
    followersCount?: number;
    followingCount?: number;
    giftsCoinsTotal?: number;
    photos?: string[];
    giftWall?: { emoji: string; name: string; count: string }[];
  } | null>(null);

  // For premium modal enter animation
  const slideAnim = React.useRef(new Animated.Value(300)).current;
  const fadeAnim = React.useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (visible) {
      setImgFailed(false);
      setRingMenuOpen(false);
      setCopiedUid(false);
      setActiveTab('Profile');
      setDialog(null);
      setReportOpen(false);
      Animated.parallel([
        Animated.spring(slideAnim, { toValue: 0, friction: 8, tension: 50, useNativeDriver: true }),
        Animated.timing(fadeAnim, { toValue: 1, duration: 250, useNativeDriver: true })
      ]).start();

      if (supabase && profile?.userId && isUuid(profile.userId)) {
        const uid = profile.userId;
        Promise.all([
          supabase
            .from('users')
            .select('uid, avatar_url, city, language, gender, wealth_xp, charm_xp, vip_expires_at, kyc_status')
            .eq('id', uid)
            .maybeSingle(),
          supabase
            .from('follows')
            .select('follower_id', { count: 'exact', head: true })
            .eq('target_user_id', uid),
          supabase
            .from('follows')
            .select('target_user_id', { count: 'exact', head: true })
            .eq('follower_id', uid),
          supabase
            .from('moments')
            .select('media_url')
            .eq('user_id', uid)
            .not('media_url', 'is', null)
            .order('created_at', { ascending: false })
            .limit(9),
          supabase
            .from('gift_transactions')
            .select('gift_id, coins_spent')
            .eq('receiver_id', uid)
            .limit(300),
        ])
          .then(([uRes, fRes, fgRes, mRes, gRes]) => {
            const u = uRes.data;
            const vipActive = u?.vip_expires_at
              ? new Date(String(u.vip_expires_at)).getTime() > Date.now()
              : false;
            const gCounts = { rose: 0, crown: 0, castle: 0, car: 0 };
            let totalCoinsReceived = 0;
            for (const row of gRes.data || []) {
              totalCoinsReceived += Number(row.coins_spent || 0);
              const gid = Number(row.gift_id);
              if (gid === 1) gCounts.rose += 1;
              else if (gid === 4) gCounts.crown += 1;
              else if (gid === 7) gCounts.castle += 1;
              else if (gid === 6) gCounts.car += 1;
            }
            setLiveUserMeta({
              uid: u?.uid ? Number(u.uid) : undefined,
              avatar: u?.avatar_url ? String(u.avatar_url) : undefined,
              city: u?.city ? String(u.city) : undefined,
              language: u?.language ? String(u.language) : undefined,
              gender: u?.gender ? String(u.gender) : undefined,
              wealthLevel: u?.wealth_xp != null ? Math.max(1, Math.floor(Number(u.wealth_xp) / 1000) + 1) : 1,
              charmLevel: u?.charm_xp != null ? Math.max(1, Math.floor(Number(u.charm_xp) / 1000) + 1) : 1,
              vipLevel: vipActive ? 6 : 0,
              kycStatus: u?.kyc_status ? String(u.kyc_status) : undefined,
              followersCount: typeof fRes.count === 'number' ? fRes.count : 0,
              followingCount: typeof fgRes.count === 'number' ? fgRes.count : 0,
              giftsCoinsTotal: totalCoinsReceived,
              photos: (mRes.data || [])
                .map((row) => String(row.media_url || ''))
                .filter(Boolean),
              giftWall: [
                { emoji: '🌹', name: 'Rose', count: String(gCounts.rose) },
                { emoji: '👑', name: 'Crown', count: String(gCounts.crown) },
                { emoji: '🏰', name: 'Castle', count: String(gCounts.castle) },
                { emoji: '🏎️', name: 'Sports Car', count: String(gCounts.car) },
              ],
            });
          })
          .catch(() => undefined);
      } else {
        setLiveUserMeta(null);
      }
    } else {
      slideAnim.setValue(300);
      fadeAnim.setValue(0);
    }
  }, [visible, profile?.name, profile?.avatar, profile?.userId]);

  if (!visible || !profile) return null;

  const isCompact = width < 360;
  const isShort = height < 660;
  const horizontalPad = isCompact ? 16 : 20;
  const sheetMaxWidth = width >= 600 ? 520 : 480;
  const contentWidth = Math.min(width, sheetMaxWidth) - horizontalPad * 2;
  const galleryTileSize = Math.floor((contentWidth - 16) / 3);
  const badgeCardWidth = Math.floor((contentWidth - 10) / 2);

  const built = buildProfile(profile);
  const data = {
    ...built,
    uid: liveUserMeta?.uid ?? built.uid,
    avatar: liveUserMeta?.avatar || built.avatar,
    city: liveUserMeta?.city || built.city,
    language: liveUserMeta?.language || built.language,
    wealthLevel: liveUserMeta?.wealthLevel ?? built.wealthLevel,
    charmLevel: liveUserMeta?.charmLevel ?? built.charmLevel,
    vipLevel: liveUserMeta?.vipLevel ?? built.vipLevel,
    followers:
      typeof liveUserMeta?.followersCount === 'number'
        ? formatCompactCount(liveUserMeta.followersCount)
        : built.followers,
    following:
      typeof liveUserMeta?.followingCount === 'number'
        ? formatCompactCount(liveUserMeta.followingCount)
        : '0',
    giftsReceived:
      typeof liveUserMeta?.giftsCoinsTotal === 'number'
        ? formatCompactCount(liveUserMeta.giftsCoinsTotal)
        : built.giftsReceived,
  };
  const isSelf = Boolean(currentUser?.id && profile.userId && currentUser.id === profile.userId);
  const isVerifiedHost = liveUserMeta?.kycStatus === 'verified' || data.charmLevel >= 5;
  const isFollowing = followingIds.includes(data.name);
  const isBlocked = blockedUsers.includes(data.name);
  const isCp = cpPartner?.name === data.name;
  const hasRealUserId = Boolean(profile.userId && isUuid(profile.userId));
  const galleryPhotos =
    profile.photos
      ? profile.photos
      : hasRealUserId
        ? (liveUserMeta?.photos ?? [])
        : [1, 2, 3, 4, 5, 6].map(
            (idx) => `https://picsum.photos/seed/${encodeURIComponent(data.name)}-${idx}/300/300`,
          );
  const displayVibeTags =
    data.vibeTags && data.vibeTags.length > 0
      ? data.vibeTags
      : ['Voice Host', data.language, 'PK Ready', 'Chill Squad'];
  const displayGiftWall =
    data.giftWall && data.giftWall.length > 0
      ? data.giftWall
      : liveUserMeta?.giftWall && liveUserMeta.giftWall.length > 0
        ? liveUserMeta.giftWall
        : [
            { emoji: '🌹', name: 'Rose', count: '0' },
            { emoji: '👑', name: 'Crown', count: '0' },
            { emoji: '🏰', name: 'Castle', count: '0' },
            { emoji: '🏎️', name: 'Sports Car', count: '0' },
          ];

  const dynamicBadges = [
    {
      label: data.vipLevel > 0 ? `VIP ${data.vipLevel} Noble` : 'VIP Noble',
      desc: data.vipLevel > 0 ? 'Active Royal Tier' : 'Unlock via VIP Pass',
      color: '#F5D08A',
      icon: Crown,
      unlocked: data.vipLevel > 0,
    },
    {
      label: `Wealth Lv.${data.wealthLevel}`,
      desc: data.wealthLevel >= 10 ? 'High Roller Gifter' : 'Reach Wealth Lv.10',
      color: '#38BDF8',
      icon: Sparkles,
      unlocked: data.wealthLevel >= 10,
    },
    {
      label: 'Verified Host',
      desc: isVerifiedHost ? 'KYC & Mic Verified' : 'Reach Charm Lv.5',
      color: '#34D399',
      icon: ShieldCheck,
      unlocked: isVerifiedHost,
    },
    {
      label: 'Arena Striker',
      desc: data.charmLevel >= 15 ? 'Top PK Contender' : 'Reach Charm Lv.15',
      color: '#FB7185',
      icon: Swords,
      unlocked: data.charmLevel >= 15,
    },
  ];

  const handleCopyUid = () => {
    const uidText = String(data.uid);
    if (Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(uidText).catch(() => undefined);
    }
    setCopiedUid(true);
    setTimeout(() => setCopiedUid(false), 1800);
  };

  const handleProposeCp = async (ringName: string, cost: number) => {
    const ok = await sendCpProposal({ userId: profile?.userId, name: data.name, avatar: data.avatar }, ringName);
    if (!ok) {
      setDialog({
        title: 'Insufficient Coins',
        message: `Need ${cost.toLocaleString()} coins for ${ringName}.`,
        tone: 'danger',
        confirmLabel: 'OK',
      });
      return;
    }
    setRingMenuOpen(false);
    setDialog({
      title: 'CP Paired',
      message: `You and ${data.name} are now CP partners (${ringName}).`,
      tone: 'success',
      confirmLabel: 'Done',
    });
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <Animated.View
          style={[
            styles.sheet,
            {
              maxWidth: sheetMaxWidth,
              maxHeight: Math.min(Math.round(height * 0.90), 720),
              paddingBottom: Math.max(insets.bottom + 14, 20),
              transform: [{ translateY: slideAnim }],
              opacity: fadeAnim
            },
          ]}
        >
          {/* Header Banner */}
          <LinearGradient
            colors={['#2E1065', '#17153B', '#090B12']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={[styles.coverBanner, { height: isShort ? 72 : 82, paddingHorizontal: horizontalPad }]}
          >
            <View style={styles.bannerGlowOrb} />
            <View style={styles.handle} />
            <View style={styles.coverTopRow}>
              <View style={[styles.vipPill, data.vipLevel <= 0 && styles.vipPillInactive]}>
                <Crown size={11} color={data.vipLevel > 0 ? '#05060A' : '#CBD5E1'} />
                <Text style={[styles.vipPillText, data.vipLevel <= 0 && { color: '#CBD5E1' }]}>
                  {data.vipLevel > 0 ? `VIP ${data.vipLevel}` : 'Explorer'}
                </Text>
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                {!isSelf ? (
                  <>
                    <TouchableOpacity
                      onPress={() => setReportOpen(true)}
                      style={styles.closeBtn}
                      hitSlop={{ top: 10, bottom: 10, left: 8, right: 8 }}
                      accessibilityRole="button"
                      accessibilityLabel={`Report ${data.name}`}
                    >
                      <Flag size={14} color="#F87171" />
                    </TouchableOpacity>
                    <TouchableOpacity
                      onPress={() => {
                        if (isBlocked) {
                          void unblockUser(data.name);
                        } else {
                          setDialog({
                            title: `Block ${data.name}?`,
                            message: 'Their rooms, posts, and DMs will be hidden immediately.',
                            tone: 'danger',
                            cancelLabel: 'Cancel',
                            confirmLabel: 'Block',
                            onConfirm: () => {
                              void blockUser(data.name, profile.userId);
                              onClose();
                            },
                          });
                        }
                      }}
                      style={[styles.closeBtn, isBlocked && { backgroundColor: 'rgba(248,113,113,0.22)' }]}
                      hitSlop={{ top: 10, bottom: 10, left: 8, right: 8 }}
                      accessibilityRole="button"
                      accessibilityLabel={isBlocked ? `Unblock ${data.name}` : `Block ${data.name}`}
                    >
                      <ShieldBan size={14} color={isBlocked ? '#F87171' : '#CBD5E1'} />
                    </TouchableOpacity>
                  </>
                ) : null}
                <TouchableOpacity
                  onPress={onClose}
                  style={styles.closeBtn}
                  hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                >
                  <X size={16} color="#CBD5E1" />
                </TouchableOpacity>
              </View>
            </View>
          </LinearGradient>

          <ScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={[styles.body, { paddingHorizontal: horizontalPad }]}
          >
            {/* Centered Competitor-Style Hero Profile (Unclipped) */}
            <View style={styles.heroCenterBlock}>
              <View style={{ position: 'relative', alignItems: 'center' }}>
                <LinearGradient
                  colors={
                    data.vipLevel > 0
                      ? ['#FDE68A', '#F59E0B', '#EC4899']
                      : ['#818CF8', '#6366F1', '#38BDF8']
                  }
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={[
                    styles.avatarRing,
                    {
                      width: isShort ? 82 : 92,
                      height: isShort ? 82 : 92,
                      borderRadius: isShort ? 41 : 46,
                    },
                  ]}
                >
                  <View style={styles.avatarInner}>
                    {data.avatar && !imgFailed ? (
                      <Image
                        source={{ uri: data.avatar }}
                        style={styles.avatarImg}
                        resizeMode="cover"
                        onError={() => setImgFailed(true)}
                      />
                    ) : (
                      <Text style={styles.avatarInitial}>{data.name.charAt(0).toUpperCase()}</Text>
                    )}
                  </View>
                </LinearGradient>
                <View style={styles.onlineBadgeDot} />
              </View>

              <View style={styles.nameRow}>
                <Text style={[styles.userName, isCompact && { fontSize: 19 }]} numberOfLines={1}>
                  {data.name}
                </Text>
                {isVerifiedHost ? (
                  <View style={styles.verifiedPill}>
                    <ShieldCheck size={12} color="#34D399" />
                  </View>
                ) : null}
              </View>

              <View style={[styles.metaRow, { justifyContent: 'center', flexWrap: 'wrap' }]}>
                <TouchableOpacity onPress={handleCopyUid} activeOpacity={0.75} style={styles.idChip}>
                  <Text style={styles.idChipText}>
                    {copiedUid ? 'Copied!' : `ID ${data.uid}`}
                  </Text>
                  {copiedUid ? (
                    <Check size={10} color="#34D399" />
                  ) : (
                    <Copy size={10} color="#F5D08A" />
                  )}
                </TouchableOpacity>
                {liveUserMeta?.gender ? (
                  <View
                    style={[
                      styles.genderChip,
                      liveUserMeta.gender === 'Male' && {
                        backgroundColor: 'rgba(56,189,248,0.14)',
                        borderColor: 'rgba(56,189,248,0.35)',
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.genderChipText,
                        liveUserMeta.gender === 'Male' && { color: '#7DD3FC' },
                      ]}
                    >
                      {liveUserMeta.gender === 'Male' ? '♂ ' : liveUserMeta.gender === 'Female' ? '♀ ' : ''}
                      {liveUserMeta.gender}
                    </Text>
                  </View>
                ) : null}
                <View style={styles.locRow}>
                  <MapPin size={12} color="#94A3B8" />
                  <Text style={styles.locText} numberOfLines={1}>
                    {data.city} · {data.language}
                  </Text>
                </View>
              </View>

              <View style={[styles.levelBadgeRow, { justifyContent: 'center', marginTop: 2 }]}>
                <LinearGradient
                  colors={['rgba(245,208,138,0.22)', 'rgba(245,158,11,0.12)']}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                  style={[styles.levelTag, { borderColor: 'rgba(245,208,138,0.38)' }]}
                >
                  <Sparkles size={11} color="#F5D08A" />
                  <Text style={[styles.levelTagText, { color: '#FDE68A' }]}>Wealth Lv.{data.wealthLevel}</Text>
                </LinearGradient>
                <LinearGradient
                  colors={['rgba(251,113,133,0.22)', 'rgba(225,29,116,0.12)']}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                  style={[styles.levelTag, { borderColor: 'rgba(251,113,133,0.38)' }]}
                >
                  <Flame size={11} color="#FB7185" />
                  <Text style={[styles.levelTagText, { color: '#FDA4AF' }]}>Charm Lv.{data.charmLevel}</Text>
                </LinearGradient>
              </View>
            </View>

            {/* Stats Row */}
            <View style={styles.statsRow}>
              <View style={styles.statBox}>
                <Text style={styles.statVal}>{data.followers}</Text>
                <Text style={styles.statLbl}>Followers</Text>
              </View>
              <View style={styles.statSep} />
              <View style={styles.statBox}>
                <Text style={styles.statVal}>{data.following}</Text>
                <Text style={styles.statLbl}>Following</Text>
              </View>
              <View style={styles.statSep} />
              <View style={styles.statBox}>
                <Text style={[styles.statVal, { color: '#F5D08A' }]}>{data.giftsReceived}</Text>
                <Text style={styles.statLbl}>Gifts</Text>
              </View>
            </View>

            {/* Underline Tabs */}
            <View style={styles.modalTabs}>
              {(['Profile', 'Moments', 'Badges'] as const).map((tab) => {
                const active = activeTab === tab;
                return (
                  <TouchableOpacity
                    key={tab}
                    onPress={() => setActiveTab(tab)}
                    style={styles.modalTabBtn}
                  >
                    <Text style={[styles.modalTabText, active && styles.modalTabTextActive]}>
                      {tab}
                    </Text>
                    <View style={[styles.tabUnderline, !active && { opacity: 0 }]} />
                  </TouchableOpacity>
                );
              })}
            </View>

            {activeTab === 'Profile' ? (
              <View style={{ gap: 12 }}>
                <View style={styles.bioCard}>
                  <Text style={styles.bioText}>{data.bio}</Text>
                </View>

                {/* Vibe Tags */}
                <View style={styles.vibeTagRow}>
                  {displayVibeTags.map((tag) => (
                    <View key={tag} style={styles.vibeTag}>
                      <Text style={styles.vibeTagText}>{tag}</Text>
                    </View>
                  ))}
                </View>

                {/* Gift Wall Preview */}
                <View style={styles.giftWallCard}>
                  <Text style={styles.giftWallTitle}>Gift Wall</Text>
                  <View style={styles.giftWallRow}>
                    {displayGiftWall.map((g) => (
                      <View key={g.name} style={styles.giftWallItem}>
                        <Text style={{ fontSize: 20 }}>{g.emoji}</Text>
                        <Text style={styles.giftWallName} numberOfLines={1}>{g.name}</Text>
                        <Text style={styles.giftWallCount}>x{g.count}</Text>
                      </View>
                    ))}
                  </View>
                </View>

                <View style={styles.guildCard}>
                  <View style={styles.guildLeft}>
                    <View style={styles.guildIcon}>
                      <Shield size={18} color="#05060A" />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.guildTitle} numberOfLines={1}>
                        {data.family}
                      </Text>
                      <Text style={styles.guildSub} numberOfLines={1}>
                        {isVerifiedHost ? 'Verified Host · PK Squad' : 'Indigo Voice Community'}
                      </Text>
                    </View>
                  </View>
                  <Mic size={15} color="#34D399" />
                </View>

                {isCp ? (
                  <LinearGradient
                    colors={['rgba(251, 113, 133, 0.1)', 'rgba(251, 113, 133, 0.2)']}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 1 }}
                    style={styles.cpPairedCard}
                  >
                     <View style={styles.cpPairedRow}>
                        <View style={styles.cpPairedAvatars}>
                           <Image source={{ uri: data.avatar }} style={styles.cpAvatar} />
                           <Image source={{ uri: 'https://i.pravatar.cc/200?u=indigo-you' }} style={[styles.cpAvatar, { marginLeft: -15, borderColor: '#FB7185' }]} />
                        </View>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.cpPairedTitle}>CP Bond with You</Text>
                          <Text style={styles.cpPairedSub}>Lv. {cpPartner?.level} • {cpPartner?.ringName}</Text>
                        </View>
                        <Heart size={18} color="#FB7185" fill="#FB7185" />
                     </View>
                  </LinearGradient>
                ) : null}
              </View>
            ) : activeTab === 'Moments' ? (
              galleryPhotos.length === 0 ? (
                <Text style={{ color: '#64748B', fontSize: 13, textAlign: 'center', paddingVertical: 24 }}>
                  No highlight moments uploaded yet.
                </Text>
              ) : (
              <View style={styles.galleryGrid}>
                {galleryPhotos.map((uri, idx) => {
                  const isFeatured = idx === 0;
                  return (
                    <View
                      key={uri}
                      style={[
                        styles.galleryTile,
                        isFeatured
                          ? { width: '100%', height: 200, marginBottom: 4 }
                          : { width: galleryTileSize, height: galleryTileSize }
                      ]}
                    >
                      <Image source={{ uri }} style={styles.galleryImg} resizeMode="cover" />
                      {isFeatured && (
                        <LinearGradient colors={['transparent', 'rgba(5,6,10,0.8)']} style={StyleSheet.absoluteFillObject} />
                      )}
                      {isFeatured && <Text style={styles.galleryFeaturedText}>Featured Highlights</Text>}
                    </View>
                  )
                })}
              </View>
              )
            ) : (
              <View style={styles.badgesGrid}>
                {dynamicBadges.map((medal) => {
                  const Icon = medal.icon;
                  return (
                    <LinearGradient
                      colors={medal.unlocked ? ['#1B1F30', '#121420'] : ['#0E1018', '#0A0B10']}
                      start={{ x: 0, y: 0 }}
                      end={{ x: 1, y: 1 }}
                      key={medal.label}
                      style={[
                        styles.medalCard,
                        {
                          width: badgeCardWidth,
                          borderColor: medal.unlocked ? `${medal.color}45` : 'rgba(255,255,255,0.04)',
                          borderWidth: 1,
                          opacity: medal.unlocked ? 1 : 0.55,
                        },
                      ]}
                    >
                      <View
                        style={[
                          styles.medalIconBox,
                          {
                            backgroundColor: `${medal.color}18`,
                            borderWidth: 1,
                            borderColor: `${medal.color}45`,
                          },
                        ]}
                      >
                        <Icon size={18} color={medal.color} />
                      </View>
                      <Text style={styles.medalTitle} numberOfLines={1}>
                        {medal.label}
                      </Text>
                      <Text style={styles.medalSub} numberOfLines={1}>
                        {medal.desc}
                      </Text>
                    </LinearGradient>
                  );
                })}
              </View>
            )}
          </ScrollView>

          {ringMenuOpen ? (
            <View style={[styles.cpPickerBox, { marginHorizontal: horizontalPad, marginBottom: 10 }]}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <Text style={styles.cpPickerTitle}>Choose CP Ring for {data.name}</Text>
                <TouchableOpacity onPress={() => setRingMenuOpen(false)}>
                  <X size={15} color="#94A3B8" />
                </TouchableOpacity>
              </View>
              <View style={styles.cpRingRow}>
                {CP_RINGS.map((ring) => (
                  <TouchableOpacity
                    key={ring.name}
                    onPress={() => handleProposeCp(ring.name, ring.cost)}
                    style={styles.cpRingBtn}
                  >
                    <Heart size={14} color="#FB7185" />
                    <Text style={styles.cpRingName} numberOfLines={1}>
                      {ring.name}
                    </Text>
                    <Text style={styles.cpRingCost}>🪙 {ring.cost}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>
          ) : null}

          {/* Responsive Action Row */}
          {isSelf ? (
            <View style={[styles.actionRow, { paddingHorizontal: horizontalPad, alignItems: 'center' }]}>
              <TouchableOpacity
                activeOpacity={0.85}
                onPress={() => {
                  onClose();
                  navigation.navigate('MainTabs', { screen: 'Me' });
                }}
                style={styles.msgBtn}
              >
                <Edit3 size={14} color="#F8FAFC" />
                <Text style={styles.msgBtnText}>Edit Profile</Text>
              </TouchableOpacity>
              <TouchableOpacity
                activeOpacity={0.85}
                onPress={onClose}
                style={[styles.followBtn, { flex: 1 }]}
              >
                <Text style={styles.followBtnText}>Done</Text>
              </TouchableOpacity>
            </View>
          ) : (
          <View style={[styles.actionRow, { paddingHorizontal: horizontalPad }]}>
            <TouchableOpacity
              activeOpacity={0.85}
              onPress={() => toggleFollow(data.name, profile.userId)}
              style={[styles.followBtn, isFollowing && styles.followingBtn]}
            >
              {isFollowing ? (
                <UserCheck size={14} color="#34D399" />
              ) : (
                <UserPlus size={14} color="#05060A" />
              )}
              <Text
                style={[
                  styles.followBtnText,
                  isCompact && { fontSize: 12 },
                  isFollowing && { color: '#34D399' },
                ]}
                numberOfLines={1}
              >
                {isFollowing ? 'Following' : 'Follow'}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              activeOpacity={0.85}
              onPress={() => {
                onClose();
                navigation.navigate('MainTabs', {
                  screen: 'Chat',
                  params: { partnerId: profile.userId, partnerName: data.name },
                });
              }}
              style={styles.msgBtn}
            >
              <MessageCircle size={14} color="#F8FAFC" />
              <Text style={[styles.msgBtnText, isCompact && { fontSize: 12 }]} numberOfLines={1}>
                Chat
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              activeOpacity={0.85}
              onPress={() => setRingMenuOpen((o) => !o)}
              style={[styles.cpBtn, isCp && styles.cpBtnActive]}
            >
              <Heart size={14} color={isCp ? '#FFFFFF' : '#FB7185'} />
              <Text
                style={[
                  styles.cpBtnText,
                  isCompact && { fontSize: 12 },
                  isCp && { color: '#FFFFFF' },
                ]}
                numberOfLines={1}
              >
                {isCp ? `CP` : 'CP'}
              </Text>
            </TouchableOpacity>

            {onSendGift ? (
              <TouchableOpacity
                activeOpacity={0.9}
                style={{ flex: 0.9 }}
                onPress={() => {
                  onClose();
                  onSendGift(data.name);
                }}
              >
                <LinearGradient
                  colors={['#FDE68A', '#E5A93C']}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                  style={styles.giftBtn}
                >
                  <Gift size={14} color="#05060A" />
                  <Text style={[styles.giftBtnText, isCompact && { fontSize: 12 }]} numberOfLines={1}>
                    Gift
                  </Text>
                </LinearGradient>
              </TouchableOpacity>
            ) : null}
          </View>
          )}
        </Animated.View>
        {dialog ? <AppDialogCard {...dialog} onClose={() => setDialog(null)} /> : null}
        <ReportModal
          visible={reportOpen}
          target={{ targetName: data.name, targetUserId: profile.userId, label: data.name }}
          onClose={() => setReportOpen(false)}
          onSubmitted={(blockedToo) => {
            if (blockedToo) {
              onClose();
            } else {
              setDialog({
                title: 'Report Submitted',
                message: 'Thank you. Our moderation team will review this within 24 hours.',
                tone: 'success',
                confirmLabel: 'Done',
              });
            }
          }}
        />
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.85)', justifyContent: 'flex-end' },
  sheet: {
    width: '100%',
    alignSelf: 'center',
    backgroundColor: '#05060A',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    overflow: 'hidden',
    borderTopWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
  },
  coverBanner: { paddingTop: 10, justifyContent: 'space-between', paddingBottom: 14, position: 'relative', overflow: 'hidden' },
  bannerGlowOrb: {
    position: 'absolute',
    top: -40,
    left: '28%',
    width: 180,
    height: 110,
    borderRadius: 90,
    backgroundColor: 'rgba(139, 92, 246, 0.25)',
  },
  handle: {
    width: 40,
    height: 5,
    borderRadius: 3,
    backgroundColor: 'rgba(255,255,255,0.25)',
    alignSelf: 'center',
  },
  coverTopRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  vipPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#F5D08A',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: RADIUS.full,
    shadowColor: '#F5D08A',
    shadowOpacity: 0.3,
    shadowRadius: 6,
    elevation: 4
  },
  vipPillInactive: {
    backgroundColor: 'rgba(255,255,255,0.12)',
    shadowOpacity: 0,
    elevation: 0,
  },
  vipPillText: { color: '#05060A', fontSize: 11, fontWeight: '900', letterSpacing: 0.2 },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: 'rgba(255,255,255,0.1)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: { paddingBottom: 14, gap: 14 },
  avatarRow: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 8 },
  avatarRing: {
    padding: 3,
    backgroundColor: '#F5D08A',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#F5D08A',
    shadowOpacity: 0.4,
    shadowRadius: 10,
    elevation: 8
  },
  avatarInner: {
    width: '100%',
    height: '100%',
    borderRadius: 99,
    backgroundColor: '#171A26',
    borderWidth: 2,
    borderColor: '#05060A',
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarImg: { width: '100%', height: '100%' },
  avatarInitial: { color: '#F8FAFC', fontSize: 26, fontWeight: '800' },
  levelBadgeRow: { flexDirection: 'row', gap: 6, flexWrap: 'wrap', flex: 1, justifyContent: 'flex-end', paddingBottom: 4 },
  levelTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#11131D',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.06)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADIUS.full,
  },
  levelTagText: { color: '#E2E8F0', fontSize: 11, fontWeight: '800' },
  identityBlock: { gap: 6 },
  nameRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, marginTop: 6 },
  verifiedPill: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: 'rgba(52, 211, 153, 0.16)',
    borderWidth: 1,
    borderColor: 'rgba(52, 211, 153, 0.4)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  userName: { color: '#F8FAFC', fontSize: 22, fontWeight: '900', letterSpacing: -0.4 },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  idChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#11131D',
    borderWidth: 1,
    borderColor: 'rgba(245,208,138,0.22)',
    paddingHorizontal: 9,
    paddingVertical: 3.5,
    borderRadius: RADIUS.full,
  },
  idChipText: { color: '#F5D08A', fontSize: 11.5, fontWeight: '800' },
  locRow: { flexDirection: 'row', alignItems: 'center', gap: 4, flexShrink: 1 },
  locText: { color: '#94A3B8', fontSize: 12, fontWeight: '600' },
  bioCard: {
    backgroundColor: '#0E1019',
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.06)',
  },
  bioText: { color: '#CBD5E1', fontSize: 13.5, lineHeight: 20, fontWeight: '500' },
  statsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#11131D',
    borderRadius: 18,
    paddingVertical: 14,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.05)',
  },
  statBox: { flex: 1, alignItems: 'center' },
  statVal: { color: '#F8FAFC', fontSize: 17, fontWeight: '900' },
  statLbl: { color: '#64748B', fontSize: 11.5, marginTop: 4, fontWeight: '600' },
  statSep: { width: 1, height: 28, backgroundColor: 'rgba(255,255,255,0.08)' },
  modalTabs: {
    flexDirection: 'row',
    gap: 26,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.06)',
  },
  modalTabBtn: { paddingTop: 4, alignItems: 'center' },
  modalTabText: { color: '#64748B', fontSize: 14, fontWeight: '600' },
  modalTabTextActive: { color: '#F8FAFC', fontWeight: '800' },
  tabUnderline: {
    marginTop: 8,
    height: 3,
    width: 24,
    borderRadius: 2,
    backgroundColor: '#F5D08A',
  },
  galleryGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  galleryTile: {
    borderRadius: 16,
    overflow: 'hidden',
    backgroundColor: '#171A26',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.05)',
  },
  galleryImg: { width: '100%', height: '100%' },
  galleryFeaturedText: { position: 'absolute', bottom: 12, left: 14, color: '#FFFFFF', fontSize: 16, fontWeight: '800' },
  badgesGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  medalCard: {
    borderRadius: 16,
    padding: 14,
    alignItems: 'center',
    gap: 8,
  },
  medalIconBox: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  medalTitle: { color: '#F8FAFC', fontSize: 13, fontWeight: '800' },
  medalSub: { color: '#94A3B8', fontSize: 11, fontWeight: '600' },
  guildCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    backgroundColor: '#11131D',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: 'rgba(245,208,138,0.2)',
  },
  guildLeft: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12, minWidth: 0 },
  guildIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: '#F5D08A',
    alignItems: 'center',
    justifyContent: 'center',
  },
  guildTitle: { color: '#F8FAFC', fontSize: 14.5, fontWeight: '800' },
  guildSub: { color: '#94A3B8', fontSize: 11.5, marginTop: 2, fontWeight: '600' },
  cpPairedCard: {
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: 'rgba(251, 113, 133, 0.4)',
  },
  cpPairedRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  cpPairedAvatars: { flexDirection: 'row' },
  cpAvatar: { width: 36, height: 36, borderRadius: 18, borderWidth: 2, borderColor: '#05060A' },
  cpPairedTitle: { color: '#F8FAFC', fontSize: 14, fontWeight: '800' },
  cpPairedSub: { color: '#FB7185', fontSize: 11.5, marginTop: 2, fontWeight: '700' },
  cpPickerBox: {
    backgroundColor: '#11131D',
    borderRadius: 16,
    padding: 16,
    gap: 12,
    borderWidth: 1,
    borderColor: 'rgba(251, 113, 133, 0.3)'
  },
  cpPickerTitle: { color: '#F8FAFC', fontSize: 13, fontWeight: '800' },
  cpRingRow: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  cpRingBtn: {
    flex: 1,
    minWidth: 100,
    alignItems: 'center',
    gap: 4,
    paddingVertical: 12,
    paddingHorizontal: 8,
    borderRadius: 14,
    backgroundColor: 'rgba(251, 113, 133, 0.1)',
    borderWidth: 1,
    borderColor: 'rgba(251, 113, 133, 0.25)'
  },
  cpRingName: { color: '#F8FAFC', fontSize: 11.5, fontWeight: '700', textAlign: 'center' },
  cpRingCost: { color: '#F5D08A', fontSize: 12, fontWeight: '900' },
  actionRow: { flexDirection: 'row', gap: 10, paddingTop: 10, borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.06)' },
  followBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#F5D08A',
    paddingVertical: 14,
    paddingHorizontal: 8,
    borderRadius: RADIUS.full,
  },
  followingBtn: { backgroundColor: '#11131D', borderWidth: 1, borderColor: 'rgba(255,255,255,0.1)' },
  followBtnText: { color: '#05060A', fontSize: 13.5, fontWeight: '900' },
  cpBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#11131D',
    paddingVertical: 14,
    paddingHorizontal: 8,
    borderRadius: RADIUS.full,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)'
  },
  cpBtnActive: { backgroundColor: '#E11D74', borderColor: '#E11D74' },
  cpBtnText: { color: '#F8FAFC', fontSize: 13.5, fontWeight: '800' },
  giftBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 14,
    paddingHorizontal: 12,
    borderRadius: RADIUS.full,
  },
  giftBtnText: { color: '#05060A', fontSize: 14, fontWeight: '900' },
  heroCenterBlock: { alignItems: 'center', marginTop: 8, gap: 6 },
  onlineBadgeDot: {
    position: 'absolute',
    right: 4,
    bottom: 4,
    width: 14,
    height: 14,
    borderRadius: 7,
    backgroundColor: '#34D399',
    borderWidth: 2.5,
    borderColor: '#05060A',
  },
  genderChip: {
    backgroundColor: 'rgba(251,113,133,0.14)',
    borderWidth: 1,
    borderColor: 'rgba(251,113,133,0.35)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADIUS.full,
  },
  genderChipText: { color: '#FDA4AF', fontSize: 10.5, fontWeight: '800' },
  vibeTagRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  vibeTag: {
    backgroundColor: '#131622',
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
    padding: 12,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.06)',
    gap: 8,
  },
  giftWallTitle: { color: '#F5D08A', fontSize: 12, fontWeight: '800' },
  giftWallRow: { flexDirection: 'row', gap: 8 },
  giftWallItem: {
    flex: 1,
    backgroundColor: '#171A26',
    borderRadius: 12,
    paddingVertical: 8,
    paddingHorizontal: 4,
    alignItems: 'center',
    gap: 2,
  },
  giftWallName: { color: '#CBD5E1', fontSize: 10, fontWeight: '600' },
  giftWallCount: { color: '#F5D08A', fontSize: 10.5, fontWeight: '800' },
  msgBtn: {
    flex: 0.85,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    backgroundColor: '#171A26',
    paddingVertical: 14,
    paddingHorizontal: 8,
    borderRadius: RADIUS.full,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
  },
  msgBtnText: { color: '#F8FAFC', fontSize: 13, fontWeight: '800' },
});
