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
} from 'lucide-react-native';
import { RADIUS } from '../theme/tokens';
import { useAppStore } from '../store/useAppStore';
import { AppDialogCard, AppDialogConfig } from './AppDialog';
import ReportModal from './ReportModal';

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

function buildProfile(
  input: PublicProfileData,
): Omit<Required<PublicProfileData>, 'userId'> & { userId?: string } {
  const cleanName = input.name.replace(/\s*\[.*?\]\s*/g, '').trim() || input.name;
  const preset = PRESET_PROFILES[cleanName] ?? {};
  const hash = cleanName.split('').reduce((acc, ch) => acc + ch.charCodeAt(0), 0);

  return {
    name: cleanName,
    userId: input.userId,
    avatar: input.avatar || preset.avatar || `https://i.pravatar.cc/200?u=${encodeURIComponent(cleanName)}`,
    uid: input.uid ?? preset.uid ?? 1000 + (hash % 8999),
    vipLevel: input.vipLevel ?? preset.vipLevel ?? 3 + (hash % 4),
    wealthLevel: input.wealthLevel ?? preset.wealthLevel ?? 12 + (hash % 18),
    charmLevel: input.charmLevel ?? preset.charmLevel ?? 10 + (hash % 20),
    family: input.family ?? preset.family ?? 'Velvet Club',
    city: input.city ?? preset.city ?? 'India',
    language: input.language ?? preset.language ?? 'Hindi',
    bio: input.bio ?? preset.bio ?? 'Active Indigo voice host & party squad member.',
    followers: input.followers ?? preset.followers ?? `${(2 + (hash % 15)).toFixed(1)}k`,
    giftsReceived: input.giftsReceived ?? preset.giftsReceived ?? `${40 + (hash % 180)}k`,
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

const USER_MEDALS = [
  { label: 'VIP Crown', desc: 'Top 5% Tier', color: '#F5D08A', icon: Crown },
  { label: 'PK Streak x5', desc: 'Arena Winner', color: '#FB7185', icon: Swords },
  { label: 'Voice Host', desc: 'Verified Mic', color: '#34D399', icon: ShieldCheck },
  { label: 'Charm Star', desc: '400k+ Gifts', color: '#818CF8', icon: Award },
];

export default function UserProfileModal({ visible, profile, onClose, onSendGift }: Props) {
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const { followingIds, toggleFollow, blockedUsers, blockUser, unblockUser, cpPartner, sendCpProposal } = useAppStore();
  const [imgFailed, setImgFailed] = useState(false);
  const [ringMenuOpen, setRingMenuOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<'Profile' | 'Gallery' | 'Badges'>('Profile');
  const [dialog, setDialog] = useState<AppDialogConfig | null>(null);
  const [reportOpen, setReportOpen] = useState(false);

  // For premium modal enter animation
  const slideAnim = React.useRef(new Animated.Value(300)).current;
  const fadeAnim = React.useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (visible) {
      setImgFailed(false);
      setRingMenuOpen(false);
      setActiveTab('Profile');
      setDialog(null);
      setReportOpen(false);
      Animated.parallel([
        Animated.spring(slideAnim, { toValue: 0, friction: 8, tension: 50, useNativeDriver: true }),
        Animated.timing(fadeAnim, { toValue: 1, duration: 250, useNativeDriver: true })
      ]).start();
    } else {
      slideAnim.setValue(300);
      fadeAnim.setValue(0);
    }
  }, [visible, profile?.name, profile?.avatar]);

  if (!visible || !profile) return null;

  const isCompact = width < 360;
  const isShort = height < 660;
  const horizontalPad = isCompact ? 16 : 20;
  const sheetMaxWidth = width >= 600 ? 520 : 480;
  const contentWidth = Math.min(width, sheetMaxWidth) - horizontalPad * 2;
  const galleryTileSize = Math.floor((contentWidth - 16) / 3);
  const badgeCardWidth = Math.floor((contentWidth - 10) / 2);

  const data = buildProfile(profile);
  const isFollowing = followingIds.includes(data.name);
  const isBlocked = blockedUsers.includes(data.name);
  const isCp = cpPartner?.name === data.name;
  const galleryPhotos = [1, 2, 3, 4, 5, 6].map(
    (idx) => `https://picsum.photos/seed/${encodeURIComponent(data.name)}-${idx}/300/300`,
  );

  const handleProposeCp = (ringName: string, cost: number) => {
    const ok = sendCpProposal({ name: data.name, avatar: data.avatar }, ringName, cost);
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
            colors={['#241238', '#05060A']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={[styles.coverBanner, { height: isShort ? 80 : 110, paddingHorizontal: horizontalPad }]}
          >
            <View style={styles.handle} />
            <View style={styles.coverTopRow}>
              <View style={styles.vipPill}>
                <Crown size={11} color="#05060A" />
                <Text style={styles.vipPillText}>VIP {data.vipLevel}</Text>
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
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
            {/* Avatar + Level Tags */}
            <View style={[styles.avatarRow, { marginTop: isShort ? -26 : -34 }]}>
              <View
                style={[
                  styles.avatarRing,
                  {
                    width: isShort ? 68 : 78,
                    height: isShort ? 68 : 78,
                    borderRadius: isShort ? 34 : 39,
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
              </View>

              <View style={styles.levelBadgeRow}>
                <View style={styles.levelTag}>
                  <Sparkles size={11} color="#F5D08A" />
                  <Text style={styles.levelTagText}>Wealth {data.wealthLevel}</Text>
                </View>
                <View style={styles.levelTag}>
                  <Award size={11} color="#FB7185" />
                  <Text style={styles.levelTagText}>Charm {data.charmLevel}</Text>
                </View>
              </View>
            </View>

            {/* Identity */}
            <View style={styles.identityBlock}>
              <Text style={[styles.userName, isCompact && { fontSize: 19 }]} numberOfLines={1}>
                {data.name}
              </Text>
              <View style={styles.metaRow}>
                <View style={styles.idChip}>
                  <Text style={styles.idChipText}>ID {data.uid}</Text>
                </View>
                <View style={styles.locRow}>
                  <MapPin size={12} color="#64748B" />
                  <Text style={styles.locText} numberOfLines={1}>
                    {data.city} · {data.language}
                  </Text>
                </View>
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
                <Text style={styles.statVal}>{data.giftsReceived}</Text>
                <Text style={styles.statLbl}>Gifts</Text>
              </View>
              <View style={styles.statSep} />
              <View style={styles.statBox}>
                <Text style={styles.statVal}>Lv.{data.vipLevel}</Text>
                <Text style={styles.statLbl}>VIP</Text>
              </View>
            </View>

            {/* Underline Tabs */}
            <View style={styles.modalTabs}>
              {(['Profile', 'Gallery', 'Badges'] as const).map((tab) => {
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
              <View style={{ gap: 16 }}>
                <Text style={styles.bioText}>{data.bio}</Text>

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
                        Verified Host · PK Squad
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
            ) : activeTab === 'Gallery' ? (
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
            ) : (
              <View style={styles.badgesGrid}>
                {USER_MEDALS.map((medal) => {
                  const Icon = medal.icon;
                  return (
                    <LinearGradient
                      colors={['#171A26', '#11131D']}
                      start={{ x: 0, y: 0 }}
                      end={{ x: 1, y: 1 }}
                      key={medal.label}
                      style={[styles.medalCard, { width: badgeCardWidth, borderColor: 'rgba(255,255,255,0.05)', borderWidth: 1 }]}
                    >
                      <View style={[styles.medalIconBox, { backgroundColor: `${medal.color}15`, borderWidth: 1, borderColor: `${medal.color}40` }]}>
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

            {ringMenuOpen ? (
              <View style={styles.cpPickerBox}>
                <Text style={styles.cpPickerTitle}>Choose CP Ring for {data.name}</Text>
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
                      <Text style={styles.cpRingCost}>{ring.cost}c</Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>
            ) : null}
          </ScrollView>

          {/* Responsive Action Row */}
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
                {isCp ? `CP Lv.${cpPartner?.level ?? 1}` : 'Propose CP'}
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
  coverBanner: { paddingTop: 10, justifyContent: 'space-between', paddingBottom: 14 },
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
  userName: { color: '#F8FAFC', fontSize: 24, fontWeight: '900', letterSpacing: -0.5 },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 10, flexWrap: 'wrap' },
  idChip: {
    backgroundColor: '#11131D',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.06)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADIUS.full,
  },
  idChipText: { color: '#F5D08A', fontSize: 11.5, fontWeight: '800' },
  locRow: { flexDirection: 'row', alignItems: 'center', gap: 4, flexShrink: 1 },
  locText: { color: '#94A3B8', fontSize: 12, fontWeight: '600' },
  bioText: { color: '#CBD5E1', fontSize: 14, lineHeight: 22, fontWeight: '500' },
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
});
