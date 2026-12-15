import React, { useEffect, useMemo, useRef, useState, useCallback } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  Modal,
  Animated,
  StyleSheet,
  useWindowDimensions,
  Alert,
} from 'react-native';
import * as Haptics from 'expo-haptics';
import { FlashList } from '@shopify/flash-list';
import CachedImage from '../components/CachedImage';
import SkeletonBox from '../components/SkeletonBox';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from '../components/LinearGradient';
import AppBackground from '../components/AppBackground';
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
  Pencil,
  Trash2,
  Palette,
  AlertTriangle,
} from 'lucide-react-native';
import { COLORS, RADIUS, SPACING, APP_THEMES } from '../theme/tokens';
import { useAppStore } from '../store/useAppStore';
import { INDIAN_LANGUAGES } from '../data/catalog';
import { Room } from '../types';
import { RootStackParamList } from '../navigation/RootNavigator';
import { fetchLeaderboardApi, LeaderboardEntry } from '../services/api';
import { supabase } from '../services/supabase';
import UserProfileModal, { PublicProfileData } from '../components/UserProfileModal';

// GAMES DISABLED — re-enable in v2: 'Games' removed from visible tabs
const MODE_TABS = ['Hot', 'Video', 'Voice', 'PK', /* 'Games', */ 'Following'] as const;
type ModeTab = (typeof MODE_TABS)[number] | 'Games';

const LANGUAGE_PILLS = ['All', ...INDIAN_LANGUAGES];

