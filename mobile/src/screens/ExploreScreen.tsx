import React, { useEffect, useMemo, useRef, useState, useCallback } from 'react';
import {
  Animated,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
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
import {
  ChevronRight,
  Coins,
  Crown,
  Flame,
  Mic,
  Palette,
  Search,
  Shuffle,
  Swords,
  Trophy,
  Video,
  X,
  AlertTriangle,
} from 'lucide-react-native';
import { COLORS, GRADIENTS } from '../theme/tokens';
import { useAppStore } from '../store/useAppStore';
import { INDIAN_LANGUAGES } from '../data/catalog';
import { Room } from '../types';
import { RootStackParamList } from '../navigation/RootNavigator';
import { supabase } from '../services/supabase';
import UserProfileModal, { PublicProfileData } from '../components/UserProfileModal';
import { RoyalAvatarFrame } from '../components/RoyalAvatarFrame';
import { formatCompactCoins } from '../utils/format';
import { exploreStyles as styles } from './Explore/styles';
import {
  AvatarImage,
  IndigoMark,
  RoomCard,
  ThemeChooserModal,
} from './Explore/components/ExploreWidgets';

// GAMES DISABLED — re-enable in v2: 'Games' removed from visible tabs
const MODE_TABS = ['Hot', 'Video', 'Voice', 'PK', /* 'Games', */ 'Following'] as const;
type ModeTab = (typeof MODE_TABS)[number] | 'Games';

const LANGUAGE_PILLS = ['All', ...INDIAN_LANGUAGES];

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
  const [matchedUsers, setMatchedUsers] = useState<
    { id: string; uid: number; name: string; avatar: string; city: string; isVip: boolean }[]
  >([]);
  const [selectedUserProfile, setSelectedUserProfile] = useState<PublicProfileData | null>(null);
  const [editingRoom, setEditingRoom] = useState<Room | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editCategory, setEditCategory] = useState<Room['category']>('Party');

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

  const recommendedHosts = useMemo(() => {
    const seen = new Set<string>();
    const list: Room[] = [];
    for (const r of visibleRooms) {
      if (!seen.has(r.host)) {
        seen.add(r.host);
        list.push(r);
      }
      if (list.length >= 8) break;
    }
    return list;
  }, [visibleRooms]);

  const ListHeader = (
    <View style={[styles.listHeader, { paddingHorizontal: cardGap }]}>
      {/* Featured Voice Party Banner */}
      <LinearGradient
        colors={GRADIENTS.purpleBanner}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.heroBanner}
      >
        <View style={styles.heroBannerLeft}>
          <Text style={styles.heroBannerTitle}>Voice Party</Text>
          <Text style={styles.heroBannerSub}>Live · Chat · Gifts · PK</Text>
          <TouchableOpacity
            activeOpacity={0.9}
            accessibilityRole="button"
            accessibilityLabel="Start a live Voice Party room"
            onPress={() => (navigation as unknown as { navigate: (tab: string) => void }).navigate('GoLive')}
          >
            <LinearGradient
              colors={['#FDE68A', '#E5A93C']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={styles.heroGoLiveBtn}
            >
              <Text style={styles.heroGoLiveText}>Go Live ›</Text>
            </LinearGradient>
          </TouchableOpacity>
        </View>
        <View style={styles.heroBannerBadge}>
          <Crown size={28} color={COLORS.goldSoft} />
        </View>
      </LinearGradient>

      {/* 5 Quick-Action Circular Shortcuts */}
      <View style={styles.shortcutRow}>
        {[
          { key: 'voice', label: 'Voice Room', icon: Mic, color: COLORS.goldSoft, onPress: () => setModeTab('Voice') },
          { key: 'video', label: 'Video Live', icon: Video, color: '#C084FC', onPress: () => setModeTab('Video') },
          { key: 'pk', label: 'PK Battle', icon: Swords, color: '#FB7185', onPress: () => setModeTab('PK') },
          { key: 'shuffle', label: 'Quick Join', icon: Shuffle, color: '#34D399', onPress: quickMatch },
          { key: 'ranking', label: 'Ranking', icon: Trophy, color: COLORS.goldSoft, onPress: () => navigation.navigate('Rankings') },
        ].map((item) => {
          const IconComp = item.icon;
          return (
            <TouchableOpacity
              key={item.key}
              activeOpacity={0.85}
              accessibilityRole="button"
              accessibilityLabel={item.label}
              onPress={item.onPress}
              style={styles.shortcutItem}
            >
              <View style={styles.shortcutCircle}>
                <IconComp size={20} color={item.color} />
              </View>
              <Text style={styles.shortcutLabel} numberOfLines={1}>
                {item.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {/* Recommended Hosts Strip */}
      {recommendedHosts.length > 0 ? (
        <View>
          <View style={styles.sectionHeaderRow}>
            <View style={styles.sectionTitleRow}>
              <Flame size={15} color="#FB923C" />
              <Text style={styles.sectionTitle}>Recommended Hosts</Text>
            </View>
          </View>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.hostsStrip}
          >
            {recommendedHosts.map((r) => (
              <TouchableOpacity
                key={r.id}
                activeOpacity={0.86}
                onPress={() => openRoom(r)}
                style={styles.hostStripItem}
              >
                <RoyalAvatarFrame size={44} variant="gold" showCrown={false} showLaurels>
                  <AvatarImage
                    uri={r.hostAvatar}
                    fallback={r.host.charAt(0)}
                    style={styles.hostStripImg}
                    textStyle={styles.hostStripInitial}
                  />
                </RoyalAvatarFrame>
                <Text style={styles.hostStripName} numberOfLines={1}>
                  {r.host}
                </Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
        </View>
      ) : null}

      {/* Featured PK Battle Card */}
      <TouchableOpacity
        activeOpacity={0.88}
        accessibilityRole="button"
        accessibilityLabel="View live PK Battles"
        onPress={() => setModeTab('PK')}
      >
        <LinearGradient
          colors={GRADIENTS.burgundyCard}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 0 }}
          style={styles.pkBannerCard}
        >
          <View style={styles.pkBannerLeft}>
            <View style={styles.pkBannerIcon}>
              <Swords size={18} color={COLORS.goldSoft} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.pkBannerTitle}>PK Battle Live</Text>
              <Text style={styles.pkBannerSub}>Hot PKs Happening Now!</Text>
            </View>
          </View>
          <ChevronRight size={18} color={COLORS.goldSoft} />
        </LinearGradient>
      </TouchableOpacity>

      {/* Trending Rooms Section Header */}
      <View style={styles.sectionHeaderRow}>
        <View style={styles.sectionTitleRow}>
          <Flame size={15} color="#FB923C" />
          <Text style={styles.sectionTitle}>Trending Rooms</Text>
        </View>
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel="See all trending rooms"
          onPress={() => {
            setModeTab('Hot');
            setActiveLanguage('All');
          }}
        >
          <Text style={styles.seeAllText}>See All ›</Text>
        </TouchableOpacity>
      </View>
    </View>
  );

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
              accessibilityRole="button"
              accessibilityLabel="Open My Wallet"
              onPress={() => navigation.navigate('WalletRecharge')}
            >
              <Coins size={13} color="#F5D08A" />
              <Text style={styles.coinText} numberOfLines={1}>
                {formatCompactCoins(user?.coins ?? 5000)}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.iconBtn}
              activeOpacity={0.85}
              onPress={() => navigation.navigate('Rankings')}
              accessibilityRole="button"
              accessibilityLabel="Open Rankings"
            >
              <Trophy size={15} color={COLORS.goldSoft} />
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
