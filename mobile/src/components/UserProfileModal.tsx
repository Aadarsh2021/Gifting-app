import React, { useEffect, useState } from 'react';
import {
  Alert,
  Modal,
  View,
  Text,
  TouchableOpacity,
  Image,
  ScrollView,
  StyleSheet,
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
} from 'lucide-react-native';
import { COLORS, RADIUS, SPACING } from '../theme/tokens';
import { useAppStore } from '../store/useAppStore';

export interface PublicProfileData {
  name: string;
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
    family: 'Royal Royals',
    city: 'Mumbai, IN',
    language: 'Hindi',
    bio: 'Midnight Bollywood Host • 1v1 PK Champion • Tap Follow for daily live jams!',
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
    bio: 'Karaoke lover & Greedy King. Always down for a 3-min PK battle!',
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
    bio: 'Punjabi Beats & Ludo Squad Host. Join room for good vibes!',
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

function buildProfile(input: PublicProfileData): Required<PublicProfileData> {
  const cleanName = input.name.replace(/\s*\[.*?\]\s*/g, '').trim() || input.name;
  const preset = PRESET_PROFILES[cleanName] ?? {};
  const hash = cleanName.split('').reduce((acc, ch) => acc + ch.charCodeAt(0), 0);

  return {
    name: cleanName,
    avatar: input.avatar || preset.avatar || `https://i.pravatar.cc/200?u=${encodeURIComponent(cleanName)}`,
    uid: input.uid ?? preset.uid ?? 1000 + (hash % 8999),
    vipLevel: input.vipLevel ?? preset.vipLevel ?? 3 + (hash % 4),
    wealthLevel: input.wealthLevel ?? preset.wealthLevel ?? 12 + (hash % 18),
    charmLevel: input.charmLevel ?? preset.charmLevel ?? 10 + (hash % 20),
    family: input.family ?? preset.family ?? 'Royal Royals',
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
  { name: 'Royal Diamond', cost: 999 },
  { name: 'Eternal Crown', cost: 2999 },
];

const USER_MEDALS = [
  { label: 'SVIP Emperor', desc: 'Top 5% Nobility', color: COLORS.gold, icon: Crown },
  { label: 'PK Streak x5', desc: 'Arena Winner', color: COLORS.accentMagenta, icon: Swords },
  { label: 'Voice Host', desc: 'AI Clean Mic', color: COLORS.emerald, icon: ShieldCheck },
  { label: 'Charm Star', desc: '400k+ Gifts', color: COLORS.accentIndigoGlow, icon: Award },
];

export default function UserProfileModal({ visible, profile, onClose, onSendGift }: Props) {
  const insets = useSafeAreaInsets();
  const { followingIds, toggleFollow, cpPartner, sendCpProposal } = useAppStore();
  const [imgFailed, setImgFailed] = useState(false);
  const [ringMenuOpen, setRingMenuOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<'Profile' | 'Gallery' | 'Badges'>('Profile');

  useEffect(() => {
    setImgFailed(false);
    setRingMenuOpen(false);
    setActiveTab('Profile');
  }, [profile?.name, profile?.avatar]);

  if (!visible || !profile) return null;

  const data = buildProfile(profile);
  const isFollowing = followingIds.includes(data.name);
  const isCp = cpPartner?.name === data.name;
  const galleryPhotos = [1, 2, 3, 4, 5, 6].map(
    (idx) => `https://picsum.photos/seed/${encodeURIComponent(data.name)}-${idx}/300/300`,
  );

  const handleProposeCp = (ringName: string, cost: number) => {
    const ok = sendCpProposal({ name: data.name, avatar: data.avatar }, ringName, cost);
    if (!ok) {
      Alert.alert('Insufficient Coins', `Need ${cost.toLocaleString()} Coins for ${ringName}.`);
      return;
    }
    setRingMenuOpen(false);
    Alert.alert('CP Bonded!', `You and ${data.name} are now CP partners (${ringName})!`);
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom + 16, 24) }]}>
          {/* Cover Banner */}
          <LinearGradient
            colors={['#312E81', '#6D28D9', '#9D174D']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.coverBanner}
          >
            <View style={styles.coverTopRow}>
              <View style={styles.vipPill}>
                <Crown size={11} color="#2A1700" />
                <Text style={styles.vipPillText}>SVIP {data.vipLevel}</Text>
              </View>
              <TouchableOpacity
                onPress={onClose}
                style={styles.closeBtn}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                accessibilityRole="button"
                accessibilityLabel="Close user profile"
              >
                <X size={16} color="#FFFFFF" />
              </TouchableOpacity>
            </View>
          </LinearGradient>

          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.body}>
            {/* Overlapping Avatar + Name */}
            <View style={styles.avatarRow}>
              <LinearGradient colors={[COLORS.gold, COLORS.accentMagenta, COLORS.accentIndigoGlow]} style={styles.avatarRing}>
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

              <View style={styles.levelBadgeRow}>
                <View style={styles.wealthTag}>
                  <Sparkles size={11} color={COLORS.gold} />
                  <Text style={styles.wealthTagText}>Wealth Lv.{data.wealthLevel}</Text>
                </View>
                <View style={styles.charmTag}>
                  <Award size={11} color={COLORS.accentMagenta} />
                  <Text style={styles.charmTagText}>Charm Lv.{data.charmLevel}</Text>
                </View>
              </View>
            </View>

            <View style={styles.identityBlock}>
              <Text style={styles.userName}>{data.name}</Text>
              <View style={styles.metaRow}>
                <View style={styles.idChip}>
                  <Text style={styles.idChipText}>ID: {data.uid}</Text>
                </View>
                <View style={styles.locRow}>
                  <MapPin size={12} color={COLORS.textSecondary} />
                  <Text style={styles.locText}>{data.city} • {data.language}</Text>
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
                <Text style={styles.statLbl}>Gifts Earned</Text>
              </View>
              <View style={styles.statSep} />
              <View style={styles.statBox}>
                <Text style={styles.statVal}>Lv.{data.vipLevel}</Text>
                <Text style={styles.statLbl}>Nobility</Text>
              </View>
            </View>

            {/* 3 Clean Modal Tabs */}
            <View style={styles.modalTabs}>
              {(['Profile', 'Gallery', 'Badges'] as const).map((tab) => {
                const active = activeTab === tab;
                return (
                  <TouchableOpacity
                    key={tab}
                    onPress={() => setActiveTab(tab)}
                    style={[styles.modalTabBtn, active && styles.modalTabBtnActive]}
                  >
                    <Text style={[styles.modalTabText, active && styles.modalTabTextActive]}>{tab}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            {activeTab === 'Profile' ? (
              <>
                <Text style={styles.bioText}>{data.bio}</Text>

                {/* Family Guild */}
                <View style={styles.guildCard}>
                  <View style={styles.guildLeft}>
                    <LinearGradient colors={[COLORS.accentIndigoGlow, COLORS.accentMagenta]} style={styles.guildIcon}>
                      <Shield size={16} color="#FFFFFF" />
                    </LinearGradient>
                    <View>
                      <Text style={styles.guildTitle}>Family: {data.family}</Text>
                      <Text style={styles.guildSub}>Verified Host • PK Warrior Badge</Text>
                    </View>
                  </View>
                  <Mic size={16} color={COLORS.emerald} />
                </View>
              </>
            ) : activeTab === 'Gallery' ? (
              <View style={styles.galleryGrid}>
                {galleryPhotos.map((uri) => (
                  <View key={uri} style={styles.galleryTile}>
                    <Image source={{ uri }} style={styles.galleryImg} resizeMode="cover" />
                  </View>
                ))}
              </View>
            ) : (
              <View style={styles.badgesGrid}>
                {USER_MEDALS.map((medal) => {
                  const Icon = medal.icon;
                  return (
                    <View key={medal.label} style={styles.medalCard}>
                      <View style={styles.medalIconBox}>
                        <Icon size={18} color={medal.color} />
                      </View>
                      <Text style={styles.medalTitle}>{medal.label}</Text>
                      <Text style={styles.medalSub}>{medal.desc}</Text>
                    </View>
                  );
                })}
              </View>
            )}

            {ringMenuOpen ? (
              <View style={styles.cpPickerBox}>
                <Text style={styles.cpPickerTitle}>Select CP Ring to Bond with {data.name}</Text>
                <View style={styles.cpRingRow}>
                  {CP_RINGS.map((ring) => (
                    <TouchableOpacity
                      key={ring.name}
                      onPress={() => handleProposeCp(ring.name, ring.cost)}
                      style={styles.cpRingBtn}
                    >
                      <Heart size={14} color={COLORS.accentMagenta} />
                      <Text style={styles.cpRingName}>{ring.name}</Text>
                      <Text style={styles.cpRingCost}>{ring.cost}c</Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>
            ) : null}
          </ScrollView>

          {/* Bottom Action Row */}
          <View style={styles.actionRow}>
            <TouchableOpacity
              activeOpacity={0.85}
              onPress={() => toggleFollow(data.name)}
              style={[styles.followBtn, isFollowing && styles.followingBtn]}
            >
              {isFollowing ? (
                <UserCheck size={15} color={COLORS.emerald} />
              ) : (
                <UserPlus size={15} color="#FFFFFF" />
              )}
              <Text style={[styles.followBtnText, isFollowing && { color: COLORS.emerald }]}>
                {isFollowing ? 'Following' : 'Follow'}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              activeOpacity={0.85}
              onPress={() => setRingMenuOpen((o) => !o)}
              style={[styles.cpBtn, isCp && styles.cpBtnActive]}
            >
              <Heart size={15} color={isCp ? '#FFFFFF' : COLORS.accentMagenta} />
              <Text style={[styles.cpBtnText, isCp && { color: '#FFFFFF' }]}>
                {isCp ? `CP Lv.${cpPartner?.level ?? 1}` : 'Propose CP'}
              </Text>
            </TouchableOpacity>

            {onSendGift ? (
              <TouchableOpacity
                activeOpacity={0.9}
                style={{ flex: 1 }}
                onPress={() => {
                  onClose();
                  onSendGift(data.name);
                }}
              >
                <LinearGradient
                  colors={[COLORS.gold, '#D97706']}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                  style={styles.giftBtn}
                >
                  <Gift size={15} color="#2A1700" />
                  <Text style={styles.giftBtnText}>Gift</Text>
                </LinearGradient>
              </TouchableOpacity>
            ) : null}
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.75)', justifyContent: 'flex-end' },
  sheet: {
    width: '100%',
    maxWidth: 520,
    alignSelf: 'center',
    maxHeight: '88%',
    backgroundColor: COLORS.bgCard,
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    overflow: 'hidden',
    borderTopWidth: 1,
    borderColor: 'rgba(255,255,255,0.14)',
  },
  coverBanner: { height: 102, paddingHorizontal: SPACING.lg, paddingTop: 14 },
  coverTopRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  vipPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: COLORS.gold,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: RADIUS.full,
  },
  vipPillText: { color: '#2A1700', fontSize: 11, fontWeight: '900' },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(0,0,0,0.45)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: { paddingHorizontal: SPACING.lg, paddingBottom: 14, gap: 12 },
  avatarRow: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', marginTop: -34 },
  avatarRing: { width: 82, height: 82, borderRadius: 41, padding: 3, alignItems: 'center', justifyContent: 'center' },
  avatarInner: {
    width: '100%',
    height: '100%',
    borderRadius: 38,
    backgroundColor: COLORS.bgPrimary,
    borderWidth: 2,
    borderColor: COLORS.bgCard,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarImg: { width: '100%', height: '100%' },
  avatarInitial: { color: COLORS.textPrimary, fontSize: 28, fontWeight: '800' },
  levelBadgeRow: { flexDirection: 'row', gap: 6, flexWrap: 'wrap', paddingBottom: 4 },
  wealthTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(245,158,11,0.16)',
    borderWidth: 1,
    borderColor: 'rgba(245,158,11,0.35)',
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: RADIUS.full,
  },
  wealthTagText: { color: COLORS.gold, fontSize: 11, fontWeight: '800' },
  charmTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(236,72,153,0.16)',
    borderWidth: 1,
    borderColor: 'rgba(236,72,153,0.35)',
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: RADIUS.full,
  },
  charmTagText: { color: '#F472B6', fontSize: 11, fontWeight: '800' },
  identityBlock: { gap: 6 },
  userName: { color: COLORS.textPrimary, fontSize: 21, fontWeight: '800' },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 10, flexWrap: 'wrap' },
  idChip: { backgroundColor: 'rgba(99,102,241,0.2)', paddingHorizontal: 8, paddingVertical: 3, borderRadius: RADIUS.full, borderWidth: 1, borderColor: COLORS.accentIndigoGlow },
  idChipText: { color: COLORS.textPrimary, fontSize: 11, fontWeight: '800' },
  locRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  locText: { color: COLORS.textSecondary, fontSize: 12, fontWeight: '600' },
  bioText: { color: 'rgba(248,250,252,0.86)', fontSize: 13, lineHeight: 18 },
  statsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.bgPrimary,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
    paddingVertical: 11,
  },
  statBox: { flex: 1, alignItems: 'center' },
  statVal: { color: COLORS.textPrimary, fontSize: 16, fontWeight: '800' },
  statLbl: { color: COLORS.textSecondary, fontSize: 11, marginTop: 2 },
  statSep: { width: 1, height: 26, backgroundColor: 'rgba(255,255,255,0.1)' },
  modalTabs: {
    flexDirection: 'row',
    backgroundColor: COLORS.bgPrimary,
    borderRadius: RADIUS.full,
    padding: 3,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
  },
  modalTabBtn: { flex: 1, paddingVertical: 7, borderRadius: RADIUS.full, alignItems: 'center' },
  modalTabBtnActive: { backgroundColor: COLORS.accentIndigo },
  modalTabText: { color: COLORS.textSecondary, fontSize: 12, fontWeight: '700' },
  modalTabTextActive: { color: '#FFFFFF', fontWeight: '800' },
  galleryGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  galleryTile: {
    width: '31.5%',
    aspectRatio: 1,
    borderRadius: RADIUS.sm,
    overflow: 'hidden',
    backgroundColor: COLORS.bgPrimary,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
  },
  galleryImg: { width: '100%', height: '100%' },
  badgesGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  medalCard: {
    width: '48.6%',
    backgroundColor: COLORS.bgPrimary,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
    padding: 11,
    alignItems: 'center',
    gap: 4,
  },
  medalIconBox: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: COLORS.bgCard,
    alignItems: 'center',
    justifyContent: 'center',
  },
  medalTitle: { color: COLORS.textPrimary, fontSize: 12.5, fontWeight: '800' },
  medalSub: { color: COLORS.textSecondary, fontSize: 10.5 },
  guildCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: COLORS.bgPrimary,
    borderRadius: RADIUS.md,
    padding: 12,
    borderWidth: 1,
    borderColor: 'rgba(99,102,241,0.3)',
  },
  guildLeft: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  guildIcon: { width: 36, height: 36, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  guildTitle: { color: COLORS.textPrimary, fontSize: 13.5, fontWeight: '700' },
  guildSub: { color: COLORS.textSecondary, fontSize: 11, marginTop: 1 },
  actionRow: { flexDirection: 'row', gap: 8, paddingHorizontal: SPACING.lg, paddingTop: 6 },
  followBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    backgroundColor: COLORS.accentIndigo,
    paddingVertical: 12,
    borderRadius: RADIUS.full,
  },
  followingBtn: {
    backgroundColor: 'rgba(16,185,129,0.14)',
    borderWidth: 1,
    borderColor: COLORS.emerald,
  },
  followBtnText: { color: '#FFFFFF', fontSize: 13, fontWeight: '800' },
  cpBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    backgroundColor: 'rgba(236,72,153,0.14)',
    borderWidth: 1,
    borderColor: 'rgba(236,72,153,0.45)',
    paddingVertical: 12,
    borderRadius: RADIUS.full,
  },
  cpBtnActive: { backgroundColor: COLORS.accentMagenta, borderColor: COLORS.accentMagenta },
  cpBtnText: { color: '#F472B6', fontSize: 13, fontWeight: '800' },
  cpPickerBox: {
    backgroundColor: COLORS.bgPrimary,
    borderRadius: RADIUS.md,
    padding: 12,
    borderWidth: 1,
    borderColor: 'rgba(236,72,153,0.4)',
    gap: 8,
  },
  cpPickerTitle: { color: '#F472B6', fontSize: 12, fontWeight: '800' },
  cpRingRow: { flexDirection: 'row', gap: 8 },
  cpRingBtn: {
    flex: 1,
    alignItems: 'center',
    gap: 3,
    paddingVertical: 9,
    paddingHorizontal: 4,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.bgCard,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
  },
  cpRingName: { color: COLORS.textPrimary, fontSize: 10.5, fontWeight: '700', textAlign: 'center' },
  cpRingCost: { color: COLORS.gold, fontSize: 11, fontWeight: '800' },
  giftBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingVertical: 12,
    borderRadius: RADIUS.full,
  },
  giftBtnText: { color: '#2A1700', fontSize: 13, fontWeight: '800' },
});
