import React, { useEffect, useState } from 'react';
import {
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
  UserPlus,
  UserCheck,
  MapPin,
  Sparkles,
  Award,
  Mic,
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

export default function UserProfileModal({ visible, profile, onClose, onSendGift }: Props) {
  const insets = useSafeAreaInsets();
  const { followingIds, toggleFollow } = useAppStore();
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [profile?.name, profile?.avatar]);

  if (!visible || !profile) return null;

  const data = buildProfile(profile);
  const isFollowing = followingIds.includes(data.name);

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
              <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
                <X size={16} color="#FFFFFF" />
              </TouchableOpacity>
            </View>
          </LinearGradient>

          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.body}>
            {/* Overlapping Avatar + Name */}
            <View style={styles.avatarRow}>
              <LinearGradient colors={[COLORS.gold, COLORS.accentMagenta]} style={styles.avatarRing}>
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
              <Text style={styles.bioText}>{data.bio}</Text>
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

            {/* Family Guild & Medals */}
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
          </ScrollView>

          {/* Bottom Action Row */}
          <View style={styles.actionRow}>
            <TouchableOpacity
              activeOpacity={0.85}
              onPress={() => toggleFollow(data.name)}
              style={[styles.followBtn, isFollowing && styles.followingBtn]}
            >
              {isFollowing ? (
                <UserCheck size={16} color={COLORS.emerald} />
              ) : (
                <UserPlus size={16} color="#FFFFFF" />
              )}
              <Text style={[styles.followBtnText, isFollowing && { color: COLORS.emerald }]}>
                {isFollowing ? 'Following' : 'Follow'}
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
                  <Gift size={16} color="#2A1700" />
                  <Text style={styles.giftBtnText}>Send Gift</Text>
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
    maxHeight: '86%',
    backgroundColor: COLORS.bgCard,
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    overflow: 'hidden',
    borderTopWidth: 1,
    borderColor: 'rgba(255,255,255,0.14)',
  },
  coverBanner: { height: 108, paddingHorizontal: SPACING.lg, paddingTop: 14 },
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
  body: { paddingHorizontal: SPACING.lg, paddingBottom: 14, gap: 14 },
  avatarRow: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', marginTop: -36 },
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
  bioText: { color: 'rgba(248,250,252,0.86)', fontSize: 13, lineHeight: 18, marginTop: 2 },
  statsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.bgPrimary,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
    paddingVertical: 12,
  },
  statBox: { flex: 1, alignItems: 'center' },
  statVal: { color: COLORS.textPrimary, fontSize: 16, fontWeight: '800' },
  statLbl: { color: COLORS.textSecondary, fontSize: 11, marginTop: 2 },
  statSep: { width: 1, height: 26, backgroundColor: 'rgba(255,255,255,0.1)' },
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
  actionRow: { flexDirection: 'row', gap: 10, paddingHorizontal: SPACING.lg, paddingTop: 6 },
  followBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: COLORS.accentIndigo,
    paddingVertical: 13,
    borderRadius: RADIUS.full,
  },
  followingBtn: {
    backgroundColor: 'rgba(16,185,129,0.14)',
    borderWidth: 1,
    borderColor: COLORS.emerald,
  },
  followBtnText: { color: '#FFFFFF', fontSize: 14, fontWeight: '800' },
  giftBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 13,
    borderRadius: RADIUS.full,
  },
  giftBtnText: { color: '#2A1700', fontSize: 14, fontWeight: '800' },
});