function formatCompactCoins(coins: number): string {
  if (coins >= 1_000_000_000) {
    return `${(coins / 1_000_000_000).toFixed(1).replace(/\.0$/, '')}B`;
  }
  if (coins >= 1_000_000) {
    return `${(coins / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  }
  if (coins >= 100_000) {
    return `${(coins / 1_000).toFixed(1).replace(/\.0$/, '')}k`;
  }
  return coins.toLocaleString();
}

const COVER_GRADIENTS: readonly [string, string][] = [
  ['#1A1536', '#3B185F'],
  ['#2E102B', '#6B1245'],
  ['#0F172A', '#1E3A8A'],
  ['#064E3B', '#1E3A8A'],
  ['#3B0764', '#831843'],
  ['#1E293B', '#312E81'],
];

const AVATAR_COLORS = ['#4F46E5', '#EC4899', '#D97706', '#059669', '#6366F1', '#DB2777'];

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
      <CachedImage
        source={uri}
        style={style as any}
        contentFit="cover"
        cachePolicy="memory-disk"
        transition={200}
        onError={() => setFailed(true)}
      />
    );
  }
  return <Text style={textStyle}>{fallback}</Text>;
}

const RoomCard = React.memo(function RoomCard({
  item,
  index,
  cardGap,
  coverHeight,
  isOwner,
  onPress,
  onEdit,
  onEnd,
}: {
  item: Room;
  index: number;
  cardGap: number;
  coverHeight: number;
  isOwner?: boolean;
  onPress: () => void;
  onEdit?: () => void;
  onEnd?: () => void;
}) {
  const [coverFailed, setCoverFailed] = useState(false);
  const grad = COVER_GRADIENTS[index % COVER_GRADIENTS.length];
  const avatarBg = AVATAR_COLORS[index % AVATAR_COLORS.length];
  const isVideo = item.category === 'Video';
  const isPK = item.category === 'PK';
  const isGame = item.category === 'Game';
  const occupiedMics = 4 + (index % 7);

  const handlePress = useCallback(() => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    onPress();
  }, [onPress]);

  return (
    <TouchableOpacity
      style={[styles.roomCard, { margin: cardGap }]}
      activeOpacity={0.86}
      onPress={handlePress}
    >
      <LinearGradient colors={grad} style={[styles.coverBox, { height: coverHeight }]}>
        {item.coverImage && !coverFailed ? (
          <>
            <CachedImage
              source={item.coverImage}
              style={StyleSheet.absoluteFillObject}
              contentFit="cover"
              cachePolicy="memory-disk"
              transition={200}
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
        {isOwner ? (
          <View style={styles.ownerActionsRow}>
            <TouchableOpacity
              onPress={(e) => {
                e.stopPropagation?.();
                onEdit?.();
              }}
              style={styles.ownerActionBtn}
              hitSlop={{ top: 4, bottom: 4, left: 4, right: 4 }}
            >
              <Pencil size={10} color="#F5D08A" />
              <Text style={styles.ownerEditText}>Edit</Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={(e) => {
                e.stopPropagation?.();
                onEnd?.();
              }}
              style={[styles.ownerActionBtn, styles.ownerEndBtn]}
              hitSlop={{ top: 4, bottom: 4, left: 4, right: 4 }}
            >
              <Trash2 size={10} color="#FB7185" />
              <Text style={styles.ownerEndText}>End</Text>
            </TouchableOpacity>
          </View>
        ) : null}
      </View>
    </TouchableOpacity>
  );
});

RoomCard.displayName = 'RoomCard';

export default function ExploreScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const {
    user,
    rooms,
    isRoomsLoading,
    roomsError,
    activeLanguage,
    setActiveLanguage,
    followingIds,
    blockedUsers,
    blockedUserIds,
    familyName,
    setFamilyName,
    fetchRooms,
    updateRoom,
    endRoom,
    appTheme,
    setAppTheme,
  } = useAppStore();
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();

  const [modeTab, setModeTab] = useState<ModeTab>('Hot');
  const [searchOpen, setSearchOpen] = useState(false);
  const [themeModalVisible, setThemeModalVisible] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [leaderboardVisible, setLeaderboardVisible] = useState(false);
  const [leaderboardTab, setLeaderboardTab] = useState<'hosts' | 'gifters' | 'families'>('hosts');
  const [leaderboardPeriod, setLeaderboardPeriod] = useState<'daily' | 'weekly'>('daily');
  const [topHosts, setTopHosts] = useState<LeaderboardEntry[]>([]);
  const [topGifters, setTopGifters] = useState<LeaderboardEntry[]>([]);
  const [leaderboardLoading, setLeaderboardLoading] = useState(false);
  const [matchedUsers, setMatchedUsers] = useState<
    { id: string; uid: number; name: string; avatar: string; city: string; isVip: boolean }[]
  >([]);
  const [selectedUserProfile, setSelectedUserProfile] = useState<PublicProfileData | null>(null);
  const [editingRoom, setEditingRoom] = useState<Room | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editCategory, setEditCategory] = useState<Room['category']>('Party');

  useEffect(() => {
    if (!leaderboardVisible) return;
    let active = true;
    setLeaderboardLoading(true);
    fetchLeaderboardApi(leaderboardPeriod)
      .then((res) => {
        if (!active) return;
        setTopHosts(res.topHosts || []);
        setTopGifters(res.topGifters || []);
      })
      .catch(() => undefined)
      .finally(() => {
        if (active) setLeaderboardLoading(false);
      });
    return () => {
      active = false;
    };
  }, [leaderboardVisible, leaderboardPeriod]);

  useEffect(() => {
    const q = searchQuery.trim();
    const sb = supabase;
    if (!searchOpen || q.length < 2 || !sb) {
      setMatchedUsers([]);
      return;
    }
    let active = true;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      const isNum = /^\d+$/.test(q);
      const queryBuilder = sb
        .from('users')
        .select('id, uid, name, avatar_url, city, vip_expires_at')
        .abortSignal(controller.signal)
        .limit(10);
      const req = isNum
        ? queryBuilder.or(`uid.eq.${Number(q)},name.ilike.%${q}%`)
        : queryBuilder.ilike('name', `%${q}%`);
      void Promise.resolve(req)
        .then(({ data }) => {
          if (!active || controller.signal.aborted || !data) return;
          setMatchedUsers(
            data.map((u) => ({
              id: String(u.id),
              uid: Number(u.uid ?? 100000),
              name: String(u.name || 'User'),
              avatar: String(u.avatar_url || ''),
              city: String(u.city || 'India'),
              isVip: u.vip_expires_at ? new Date(String(u.vip_expires_at)).getTime() > Date.now() : false,
            })),
          );
        })
        .catch(() => undefined);
    }, 250);
    return () => {
      active = false;
      controller.abort();
      clearTimeout(timer);
    };
  }, [searchOpen, searchQuery]);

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
      <AppBackground />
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
              <Text style={styles.coinText} numberOfLines={1}>
                {formatCompactCoins(user?.coins ?? 5000)}
              </Text>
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
              style={styles.iconBtn}
              activeOpacity={0.85}
              onPress={() => setThemeModalVisible(true)}
              accessibilityRole="button"
              accessibilityLabel="Change App Theme"
            >
              <Palette size={15} color="#CBD5E1" />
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

        {/* Live Search Input + Matched Users */}
        {searchOpen ? (
          <View>
            <View style={[styles.searchBar, { marginHorizontal: horizontalPad }]}>
              <Search size={14} color="#64748B" />
              <TextInput
                value={searchQuery}
                onChangeText={setSearchQuery}
                placeholder="Search room, user name, or ID..."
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
            {matchedUsers.length > 0 ? (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={[styles.userSearchStrip, { paddingHorizontal: horizontalPad }]}
              >
                {matchedUsers.map((u) => (
                  <TouchableOpacity
                    key={u.id}
                    activeOpacity={0.85}
                    style={styles.userSearchChip}
                    onPress={() =>
                      setSelectedUserProfile({
                        userId: u.id,
                        name: u.name,
                        avatar: u.avatar,
                        uid: u.uid,
                        city: u.city,
                      })
                    }
                  >
                    <AvatarImage
                      uri={u.avatar}
                      fallback={u.name.charAt(0)}
                      style={styles.userSearchAvatar}
                      textStyle={styles.famAvatarText}
                    />
                    <View style={{ maxWidth: 110 }}>
                      <Text style={styles.userSearchName} numberOfLines={1}>
                        {u.name}
                      </Text>
                      <Text style={styles.userSearchUid} numberOfLines={1}>
                        ID {u.uid}
                      </Text>
                    </View>
                  </TouchableOpacity>
                ))}
              </ScrollView>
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
          {filtered.length === 0 && isRoomsLoading ? (
            <FlashList
              data={[1, 2, 3, 4]}
              numColumns={numColumns}
              keyExtractor={(item) => item.toString()}
              estimatedItemSize={coverHeight + 68}
              ListHeaderComponent={ListHeader}
              showsVerticalScrollIndicator={false}
              contentContainerStyle={{
                paddingHorizontal: Math.max(0, horizontalPad - cardGap),
                paddingBottom: bottomPad,
              }}
              renderItem={() => (
                <View style={[styles.roomCard, { margin: cardGap }]}>
                  <SkeletonBox width="100%" height={coverHeight} borderRadius={0} />
                  <View style={styles.cardFooter}>
                    <SkeletonBox width="70%" height={14} borderRadius={4} style={{ marginBottom: 8 }} />
                    <SkeletonBox width="40%" height={12} borderRadius={4} />
                  </View>
                </View>
              )}
            />
          ) : filtered.length === 0 && roomsError ? (
            <ScrollView
              contentContainerStyle={[
                styles.emptyScroll,
                { paddingHorizontal: Math.max(0, horizontalPad - cardGap), paddingBottom: bottomPad },
              ]}
              showsVerticalScrollIndicator={false}
            >
              {ListHeader}
              <View style={styles.emptyBox}>
                <AlertTriangle size={26} color="#F87171" />
                <Text style={styles.emptyTitle}>Could not load live rooms</Text>
                <Text style={styles.emptySub}>{roomsError}</Text>
                <TouchableOpacity
                  style={styles.resetBtn}
                  onPress={() => {
                    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                    void fetchRooms();
                  }}
                >
                  <Text style={styles.resetText}>Retry</Text>
                </TouchableOpacity>
              </View>
            </ScrollView>
          ) : filtered.length === 0 ? (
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
                <Text style={styles.emptyTitle}>No live rooms right now</Text>
                <Text style={styles.emptySub}>Try switching category or language, or start your own live room!</Text>
                <TouchableOpacity
                  style={styles.resetBtn}
                  onPress={() => {
                    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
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
              refreshing={isRoomsLoading}
              onRefresh={fetchRooms}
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
                  isOwner={Boolean(user?.id && item.hostId === user.id)}
                  onPress={() => openRoom(item)}
                  onEdit={() => {
                    setEditingRoom(item);
                    setEditTitle(item.title);
                    setEditCategory(item.category);
                  }}
                  onEnd={() => {
                    void endRoom(item.id).catch((err) => {
                      Alert.alert(
                        'Could not end room',
                        err instanceof Error ? err.message : 'Please try again.',
                      );
                    });
                  }}
                />
              )}
            />
          )}
        </View>
      </View>

      {/* Edit Live Room Modal */}
      <Modal
        visible={Boolean(editingRoom)}
        transparent
        animationType="fade"
        onRequestClose={() => setEditingRoom(null)}
      >
        <View style={styles.modalBackdrop}>
          <View
            style={[
              styles.modalSheet,
              {
                maxWidth: 440,
                paddingHorizontal: horizontalPad,
                paddingBottom: Math.max(insets.bottom + 18, 24),
              },
            ]}
          >
            <View style={styles.modalHandle} />
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Edit Live Room</Text>
              <TouchableOpacity
                onPress={() => setEditingRoom(null)}
                style={styles.modalCloseBtn}
              >
                <X size={15} color="#94A3B8" />
              </TouchableOpacity>
            </View>
            <TextInput
              value={editTitle}
              onChangeText={setEditTitle}
              placeholder="Room title"
              placeholderTextColor="#64748B"
              style={styles.editRoomInput}
            />
            <View style={styles.editCategoryRow}>
              {/* GAMES DISABLED — re-enable in v2: 'Game' category chip hidden */}
              {(['Party', 'Video', 'PK' /* , 'Game' */] as Room['category'][]).map((cat) => (
                <TouchableOpacity
                  key={cat}
                  onPress={() => setEditCategory(cat)}
                  style={[
                    styles.editCatPill,
                    editCategory === cat && styles.editCatPillActive,
                  ]}
                >
                  <Text
                    style={[
                      styles.editCatText,
                      editCategory === cat && { color: '#05060A' },
                    ]}
                  >
                    {cat}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
            <TouchableOpacity
              style={styles.saveRoomBtn}
              onPress={() => {
                if (editingRoom && editTitle.trim()) {
                  void updateRoom(editingRoom.id, {
                    title: editTitle.trim(),
                    category: editCategory,
                  });
                }
                setEditingRoom(null);
              }}
            >
              <Text style={styles.saveRoomBtnText}>Save Changes</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Dedicated Leaderboard Modal (Top Hosts, Top Gifters, Top Families) */}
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
                maxHeight: Math.min(Math.round(height * 0.86), 620),
                paddingHorizontal: horizontalPad,
                paddingBottom: Math.max(insets.bottom + 16, 24),
              },
            ]}
          >
            <View style={styles.modalHandle} />
            <View style={styles.modalHeader}>
              <View style={styles.rowGap}>
                <Trophy size={17} color="#F5D08A" />
                <Text style={styles.modalTitle}>Leaderboard</Text>
              </View>
              <View style={styles.rowGap}>
                {(['daily', 'weekly'] as const).map((period) => (
                  <TouchableOpacity
                    key={period}
                    onPress={() => setLeaderboardPeriod(period)}
                    style={[
                      styles.periodPill,
                      leaderboardPeriod === period && styles.periodPillActive,
                    ]}
                  >
                    <Text
                      style={[
                        styles.periodPillText,
                        leaderboardPeriod === period && { color: '#05060A' },
                      ]}
                    >
                      {period === 'daily' ? 'Daily' : 'Weekly'}
                    </Text>
                  </TouchableOpacity>
                ))}
                <TouchableOpacity
                  onPress={() => setLeaderboardVisible(false)}
                  style={styles.modalCloseBtn}
                  hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                >
                  <X size={15} color="#94A3B8" />
                </TouchableOpacity>
              </View>
            </View>

            <View style={styles.lbTabRow}>
              {[
                { key: 'hosts', label: 'Top Hosts' },
                { key: 'gifters', label: 'Top Gifters' },
                { key: 'families', label: 'Top Families' },
              ].map((t) => {
                const active = leaderboardTab === t.key;
                return (
                  <TouchableOpacity
                    key={t.key}
                    onPress={() => setLeaderboardTab(t.key as 'hosts' | 'gifters' | 'families')}
                    style={[styles.lbTabBtn, active && styles.lbTabBtnActive]}
                  >
                    <Text style={[styles.lbTabText, active && styles.lbTabTextActive]}>
                      {t.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <ScrollView showsVerticalScrollIndicator={false} style={styles.modalScroll}>
              <View style={styles.modalList}>
                {leaderboardTab === 'families' ? (
                  [...rooms]
                    .sort((a, b) => b.listeners - a.listeners)
                    .slice(0, 10)
                    .map((room, idx) => {
                      const rank = idx + 1;
                      const name = room.host || room.title;
                      const rankColor =
                        rank === 1 ? '#F5D08A' : rank === 2 ? '#CBD5E1' : rank === 3 ? '#FDBA74' : '#64748B';
                      const isJoined = familyName === name;
                      return (
                        <TouchableOpacity
                          key={room.id}
                          activeOpacity={0.85}
                          onPress={() => setFamilyName(name)}
                          style={[styles.famRow, isJoined && styles.famRowYou]}
                        >
                          <Text style={[styles.famRank, { color: rankColor }]}>{rank}</Text>
                          <View style={styles.famAvatarWrap}>
                            <AvatarImage
                              uri={room.hostAvatar}
                              fallback={name.charAt(0)}
                              style={styles.famAvatarImg}
                              textStyle={styles.famAvatarText}
                            />
                          </View>
                          <View style={{ flex: 1 }}>
                            <Text style={styles.famName} numberOfLines={1}>{name}</Text>
                            <Text style={styles.famMembers}>{room.listeners} live · {room.lang}</Text>
                          </View>
                          <View style={[styles.famJoinPill, isJoined && styles.famJoinedPill]}>
                            <Text style={[styles.famJoinText, isJoined && { color: '#05060A' }]}>
                              {isJoined ? 'Joined' : 'Join'}
                            </Text>
                          </View>
                        </TouchableOpacity>
                      );
                    })
                ) : leaderboardLoading ? (
                  <Text style={styles.lbEmptyText}>Loading rankings...</Text>
                ) : (leaderboardTab === 'hosts' ? topHosts : topGifters).length === 0 ? (
                  <Text style={styles.lbEmptyText}>No rankings data yet for this period.</Text>
                ) : (
                  (leaderboardTab === 'hosts' ? topHosts : topGifters).map((entry, idx) => {
                    const rank = idx + 1;
                    const rankColor =
                      rank === 1 ? '#F5D08A' : rank === 2 ? '#CBD5E1' : rank === 3 ? '#FDBA74' : '#64748B';
                    return (
                      <TouchableOpacity
                        key={entry.id}
                        activeOpacity={0.85}
                        onPress={() => {
                          setLeaderboardVisible(false);
                          setSelectedUserProfile({
                            userId: entry.id,
                            name: entry.name,
                            avatar: entry.avatar,
                            uid: entry.uid,
                          });
                        }}
                        style={[styles.famRow, rank <= 3 && styles.famRowTop]}
                      >
                        <Text style={[styles.famRank, { color: rankColor }]}>
                          {rank === 1 ? '🥇' : rank === 2 ? '🥈' : rank === 3 ? '🥉' : rank}
                        </Text>
                        <View style={styles.famAvatarWrap}>
                          <AvatarImage
                            uri={entry.avatar}
                            fallback={entry.name.charAt(0)}
                            style={styles.famAvatarImg}
                            textStyle={styles.famAvatarText}
                          />
                        </View>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.famName} numberOfLines={1}>
                            {entry.name} {entry.isVip ? '👑' : ''}
                          </Text>
                          <Text style={styles.famMembers}>ID {entry.uid}</Text>
                        </View>
                        <View style={styles.lbScorePill}>
                          <Text style={styles.lbScoreText}>
                            {entry.score.toLocaleString()} {leaderboardTab === 'hosts' ? '💎' : '🪙'}
                          </Text>
                        </View>
                      </TouchableOpacity>
                    );
                  })
                )}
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

      <UserProfileModal
        visible={!!selectedUserProfile}
        profile={selectedUserProfile}
        onClose={() => setSelectedUserProfile(null)}
      />
      {/* Theme Modal */}
      <ThemeChooserModal
        visible={themeModalVisible}
        onClose={() => setThemeModalVisible(false)}
      />
    </View>
  );
}

function ThemeChooserModal({
  visible,
  onClose,
}: {
  visible: boolean;
  onClose: () => void;
}) {
  const insets = useSafeAreaInsets();
  const { height, width } = useWindowDimensions();
  const isCompact = width < 360;
  const { appTheme, setAppTheme } = useAppStore();

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View style={styles.modalBackdrop}>
        <TouchableOpacity style={StyleSheet.absoluteFillObject} activeOpacity={1} onPress={onClose} />
        <View
          style={[
            styles.modalSheet,
            {
              paddingHorizontal: isCompact ? 16 : 20,
              paddingBottom: Math.max(insets.bottom + 16, 24),
            },
          ]}
        >
          <View style={styles.handle} />

          <Text style={[styles.lbTitle, { marginBottom: 20, marginTop: 10, textAlign: 'center' }]}>Choose App Theme</Text>
          <Text style={{ color: '#94A3B8', textAlign: 'center', marginBottom: 24, fontSize: 13 }}>Change the entire look and feel of the app.</Text>

          <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 16 }}>
            {Object.entries(APP_THEMES).map(([key, themeDef]) => {
              const isActive = appTheme === key;
              return (
                <TouchableOpacity
                  key={key}
                  onPress={() => {
                    setAppTheme(key as any);
                  }}
                  activeOpacity={0.8}
                  style={{
                    width: '45%',
                    backgroundColor: '#11131D',
                    borderRadius: 16,
                    padding: 16,
                    alignItems: 'center',
                    borderWidth: 2,
                    borderColor: isActive ? '#F5D08A' : 'transparent'
                  }}
                >
                  <LinearGradient
                    colors={themeDef.gradient as any}
                    style={{ width: 48, height: 48, borderRadius: 24, marginBottom: 12, borderWidth: 1, borderColor: 'rgba(255,255,255,0.2)' }}
                  />
                  <Text style={{ color: isActive ? '#F5D08A' : '#F8FAFC', fontSize: 13, fontWeight: '700', textAlign: 'center' }}>
                    {themeDef.name}
                  </Text>
                  {isActive && <Text style={{ color: '#F5D08A', fontSize: 12, marginTop: 4 }}>✓ Active</Text>}
                </TouchableOpacity>
              );
            })}
          </View>
        </View>
      </View>
    </Modal>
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
    marginBottom: 12, // Increased bottom margin for breathing room
    gap: 8,
  },
  brandLeft: { flexDirection: 'row', alignItems: 'center', gap: 9, flexShrink: 1, minWidth: 0 },
  brandTitle: { color: '#F8FAFC', fontSize: 21, fontWeight: '800', letterSpacing: -0.5 },
  headerRight: { flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 1, minWidth: 0 }, // Reduced gap between icons
  iconBtn: {
    width: 36, // Slightly larger touch target
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(255,255,255,0.06)', // Glassmorphism translucent background
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.05)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconBtnActive: { backgroundColor: 'rgba(255,255,255,0.12)' },
  coinPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(255,255,255,0.06)', // Glassmorphism
    borderWidth: 1,
    borderColor: 'rgba(245,208,138,0.2)', // Subtle gold border
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: RADIUS.full,
    flexShrink: 1,
    minWidth: 0,
  },
  coinText: { color: '#F8FAFC', fontSize: 12.5, fontWeight: '700', flexShrink: 1 },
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
    width: '100%',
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
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(11, 15, 25, 0.85)', justifyContent: 'flex-end' },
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
  ownerActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 6,
    paddingTop: 6,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.06)',
  },
  ownerActionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingVertical: 5,
    borderRadius: RADIUS.full,
    backgroundColor: 'rgba(245,208,138,0.12)',
    borderWidth: 1,
    borderColor: 'rgba(245,208,138,0.28)',
  },
  ownerEditText: { color: '#F5D08A', fontSize: 10.5, fontWeight: '700' },
  ownerEndBtn: {
    backgroundColor: 'rgba(251,113,133,0.12)',
    borderColor: 'rgba(251,113,133,0.32)',
  },
  ownerEndText: { color: '#FB7185', fontSize: 10.5, fontWeight: '700' },
  editRoomInput: {
    backgroundColor: '#171A26',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
    borderRadius: RADIUS.lg,
    color: '#F8FAFC',
    paddingHorizontal: 14,
    paddingVertical: 11,
    fontSize: 14,
    fontWeight: '600',
  },
  editCategoryRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  editCatPill: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: RADIUS.full,
    backgroundColor: '#171A26',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
  },
  editCatPillActive: {
    backgroundColor: '#F5D08A',
    borderColor: '#F5D08A',
  },
  editCatText: { color: '#CBD5E1', fontSize: 12, fontWeight: '700' },
  saveRoomBtn: {
    backgroundColor: '#F5D08A',
    borderRadius: RADIUS.full,
    paddingVertical: 12,
    alignItems: 'center',
  },
  saveRoomBtnText: { color: '#05060A', fontSize: 14, fontWeight: '800' },
  userSearchStrip: { gap: 8, paddingTop: 8, paddingBottom: 4 },
  userSearchChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#131622',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
    borderRadius: RADIUS.full,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  userSearchAvatar: { width: 28, height: 28, borderRadius: 14 },
  userSearchName: { color: '#F8FAFC', fontSize: 12, fontWeight: '700' },
  userSearchUid: { color: '#94A3B8', fontSize: 10, fontWeight: '600' },
  periodPill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADIUS.full,
    backgroundColor: '#171A26',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
  },
  periodPillActive: { backgroundColor: '#F5D08A', borderColor: '#F5D08A' },
  periodPillText: { color: '#CBD5E1', fontSize: 11, fontWeight: '700' },
  lbTabRow: { flexDirection: 'row', gap: 8, marginBottom: 12 },
  lbTabBtn: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: RADIUS.lg,
    backgroundColor: '#171A26',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.06)',
  },
  lbTabBtnActive: {
    backgroundColor: 'rgba(245,208,138,0.16)',
    borderColor: 'rgba(245,208,138,0.45)',
  },
  lbTabText: { color: '#94A3B8', fontSize: 12, fontWeight: '700' },
  lbTabTextActive: { color: '#F5D08A' },
  lbEmptyText: { color: '#94A3B8', textAlign: 'center', paddingVertical: 28, fontSize: 13 },
  famRowTop: {
    borderColor: 'rgba(245,208,138,0.28)',
    backgroundColor: 'rgba(245,208,138,0.06)',
  },
  lbScorePill: {
    backgroundColor: 'rgba(245,208,138,0.12)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADIUS.full,
  },
  lbScoreText: { color: '#F5D08A', fontSize: 11.5, fontWeight: '800' },
  handle: {
    width: 40,
    height: 4,
    borderRadius: 99,
    backgroundColor: 'rgba(255,255,255,0.2)',
    alignSelf: 'center',
    marginBottom: 14,
  },
  lbTitle: { color: '#F8FAFC', fontSize: 18, fontWeight: '800' },
});
