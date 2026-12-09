import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  Modal,
  Animated,
  Image,
  StyleSheet,
  useWindowDimensions,
} from 'react-native';
import { FlashList } from '@shopify/flash-list';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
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
  Swords,
  Gamepad2,
  Radio,
  Flame,
  Sparkles,
} from 'lucide-react-native';
import { COLORS, RADIUS, SPACING } from '../theme/tokens';
import { useAppStore } from '../store/useAppStore';
import { INDIAN_LANGUAGES } from '../data/catalog';
import { Room } from '../types';
import { RootStackParamList } from '../navigation/RootNavigator';

const FILTER_PILLS = ['All', 'Party', 'PK', 'Game', 'Family', ...INDIAN_LANGUAGES];
const DISCOVERY_TABS = ['Hot', 'Nearby', 'New', 'Following'] as const;
type DiscoveryTab = (typeof DISCOVERY_TABS)[number];

const EVENT_BANNERS = [
  {
    id: 'ev-pk',
    tag: 'TOURNAMENT',
    title: 'Weekly PK Championship • ₹50k Pool',
    sub: 'Join 1v1 or 4-Way Battles & climb Family Leaderboard',
    grad: ['#6D28D9', '#DB2777'] as readonly [string, string],
    action: 'leaderboard' as const,
  },
  {
    id: 'ev-vip',
    tag: 'NOBILITY',
    title: 'SVIP 7 Emperor • 30-Day Entry Rides',
    sub: 'Unlock Golden Jet & Royal Frames in your Wardrobe',
    grad: ['#B45309', '#9D174D'] as readonly [string, string],
    action: 'me' as const,
  },
  {
    id: 'ev-lucky',
    tag: 'JACKPOT',
    title: 'Lucky Diya 50x • 75% Fair Host Split',
    sub: 'Send Lucky Gifts in live rooms to trigger 50x coin bursts',
    grad: ['#065F46', '#1D4ED8'] as readonly [string, string],
    action: 'pkRoom' as const,
  },
];

const COVER_GRADIENTS: readonly [string, string][] = [
  ['#312E81', '#831843'],
  ['#1E1B4B', '#4F46E5'],
  ['#831843', '#DB2777'],
  ['#064E3B', '#1D4ED8'],
  ['#4C1D95', '#B4136D'],
  ['#1E293B', '#4F46E5'],
];

const AVATAR_COLORS = ['#4F46E5', '#EC4899', '#F59E0B', '#10B981', '#6366F1', '#DB2777'];

const FAMILY_LEADERBOARD = [
  { rank: 1, name: 'Mumbai Mavericks', pts: '2.40M pts', members: 68, avatar: 'https://i.pravatar.cc/100?u=fam-mumbai' },
  { rank: 2, name: 'Neon Squad', pts: '2.12M pts', members: 54, avatar: 'https://i.pravatar.cc/100?u=fam-neon' },
  { rank: 3, name: 'Royal Royals (You)', pts: '1.84M pts', members: 42, isYou: true, avatar: 'https://i.pravatar.cc/100?u=fam-royal' },
  { rank: 4, name: 'Desi Beats', pts: '1.51M pts', members: 39, avatar: 'https://i.pravatar.cc/100?u=fam-desi' },
  { rank: 5, name: 'Midnight Kings', pts: '1.19M pts', members: 31, avatar: 'https://i.pravatar.cc/100?u=fam-kings' },
];

const QUICK_MATCH_AVATARS = [
  'https://i.pravatar.cc/100?u=indigo-aarav',
  'https://i.pravatar.cc/100?u=indigo-simran',
  'https://i.pravatar.cc/100?u=indigo-kabir',
];

function MiniEqualizer({ color }: { color: string }) {
  const b1 = useRef(new Animated.Value(0.45)).current;
  const b2 = useRef(new Animated.Value(1)).current;
  const b3 = useRef(new Animated.Value(0.6)).current;

  useEffect(() => {
    const makeLoop = (val: Animated.Value, d: number, low: number) =>
      Animated.loop(
        Animated.sequence([
          Animated.timing(val, { toValue: 1, duration: d, useNativeDriver: true }),
          Animated.timing(val, { toValue: low, duration: d, useNativeDriver: true }),
        ]),
      );
    const l1 = makeLoop(b1, 340, 0.35);
    const l2 = makeLoop(b2, 420, 0.4);
    const l3 = makeLoop(b3, 300, 0.3);
    l1.start();
    l2.start();
    l3.start();
    return () => {
      l1.stop();
      l2.stop();
      l3.stop();
    };
  }, [b1, b2, b3]);

  return (
    <View style={styles.eqWrap}>
      <Animated.View style={[styles.eqBar, { height: 10, backgroundColor: color, transform: [{ scaleY: b1 }] }]} />
      <Animated.View style={[styles.eqBar, { height: 10, backgroundColor: color, transform: [{ scaleY: b2 }] }]} />
      <Animated.View style={[styles.eqBar, { height: 10, backgroundColor: color, transform: [{ scaleY: b3 }] }]} />
    </View>
  );
}

