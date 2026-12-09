import React, { useMemo, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  Modal,
  StyleSheet,
} from 'react-native';
import { FlashList } from '@shopify/flash-list';
import { LinearGradient } from '../components/LinearGradient';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import {
  AudioWaveform,
  Coins,
  Search,
  Zap,
  Trophy,
  Mic,
  X,
  Crown,
} from 'lucide-react-native';
import { COLORS, RADIUS, SPACING } from '../theme/tokens';
import { useAppStore } from '../store/useAppStore';
import { INDIAN_LANGUAGES, SAMPLE_ROOMS } from '../data/catalog';
import { Room } from '../types';
import { RootStackParamList } from '../navigation/RootNavigator';

const FILTER_PILLS = ['All', 'Party', 'PK', 'Game', ...INDIAN_LANGUAGES];

const COVER_GRADIENTS: readonly [string, string][] = [
  ['#312E81', '#831843'],
  ['#1E1B4B', '#4F46E5'],
  ['#831843', '#DB2777'],
  ['#064E3B', '#1D4ED8'],
  ['#4C1D95', '#B4136D'],
  ['#1E293B', '#4F46E5'],
];

const FAMILY_LEADERBOARD = [
  { rank: 1, name: 'Mumbai Mavericks', pts: '2.40M pts', members: 68 },
  { rank: 2, name: 'Neon Squad', pts: '2.12M pts', members: 54 },
  { rank: 3, name: 'Royal Royals (You)', pts: '1.84M pts', members: 42, isYou: true },
  { rank: 4, name: 'Desi Beats', pts: '1.51M pts', members: 39 },
  { rank: 5, name: 'Midnight Kings', pts: '1.19M pts', members: 31 },
];

