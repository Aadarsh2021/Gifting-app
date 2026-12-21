import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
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
import { ChevronRight, Crown, Gem, Trophy } from 'lucide-react-native';
import AppBackground from '../components/AppBackground';
import CachedImage from '../components/CachedImage';
import { LinearGradient } from '../components/LinearGradient';
import { RoyalAvatarFrame } from '../components/RoyalAvatarFrame';
import UserProfileModal, { PublicProfileData } from '../components/UserProfileModal';
import {
  LuxuryBadge,
  LuxuryCard,
  LuxuryEmptyState,
  LuxuryErrorState,
  LuxuryListSkeleton,
  LuxuryScreenHeader,
  LuxurySegmentedControl,
} from '../components/ui';
import { fetchLeaderboardApi, LeaderboardEntry } from '../services/api';
import { useAppStore } from '../store/useAppStore';
import { COLORS, GRADIENTS, RADIUS, SIZES, SPACING, TYPOGRAPHY } from '../theme/tokens';
import { formatCompactCoins } from '../utils/format';

type RankingCategory = 'billionaire' | 'charm' | 'families';
type RankingPeriod = 'daily' | 'weekly';

const CATEGORY_TABS = [
  { key: 'billionaire', label: 'Billionaire' },
  { key: 'charm', label: 'Charm' },
  { key: 'families', label: 'Families' },
] as const;

