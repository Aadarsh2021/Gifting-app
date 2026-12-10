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
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import Svg, { Defs, LinearGradient as SvgGradient, Stop, Circle, Rect } from 'react-native-svg';
import {
  Coins,
  Search,
  Shuffle,
  Trophy,
  Mic,
  Video,
  X,
  Crown,
} from 'lucide-react-native';
import { COLORS, RADIUS, SPACING } from '../theme/tokens';
import { useAppStore } from '../store/useAppStore';
import { INDIAN_LANGUAGES } from '../data/catalog';
import { Room } from '../types';
import { RootStackParamList } from '../navigation/RootNavigator';

const MODE_TABS = ['Hot', 'Video', 'Voice', 'PK', 'Games', 'Following'] as const;
type ModeTab = (typeof MODE_TABS)[number];

const LANGUAGE_PILLS = ['All', ...INDIAN_LANGUAGES];

const COVER_GRADIENTS: readonly [string, string][] = [
  ['#1A1536', '#3B185F'],
  ['#2E102B', '#6B1245'],
  ['#0F172A', '#1E3A8A'],
  ['#064E3B', '#1E3A8A'],
  ['#3B0764', '#831843'],
  ['#1E293B', '#312E81'],
];

const AVATAR_COLORS = ['#4F46E5', '#EC4899', '#D97706', '#059669', '#6366F1', '#DB2777'];

const FAMILY_LEADERBOARD = [
  { rank: 1, name: 'Mumbai Mavericks', pts: '2.40M pts', members: 68, avatar: 'https://i.pravatar.cc/100?u=fam-mumbai' },
  { rank: 2, name: 'Neon Squad', pts: '2.12M pts', members: 54, avatar: 'https://i.pravatar.cc/100?u=fam-neon' },
  { rank: 3, name: 'Velvet Club', pts: '1.84M pts', members: 42, avatar: 'https://i.pravatar.cc/100?u=fam-royal' },
  { rank: 4, name: 'Desi Beats', pts: '1.51M pts', members: 39, avatar: 'https://i.pravatar.cc/100?u=fam-desi' },
  { rank: 5, name: 'Midnight Kings', pts: '1.19M pts', members: 31, avatar: 'https://i.pravatar.cc/100?u=fam-kings' },
];