export default function ExploreScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { user, activeLanguage, setActiveLanguage } = useAppStore();

  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [leaderboardVisible, setLeaderboardVisible] = useState(false);

  const filtered: Room[] = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return SAMPLE_ROOMS.filter((room) => {
      const matchesFilter =
        activeLanguage === 'All' ||
        room.category === activeLanguage ||
        room.lang === activeLanguage;
      const matchesSearch =
        !q ||
        room.title.toLowerCase().includes(q) ||
        room.host.toLowerCase().includes(q) ||
        room.lang.toLowerCase().includes(q) ||
        room.id.toLowerCase().includes(q);
      return matchesFilter && matchesSearch;
    });
  }, [activeLanguage, searchQuery]);

  const quickMatch = () => {
    const pool = filtered.length > 0 ? filtered : SAMPLE_ROOMS;
    const target = pool[Math.floor(Math.random() * pool.length)];
    navigation.navigate('VoiceRoom', { roomId: target.id, title: target.title });
  };

  return (
    <View style={styles.container}>
      {/* VibeCast Header */}
      <View style={styles.headerRow}>
        <View style={styles.brandLeft}>
          <LinearGradient
            colors={[COLORS.accentIndigoGlow, COLORS.accentMagenta]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.logoBox}
          >
            <AudioWaveform size={18} color={COLORS.textPrimary} />
          </LinearGradient>
          <Text style={styles.brandTitle}>VibeCast</Text>
        </View>

        <View style={styles.headerRight}>
          <TouchableOpacity
            style={styles.coinPill}
            onPress={() => (navigation as unknown as { navigate: (tab: string) => void }).navigate('Me')}
          >
            <Coins size={14} color={COLORS.gold} />
            <Text style={styles.coinText}>
              {(user?.coins ?? 14850).toLocaleString()}
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.searchBtn, searchOpen && styles.searchBtnActive]}
            onPress={() => {
              setSearchOpen((prev) => !prev);
              if (searchOpen) setSearchQuery('');
            }}
          >
            {searchOpen ? (
              <X size={16} color={COLORS.textPrimary} />
            ) : (
              <Search size={16} color={COLORS.textPrimary} />
            )}
          </TouchableOpacity>
        </View>
      </View>

      {/* Live Search Bar */}
      {searchOpen ? (
        <View style={styles.searchBar}>
          <Search size={14} color={COLORS.textSecondary} />
          <TextInput
            value={searchQuery}
            onChangeText={setSearchQuery}
            placeholder="Search room title, host, or language..."
            placeholderTextColor={COLORS.textSecondary}
            autoFocus
            style={styles.searchInput}
          />
          {searchQuery ? (
            <TouchableOpacity onPress={() => setSearchQuery('')}>
              <X size={14} color={COLORS.textSecondary} />
            </TouchableOpacity>
          ) : null}
        </View>
      ) : null}

      {/* Filter Pills */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.langBar}>
        {FILTER_PILLS.map((pill) => {
          const active = activeLanguage === pill;
          return (
            <TouchableOpacity
              key={pill}
              onPress={() => setActiveLanguage(pill)}
              style={[styles.pill, active && styles.pillActive]}
            >
              <Text style={[styles.pillText, active && styles.pillTextActive]}>{pill}</Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      {/* 1-Tap Quick Match Hero Banner */}
      <TouchableOpacity activeOpacity={0.9} onPress={quickMatch}>
        <LinearGradient
          colors={[COLORS.accentIndigo, COLORS.accentMagentaDeep]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 0.4 }}
          style={styles.heroCard}
        >
          <View style={{ flex: 1 }}>
            <View style={styles.onlineRow}>
              <View style={styles.amberDot} />
              <Text style={styles.onlineLabel}>4,280 ONLINE NOW</Text>
            </View>
            <Text style={styles.heroTitle}>1-Tap Quick Match</Text>
            <Text style={styles.heroSub}>Jump straight into a live voice squad.</Text>
          </View>
          <View style={styles.matchPill}>
            <Zap size={13} color={COLORS.gold} />
            <Text style={styles.matchText}>Match</Text>
          </View>
        </LinearGradient>
      </TouchableOpacity>

      {/* Section Title + Family Leaderboard */}
      <View style={styles.sectionRow}>
        <Text style={styles.sectionTitle}>
          Active Party Rooms ({filtered.length})
        </Text>
        <TouchableOpacity
          style={styles.familyBtn}
          onPress={() => setLeaderboardVisible(true)}
        >
          <Trophy size={12} color={COLORS.gold} />
          <Text style={styles.familyText}>Family Leaderboard</Text>
        </TouchableOpacity>
      </View>

      {/* 2-Column Room Card Grid */}
      <View style={styles.gridWrap}>
        {filtered.length === 0 ? (
          <View style={styles.emptyBox}>
            <Text style={styles.emptyTitle}>No matching rooms</Text>
            <TouchableOpacity
              style={styles.resetBtn}
              onPress={() => {
                setActiveLanguage('All');
                setSearchQuery('');
              }}
            >
              <Text style={styles.resetText}>Show All Rooms</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <FlashList
            data={filtered}
            numColumns={2}
            keyExtractor={(item) => item.id}
            estimatedItemSize={190}
            renderItem={({ item, index }) => {
              const grad = COVER_GRADIENTS[index % COVER_GRADIENTS.length];
              const isPK = item.category === 'PK';
              return (
                <TouchableOpacity
                  style={styles.roomCard}
                  activeOpacity={0.85}
                  onPress={() => navigation.navigate('VoiceRoom', { roomId: item.id, title: item.title })}
                >
                  <LinearGradient colors={grad} style={styles.coverBox}>
                    <View style={styles.coverTopRow}>
                      <View style={styles.listenerPill}>
                        <View style={styles.magentaDot} />
                        <Text style={styles.listenerText}>{item.listeners}</Text>
                      </View>
                      <View style={[styles.tagPill, isPK && styles.pkTagPill]}>
                        <Text style={styles.tagText}>
                          {isPK ? 'PK Live' : item.category}
                        </Text>
                      </View>
                    </View>
                    <Text style={styles.coverInitial}>{item.host.charAt(0)}</Text>
                  </LinearGradient>

                  <View style={styles.cardFooter}>
                    <Text style={styles.roomTitle} numberOfLines={1}>{item.title}</Text>
                    <View style={styles.footerBottom}>
                      <View style={styles.avatarStack}>
                        <View style={[styles.miniAvatar, { backgroundColor: COLORS.accentIndigo }]}>
                          <Text style={styles.miniAvText}>{item.host.charAt(0)}</Text>
                        </View>
                        <View style={[styles.miniAvatar, { backgroundColor: COLORS.accentMagenta, marginLeft: -6 }]}>
                          <Text style={styles.miniAvText}>+</Text>
                        </View>
                      </View>
                      <View style={styles.micCountRow}>
                        <Mic size={11} color={COLORS.textSecondary} />
                        <Text style={styles.micCountText}>{item.host} • 8 mic</Text>
                      </View>
                    </View>
                  </View>
                </TouchableOpacity>
              );
            }}
          />
        )}
      </View>

      {/* Family Leaderboard Modal */}
      <Modal
        visible={leaderboardVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setLeaderboardVisible(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <View style={styles.rowGap}>
                <Crown size={18} color={COLORS.gold} />
                <Text style={styles.modalTitle}>Family Combat Points</Text>
              </View>
              <View style={styles.poolBadge}>
                <Text style={styles.poolText}>Pool: ₹50,000</Text>
              </View>
            </View>

            {FAMILY_LEADERBOARD.map((fam) => (
              <View
                key={fam.rank}
                style={[styles.famRow, fam.isYou && styles.famRowYou]}
              >
                <Text style={styles.famRank}>#{fam.rank}</Text>
                <View style={{ flex: 1 }}>
                  <Text style={styles.famName}>{fam.name}</Text>
                  <Text style={styles.famMembers}>{fam.members} Members</Text>
                </View>
                <Text style={styles.famPts}>{fam.pts}</Text>
              </View>
            ))}

            <TouchableOpacity
              style={styles.closeModalBtn}
              onPress={() => setLeaderboardVisible(false)}
            >
              <Text style={styles.closeModalText}>Close</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bgPrimary, paddingTop: 48, paddingHorizontal: SPACING.lg },
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  brandLeft: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  logoBox: { width: 34, height: 34, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  brandTitle: { color: COLORS.textPrimary, fontSize: 21, fontWeight: '800' },
  headerRight: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  coinPill: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: COLORS.bgCard, paddingHorizontal: 11, paddingVertical: 6, borderRadius: RADIUS.full, borderWidth: 1, borderColor: COLORS.borderSubtle },
  coinText: { color: COLORS.goldSoft, fontSize: 12.5, fontWeight: '700' },
  searchBtn: { width: 34, height: 34, borderRadius: 17, backgroundColor: COLORS.bgCard, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: COLORS.borderSubtle },
  searchBtnActive: { borderColor: COLORS.accentIndigoGlow, backgroundColor: 'rgba(99,102,241,0.2)' },
  searchBar: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: COLORS.bgCard, borderWidth: 1, borderColor: COLORS.accentIndigoGlow, borderRadius: RADIUS.full, paddingHorizontal: 12, paddingVertical: 8, marginBottom: 10 },
  searchInput: { flex: 1, color: COLORS.textPrimary, fontSize: 13, padding: 0 },
  langBar: { maxHeight: 40, marginBottom: 12 },
  pill: { paddingHorizontal: 14, paddingVertical: 7, borderRadius: RADIUS.full, backgroundColor: COLORS.bgCard, marginRight: 8, borderWidth: 1, borderColor: COLORS.borderSubtle },
  pillActive: { backgroundColor: COLORS.accentIndigo, borderColor: COLORS.accentIndigo },
  pillText: { color: COLORS.textSecondary, fontSize: 12.5, fontWeight: '600' },
  pillTextActive: { color: COLORS.textPrimary },
  heroCard: { flexDirection: 'row', alignItems: 'center', padding: 16, borderRadius: RADIUS.md, marginBottom: 14, gap: 10 },
  onlineRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 4 },
  amberDot: { width: 7, height: 7, borderRadius: 3.5, backgroundColor: COLORS.gold },
  onlineLabel: { color: COLORS.goldSoft, fontSize: 10.5, fontWeight: '800', letterSpacing: 0.6 },
  heroTitle: { color: COLORS.textPrimary, fontSize: 18, fontWeight: '800' },
  heroSub: { color: 'rgba(248,250,252,0.85)', fontSize: 12, marginTop: 2 },
  matchPill: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: COLORS.bgPrimary, paddingHorizontal: 14, paddingVertical: 9, borderRadius: RADIUS.full },
  matchText: { color: COLORS.textPrimary, fontSize: 12.5, fontWeight: '800' },
  sectionRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 },
  sectionTitle: { color: COLORS.textPrimary, fontSize: 15.5, fontWeight: '800' },
  familyBtn: { flexDirection: 'row', alignItems: 'center', gap: 5, borderWidth: 1, borderColor: COLORS.gold, paddingHorizontal: 10, paddingVertical: 5, borderRadius: RADIUS.full, backgroundColor: 'rgba(245,158,11,0.1)' },
  familyText: { color: COLORS.gold, fontSize: 11, fontWeight: '700' },
  gridWrap: { flex: 1 },
  emptyBox: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10 },
  emptyTitle: { color: COLORS.textSecondary, fontSize: 14, fontWeight: '600' },
  resetBtn: { backgroundColor: COLORS.accentIndigo, paddingHorizontal: 14, paddingVertical: 8, borderRadius: RADIUS.full },
  resetText: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },
  roomCard: { flex: 1, backgroundColor: COLORS.bgCard, borderRadius: RADIUS.md, borderWidth: 1, borderColor: COLORS.borderSubtle, overflow: 'hidden', margin: 5 },
  coverBox: { height: 96, padding: 8, justifyContent: 'space-between' },
  coverTopRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  listenerPill: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: 'rgba(11,15,25,0.72)', paddingHorizontal: 7, paddingVertical: 3, borderRadius: RADIUS.full },
  magentaDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: COLORS.accentMagenta },
  listenerText: { color: COLORS.textPrimary, fontSize: 10, fontWeight: '700' },
  tagPill: { backgroundColor: COLORS.accentIndigo, paddingHorizontal: 7, paddingVertical: 3, borderRadius: RADIUS.full },
  pkTagPill: { backgroundColor: COLORS.accentMagentaDeep },
  tagText: { color: COLORS.textPrimary, fontSize: 10, fontWeight: '700' },
  coverInitial: { color: 'rgba(255,255,255,0.22)', fontSize: 38, fontWeight: '800', alignSelf: 'flex-end' },
  cardFooter: { padding: 10, gap: 8 },
  roomTitle: { color: COLORS.textPrimary, fontSize: 13.5, fontWeight: '700' },
  footerBottom: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  avatarStack: { flexDirection: 'row', alignItems: 'center' },
  miniAvatar: { width: 20, height: 20, borderRadius: 10, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: COLORS.bgCard },
  miniAvText: { color: COLORS.textPrimary, fontSize: 9, fontWeight: '800' },
  micCountRow: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  micCountText: { color: COLORS.textSecondary, fontSize: 10.5 },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.72)', justifyContent: 'flex-end' },
  modalSheet: { backgroundColor: COLORS.bgCard, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: SPACING.lg, borderTopWidth: 1, borderColor: 'rgba(255,255,255,0.12)', gap: 10 },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 },
  rowGap: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  modalTitle: { color: COLORS.textPrimary, fontSize: 16, fontWeight: '800' },
  poolBadge: { backgroundColor: COLORS.gold, paddingHorizontal: 10, paddingVertical: 3, borderRadius: RADIUS.full },
  poolText: { color: '#2A1700', fontSize: 11, fontWeight: '800' },
  famRow: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: COLORS.bgPrimary, borderRadius: RADIUS.md, padding: 12, borderWidth: 1, borderColor: 'rgba(255,255,255,0.08)' },
  famRowYou: { borderColor: COLORS.accentIndigoGlow, backgroundColor: 'rgba(99,102,241,0.16)' },
  famRank: { color: COLORS.gold, fontSize: 14, fontWeight: '800', width: 26 },
  famName: { color: COLORS.textPrimary, fontSize: 13.5, fontWeight: '700' },
  famMembers: { color: COLORS.textSecondary, fontSize: 11 },
  famPts: { color: COLORS.goldSoft, fontSize: 12, fontWeight: '800' },
  closeModalBtn: { backgroundColor: COLORS.accentIndigo, borderRadius: RADIUS.full, paddingVertical: 12, alignItems: 'center', marginTop: 4 },
  closeModalText: { color: '#FFFFFF', fontSize: 14, fontWeight: '800' },
});