const PERIOD_OPTIONS = [
  { key: 'daily', label: 'Daily' },
  { key: 'weekly', label: 'Weekly' },
] as const;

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
          rank === 1 && styles.pedestalBorderTop1,
          isCenter ? styles.pedestalCardTop1 : styles.pedestalCardSide,
        ]}
      >
        <LuxuryBadge
          label={`TOP ${rank}`}
          variant={rank === 1 ? 'gold' : rank === 2 ? 'indigo' : 'neutral'}
          style={styles.topBadgeOverride}
        />
        <Text style={styles.podiumName} numberOfLines={1}>
          {name}
        </Text>
        {uid ? (
          <Text style={styles.podiumUid} numberOfLines={1}>
            ID {uid}
          </Text>
        ) : null}
        <View style={styles.podiumScoreRow}>
          <Gem size={11} color={COLORS.neonPurpleGlow} />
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

  const horizontalPad = width >= 600 ? SPACING.screenXTablet : SPACING.screenX;

  const openEntry = (entry: (typeof activeEntries)[number]) => {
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
  };

  return (
    <View style={styles.screen}>
      <AppBackground themeKey="midnight" />

      <View
        style={[
          styles.shell,
          {
            paddingTop: Math.max(insets.top + SPACING.sm, SPACING.lg),
            paddingHorizontal: horizontalPad,
          },
        ]}
      >
        <LuxuryScreenHeader
          title="Rankings"
          onBack={() => navigation.goBack()}
        />

        <LuxurySegmentedControl
          options={CATEGORY_TABS}
          value={category}
          onChange={setCategory}
          variant="bar"
          style={styles.categoryBar}
        />

        {category !== 'families' ? (
          <LuxurySegmentedControl
            options={PERIOD_OPTIONS}
            value={period}
            onChange={setPeriod}
            variant="pills"
            style={styles.periodRow}
          />
        ) : null}

        {loading && category !== 'families' ? (
          <ScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={{ paddingBottom: Math.max(insets.bottom + 88, 108) }}
          >
            <LuxuryListSkeleton rows={6} />
          </ScrollView>
        ) : error && category !== 'families' ? (
          <LuxuryErrorState
            title="Unable to load rankings"
            message={error}
            retryLabel="Retry"
            onRetry={() => void loadLeaderboard()}
          />
        ) : activeEntries.length === 0 ? (
          <LuxuryEmptyState
            icon={<Trophy size={26} color={COLORS.gold} />}
            title="No rankings yet"
            description="No rankings have been recorded for this period yet."
          />
        ) : (
          <ScrollView
            showsVerticalScrollIndicator={false}
            refreshControl={
              category !== 'families' ? (
                <RefreshControl
                  refreshing={loading}
                  onRefresh={() => void loadLeaderboard()}
                  tintColor={COLORS.gold}
                />
              ) : undefined
            }
            contentContainerStyle={{
              paddingBottom: Math.max(insets.bottom + 96, 112),
              gap: SPACING.md,
            }}
          >
            <View style={styles.podiumStage}>
              {topThree[1] ? (
                <PodiumCard
                  rank={2}
                  name={topThree[1].name}
                  uid={topThree[1].uid}
                  avatar={topThree[1].avatar}
                  score={topThree[1].score}
                  onPress={() => openEntry(topThree[1])}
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
                  onPress={() => openEntry(topThree[0])}
                />
              ) : null}

              {topThree[2] ? (
                <PodiumCard
                  rank={3}
                  name={topThree[2].name}
                  uid={topThree[2].uid}
                  avatar={topThree[2].avatar}
                  score={topThree[2].score}
                  onPress={() => openEntry(topThree[2])}
                />
              ) : (
                <View style={styles.podiumCol} />
              )}
            </View>

            {restEntries.length > 0 ? (
              <LuxuryCard variant="base" compact style={styles.listCard}>
                {restEntries.map((entry, idx) => {
                  const rank = idx + 4;
                  const isJoinedFamily = category === 'families' && familyName === entry.name;
                  return (
                    <TouchableOpacity
                      key={entry.id}
                      activeOpacity={0.82}
                      accessibilityRole="button"
                      accessibilityLabel={`Rank ${rank} ${entry.name}`}
                      style={[
                        styles.rankRow,
                        idx === restEntries.length - 1 && styles.rankRowLast,
                        isJoinedFamily && styles.rankRowHighlight,
                      ]}
                      onPress={() => openEntry(entry)}
                    >
                      <Text style={styles.rankNum}>{rank}</Text>
                      <View style={styles.rowAvatar}>
                        {entry.avatar ? (
                          <CachedImage
                            source={entry.avatar}
                            style={styles.rowAvatarImg}
                            contentFit="cover"
                          />
                        ) : (
                          <Text style={styles.rowAvatarInitial}>
                            {entry.name.charAt(0).toUpperCase()}
                          </Text>
                        )}
                      </View>
                      <View style={styles.rowMeta}>
                        <View style={styles.rowNameLine}>
                          <Text style={styles.rowName} numberOfLines={1}>
                            {entry.name}
                          </Text>
                          {entry.isVip ? <Crown size={12} color={COLORS.gold} /> : null}
                        </View>
                        <LuxuryBadge label={`Lv.${entry.level}`} variant="indigo" />
                      </View>
                      <View style={styles.rowScore}>
                        <Gem size={12} color={COLORS.neonPurpleGlow} />
                        <Text style={[TYPOGRAPHY.numeric, styles.rowScoreText]}>
                          {formatCompactCoins(entry.score)}
                        </Text>
                      </View>
                    </TouchableOpacity>
                  );
                })}
              </LuxuryCard>
            ) : null}
          </ScrollView>
        )}

        {user ? (
          <View
            style={[
              styles.myRankWrap,
              {
                bottom: Math.max(insets.bottom + SPACING.md, SPACING.lg),
                left: horizontalPad,
                right: horizontalPad,
              },
            ]}
          >
            <LuxuryCard variant="goldAccent" compact style={styles.myRankCard}>
              <View style={styles.myRankRow}>
                <Text style={styles.myRankNum}>
                  {myRankIndex >= 0 ? myRankIndex + 1 : '—'}
                </Text>
                <View style={styles.myAvatarRing}>
                  {user.avatar ? (
                    <CachedImage
                      source={user.avatar}
                      style={styles.rowAvatarImg}
                      contentFit="cover"
                    />
                  ) : (
                    <Text style={styles.rowAvatarInitial}>
                      {user.name.charAt(0).toUpperCase()}
                    </Text>
                  )}
                </View>
                <View style={styles.rowMeta}>
                  <Text style={styles.myRankName} numberOfLines={1}>
                    You ({user.name})
                  </Text>
                  <LuxuryBadge label={`Lv.${user.wealthLevel}`} variant="gold" />
                </View>
                <View style={styles.rowScore}>
                  <Gem size={12} color={COLORS.neonPurpleGlow} />
                  <Text style={[TYPOGRAPHY.numeric, styles.myRankScore]}>
                    {myRankIndex >= 0
                      ? formatCompactCoins(activeEntries[myRankIndex].score)
                      : formatCompactCoins(user.coins)}
                  </Text>
                  <ChevronRight size={14} color={COLORS.gold} />
                </View>
              </View>
            </LuxuryCard>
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
  screen: {
    flex: 1,
    backgroundColor: COLORS.bgPrimary,
  },
  shell: {
    flex: 1,
    width: '100%',
    maxWidth: SIZES.contentMaxWidth,
    alignSelf: 'center',
  },
  categoryBar: {
    marginBottom: SPACING.sm,
  },
  periodRow: {
    justifyContent: 'flex-start',
    marginBottom: SPACING.md,
  },
  podiumStage: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'center',
    gap: SPACING.sm,
    paddingTop: SPACING.md,
    paddingBottom: SPACING.xs,
  },
  podiumCol: {
    flex: 1,
    alignItems: 'center',
    gap: SPACING.sm,
  },
  podiumColCenter: {
    flex: 1.15,
    marginBottom: SPACING.sm,
  },
  podiumAvatarImg: {
    width: '100%',
    height: '100%',
  },
  podiumInitial: {
    color: COLORS.textPrimary,
    fontSize: 20,
    fontWeight: '800',
  },
  pedestalCard: {
    width: '100%',
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
    paddingHorizontal: SPACING.sm,
    paddingVertical: SPACING.md,
    alignItems: 'center',
    gap: SPACING.xs,
  },
  pedestalBorderTop1: {
    borderColor: COLORS.goldBorder,
  },
  pedestalCardTop1: {
    minHeight: 118,
    justifyContent: 'center',
  },
  pedestalCardSide: {
    minHeight: 100,
    justifyContent: 'center',
  },
  topBadgeOverride: {
    alignSelf: 'center',
  },
  podiumName: {
    color: COLORS.textPrimary,
    fontSize: 12.5,
    fontWeight: '700',
    textAlign: 'center',
  },
  podiumUid: {
    color: COLORS.textMutedAccessible,
    fontSize: 10.5,
    fontWeight: '500',
  },
  podiumScoreRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
    marginTop: SPACING.xxs,
  },
  podiumScoreText: {
    color: COLORS.goldBright,
    fontSize: 12.5,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  listCard: {
    padding: 0,
    paddingVertical: SPACING.xs,
  },
  rankRow: {
    minHeight: 60,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: COLORS.borderSubtle,
  },
  rankRowLast: {
    borderBottomWidth: 0,
  },
  rankRowHighlight: {
    backgroundColor: COLORS.goldSubtle,
  },
  rankNum: {
    width: 24,
    textAlign: 'center',
    color: COLORS.textMutedAccessible,
    fontSize: 13.5,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  rowAvatar: {
    width: SIZES.avatarMd,
    height: SIZES.avatarMd,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.bgCardElevated,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  rowAvatarImg: {
    width: '100%',
    height: '100%',
  },
  rowAvatarInitial: {
    color: COLORS.textPrimary,
    fontSize: 15,
    fontWeight: '800',
  },
  rowMeta: {
    flex: 1,
    gap: SPACING.xs,
    justifyContent: 'center',
  },
  rowNameLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
  },
  rowName: {
    flexShrink: 1,
    color: COLORS.textPrimary,
    fontSize: 14,
    fontWeight: '700',
  },
  rowScore: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
  },
  rowScoreText: {
    color: COLORS.goldBright,
  },
  myRankWrap: {
    position: 'absolute',
  },
  myRankCard: {
    borderRadius: RADIUS.lg,
  },
  myRankRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
  },
  myRankNum: {
    width: 24,
    textAlign: 'center',
    color: COLORS.gold,
    fontSize: 15,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  myAvatarRing: {
    width: SIZES.avatarMd,
    height: SIZES.avatarMd,
    borderRadius: RADIUS.full,
    borderWidth: 1.5,
    borderColor: COLORS.gold,
    backgroundColor: COLORS.bgCard,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  myRankName: {
    color: COLORS.textPrimary,
    fontSize: 13.5,
    fontWeight: '800',
  },
  myRankScore: {
    color: COLORS.goldBright,
  },
});
