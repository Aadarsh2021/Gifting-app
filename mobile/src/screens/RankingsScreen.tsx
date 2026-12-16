import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import {
  AlertTriangle,
  ArrowLeft,
  ChevronRight,
  Crown,
  Gem,
  Trophy,
} from 'lucide-react-native';
import AppBackground from '../components/AppBackground';
import CachedImage from '../components/CachedImage';
import { LinearGradient } from '../components/LinearGradient';
import { RoyalAvatarFrame } from '../components/RoyalAvatarFrame';
import UserProfileModal, { PublicProfileData } from '../components/UserProfileModal';
import { fetchLeaderboardApi, LeaderboardEntry } from '../services/api';
import { useAppStore } from '../store/useAppStore';
import { COLORS, GRADIENTS, RADIUS } from '../theme/tokens';
import { formatCompactCoins } from '../utils/format';

type RankingCategory = 'billionaire' | 'charm' | 'families';
type RankingPeriod = 'daily' | 'weekly';

const CATEGORY_TABS: { key: RankingCategory; label: string }[] = [
  { key: 'billionaire', label: 'Billionaire' },
  { key: 'charm', label: 'Charm' },
  { key: 'families', label: 'Families' },
];

function PodiumCard({
  rank,
  name,
  uid,
  avatar,
  score,
  isCenter,
  onPress,
}: {
  rank: 1 | 2 | 3;
  name: string;
  uid?: number;
  avatar?: string;
  score: number;
  isCenter?: boolean;
  onPress: () => void;
}) {
  const variant = rank === 1 ? 'gold' : rank === 2 ? 'silver' : 'bronze';
  const pedestalColors =
    rank === 1
      ? GRADIENTS.podiumTop1
      : rank === 2
        ? GRADIENTS.podiumTop2
        : GRADIENTS.podiumTop3;
  const avatarSize = isCenter ? 68 : 54;

  return (
    <TouchableOpacity
      activeOpacity={0.86}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`Rank ${rank} ${name}`}
      style={[styles.podiumCol, isCenter && styles.podiumColCenter]}
    >
      <RoyalAvatarFrame size={avatarSize} variant={variant} showCrown showLaurels={rank === 1}>
        {avatar ? (
          <CachedImage source={avatar} style={styles.podiumAvatarImg} contentFit="cover" />
        ) : (
          <Text style={styles.podiumInitial}>{name.charAt(0).toUpperCase()}</Text>
        )}
      </RoyalAvatarFrame>

      <LinearGradient
        colors={pedestalColors}
        start={{ x: 0.5, y: 0 }}
        end={{ x: 0.5, y: 1 }}
        style={[
          styles.pedestalCard,
          isCenter ? styles.pedestalCardTop1 : styles.pedestalCardSide,
        ]}
      >
        <View
          style={[
            styles.topBadge,
            rank === 1 && styles.topBadge1,
            rank === 2 && styles.topBadge2,
            rank === 3 && styles.topBadge3,
          ]}
        >
          <Text style={styles.topBadgeText}>TOP {rank}</Text>
        </View>
        <Text style={styles.podiumName} numberOfLines={1}>
          {name}
        </Text>
        {uid ? (
          <Text style={styles.podiumUid} numberOfLines={1}>
            ID {uid}
          </Text>
        ) : null}
        <View style={styles.podiumScoreRow}>
          <Gem size={11} color="#C084FC" />
          <Text style={styles.podiumScoreText}>{formatCompactCoins(score)}</Text>
        </View>
      </LinearGradient>
    </TouchableOpacity>
  );
}