function IndigoMark() {
  return (
    <Svg width={30} height={30} viewBox="0 0 36 36">
      <Defs>
        <SvgGradient id="markRing" x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0%" stopColor="#F5D08A" />
          <Stop offset="60%" stopColor="#818CF8" />
          <Stop offset="100%" stopColor="#EC4899" />
        </SvgGradient>
      </Defs>
      <Circle cx={18} cy={18} r={16.5} fill="#0D0F18" stroke="url(#markRing)" strokeWidth={1.4} />
      <Rect x={11} y={15} width={2.4} height={6} rx={1.2} fill="#F5D08A" opacity={0.75} />
      <Rect x={16.8} y={10.5} width={2.4} height={15} rx={1.2} fill="#F8FAFC" />
      <Rect x={22.6} y={13.5} width={2.4} height={9} rx={1.2} fill="#F5D08A" opacity={0.85} />
    </Svg>
  );
}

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
      <Animated.View style={[styles.eqBar, { height: 9, backgroundColor: color, transform: [{ scaleY: b1 }] }]} />
      <Animated.View style={[styles.eqBar, { height: 9, backgroundColor: color, transform: [{ scaleY: b2 }] }]} />
      <Animated.View style={[styles.eqBar, { height: 9, backgroundColor: color, transform: [{ scaleY: b3 }] }]} />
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
}: {
  item: Room;
  index: number;
  cardGap: number;
  coverHeight: number;
  onPress: () => void;
}) {
  const [coverFailed, setCoverFailed] = useState(false);
  const grad = COVER_GRADIENTS[index % COVER_GRADIENTS.length];
  const avatarBg = AVATAR_COLORS[index % AVATAR_COLORS.length];
  const isVideo = item.category === 'Video';
  const isPK = item.category === 'PK';
  const isGame = item.category === 'Game';
  const occupiedMics = 4 + (index % 7);

  return (
    <TouchableOpacity
      style={[styles.roomCard, { margin: cardGap }]}
      activeOpacity={0.86}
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
              colors={['rgba(5,6,10,0.12)', 'rgba(13,15,24,0.94)']}
              style={StyleSheet.absoluteFillObject}
            />
          </>
        ) : null}

        <View style={styles.coverTopRow}>
          <View style={styles.listenerPill}>
            <MiniEqualizer color={isPK ? '#FB7185' : '#F5D08A'} />
            <Text style={styles.listenerText}>{item.listeners}</Text>
          </View>

          {isVideo ? (
            <View style={[styles.modeBadge, styles.modeBadgeVideo]}>
              <Video size={9.5} color="#05060A" />
              <Text style={[styles.modeBadgeText, { color: '#05060A' }]}>
                {item.videoLayout === 'grid' ? 'Multi Cam' : 'Video'}
              </Text>
            </View>
          ) : isPK ? (
            <View style={[styles.modeBadge, styles.modeBadgePk]}>
              <Text style={styles.modeBadgeText}>PK</Text>
            </View>
          ) : isGame ? (
            <View style={[styles.modeBadge, styles.modeBadgeGame]}>
              <Text style={[styles.modeBadgeText, { color: '#05060A' }]}>Game</Text>
            </View>
          ) : null}
        </View>

        <View style={styles.coverBottomRow}>
          <View
            style={[
              styles.hostCoverAvatar,
              {
                borderColor: isPK ? '#FB7185' : 'rgba(255,255,255,0.45)',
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
          </View>
          <Text style={styles.langLabel}>{item.lang}</Text>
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
              <View style={[styles.miniAvatar, { backgroundColor: '#312E81', marginLeft: -5 }]}>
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
            {isVideo ? (
              <Video size={10.5} color="#F5D08A" />
            ) : (
              <Mic size={10.5} color="#94A3B8" />
            )}
            <Text style={styles.micCountText}>
              {isVideo ? (item.videoLayout === 'grid' ? '4 cam' : 'Live') : `${occupiedMics}/12`}
            </Text>
          </View>
        </View>
      </View>
    </TouchableOpacity>
  );
}

export default function ExploreScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const {
    user,
    rooms,
    activeLanguage,
    setActiveLanguage,
    followingIds,
    blockedUsers,
    blockedUserIds,
    familyName,
    setFamilyName,
    fetchRooms,
  } = useAppStore();
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();

  const [modeTab, setModeTab] = useState<ModeTab>('Hot');
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [leaderboardVisible, setLeaderboardVisible] = useState(false);

  useFocusEffect(
    React.useCallback(() => {
      void fetchRooms();
    }, [fetchRooms]),
  );

  const isCompact = width < 360;
  const isTablet = width >= 600;
  const numColumns = width >= 900 ? 4 : isTablet ? 3 : 2;
  const horizontalPad = isTablet ? 24 : isCompact ? 12 : 16;
  const cardGap = isCompact ? 5 : 6;
  const coverHeight = isTablet ? 156 : isCompact ? 128 : 142;
  const topPad = Math.max(insets.top + 8, 16);
  const bottomPad = Math.max(insets.bottom + 20, 24);

  const selectedLang = LANGUAGE_PILLS.includes(activeLanguage) ? activeLanguage : 'All';

  const visibleRooms = useMemo(
    () =>
      rooms.filter(
        (r) =>
          !blockedUsers.includes(r.host) &&
          !(r.hostId && blockedUserIds.includes(r.hostId)),
      ),
    [rooms, blockedUsers, blockedUserIds],
  );

  const filtered: Room[] = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const base = visibleRooms.filter((room) => {
      const matchesLang = selectedLang === 'All' || room.lang === selectedLang;
      const matchesSearch =
        !q ||
        room.title.toLowerCase().includes(q) ||
        room.host.toLowerCase().includes(q) ||
        room.lang.toLowerCase().includes(q) ||
        room.id.toLowerCase().includes(q);
      return matchesLang && matchesSearch;
    });

    if (modeTab === 'Hot') {
      return [...base].sort((a, b) => b.listeners - a.listeners);
    }
    if (modeTab === 'Following') {
      return base.filter((r) => followingIds.includes(r.host));
    }
    const targetCategory =
      modeTab === 'Voice' ? 'Party' : modeTab === 'Games' ? 'Game' : modeTab;
    return base.filter((r) => r.category === targetCategory);
  }, [visibleRooms, selectedLang, searchQuery, modeTab, followingIds]);

  const spotlightRoom = useMemo(() => {
    const source = filtered.length > 0 ? filtered : visibleRooms;
    return [...source].sort((a, b) => b.listeners - a.listeners)[0];
  }, [filtered, visibleRooms]);

  const openRoom = (room: Room) => {
    navigation.navigate('VoiceRoom', {
      roomId: room.id,
      title: room.title,
      hostName: room.host,
      category: room.category,
      videoLayout: room.videoLayout,
    });
  };

  const quickMatch = () => {
    const pool = filtered.length > 0 ? filtered : rooms;
    if (pool.length === 0) return;
    const target = pool[Math.floor(Math.random() * pool.length)];
    openRoom(target);
  };

  const ListHeader = spotlightRoom ? (
    <View style={[styles.listHeader, { paddingHorizontal: cardGap }]}>
      <View style={styles.spotlightCard}>
        <TouchableOpacity
          activeOpacity={0.88}
          onPress={() => openRoom(spotlightRoom)}
          style={styles.spotlightMain}
        >
          <View style={styles.spotlightAvatarWrap}>
            <AvatarImage
              uri={spotlightRoom.hostAvatar}
              fallback={spotlightRoom.host.charAt(0)}
              style={styles.spotlightAvatar}
              textStyle={styles.hostCoverInitial}
            />
          </View>
          <View style={styles.spotlightMeta}>
            <Text style={styles.spotlightOverline}>
              Featured live • {spotlightRoom.listeners} listening
            </Text>
            <Text style={styles.spotlightTitle} numberOfLines={1}>
              {spotlightRoom.title}
            </Text>
            <Text style={styles.spotlightHost} numberOfLines={1}>
              {spotlightRoom.host} · {spotlightRoom.lang}
            </Text>
          </View>
        </TouchableOpacity>

        <View style={styles.spotlightActions}>
          {!isCompact ? (
            <TouchableOpacity
              onPress={quickMatch}
              style={styles.shuffleBtn}
              accessibilityRole="button"
              accessibilityLabel="Shuffle into a live room"
            >
              <Shuffle size={15} color="#CBD5E1" />
            </TouchableOpacity>
          ) : null}
          <TouchableOpacity
            activeOpacity={0.9}
            onPress={() => openRoom(spotlightRoom)}
            style={styles.joinPill}
          >
            <Text style={styles.joinPillText}>Drop in</Text>
          </TouchableOpacity>
        </View>
      </View>
    </View>
  ) : null;

  return (
    <View style={styles.screen}>
      <View style={[styles.responsiveShell, { paddingTop: topPad }]}>
        {/* Bespoke Minimal Header */}
        <View style={[styles.headerRow, { paddingHorizontal: horizontalPad }]}>
          <View style={styles.brandLeft}>
            <IndigoMark />
            <Text style={[styles.brandTitle, isCompact && { fontSize: 19 }]}>Indigo</Text>
          </View>

          <View style={styles.headerRight}>
            <TouchableOpacity
              style={styles.coinPill}
              activeOpacity={0.85}
              onPress={() => (navigation as unknown as { navigate: (tab: string) => void }).navigate('Me')}
            >
              <Coins size={13} color="#F5D08A" />
              <Text style={styles.coinText}>{(user?.coins ?? 5000).toLocaleString()}</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.iconBtn}
              activeOpacity={0.85}
              onPress={() => setLeaderboardVisible(true)}
              accessibilityRole="button"
              accessibilityLabel="Top families"
            >
              <Trophy size={15} color="#CBD5E1" />
            </TouchableOpacity>

            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel="Toggle search"
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              style={[styles.iconBtn, searchOpen && styles.iconBtnActive]}
              onPress={() => {
                setSearchOpen((prev) => !prev);
                if (searchOpen) setSearchQuery('');
              }}
            >
              {searchOpen ? (
                <X size={15} color="#F8FAFC" />
              ) : (
                <Search size={15} color="#CBD5E1" />
              )}
            </TouchableOpacity>
          </View>
        </View>

        {/* Live Search Input */}
        {searchOpen ? (
          <View style={[styles.searchBar, { marginHorizontal: horizontalPad }]}>
            <Search size={14} color="#64748B" />
            <TextInput
              value={searchQuery}
              onChangeText={setSearchQuery}
              placeholder="Search room, host, or language..."
              placeholderTextColor="#5C6478"
              autoFocus
              returnKeyType="search"
              style={styles.searchInput}
            />
            {searchQuery ? (
              <TouchableOpacity
                onPress={() => setSearchQuery('')}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              >
                <X size={14} color="#64748B" />
              </TouchableOpacity>
            ) : null}
          </View>
        ) : null}

        {/* Clean Category Tabs */}
        <View style={[styles.modeBar, { paddingHorizontal: horizontalPad }]}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.modeScroll}>
            {MODE_TABS.map((tab) => {
              const active = modeTab === tab;
              return (
                <TouchableOpacity
                  key={tab}
                  onPress={() => setModeTab(tab)}
                  style={styles.modeTabBtn}
                  activeOpacity={0.85}
                >
                  <Text style={[styles.modeTabText, active && styles.modeTabTextActive]}>
                    {tab}
                  </Text>
                  <View style={[styles.modeUnderline, !active && { opacity: 0 }]} />
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        </View>

        {/* Quiet Language Strip */}
        <View style={styles.langBarWrap}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={[
              styles.langBarContent,
              { paddingHorizontal: horizontalPad },
            ]}
          >
            {LANGUAGE_PILLS.map((lang) => {
              const active = selectedLang === lang;
              return (
                <TouchableOpacity
                  key={lang}
                  activeOpacity={0.85}
                  onPress={() => setActiveLanguage(lang)}
                  style={[styles.pill, active && styles.pillActive]}
                >
                  <Text style={[styles.pillText, active && styles.pillTextActive]}>{lang}</Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        </View>

        {/* Room Grid */}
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
                <Search size={26} color="#64748B" />
                <Text style={styles.emptyTitle}>No rooms match this filter</Text>
                <Text style={styles.emptySub}>Try switching category or language.</Text>
                <TouchableOpacity
                  style={styles.resetBtn}
                  onPress={() => {
                    setActiveLanguage('All');
                    setModeTab('Hot');
                    setSearchQuery('');
                  }}
                >
                  <Text style={styles.resetText}>Show all live rooms</Text>
                </TouchableOpacity>
              </View>
            </ScrollView>
          ) : (
            <FlashList
              key={numColumns}
              data={filtered}
              numColumns={numColumns}
              keyExtractor={(item) => item.id}
              estimatedItemSize={coverHeight + 68}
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
                  onPress={() => openRoom(item)}
                />
              )}
            />
          )}
        </View>
      </View>

      {/* Top Families Modal */}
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
              {
                maxWidth: isTablet ? 560 : 500,
                maxHeight: Math.min(Math.round(height * 0.82), 560),
                paddingHorizontal: horizontalPad,
                paddingBottom: Math.max(insets.bottom + 16, 24),
              },
            ]}
          >
            <View style={styles.modalHandle} />
            <View style={styles.modalHeader}>
              <View style={styles.rowGap}>
                <Crown size={17} color="#F5D08A" />
                <Text style={styles.modalTitle}>Top Families</Text>
              </View>
              <View style={styles.rowGap}>
                <Text style={styles.poolText}>₹50k pool</Text>
                <TouchableOpacity
                  onPress={() => setLeaderboardVisible(false)}
                  style={styles.modalCloseBtn}
                  hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                >
                  <X size={15} color="#94A3B8" />
                </TouchableOpacity>
              </View>
            </View>

            <ScrollView showsVerticalScrollIndicator={false} style={styles.modalScroll}>
              <View style={styles.modalList}>
                {FAMILY_LEADERBOARD.map((fam) => {
                  const rankColor =
                    fam.rank === 1
                      ? '#F5D08A'
                      : fam.rank === 2
                        ? '#CBD5E1'
                        : fam.rank === 3
                          ? '#FDBA74'
                          : '#64748B';
                  const isJoined = familyName === fam.name;
                  return (
                    <TouchableOpacity
                      key={fam.rank}
                      activeOpacity={0.85}
                      onPress={() => setFamilyName(fam.name)}
                      style={[styles.famRow, isJoined && styles.famRowYou]}
                    >
                      <Text style={[styles.famRank, { color: rankColor }]}>{fam.rank}</Text>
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
                        <Text style={styles.famMembers}>{fam.members} members · {fam.pts}</Text>
                      </View>
                      <View style={[styles.famJoinPill, isJoined && styles.famJoinedPill]}>
                        <Text style={[styles.famJoinText, isJoined && { color: '#05060A' }]}>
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
              <Text style={styles.closeModalText}>Done</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#05060A' },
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
    marginBottom: 10,
    gap: 8,
  },
  brandLeft: { flexDirection: 'row', alignItems: 'center', gap: 9, flexShrink: 1 },
  brandTitle: { color: '#F8FAFC', fontSize: 21, fontWeight: '800', letterSpacing: -0.5 },
  headerRight: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  iconBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#11131D',
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconBtnActive: { backgroundColor: '#1E2235' },
  coinPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#11131D',
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: RADIUS.full,
  },
  coinText: { color: '#F8FAFC', fontSize: 12.5, fontWeight: '700' },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#11131D',
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 9,
    marginBottom: 10,
  },
  searchInput: { flex: 1, color: '#F8FAFC', fontSize: 13.5, padding: 0 },
  modeBar: {
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.06)',
    marginBottom: 10,
  },
  modeScroll: { gap: 22 },
  modeTabBtn: { paddingTop: 6, alignItems: 'center' },
  modeTabText: { color: '#64748B', fontSize: 14.5, fontWeight: '600' },
  modeTabTextActive: { color: '#F8FAFC', fontWeight: '700' },
  modeUnderline: {
    marginTop: 7,
    height: 2.5,
    width: 20,
    borderRadius: 2,
    backgroundColor: '#F5D08A',
  },
  langBarWrap: { marginBottom: 12 },
  langBarContent: { alignItems: 'center', gap: 7 },
  pill: {
    paddingHorizontal: 13,
    paddingVertical: 6,
    borderRadius: RADIUS.full,
    backgroundColor: '#11131D',
  },
  pillActive: { backgroundColor: '#F5D08A' },
  pillText: { color: '#94A3B8', fontSize: 12, fontWeight: '600' },
  pillTextActive: { color: '#05060A', fontWeight: '700' },
  listHeader: { paddingTop: 2, marginBottom: 10 },
  spotlightCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    backgroundColor: '#0E1019',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.06)',
    padding: 12,
  },
  spotlightMain: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 11, minWidth: 0 },
  spotlightAvatarWrap: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#1E2235',
    borderWidth: 1.5,
    borderColor: '#F5D08A',
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  spotlightAvatar: { width: '100%', height: '100%' },
  spotlightMeta: { flex: 1, minWidth: 0 },
  spotlightOverline: { color: '#F5D08A', fontSize: 10.5, fontWeight: '600' },
  spotlightTitle: { color: '#F8FAFC', fontSize: 14.5, fontWeight: '700', marginTop: 1 },
  spotlightHost: { color: '#94A3B8', fontSize: 11.5, marginTop: 1 },
  spotlightActions: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  shuffleBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#171B29',
    alignItems: 'center',
    justifyContent: 'center',
  },
  joinPill: {
    backgroundColor: '#F5D08A',
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: RADIUS.full,
  },
  joinPillText: { color: '#05060A', fontSize: 12, fontWeight: '800' },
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
  emptyTitle: { color: '#F8FAFC', fontSize: 15, fontWeight: '700' },
  emptySub: { color: '#94A3B8', fontSize: 12.5, textAlign: 'center' },
  resetBtn: {
    backgroundColor: '#F5D08A',
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: RADIUS.full,
    marginTop: 6,
  },
  resetText: { color: '#05060A', fontSize: 12.5, fontWeight: '800' },
  roomCard: {
    flex: 1,
    backgroundColor: '#0D0F18',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.05)',
    overflow: 'hidden',
  },
  coverBox: { padding: 10, justifyContent: 'space-between' },
  coverTopRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 4 },
  listenerPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(5,6,10,0.68)',
    paddingHorizontal: 8,
    paddingVertical: 3.5,
    borderRadius: RADIUS.full,
  },
  eqWrap: { flexDirection: 'row', alignItems: 'flex-end', gap: 1.5, height: 10 },
  eqBar: { width: 2, borderRadius: 1 },
  listenerText: { color: '#F8FAFC', fontSize: 10.5, fontWeight: '700' },
  modeBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADIUS.full,
  },
  modeBadgeVideo: { backgroundColor: '#F5D08A' },
  modeBadgePk: { backgroundColor: '#E11D74' },
  modeBadgeGame: { backgroundColor: '#34D399' },
  modeBadgeText: { color: '#FFFFFF', fontSize: 10, fontWeight: '800' },
  coverBottomRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
  },
  hostCoverAvatar: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  hostCoverImg: { width: '100%', height: '100%' },
  hostCoverInitial: { color: '#FFFFFF', fontSize: 14, fontWeight: '800' },
  langLabel: {
    color: 'rgba(248,250,252,0.86)',
    fontSize: 10.5,
    fontWeight: '600',
  },
  cardFooter: { paddingHorizontal: 11, paddingTop: 6, paddingBottom: 11, gap: 7 },
  roomTitle: { color: '#F8FAFC', fontSize: 13.5, fontWeight: '700', letterSpacing: -0.2 },
  footerBottom: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 6 },
  hostInfoRow: { flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1, minWidth: 0 },
  avatarStack: { flexDirection: 'row', alignItems: 'center' },
  miniAvatar: {
    width: 19,
    height: 19,
    borderRadius: 9.5,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#0D0F18',
    overflow: 'hidden',
  },
  miniAvatarImg: { width: '100%', height: '100%' },
  miniAvText: { color: '#FFFFFF', fontSize: 8.5, fontWeight: '800' },
  hostNameText: { color: '#94A3B8', fontSize: 11.5, fontWeight: '500', flexShrink: 1 },
  micCountRow: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  micCountText: { color: '#94A3B8', fontSize: 10.5, fontWeight: '600' },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.8)', justifyContent: 'flex-end' },
  modalSheet: {
    width: '100%',
    alignSelf: 'center',
    backgroundColor: '#11131D',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingTop: 10,
    borderTopWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
    gap: 12,
  },
  modalCloseBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: '#171A26',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalHandle: {
    width: 38,
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(255,255,255,0.18)',
    alignSelf: 'center',
    marginBottom: 4,
  },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  rowGap: { flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 1 },
  modalTitle: { color: '#F8FAFC', fontSize: 16.5, fontWeight: '700' },
  poolText: { color: '#F5D08A', fontSize: 12, fontWeight: '600' },
  modalScroll: { flexGrow: 0 },
  modalList: { gap: 8 },
  famRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#171A26',
    borderRadius: 14,
    padding: 12,
  },
  famRowYou: { backgroundColor: 'rgba(245,208,138,0.12)' },
  famRank: { fontSize: 14, fontWeight: '800', width: 20, textAlign: 'center' },
  famAvatarWrap: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#23283B',
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  famAvatarImg: { width: '100%', height: '100%' },
  famAvatarText: { color: '#FFFFFF', fontSize: 13, fontWeight: '700' },
  famName: { color: '#F8FAFC', fontSize: 14, fontWeight: '700' },
  famMembers: { color: '#94A3B8', fontSize: 11.5, marginTop: 1 },
  famJoinPill: {
    backgroundColor: '#23283B',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: RADIUS.full,
  },
  famJoinedPill: { backgroundColor: '#F5D08A' },
  famJoinText: { color: '#F8FAFC', fontSize: 11.5, fontWeight: '700' },
  closeModalBtn: {
    backgroundColor: '#F5D08A',
    borderRadius: RADIUS.full,
    paddingVertical: 13,
    alignItems: 'center',
    marginTop: 2,
  },
  closeModalText: { color: '#05060A', fontSize: 14, fontWeight: '800' },
});