function AvatarImage({
  uri,
  fallback,
  style,
  textStyle,
}: {
  uri?: string;
  fallback: string;
  style?: object;
  textStyle?: object;
}) {
  const [failed, setFailed] = useState(false);
  if (uri && !failed) {
    return (
      <Image
        source={{ uri }}
        style={style}
        resizeMode="cover"
        onError={() => setFailed(true)}
      />
    );
  }
  return <Text style={textStyle}>{fallback}</Text>;
}

function RoomCard({
  item,
  index,
  cardGap,
  coverHeight,
  onPress,
  renderCategoryBadge,
}: {
  item: Room;
  index: number;
  cardGap: number;
  coverHeight: number;
  onPress: () => void;
  renderCategoryBadge: (category: Room['category']) => React.ReactNode;
}) {
  const [coverFailed, setCoverFailed] = useState(false);
  const grad = COVER_GRADIENTS[index % COVER_GRADIENTS.length];
  const avatarBg = AVATAR_COLORS[index % AVATAR_COLORS.length];
  const isPK = item.category === 'PK';
  const occupiedMics = 4 + (index % 7);

  return (
    <TouchableOpacity
      style={[styles.roomCard, { margin: cardGap }]}
      activeOpacity={0.85}
      onPress={onPress}
    >
      <LinearGradient colors={grad} style={[styles.coverBox, { height: coverHeight }]}>
        {item.coverImage && !coverFailed ? (
          <>
            <Image
              source={{ uri: item.coverImage }}
              style={StyleSheet.absoluteFillObject}
              resizeMode="cover"
              onError={() => setCoverFailed(true)}
            />
            <LinearGradient
              colors={['rgba(11,15,25,0.28)', 'rgba(11,15,25,0.82)']}
              style={StyleSheet.absoluteFillObject}
            />
          </>
        ) : null}

        <View style={styles.coverTopRow}>
          <View style={styles.listenerPill}>
            <MiniEqualizer color={isPK ? COLORS.accentMagenta : COLORS.emerald} />
            <Text style={styles.listenerText}>{item.listeners}</Text>
          </View>
          {renderCategoryBadge(item.category)}
        </View>

        <View style={styles.coverBottomRow}>
          <View
            style={[
              styles.hostCoverAvatar,
              {
                borderColor: isPK ? COLORS.gold : 'rgba(255,255,255,0.75)',
                backgroundColor: avatarBg,
              },
            ]}
          >
            <AvatarImage
              uri={item.hostAvatar}
              fallback={item.host.charAt(0)}
              style={styles.hostCoverImg}
              textStyle={styles.hostCoverInitial}
            />
            <View style={styles.liveDot} />
          </View>
          <View style={styles.langChip}>
            <Text style={styles.langChipText}>{item.lang}</Text>
          </View>
        </View>
      </LinearGradient>

      <View style={styles.cardFooter}>
        <Text style={styles.roomTitle} numberOfLines={1}>
          {item.title}
        </Text>
        <View style={styles.footerBottom}>
          <View style={styles.hostInfoRow}>
            <View style={styles.avatarStack}>
              <View style={[styles.miniAvatar, { backgroundColor: avatarBg }]}>
                <AvatarImage
                  uri={item.speakerAvatars?.[0] ?? item.hostAvatar}
                  fallback={item.host.charAt(0)}
                  style={styles.miniAvatarImg}
                  textStyle={styles.miniAvText}
                />
              </View>
              <View style={[styles.miniAvatar, { backgroundColor: COLORS.accentMagenta, marginLeft: -6 }]}>
                <AvatarImage
                  uri={item.speakerAvatars?.[1]}
                  fallback="+"
                  style={styles.miniAvatarImg}
                  textStyle={styles.miniAvText}
                />
              </View>
            </View>
            <Text style={styles.hostNameText} numberOfLines={1}>
              {item.host}
            </Text>
          </View>
          <View style={styles.micCountRow}>
            <Mic size={11} color={COLORS.emerald} />
            <Text style={styles.micCountText}>{occupiedMics}/12</Text>
          </View>
        </View>
      </View>
    </TouchableOpacity>
  );
}