export default function RankingsScreen() {
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { user, rooms, familyName, setFamilyName } = useAppStore();

  const [category, setCategory] = useState<RankingCategory>('billionaire');
  const [period, setPeriod] = useState<RankingPeriod>('daily');
  const [topHosts, setTopHosts] = useState<LeaderboardEntry[]>([]);
  const [topGifters, setTopGifters] = useState<LeaderboardEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedProfile, setSelectedProfile] = useState<PublicProfileData | null>(null);

  const loadLeaderboard = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchLeaderboardApi(period);
      setTopHosts(res.topHosts || []);
      setTopGifters(res.topGifters || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load rankings');
    } finally {
      setLoading(false);
    }
  }, [period]);

  useEffect(() => {
    void loadLeaderboard();
  }, [loadLeaderboard]);

  const activeEntries = useMemo(() => {
    if (category === 'families') {
      return [...rooms]
        .sort((a, b) => b.listeners - a.listeners)
        .slice(0, 20)
        .map((r) => ({
          id: r.id,
          hostId: r.hostId,
          uid: 0,
          name: r.host || r.title,
          avatar: r.hostAvatar || '',
          score: r.listeners,
          isVip: false,
          level: Math.max(1, Math.min(99, Math.floor(r.listeners / 2) + 10)),
          subtitle: `${r.lang} • ${r.category}`,
        }));
    }
    const source = category === 'charm' ? topHosts : topGifters;
    return source.map((entry) => {
      const xp = category === 'charm' ? (entry.charmXp ?? 0) : (entry.wealthXp ?? 0);
      return {
        id: entry.id,
        hostId: entry.id,
        uid: entry.uid,
        name: entry.name,
        avatar: entry.avatar,
        score: entry.score,
        isVip: entry.isVip,
        level: Math.max(1, Math.floor(xp / 1000) + 1),
        subtitle: `ID ${entry.uid}`,
      };
    });
  }, [category, rooms, topHosts, topGifters]);

  const topThree = activeEntries.slice(0, 3);
  const restEntries = activeEntries.slice(3);

  const myRankIndex = useMemo(() => {
    if (!user?.id) return -1;
    if (category === 'families') {
      return activeEntries.findIndex(
        (e) => e.hostId === user.id || (familyName && e.name === familyName),
      );
    }
    return activeEntries.findIndex((e) => e.id === user.id);
  }, [activeEntries, category, familyName, user?.id]);

  const horizontalPad = width >= 600 ? 24 : 16;

  return (
    <View style={styles.screen}>
      <AppBackground themeKey="midnight" />

      <View
        style={[
          styles.shell,
          {
            paddingTop: Math.max(insets.top + 8, 16),
            paddingHorizontal: horizontalPad,
          },
        ]}
      >
        {/* Royal Header */}
        <View style={styles.headerRow}>
          <TouchableOpacity
            onPress={() => navigation.goBack()}
            style={styles.backBtn}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          >
            <ArrowLeft size={18} color={COLORS.textPrimary} />
          </TouchableOpacity>
          <View style={styles.titleWrap}>
            <Crown size={18} color={COLORS.goldSoft} />
            <Text style={styles.headerTitle}>Rankings</Text>
          </View>
          <View style={styles.backBtnPlaceholder} />
        </View>

        {/* Category Tabs */}
        <View style={styles.categoryBar}>
          {CATEGORY_TABS.map((tab) => {
            const active = category === tab.key;
            return (
              <TouchableOpacity
                key={tab.key}
                activeOpacity={0.85}
                onPress={() => setCategory(tab.key)}
                style={[styles.categoryTab, active && styles.categoryTabActive]}
              >
                <Text style={[styles.categoryText, active && styles.categoryTextActive]}>
                  {tab.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {/* Period Pills */}
        {category !== 'families' ? (
          <View style={styles.periodRow}>
            {(['daily', 'weekly'] as const).map((p) => {
              const active = period === p;
              return (
                <TouchableOpacity
                  key={p}
                  activeOpacity={0.85}
                  onPress={() => setPeriod(p)}
                  style={[styles.periodPill, active && styles.periodPillActive]}
                >
                  <Text style={[styles.periodText, active && styles.periodTextActive]}>
                    {p === 'daily' ? 'Daily' : 'Weekly'}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        ) : null}

        {/* Content */}
        {loading && category !== 'families' ? (
          <View style={styles.centerState}>
            <ActivityIndicator color={COLORS.goldSoft} size="large" />
            <Text style={styles.stateText}>Loading royal rankings...</Text>
          </View>
        ) : error && category !== 'families' ? (
          <View style={styles.centerState}>
            <AlertTriangle size={28} color="#F87171" />
            <Text style={styles.stateText}>{error}</Text>
            <TouchableOpacity style={styles.retryBtn} onPress={() => void loadLeaderboard()}>
              <Text style={styles.retryBtnText}>Retry</Text>
            </TouchableOpacity>
          </View>
        ) : activeEntries.length === 0 ? (
          <View style={styles.centerState}>
            <Trophy size={30} color={COLORS.goldSoft} />
            <Text style={styles.stateText}>No rankings recorded for this period yet.</Text>
          </View>
        ) : (
          <ScrollView
            showsVerticalScrollIndicator={false}
            refreshControl={
              category !== 'families' ? (
                <RefreshControl
                  refreshing={loading}
                  onRefresh={() => void loadLeaderboard()}
                  tintColor={COLORS.goldSoft}
                />
              ) : undefined
            }
            contentContainerStyle={{ paddingBottom: Math.max(insets.bottom + 88, 108), gap: 10 }}
          >
            {/* Royal Top 3 Podium */}
            <View style={styles.podiumStage}>
              {topThree[1] ? (
                <PodiumCard
                  rank={2}
                  name={topThree[1].name}
                  uid={topThree[1].uid}
                  avatar={topThree[1].avatar}
                  score={topThree[1].score}
                  onPress={() => {
                    if (category === 'families') {
                      setFamilyName(topThree[1].name);
                    } else {
                      setSelectedProfile({
                        userId: topThree[1].id,
                        name: topThree[1].name,
                        avatar: topThree[1].avatar,
                        uid: topThree[1].uid,
                      });
                    }
                  }}
                />
              ) : (
                <View style={styles.podiumCol} />
              )}

              {topThree[0] ? (
                <PodiumCard
                  rank={1}
                  isCenter
                  name={topThree[0].name}
                  uid={topThree[0].uid}
                  avatar={topThree[0].avatar}
                  score={topThree[0].score}
                  onPress={() => {
                    if (category === 'families') {
                      setFamilyName(topThree[0].name);
                    } else {
                      setSelectedProfile({
                        userId: topThree[0].id,
                        name: topThree[0].name,
                        avatar: topThree[0].avatar,
                        uid: topThree[0].uid,
                      });
                    }
                  }}
                />
              ) : null}

              {topThree[2] ? (
                <PodiumCard
                  rank={3}
                  name={topThree[2].name}
                  uid={topThree[2].uid}
                  avatar={topThree[2].avatar}
                  score={topThree[2].score}
                  onPress={() => {
                    if (category === 'families') {
                      setFamilyName(topThree[2].name);
                    } else {
                      setSelectedProfile({
                        userId: topThree[2].id,
                        name: topThree[2].name,
                        avatar: topThree[2].avatar,
                        uid: topThree[2].uid,
                      });
                    }
                  }}
                />
              ) : (
                <View style={styles.podiumCol} />
              )}
            </View>

            {/* Ranks 4+ */}
            {restEntries.length > 0 ? (
              <View style={styles.listCard}>
                {restEntries.map((entry, idx) => {
                  const rank = idx + 4;
                  const isJoinedFamily = category === 'families' && familyName === entry.name;
                  return (
                    <TouchableOpacity
                      key={entry.id}
                      activeOpacity={0.85}
                      style={[styles.rankRow, isJoinedFamily && styles.rankRowHighlight]}
                      onPress={() => {
                        if (category === 'families') {
                          setFamilyName(entry.name);
                        } else {
                          setSelectedProfile({
                            userId: entry.id,
                            name: entry.name,
                            avatar: entry.avatar,
                            uid: entry.uid,
                          });
                        }
                      }}
                    >
                      <Text style={styles.rankNum}>{rank}</Text>
                      <View style={styles.rowAvatar}>
                        {entry.avatar ? (
                          <CachedImage source={entry.avatar} style={styles.rowAvatarImg} contentFit="cover" />
                        ) : (
                          <Text style={styles.rowAvatarInitial}>{entry.name.charAt(0).toUpperCase()}</Text>
                        )}
                      </View>
                      <View style={styles.rowMeta}>
                        <View style={styles.rowNameLine}>
                          <Text style={styles.rowName} numberOfLines={1}>
                            {entry.name}
                          </Text>
                          {entry.isVip ? <Crown size={11} color={COLORS.goldSoft} /> : null}
                        </View>
                        <View style={styles.levelBadge}>
                          <Text style={styles.levelBadgeText}>Lv.{entry.level}</Text>
                        </View>
                      </View>
                      <View style={styles.rowScore}>
                        <Gem size={12} color="#C084FC" />
                        <Text style={styles.rowScoreText}>{formatCompactCoins(entry.score)}</Text>
                      </View>
                    </TouchableOpacity>
                  );
                })}
              </View>
            ) : null}
          </ScrollView>
        )}

        {/* Current User Sticky Highlight Bar */}
        {user ? (
          <View style={[styles.myRankWrap, { bottom: Math.max(insets.bottom + 12, 16), left: horizontalPad, right: horizontalPad }]}>
            <LinearGradient
              colors={['#2E1A0C', '#180E1F']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={styles.myRankCard}
            >
              <Text style={styles.myRankNum}>
                {myRankIndex >= 0 ? myRankIndex + 1 : '—'}
              </Text>
              <View style={styles.myAvatarRing}>
                {user.avatar ? (
                  <CachedImage source={user.avatar} style={styles.rowAvatarImg} contentFit="cover" />
                ) : (
                  <Text style={styles.rowAvatarInitial}>{user.name.charAt(0).toUpperCase()}</Text>
                )}
              </View>
              <View style={styles.rowMeta}>
                <Text style={styles.myRankName} numberOfLines={1}>
                  You ({user.name})
                </Text>
                <View style={styles.levelBadge}>
                  <Text style={styles.levelBadgeText}>Lv.{user.wealthLevel}</Text>
                </View>
              </View>
              <View style={styles.rowScore}>
                <Gem size={12} color="#C084FC" />
                <Text style={styles.myRankScore}>
                  {myRankIndex >= 0
                    ? formatCompactCoins(activeEntries[myRankIndex].score)
                    : formatCompactCoins(user.coins)}
                </Text>
                <ChevronRight size={14} color={COLORS.goldSoft} />
              </View>
            </LinearGradient>
          </View>
        ) : null}
      </View>

      <UserProfileModal
        visible={Boolean(selectedProfile)}
        profile={selectedProfile}
        onClose={() => setSelectedProfile(null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: COLORS.bgPrimary },
  shell: { flex: 1, width: '100%', maxWidth: 680, alignSelf: 'center' },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  backBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(18, 11, 30, 0.85)',
    borderWidth: 1,
    borderColor: COLORS.goldBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  backBtnPlaceholder: { width: 36, height: 36 },
  titleWrap: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  headerTitle: { color: COLORS.goldSoft, fontSize: 20, fontWeight: '800', letterSpacing: 0.2 },
  categoryBar: {
    flexDirection: 'row',
    backgroundColor: 'rgba(14, 10, 22, 0.9)',
    borderRadius: RADIUS.full,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
    padding: 4,
    gap: 4,
    marginBottom: 10,
  },
  categoryTab: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: RADIUS.full,
    alignItems: 'center',
  },
  categoryTabActive: {
    backgroundColor: COLORS.goldSoft,
  },
  categoryText: { color: COLORS.textSecondary, fontSize: 12.5, fontWeight: '700' },
  categoryTextActive: { color: '#05050A', fontWeight: '800' },
  periodRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 10,
    marginBottom: 12,
  },
  periodPill: {
    paddingHorizontal: 18,
    paddingVertical: 6,
    borderRadius: RADIUS.full,
    backgroundColor: 'rgba(18, 11, 30, 0.85)',
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
  },
  periodPillActive: {
    backgroundColor: 'rgba(245, 208, 138, 0.18)',
    borderColor: COLORS.goldBorderStrong,
  },
  periodText: { color: COLORS.textSecondary, fontSize: 12, fontWeight: '600' },
  periodTextActive: { color: COLORS.goldSoft, fontWeight: '800' },
  centerState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    paddingBottom: 60,
  },
  stateText: { color: COLORS.textSecondary, fontSize: 13.5, textAlign: 'center' },
  retryBtn: {
    backgroundColor: COLORS.goldSoft,
    paddingHorizontal: 18,
    paddingVertical: 9,
    borderRadius: RADIUS.full,
  },
  retryBtnText: { color: '#05050A', fontSize: 12.5, fontWeight: '800' },
  podiumStage: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: 8,
    paddingTop: 10,
    paddingBottom: 6,
  },
  podiumCol: { flex: 1, alignItems: 'center' },
  podiumColCenter: { marginBottom: 10 },
  podiumAvatarImg: { width: '100%', height: '100%' },
  podiumInitial: { color: '#F8FAFC', fontSize: 18, fontWeight: '800' },
  pedestalCard: {
    width: '100%',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: COLORS.goldBorder,
    paddingHorizontal: 8,
    paddingVertical: 10,
    alignItems: 'center',
    marginTop: -6,
    gap: 4,
  },
  pedestalCardTop1: { paddingVertical: 14, borderColor: COLORS.goldBorderStrong },
  pedestalCardSide: { paddingVertical: 10 },
  topBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: RADIUS.full,
  },
  topBadge1: { backgroundColor: COLORS.goldSoft },
  topBadge2: { backgroundColor: '#CBD5E1' },
  topBadge3: { backgroundColor: '#FB923C' },
  topBadgeText: { color: '#05050A', fontSize: 9.5, fontWeight: '900' },
  podiumName: { color: COLORS.textPrimary, fontSize: 12.5, fontWeight: '700', textAlign: 'center' },
  podiumUid: { color: COLORS.textMuted, fontSize: 9.5, fontWeight: '600' },
  podiumScoreRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  podiumScoreText: { color: COLORS.goldSoft, fontSize: 11.5, fontWeight: '800' },
  listCard: {
    backgroundColor: 'rgba(13, 10, 22, 0.88)',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: COLORS.borderPurple,
    overflow: 'hidden',
  },
  rankRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.05)',
  },
  rankRowHighlight: {
    backgroundColor: 'rgba(245, 208, 138, 0.1)',
  },
  rankNum: {
    width: 22,
    color: COLORS.textSecondary,
    fontSize: 13.5,
    fontWeight: '800',
    textAlign: 'center',
  },
  rowAvatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#1E1132',
    borderWidth: 1.2,
    borderColor: COLORS.goldBorder,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowAvatarImg: { width: '100%', height: '100%' },
  rowAvatarInitial: { color: COLORS.textPrimary, fontSize: 14, fontWeight: '800' },
  rowMeta: { flex: 1, minWidth: 0, gap: 3 },
  rowNameLine: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  rowName: { color: COLORS.textPrimary, fontSize: 13.5, fontWeight: '700', flexShrink: 1 },
  levelBadge: {
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(147, 51, 234, 0.28)',
    borderWidth: 1,
    borderColor: 'rgba(192, 132, 252, 0.4)',
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 6,
  },
  levelBadgeText: { color: '#E9D5FF', fontSize: 9.5, fontWeight: '800' },
  rowScore: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  rowScoreText: { color: '#E2E8F0', fontSize: 12.5, fontWeight: '800' },
  myRankWrap: {
    position: 'absolute',
    borderRadius: 18,
    overflow: 'hidden',
  },
  myRankCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderRadius: 18,
    borderWidth: 1.4,
    borderColor: COLORS.goldBorderStrong,
  },
  myRankNum: {
    width: 24,
    color: COLORS.goldSoft,
    fontSize: 14,
    fontWeight: '900',
    textAlign: 'center',
  },
  myAvatarRing: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#1E1132',
    borderWidth: 1.8,
    borderColor: COLORS.goldSoft,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  myRankName: { color: COLORS.goldSoft, fontSize: 13.5, fontWeight: '800' },
  myRankScore: { color: COLORS.goldSoft, fontSize: 13, fontWeight: '800' },
});
