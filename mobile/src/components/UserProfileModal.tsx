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
import { RADIUS } from '../theme/tokens';
import { useAppStore } from '../store/useAppStore';
import { AppDialogCard, AppDialogConfig } from './AppDialog';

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
  const { followingIds, toggleFollow, cpPartner, sendCpProposal } = useAppStore();
  const [imgFailed, setImgFailed] = useState(false);
  const [ringMenuOpen, setRingMenuOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<'Profile' | 'Gallery' | 'Badges'>('Profile');
  const [dialog, setDialog] = useState<AppDialogConfig | null>(null);

  useEffect(() => {
    setImgFailed(false);
    setRingMenuOpen(false);
    setActiveTab('Profile');
    setDialog(null);
  }, [profile?.name, profile?.avatar]);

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
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View
          style={[
            styles.sheet,
            {
              maxWidth: sheetMaxWidth,
              maxHeight: Math.min(Math.round(height * 0.88), 680),
              paddingBottom: Math.max(insets.bottom + 14, 20),
            },
          ]}
        >
          {/* Header Banner */}
          <LinearGradient
            colors={['#171929', '#11131D']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={[styles.coverBanner, { height: isShort ? 74 : 92, paddingHorizontal: horizontalPad }]}
          >
            <View style={styles.handle} />
            <View style={styles.coverTopRow}>
              <View style={styles.vipPill}>
                <Crown size={11} color="#05060A" />
                <Text style={styles.vipPillText}>VIP {data.vipLevel}</Text>
              </View>
              <TouchableOpacity
                onPress={onClose}
                style={styles.closeBtn}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                accessibilityRole="button"
                accessibilityLabel="Close user profile"
              >
                <X size={16} color="#CBD5E1" />
              </TouchableOpacity>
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
              <>
                <Text style={styles.bioText}>{data.bio}</Text>

                <View style={styles.guildCard}>
                  <View style={styles.guildLeft}>
                    <View style={styles.guildIcon}>
                      <Shield size={16} color="#F5D08A" />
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
              </>
            ) : activeTab === 'Gallery' ? (
              <View style={styles.galleryGrid}>
                {galleryPhotos.map((uri) => (
                  <View
                    key={uri}
                    style={[styles.galleryTile, { width: galleryTileSize, height: galleryTileSize }]}
                  >
                    <Image source={{ uri }} style={styles.galleryImg} resizeMode="cover" />
                  </View>
                ))}
              </View>
            ) : (
              <View style={styles.badgesGrid}>
                {USER_MEDALS.map((medal) => {
                  const Icon = medal.icon;
                  return (
                    <View key={medal.label} style={[styles.medalCard, { width: badgeCardWidth }]}>
                      <View style={styles.medalIconBox}>
                        <Icon size={18} color={medal.color} />
                      </View>
                      <Text style={styles.medalTitle} numberOfLines={1}>
                        {medal.label}
                      </Text>
                      <Text style={styles.medalSub} numberOfLines={1}>
                        {medal.desc}
                      </Text>
                    </View>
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
              onPress={() => toggleFollow(data.name)}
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
        </View>
        {dialog ? <AppDialogCard {...dialog} onClose={() => setDialog(null)} /> : null}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.82)', justifyContent: 'flex-end' },
  sheet: {
    width: '100%',
    alignSelf: 'center',
    backgroundColor: '#11131D',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    overflow: 'hidden',
    borderTopWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
  },
  coverBanner: { paddingTop: 10, justifyContent: 'space-between', paddingBottom: 14 },
  handle: {
    width: 38,
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(255,255,255,0.18)',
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
  },
  vipPillText: { color: '#05060A', fontSize: 11, fontWeight: '800' },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(5,6,10,0.55)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: { paddingBottom: 14, gap: 12 },
  avatarRow: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 8 },
  avatarRing: {
    padding: 2.5,
    backgroundColor: '#F5D08A',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarInner: {
    width: '100%',
    height: '100%',
    borderRadius: 99,
    backgroundColor: '#171A26',
    borderWidth: 2,
    borderColor: '#11131D',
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
    backgroundColor: '#171A26',
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: RADIUS.full,
  },
  levelTagText: { color: '#E2E8F0', fontSize: 11, fontWeight: '700' },
  identityBlock: { gap: 5 },
  userName: { color: '#F8FAFC', fontSize: 21, fontWeight: '800', letterSpacing: -0.3 },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 10, flexWrap: 'wrap' },
  idChip: {
    backgroundColor: '#171A26',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADIUS.full,
  },
  idChipText: { color: '#F5D08A', fontSize: 11, fontWeight: '700' },
  locRow: { flexDirection: 'row', alignItems: 'center', gap: 4, flexShrink: 1 },
  locText: { color: '#94A3B8', fontSize: 12, fontWeight: '500' },
  bioText: { color: '#CBD5E1', fontSize: 13.5, lineHeight: 19 },
  statsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#171A26',
    borderRadius: 16,
    paddingVertical: 11,
  },
  statBox: { flex: 1, alignItems: 'center' },
  statVal: { color: '#F8FAFC', fontSize: 16, fontWeight: '800' },
  statLbl: { color: '#64748B', fontSize: 11, marginTop: 2 },
  statSep: { width: 1, height: 24, backgroundColor: 'rgba(255,255,255,0.08)' },
  modalTabs: {
    flexDirection: 'row',
    gap: 24,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.06)',
  },
  modalTabBtn: { paddingTop: 4, alignItems: 'center' },
  modalTabText: { color: '#64748B', fontSize: 13.5, fontWeight: '600' },
  modalTabTextActive: { color: '#F8FAFC', fontWeight: '700' },
  tabUnderline: {
    marginTop: 7,
    height: 2.5,
    width: 20,
    borderRadius: 2,
    backgroundColor: '#F5D08A',
  },
  galleryGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  galleryTile: {
    borderRadius: 12,
    overflow: 'hidden',
    backgroundColor: '#171A26',
  },
  galleryImg: { width: '100%', height: '100%' },
  badgesGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  medalCard: {
    backgroundColor: '#171A26',
    borderRadius: 14,
    padding: 12,
    alignItems: 'center',
    gap: 4,
  },
  medalIconBox: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#11131D',
    alignItems: 'center',
    justifyContent: 'center',
  },
  medalTitle: { color: '#F8FAFC', fontSize: 12.5, fontWeight: '700' },
  medalSub: { color: '#64748B', fontSize: 10.5 },
  guildCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    backgroundColor: '#171A26',
    borderRadius: 14,
    padding: 12,
  },
  guildLeft: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, minWidth: 0 },
  guildIcon: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: '#11131D',
    alignItems: 'center',
    justifyContent: 'center',
  },
  guildTitle: { color: '#F8FAFC', fontSize: 13.5, fontWeight: '700' },
  guildSub: { color: '#64748B', fontSize: 11, marginTop: 1 },
  cpPickerBox: {
    backgroundColor: '#171A26',
    borderRadius: 14,
    padding: 12,
    gap: 8,
  },
  cpPickerTitle: { color: '#F8FAFC', fontSize: 12.5, fontWeight: '700' },
  cpRingRow: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  cpRingBtn: {
    flex: 1,
    minWidth: 92,
    alignItems: 'center',
    gap: 3,
    paddingVertical: 10,
    paddingHorizontal: 6,
    borderRadius: 12,
    backgroundColor: '#11131D',
  },
  cpRingName: { color: '#F8FAFC', fontSize: 11, fontWeight: '700', textAlign: 'center' },
  cpRingCost: { color: '#F5D08A', fontSize: 11, fontWeight: '800' },
  actionRow: { flexDirection: 'row', gap: 8, paddingTop: 8, borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.06)' },
  followBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    backgroundColor: '#F5D08A',
    paddingVertical: 12,
    paddingHorizontal: 8,
    borderRadius: RADIUS.full,
  },
  followingBtn: { backgroundColor: '#171A26' },
  followBtnText: { color: '#05060A', fontSize: 13, fontWeight: '800' },
  cpBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    backgroundColor: '#171A26',
    paddingVertical: 12,
    paddingHorizontal: 8,
    borderRadius: RADIUS.full,
  },
  cpBtnActive: { backgroundColor: '#E11D74' },
  cpBtnText: { color: '#F8FAFC', fontSize: 13, fontWeight: '700' },
  giftBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingVertical: 12,
    paddingHorizontal: 10,
    borderRadius: RADIUS.full,
  },
  giftBtnText: { color: '#05060A', fontSize: 13, fontWeight: '800' },
});