export default function ExploreScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { user, rooms, activeLanguage, setActiveLanguage, followingIds, familyName, setFamilyName } = useAppStore();
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();

  const [discoveryTab, setDiscoveryTab] = useState<DiscoveryTab>('Hot');
  const [eventIdx, setEventIdx] = useState(0);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [leaderboardVisible, setLeaderboardVisible] = useState(false);
  const [newFamilyInput, setNewFamilyInput] = useState('');

  const pulse = useRef(new Animated.Value(0.5)).current;

  useEffect(() => {
    const anim = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: 900, useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 0.4, duration: 900, useNativeDriver: true }),
      ]),
    );
    anim.start();
    return () => anim.stop();
  }, [pulse]);

  const isCompact = width < 360;
  const isTablet = width >= 600;
  const numColumns = width >= 900 ? 4 : isTablet ? 3 : 2;
  const horizontalPad = isTablet ? 24 : isCompact ? 12 : 16;
  const cardGap = isCompact ? 4 : 6;
  const coverHeight = isTablet ? 124 : isCompact ? 96 : 108;
  const topPad = Math.max(insets.top + 8, 16);
  const bottomPad = Math.max(insets.bottom + 20, 24);
  const carouselCardWidth = Math.min(width, 1040) - horizontalPad * 2;

  const filtered: Room[] = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const base = rooms.filter((room) => {
      const matchesFilter =
        activeLanguage === 'All' ||
        (activeLanguage === 'Family' ? Boolean(room.isFamilyOnly) : false) ||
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

    if (discoveryTab === 'Hot') {
      return [...base].sort((a, b) => b.listeners - a.listeners);
    }
    if (discoveryTab === 'Nearby') {
      const nearbyLangs = new Set(['Hindi', 'Marathi', 'Punjabi', 'Gujarati']);
      return base.filter((r) => nearbyLangs.has(r.lang));
    }
    if (discoveryTab === 'New') {
      return [...base].reverse();
    }
    if (discoveryTab === 'Following') {
      return base.filter((r) => followingIds.includes(r.host));
    }
    return base;
  }, [rooms, activeLanguage, searchQuery, discoveryTab, followingIds]);

  const quickMatch = () => {
    const pool = filtered.length > 0 ? filtered : rooms;
    if (pool.length === 0) return;
    const target = pool[Math.floor(Math.random() * pool.length)];
    navigation.navigate('VoiceRoom', {
      roomId: target.id,
      title: target.title,
      hostName: target.host,
      category: target.category,
    });
  };

  const handleBannerPress = (action: (typeof EVENT_BANNERS)[number]['action']) => {
    if (action === 'leaderboard') {
      setLeaderboardVisible(true);
      return;
    }
    if (action === 'me') {
      (navigation as unknown as { navigate: (tab: string) => void }).navigate('Me');
      return;
    }
    const pkRoom = rooms.find((r) => r.category === 'PK') ?? rooms[0];
    if (pkRoom) {
      navigation.navigate('VoiceRoom', {
        roomId: pkRoom.id,
        title: pkRoom.title,
        hostName: pkRoom.host,
        category: pkRoom.category,
      });
    }
  };

  const renderCategoryBadge = (category: Room['category']) => {
    if (category === 'PK') {
      return (
        <View style={[styles.tagPill, styles.pkTagPill]}>
          <Swords size={10} color={COLORS.textPrimary} />
          <Text style={styles.tagText}>PK Live</Text>
        </View>
      );
    }
    if (category === 'Game') {
      return (
        <View style={[styles.tagPill, styles.gameTagPill]}>
          <Gamepad2 size={10} color={COLORS.bgPrimary} />
          <Text style={[styles.tagText, { color: COLORS.bgPrimary }]}>Game</Text>
        </View>
      );
    }
    return (
      <View style={styles.tagPill}>
        <Radio size={10} color={COLORS.textPrimary} />
        <Text style={styles.tagText}>Party</Text>
      </View>
    );
  };

  const ListHeader = (
    <View style={[styles.listHeader, { paddingHorizontal: cardGap }]}>
      {/* 1-Tap Quick Match Hero Banner */}
      <TouchableOpacity activeOpacity={0.9} onPress={quickMatch}>
        <LinearGradient
          colors={[COLORS.accentIndigo, COLORS.accentMagentaDeep]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 0.45 }}
          style={[styles.heroCard, isCompact && styles.heroCardCompact]}
        >
          <View style={styles.heroLeft}>
            <View style={styles.onlineRow}>
              <Animated.View style={[styles.amberDot, { opacity: pulse }]} />
              <Text style={styles.onlineLabel}>4,280 ONLINE NOW</Text>
            </View>
            <Text style={[styles.heroTitle, isCompact && { fontSize: 16 }]}>
              1-Tap Quick Match
            </Text>
            <Text style={styles.heroSub} numberOfLines={2}>
              Jump straight into an active voice squad in your language.
            </Text>
          </View>
          <View style={styles.heroRight}>
            <View style={styles.heroAvatarCluster}>
              {QUICK_MATCH_AVATARS.map((uri, i) => (
                <View
                  key={uri}
                  style={[
                    styles.heroAvatarWrap,
                    i > 0 && { marginLeft: -10 },
                  ]}
                >
                  <AvatarImage
                    uri={uri}
                    fallback={String(i + 1)}
                    style={styles.heroAvatarImg}
                    textStyle={styles.miniAvText}
                  />
                </View>
              ))}
            </View>
            <View style={[styles.matchPill, isCompact && styles.matchPillCompact]}>
              <Zap size={13} color={COLORS.gold} />
              <Text style={styles.matchText}>Match</Text>
            </View>
          </View>
        </LinearGradient>
      </TouchableOpacity>

      {/* Sliding Event / Tournament Carousel */}
      <View style={styles.carouselWrap}>
        <ScrollView
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          onMomentumScrollEnd={(e) => {
            const idx = Math.round(e.nativeEvent.contentOffset.x / Math.max(1, carouselCardWidth));
            setEventIdx(Math.min(EVENT_BANNERS.length - 1, Math.max(0, idx)));
          }}
        >
          {EVENT_BANNERS.map((ev) => (
            <TouchableOpacity
              key={ev.id}
              activeOpacity={0.9}
              onPress={() => handleBannerPress(ev.action)}
              style={{ width: carouselCardWidth }}
            >
              <LinearGradient
                colors={ev.grad}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={styles.eventBanner}
              >
                <View style={styles.eventTextCol}>
                  <View style={styles.eventTagPill}>
                    <Sparkles size={10} color="#2A1700" />
                    <Text style={styles.eventTagText}>{ev.tag}</Text>
                  </View>
                  <Text style={styles.eventTitle} numberOfLines={1}>{ev.title}</Text>
                  <Text style={styles.eventSub} numberOfLines={1}>{ev.sub}</Text>
                </View>
                <Trophy size={24} color={COLORS.gold} />
              </LinearGradient>
            </TouchableOpacity>
          ))}
        </ScrollView>
        <View style={styles.dotsRow}>
          {EVENT_BANNERS.map((ev, i) => (
            <View
              key={ev.id}
              style={[styles.dot, i === eventIdx && styles.dotActive]}
            />
          ))}
        </View>
      </View>

      {/* Discovery Sub-Tabs + Family Leaderboard */}
      <View style={styles.sectionRow}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.subTabRow}>
          {DISCOVERY_TABS.map((tab) => {
            const active = discoveryTab === tab;
            return (
              <TouchableOpacity
                key={tab}
                onPress={() => setDiscoveryTab(tab)}
                style={[styles.subTabBtn, active && styles.subTabBtnActive]}
              >
                {tab === 'Hot' ? <Flame size={11} color={active ? '#FFFFFF' : COLORS.gold} /> : null}
                <Text style={[styles.subTabText, active && styles.subTabTextActive]}>{tab}</Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        <TouchableOpacity
          style={styles.familyBtn}
          activeOpacity={0.85}
          onPress={() => setLeaderboardVisible(true)}
        >
          <Trophy size={12} color={COLORS.gold} />
          <Text style={styles.familyText}>Top</Text>
        </TouchableOpacity>
      </View>
    </View>
  );

  return (
    <View style={styles.screen}>
      <View style={[styles.responsiveShell, { paddingTop: topPad }]}>
        {/* Indigo Top Header */}
        <View style={[styles.headerRow, { paddingHorizontal: horizontalPad }]}>
          <View style={styles.brandLeft}>
            <LinearGradient
              colors={[COLORS.accentIndigoGlow, COLORS.accentMagenta]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.logoBox}
            >
              <AudioWaveform size={18} color={COLORS.textPrimary} />
            </LinearGradient>
            <View>
              <Text style={[styles.brandTitle, isCompact && { fontSize: 18 }]}>Indigo</Text>
            </View>
          </View>

          <View style={styles.headerRight}>
            <TouchableOpacity
              style={styles.coinPill}
              activeOpacity={0.85}
              onPress={() => (navigation as unknown as { navigate: (tab: string) => void }).navigate('Me')}
            >
              <Coins size={14} color={COLORS.gold} />
              <Text style={styles.coinText}>
                {(user?.coins ?? 14850).toLocaleString()}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel="Toggle room search"
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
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
          <View style={[styles.searchBar, { marginHorizontal: horizontalPad }]}>
            <Search size={14} color={COLORS.textSecondary} />
            <TextInput
              value={searchQuery}
              onChangeText={setSearchQuery}
              placeholder="Search room title, host, or language..."
              placeholderTextColor={COLORS.textSecondary}
              autoFocus
              returnKeyType="search"
              style={styles.searchInput}
            />
            {searchQuery ? (
              <TouchableOpacity
                onPress={() => setSearchQuery('')}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                accessibilityRole="button"
                accessibilityLabel="Clear search"
              >
                <X size={14} color={COLORS.textSecondary} />
              </TouchableOpacity>
            ) : null}
          </View>
        ) : null}

        {/* Responsive Horizontal Filter Pills */}
        <View style={styles.langBarWrap}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={[
              styles.langBarContent,
              { paddingHorizontal: horizontalPad },
            ]}
          >
            {FILTER_PILLS.map((pill) => {
              const active = activeLanguage === pill;
              return (
                <TouchableOpacity
                  key={pill}
                  activeOpacity={0.85}
                  onPress={() => setActiveLanguage(pill)}
                  style={[styles.pill, active && styles.pillActive]}
                >
                  <Text style={[styles.pillText, active && styles.pillTextActive]}>{pill}</Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        </View>

        {/* Responsive Multi-Column Room Grid */}
        <View style={styles.gridWrap}>
          {filtered.length === 0 ? (
            <ScrollView
              contentContainerStyle={[
                styles.emptyScroll,
                { paddingHorizontal: Math.max(0, horizontalPad - cardGap), paddingBottom: bottomPad },
              ]}
              showsVerticalScrollIndicator={false}
            >
              {ListHeader}
              <View style={styles.emptyBox}>
                <Search size={28} color={COLORS.textSecondary} />
                <Text style={styles.emptyTitle}>No matching rooms found</Text>
                <Text style={styles.emptySub}>Try another tab, language, or clear your search filter.</Text>
                <TouchableOpacity
                  style={styles.resetBtn}
                  onPress={() => {
                    setActiveLanguage('All');
                    setDiscoveryTab('Hot');
                    setSearchQuery('');
                  }}
                >
                  <Text style={styles.resetText}>Show Hot Rooms</Text>
                </TouchableOpacity>
              </View>
            </ScrollView>
          ) : (
            <FlashList
              key={numColumns}
              data={filtered}
              numColumns={numColumns}
              keyExtractor={(item) => item.id}
              estimatedItemSize={coverHeight + 76}
              ListHeaderComponent={ListHeader}
              showsVerticalScrollIndicator={false}
              contentContainerStyle={{
                paddingHorizontal: Math.max(0, horizontalPad - cardGap),
                paddingBottom: bottomPad,
              }}
              renderItem={({ item, index }) => (
                <RoomCard
                  item={item}
                  index={index}
                  cardGap={cardGap}
                  coverHeight={coverHeight}
                  onPress={() =>
                    navigation.navigate('VoiceRoom', {
                      roomId: item.id,
                      title: item.title,
                      hostName: item.host,
                      category: item.category,
                    })
                  }
                  renderCategoryBadge={renderCategoryBadge}
                />
              )}
            />
          )}
        </View>
      </View>

      {/* Responsive Family Leaderboard Modal */}
      <Modal
        visible={leaderboardVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setLeaderboardVisible(false)}
      >
        <View style={styles.modalBackdrop}>
          <View
            style={[
              styles.modalSheet,
              { paddingBottom: Math.max(insets.bottom + 16, 24) },
            ]}
          >
            <View style={styles.modalHandle} />
            <View style={styles.modalHeader}>
              <View style={styles.rowGap}>
                <Crown size={18} color={COLORS.gold} />
                <Text style={styles.modalTitle}>Family Combat Points</Text>
              </View>
              <View style={styles.poolBadge}>
                <Text style={styles.poolText}>Pool: ₹50,000</Text>
              </View>
            </View>

            <View style={styles.createFamRow}>
              <TextInput
                value={newFamilyInput}
                onChangeText={setNewFamilyInput}
                placeholder="Create new family name..."
                placeholderTextColor={COLORS.textSecondary}
                style={styles.createFamInput}
                maxLength={24}
              />
              <TouchableOpacity
                style={styles.createFamBtn}
                onPress={() => {
                  const clean = newFamilyInput.trim();
                  if (clean.length < 3) return;
                  setFamilyName(clean);
                  setNewFamilyInput('');
                }}
              >
                <Text style={styles.createFamBtnText}>Create</Text>
              </TouchableOpacity>
            </View>

            <ScrollView showsVerticalScrollIndicator={false} style={styles.modalScroll}>
              <View style={styles.modalList}>
                {FAMILY_LEADERBOARD.map((fam) => {
                  const cleanName = fam.name.replace(' (You)', '');
                  const rankColor =
                    fam.rank === 1
                      ? COLORS.gold
                      : fam.rank === 2
                        ? '#CBD5E1'
                        : fam.rank === 3
                          ? '#FB923C'
                          : COLORS.textSecondary;
                  const isJoined = familyName === cleanName;
                  return (
                    <TouchableOpacity
                      key={fam.rank}
                      activeOpacity={0.85}
                      onPress={() => setFamilyName(cleanName)}
                      style={[styles.famRow, isJoined && styles.famRowYou]}
                    >
                      <Text style={[styles.famRank, { color: rankColor }]}>#{fam.rank}</Text>
                      <View style={styles.famAvatarWrap}>
                        <AvatarImage
                          uri={fam.avatar}
                          fallback={fam.name.charAt(0)}
                          style={styles.famAvatarImg}
                          textStyle={styles.famAvatarText}
                        />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.famName} numberOfLines={1}>{fam.name}</Text>
                        <Text style={styles.famMembers}>{fam.members} Members • {fam.pts}</Text>
                      </View>
                      <View style={[styles.famJoinPill, isJoined && styles.famJoinedPill]}>
                        <Text style={[styles.famJoinText, isJoined && { color: COLORS.bgPrimary }]}>
                          {isJoined ? 'Joined' : 'Join'}
                        </Text>
                      </View>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </ScrollView>

            <TouchableOpacity
              style={styles.closeModalBtn}
              onPress={() => setLeaderboardVisible(false)}
            >
              <Text style={styles.closeModalText}>Active Family: {familyName}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: COLORS.bgPrimary },
  responsiveShell: {
    flex: 1,
    width: '100%',
    maxWidth: 1040,
    alignSelf: 'center',
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
    gap: 8,
  },
  brandLeft: { flexDirection: 'row', alignItems: 'center', gap: 10, flexShrink: 1 },
  logoBox: { width: 34, height: 34, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  brandTitle: { color: COLORS.textPrimary, fontSize: 21, fontWeight: '800', letterSpacing: -0.3 },
  headerRight: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  coinPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.bgCard,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: RADIUS.full,
    borderWidth: 1,
    borderColor: 'rgba(245, 158, 11, 0.32)',
  },
  coinText: { color: COLORS.goldSoft, fontSize: 12.5, fontWeight: '700' },
  searchBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: COLORS.bgCard,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
  },
  searchBtnActive: { borderColor: COLORS.accentIndigoGlow, backgroundColor: 'rgba(99,102,241,0.2)' },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.bgCard,
    borderWidth: 1,
    borderColor: COLORS.accentIndigoGlow,
    borderRadius: RADIUS.full,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginBottom: 10,
  },
  searchInput: { flex: 1, color: COLORS.textPrimary, fontSize: 13, padding: 0 },
  langBarWrap: { marginBottom: 10 },
  langBarContent: { alignItems: 'center', gap: 8, paddingVertical: 2 },
  pill: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.bgCard,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
  },
  pillActive: { backgroundColor: COLORS.accentIndigo, borderColor: COLORS.accentIndigoGlow },
  pillText: { color: COLORS.textSecondary, fontSize: 12.5, fontWeight: '600' },
  pillTextActive: { color: COLORS.textPrimary, fontWeight: '700' },
  listHeader: { paddingTop: 2 },
  heroCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    borderRadius: RADIUS.md,
    marginBottom: 10,
    gap: 12,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.14)',
  },
  heroCardCompact: { padding: 13, gap: 8 },
  heroLeft: { flex: 1 },
  onlineRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 4 },
  amberDot: { width: 7, height: 7, borderRadius: 3.5, backgroundColor: COLORS.gold },
  onlineLabel: { color: COLORS.goldSoft, fontSize: 10.5, fontWeight: '800', letterSpacing: 0.6 },
  heroTitle: { color: COLORS.textPrimary, fontSize: 18, fontWeight: '800' },
  heroSub: { color: 'rgba(248,250,252,0.85)', fontSize: 12, marginTop: 2, lineHeight: 16 },
  heroRight: { alignItems: 'flex-end', gap: 6 },
  heroAvatarCluster: { flexDirection: 'row', alignItems: 'center' },
  heroAvatarWrap: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
    backgroundColor: COLORS.accentIndigo,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroAvatarImg: { width: '100%', height: '100%' },
  matchPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.bgPrimary,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: RADIUS.full,
    borderWidth: 1,
    borderColor: 'rgba(245, 158, 11, 0.45)',
  },
  matchPillCompact: { paddingHorizontal: 11, paddingVertical: 8 },
  matchText: { color: COLORS.textPrimary, fontSize: 12.5, fontWeight: '800' },
  carouselWrap: { marginBottom: 10, gap: 6 },
  eventBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.16)',
  },
  eventTextCol: { flex: 1, gap: 2 },
  eventTagPill: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: COLORS.gold,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: RADIUS.full,
    marginBottom: 2,
  },
  eventTagText: { color: '#2A1700', fontSize: 9.5, fontWeight: '900', letterSpacing: 0.4 },
  eventTitle: { color: '#FFFFFF', fontSize: 13.5, fontWeight: '800' },
  eventSub: { color: 'rgba(255,255,255,0.84)', fontSize: 11, fontWeight: '600' },
  dotsRow: { flexDirection: 'row', justifyContent: 'center', gap: 5 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.22)' },
  dotActive: { width: 16, backgroundColor: COLORS.gold },
  sectionRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
    gap: 8,
  },
  subTabRow: { gap: 6, alignItems: 'center' },
  subTabBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.bgCard,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
  },
  subTabBtnActive: {
    backgroundColor: COLORS.accentMagentaDeep,
    borderColor: COLORS.accentMagenta,
  },
  subTabText: { color: COLORS.textSecondary, fontSize: 12, fontWeight: '700' },
  subTabTextActive: { color: '#FFFFFF', fontWeight: '800' },
  familyBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderWidth: 1,
    borderColor: COLORS.gold,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADIUS.full,
    backgroundColor: 'rgba(245,158,11,0.1)',
  },
  familyText: { color: COLORS.gold, fontSize: 11, fontWeight: '700' },
  gridWrap: { flex: 1 },
  emptyScroll: { flexGrow: 1 },
  emptyBox: {
    flex: 1,
    minHeight: 220,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 32,
  },
  emptyTitle: { color: COLORS.textPrimary, fontSize: 15, fontWeight: '700' },
  emptySub: { color: COLORS.textSecondary, fontSize: 12.5, textAlign: 'center' },
  resetBtn: {
    backgroundColor: COLORS.accentIndigo,
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: RADIUS.full,
    marginTop: 6,
  },
  resetText: { color: '#FFFFFF', fontSize: 12.5, fontWeight: '700' },
  roomCard: {
    flex: 1,
    backgroundColor: COLORS.bgCard,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
    overflow: 'hidden',
  },
  coverBox: { padding: 9, justifyContent: 'space-between' },
  coverTopRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 4 },
  listenerPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(11,15,25,0.75)',
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: RADIUS.full,
  },
  eqWrap: { flexDirection: 'row', alignItems: 'flex-end', gap: 1.5, height: 11 },
  eqBar: { width: 2, borderRadius: 1 },
  listenerText: { color: COLORS.textPrimary, fontSize: 10, fontWeight: '700' },
  tagPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: 'rgba(79, 70, 229, 0.92)',
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: RADIUS.full,
  },
  pkTagPill: { backgroundColor: COLORS.accentMagentaDeep },
  gameTagPill: { backgroundColor: COLORS.emerald },
  tagText: { color: COLORS.textPrimary, fontSize: 10, fontWeight: '800' },
  coverBottomRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
  },
  hostCoverAvatar: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  hostCoverImg: { width: '100%', height: '100%', borderRadius: 19 },
  hostCoverInitial: { color: '#FFFFFF', fontSize: 15, fontWeight: '800' },
  liveDot: {
    position: 'absolute',
    bottom: -1,
    right: -1,
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: COLORS.emerald,
    borderWidth: 1.5,
    borderColor: COLORS.bgPrimary,
  },
  langChip: {
    backgroundColor: 'rgba(11, 15, 25, 0.72)',
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: RADIUS.full,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.14)',
  },
  langChipText: { color: COLORS.textPrimary, fontSize: 10, fontWeight: '700' },
  cardFooter: { padding: 10, gap: 8 },
  roomTitle: { color: COLORS.textPrimary, fontSize: 13.5, fontWeight: '700' },
  footerBottom: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 6 },
  hostInfoRow: { flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1, minWidth: 0 },
  avatarStack: { flexDirection: 'row', alignItems: 'center' },
  miniAvatar: {
    width: 20,
    height: 20,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: COLORS.bgCard,
    overflow: 'hidden',
  },
  miniAvatarImg: { width: '100%', height: '100%' },
  miniAvText: { color: COLORS.textPrimary, fontSize: 9, fontWeight: '800' },
  hostNameText: { color: COLORS.textSecondary, fontSize: 11, fontWeight: '600', flexShrink: 1 },
  micCountRow: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  micCountText: { color: COLORS.textSecondary, fontSize: 10.5, fontWeight: '600' },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.72)', justifyContent: 'flex-end' },
  modalSheet: {
    width: '100%',
    maxWidth: 520,
    alignSelf: 'center',
    maxHeight: '82%',
    backgroundColor: COLORS.bgCard,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: SPACING.lg,
    paddingTop: 10,
    borderTopWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    gap: 10,
  },
  modalHandle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(255,255,255,0.2)',
    alignSelf: 'center',
    marginBottom: 4,
  },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 2 },
  rowGap: { flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 1 },
  modalTitle: { color: COLORS.textPrimary, fontSize: 16, fontWeight: '800' },
  poolBadge: { backgroundColor: COLORS.gold, paddingHorizontal: 10, paddingVertical: 3, borderRadius: RADIUS.full },
  poolText: { color: '#2A1700', fontSize: 11, fontWeight: '800' },
  modalScroll: { flexGrow: 0 },
  modalList: { gap: 8 },
  famRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: COLORS.bgPrimary,
    borderRadius: RADIUS.md,
    padding: 12,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
  },
  famRowYou: { borderColor: COLORS.accentIndigoGlow, backgroundColor: 'rgba(99,102,241,0.16)' },
  famRank: { fontSize: 14, fontWeight: '800', width: 28 },
  famAvatarWrap: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: COLORS.accentIndigo,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.18)',
  },
  famAvatarImg: { width: '100%', height: '100%' },
  famAvatarText: { color: '#FFFFFF', fontSize: 13, fontWeight: '800' },
  famName: { color: COLORS.textPrimary, fontSize: 13.5, fontWeight: '700' },
  famMembers: { color: COLORS.textSecondary, fontSize: 11 },
  famJoinPill: {
    borderWidth: 1,
    borderColor: COLORS.accentIndigoGlow,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADIUS.full,
  },
  famJoinedPill: { backgroundColor: COLORS.emerald, borderColor: COLORS.emerald },
  famJoinText: { color: COLORS.textPrimary, fontSize: 11, fontWeight: '800' },
  createFamRow: { flexDirection: 'row', gap: 8, marginBottom: 4 },
  createFamInput: {
    flex: 1,
    backgroundColor: COLORS.bgPrimary,
    color: COLORS.textPrimary,
    borderRadius: RADIUS.full,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    paddingHorizontal: 14,
    paddingVertical: 8,
    fontSize: 12.5,
  },
  createFamBtn: {
    backgroundColor: COLORS.gold,
    borderRadius: RADIUS.full,
    paddingHorizontal: 14,
    justifyContent: 'center',
  },
  createFamBtnText: { color: '#2A1700', fontSize: 12, fontWeight: '800' },
  closeModalBtn: {
    backgroundColor: COLORS.accentIndigo,
    borderRadius: RADIUS.full,
    paddingVertical: 12,
    alignItems: 'center',
    marginTop: 4,
  },
  closeModalText: { color: '#FFFFFF', fontSize: 14, fontWeight: '800' },
});
