import React, { useEffect, useState } from 'react';
import {
  createNavigationContainerRef,
  getStateFromPath,
  LinkingOptions,
  NavigationContainer,
  useNavigation,
} from '@react-navigation/native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { createNativeStackNavigator, NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  Text,
  View,
  Modal,
  TouchableOpacity,
  TextInput,
  ScrollView,
  KeyboardAvoidingView,
  Linking,
  Platform,
  StyleSheet,
  useWindowDimensions,
  ActivityIndicator,
} from 'react-native';
import AppDialog, { AppDialogConfig } from '../components/AppDialog';
import CachedImage from '../components/CachedImage';
import { LinearGradient } from '../components/LinearGradient';
import {
  PartyPopper,
  Sparkles,
  Plus,
  MessageCircle,
  User,
  Radio,
  Swords,
  Gamepad2,
  Mic,
  Video,
  Shield,
  ImageIcon,
  ArrowRight,
  Phone,
  PhoneOff,
} from 'lucide-react-native';
import { RADIUS } from '../theme/tokens';
import AuthScreen from '../screens/AuthScreen';
import ExploreScreen from '../screens/ExploreScreen';
import VoiceRoomScreen from '../screens/VoiceRoomScreen';
import WalletScreen from '../screens/WalletScreen';
import MomentsScreen from '../screens/MomentsScreen';
import ChatScreen from '../screens/ChatScreen';
import NotFoundScreen from '../screens/NotFoundScreen';
import BootSplash from '../components/BootSplash';
import { GoLivePayload } from '../components/GoLiveModal';
import { INDIAN_LANGUAGES } from '../data/catalog';
import { useAppStore } from '../store/useAppStore';
import { AppLanguage, RoomCategory, VideoLayoutMode } from '../types';
import { isUuid, sendCallBroadcast, supabase } from '../services/supabase';
import { connectSocketWithAuth, getSocket } from '../services/socket';
import { startIncomingRingtone, stopIncomingRingtone } from '../services/ringtone';

export const navigationRef = createNavigationContainerRef<RootStackParamList>();

export type RootStackParamList = {
  Auth: undefined;
  MainTabs: undefined;
  VoiceRoom: {
    roomId: string;
    title: string;
    seatCount?: number;
    hostName?: string;
    category?: RoomCategory;
    videoLayout?: VideoLayoutMode;
  };
  NotFound: undefined;
};

const isCallbackDeepLink = (url: string | null | undefined) =>
  Boolean(url && (url.includes('payment/callback') || url.includes('auth/callback')));

const linking: LinkingOptions<RootStackParamList> = {
  prefixes: ['indigo://', 'com.lushsoftware.indigo://', 'https://indigo.live'],
  async getInitialURL() {
    const url = await Linking.getInitialURL();
    if (isCallbackDeepLink(url)) return null;
    return url;
  },
  subscribe(listener) {
    const sub = Linking.addEventListener('url', ({ url }) => {
      if (isCallbackDeepLink(url)) return;
      listener(url);
    });
    return () => sub.remove();
  },
  config: {
    screens: {
      Auth: 'auth',
      MainTabs: 'app',
      VoiceRoom: 'room/:roomId',
      NotFound: '*',
    },
  },
  getStateFromPath(path, options) {
    if (path.replace(/^\//, '').startsWith('auth/callback')) {
      return getStateFromPath('auth', options);
    }
    return getStateFromPath(path, options);
  },
};

const COVER_OPTIONS = [
  { label: 'Lounge', uri: 'https://picsum.photos/seed/indigo-studio-lounge/900/540' },
  { label: 'Karaoke', uri: 'https://picsum.photos/seed/indigo-studio-karaoke/900/540' },
  { label: 'Arena', uri: 'https://picsum.photos/seed/indigo-studio-arena/900/540' },
  { label: 'Night', uri: 'https://picsum.photos/seed/indigo-studio-night/900/540' },
] as const;

const ROOM_MODES = [
  { key: 'Video', label: 'Video Live', sub: 'Solo or 4-cam stage', icon: Video },
  { key: 'Party', label: 'Voice Party', sub: 'Open mic hangout', icon: Radio },
  { key: 'PK', label: 'PK Arena', sub: 'Head-to-head battle', icon: Swords },
  // GAMES DISABLED — v1 launch scope (re-enable in v2)
  // { key: 'Game', label: 'Game Room', sub: 'Ludo & Greedy', icon: Gamepad2 },
] as const;

const SEAT_OPTIONS = [8, 12, 15, 30] as const;
const VIDEO_LAYOUT_OPTIONS = [
  { key: 'solo', label: 'Solo Cam' },
  { key: 'grid', label: '4-Cam Grid' },
] as const;

const Tab = createBottomTabNavigator();
const Stack = createNativeStackNavigator<RootStackParamList>();

function GoLiveLauncher() {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const { user, createRoom } = useAppStore();
  const isCompact = width < 360;
  const isShort = height < 660;

  const [title, setTitle] = useState('Midnight Music & Chill');
  const [category, setCategory] = useState<RoomCategory>('Party');
  const [videoLayout, setVideoLayout] = useState<VideoLayoutMode>('grid');
  const [language, setLanguage] = useState<AppLanguage>(
    (user?.language as AppLanguage) || 'Hindi',
  );
  const [seatCount, setSeatCount] = useState<number>(12);
  const [coverIdx, setCoverIdx] = useState(0);
  const [isFamilyOnly, setIsFamilyOnly] = useState(false);
  const [isCreating, setIsCreating] = useState(false);
  const [dialog, setDialog] = useState<AppDialogConfig | null>(null);

  const launchRoom = async ({
    title: roomTitle,
    category: roomCat,
    videoLayout: roomVideoLayout,
    language: roomLang,
    seatCount: seats,
    isFamilyOnly: familyOnly,
    coverImage,
  }: Omit<GoLivePayload, 'roomId'>) => {
    if (isCreating) return;
    setIsCreating(true);
    try {
      const hostName = user?.name || 'You';
      const hostAvatar = user?.avatar || 'https://i.pravatar.cc/120?u=indigo-you';
      const created = await createRoom({
        title: roomTitle,
        lang: roomLang,
        host: hostName,
        listeners: 1,
        category: roomCat,
        videoLayout: roomVideoLayout,
        maxSeats: seats,
        seatCount: seats,
        isFamilyOnly: familyOnly,
        coverImage: coverImage || COVER_OPTIONS[0].uri,
        hostAvatar,
        speakerAvatars: [hostAvatar],
      });
      navigation.navigate('VoiceRoom', {
        roomId: created.id,
        title: created.title,
        seatCount: created.maxSeats ?? seats,
        hostName: created.host,
        category: created.category,
        videoLayout: created.videoLayout ?? roomVideoLayout,
      });
    } catch (err) {
      setDialog({
        title: 'Could Not Start Room',
        message: err instanceof Error ? err.message : 'Unable to start live room right now.',
        tone: 'danger',
        confirmLabel: 'OK',
      });
    } finally {
      setIsCreating(false);
    }
  };

  const handleGoLive = () => {
    void launchRoom({
      title: title.trim() || 'Midnight Music & Chill',
      category,
      videoLayout: category === 'Video' ? videoLayout : undefined,
      language,
      seatCount: category === 'Video' ? 6 : seatCount,
      isFamilyOnly,
      coverImage: COVER_OPTIONS[coverIdx].uri,
    });
  };

  return (
    <KeyboardAvoidingView
      style={styles.studioScreen}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[
          styles.studioScroll,
          {
            paddingHorizontal: isCompact ? 14 : 18,
            paddingTop: Math.max(insets.top + 14, 24),
            paddingBottom: Math.max(insets.bottom + 24, 30),
          },
        ]}
      >
        <View style={styles.studioHeader}>
          <Text style={styles.studioTitle}>Go Live</Text>
          <Text style={styles.studioSub}>Set up your room and start in one tap</Text>
        </View>

        {/* Live Room Preview Card */}
        <View style={[styles.previewCard, isShort && { height: 150 }]}>
          <CachedImage
            source={COVER_OPTIONS[coverIdx].uri}
            style={StyleSheet.absoluteFillObject}
            contentFit="cover"
          />
          <LinearGradient
            colors={['rgba(5,6,10,0.3)', 'rgba(5,6,10,0.92)']}
            style={StyleSheet.absoluteFillObject}
          />

          <View style={styles.previewTop}>
            <View style={styles.hostPill}>
              <CachedImage
                source={user?.avatar || 'https://i.pravatar.cc/120?u=indigo-you'}
                style={styles.hostAvatar}
                contentFit="cover"
              />
              <Text style={styles.hostName}>{user?.name || 'DJ Sir'}</Text>
            </View>

            <TouchableOpacity
              onPress={() => setCoverIdx((i) => (i + 1) % COVER_OPTIONS.length)}
              style={styles.coverSwitchBtn}
            >
              <ImageIcon size={12} color="#F8FAFC" />
              <Text style={styles.coverSwitchText}>
                {COVER_OPTIONS[coverIdx].label}
              </Text>
            </TouchableOpacity>
          </View>

          <View style={styles.previewBottom}>
            <Text style={styles.inputLabel}>Room title</Text>
            <TextInput
              value={title}
              onChangeText={setTitle}
              placeholder="Give your room a name"
              placeholderTextColor="#94A3B8"
              maxLength={40}
              style={styles.titleInput}
            />
          </View>
        </View>

        {/* Room Mode */}
        <View style={styles.section}>
          <Text style={styles.sectionLabel}>Room mode</Text>
          <View style={styles.modeGrid}>
            {ROOM_MODES.map((m) => {
              const active = category === m.key;
              return (
                <TouchableOpacity
                  key={m.key}
                  activeOpacity={0.86}
                  onPress={() => setCategory(m.key)}
                  style={[styles.modeCard, active && styles.modeCardActive]}
                >
                  <m.icon size={18} color={active ? '#05060A' : '#CBD5E1'} />
                  <Text style={[styles.modeTitle, active && styles.modeTitleActive]}>
                    {m.label}
                  </Text>
                  <Text style={[styles.modeSub, active && styles.modeSubActive]} numberOfLines={1}>
                    {m.sub}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>

        {/* Camera Layout or Mic Seats */}
        {category === 'Video' ? (
          <View style={styles.section}>
            <Text style={styles.sectionLabel}>Camera layout</Text>
            <View style={styles.seatRow}>
              {VIDEO_LAYOUT_OPTIONS.map((opt) => {
                const active = videoLayout === opt.key;
                return (
                  <TouchableOpacity
                    key={opt.key}
                    onPress={() => setVideoLayout(opt.key)}
                    style={[styles.seatChip, active && styles.seatChipActive]}
                  >
                    <Video size={13} color={active ? '#05060A' : '#94A3B8'} />
                    <Text style={[styles.seatText, active && styles.seatTextActive]}>
                      {opt.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>
        ) : (
          <View style={styles.section}>
            <Text style={styles.sectionLabel}>Mic seats</Text>
            <View style={styles.seatRow}>
              {SEAT_OPTIONS.map((count) => {
                const active = seatCount === count;
                return (
                  <TouchableOpacity
                    key={count}
                    onPress={() => setSeatCount(count)}
                    style={[styles.seatChip, active && styles.seatChipActive]}
                  >
                    <Mic size={13} color={active ? '#05060A' : '#94A3B8'} />
                    <Text style={[styles.seatText, active && styles.seatTextActive]}>
                      {count}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>
        )}

        {/* Language */}
        <View style={styles.section}>
          <Text style={styles.sectionLabel}>Language</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.langRow}>
            {INDIAN_LANGUAGES.map((lang) => {
              const active = language === lang;
              return (
                <TouchableOpacity
                  key={lang}
                  onPress={() => setLanguage(lang)}
                  style={[styles.langChip, active && styles.langChipActive]}
                >
                  <Text style={[styles.langText, active && styles.langTextActive]}>
                    {lang}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        </View>

        {/* Privacy Toggle */}
        <TouchableOpacity
          onPress={() => setIsFamilyOnly((v) => !v)}
          style={[styles.accessRow, isFamilyOnly && styles.accessRowActive]}
          activeOpacity={0.85}
        >
          <View style={styles.accessLeft}>
            <Shield size={15} color={isFamilyOnly ? '#F5D08A' : '#94A3B8'} />
            <Text style={[styles.accessText, isFamilyOnly && { color: '#F5D08A' }]}>
              {isFamilyOnly ? 'Family members only' : 'Open to everyone'}
            </Text>
          </View>
          <Text style={styles.accessHint}>{isFamilyOnly ? 'Private' : 'Public'}</Text>
        </TouchableOpacity>

        {/* Primary Go Live CTA */}
        <TouchableOpacity activeOpacity={0.9} onPress={handleGoLive} disabled={isCreating} style={{ marginTop: 4 }}>
          <LinearGradient
            colors={['#FDE68A', '#E5A93C']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
            style={styles.goLiveBtn}
          >
            {isCreating ? (
              <ActivityIndicator size="small" color="#05060A" />
            ) : (
              <>
                <Text style={styles.goLiveBtnText}>Start Live Room</Text>
                <ArrowRight size={17} color="#05060A" />
              </>
            )}
          </LinearGradient>
        </TouchableOpacity>
      </ScrollView>
      <AppDialog dialog={dialog} onClose={() => setDialog(null)} />
    </KeyboardAvoidingView>
  );
}

function MainTabs() {
  const insets = useSafeAreaInsets();
  const unreadDmCount = useAppStore((s) => s.unreadDmCount);
  const bottomPad = Math.max(insets.bottom, 8);

  return (
    <Tab.Navigator
      screenOptions={{
        headerShown: false,
        tabBarStyle: {
          backgroundColor: '#05060A',
          borderTopColor: 'rgba(255,255,255,0.07)',
          borderTopWidth: 0.8,
          height: 58 + bottomPad,
          paddingBottom: bottomPad,
          paddingTop: 6,
        },
        tabBarActiveTintColor: '#F5D08A',
        tabBarInactiveTintColor: '#64748B',
        tabBarLabelStyle: { fontSize: 11, fontWeight: '600' },
      }}
    >
      <Tab.Screen
        name="Party"
        component={ExploreScreen}
        options={{ tabBarIcon: ({ color, size }) => <PartyPopper color={color} size={size - 1} /> }}
      />
      <Tab.Screen
        name="Moments"
        component={MomentsScreen}
        options={{ tabBarIcon: ({ color, size }) => <Sparkles color={color} size={size - 1} /> }}
      />
      <Tab.Screen
        name="GoLive"
        options={{
          tabBarLabel: () => null,
          tabBarIcon: () => (
            <LinearGradient
              colors={['#FDE68A', '#E5A93C']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.centerPlus}
            >
              <Plus size={23} color="#05060A" strokeWidth={2.6} />
            </LinearGradient>
          ),
        }}
      >
        {() => <GoLiveLauncher />}
      </Tab.Screen>
      <Tab.Screen
        name="Chat"
        component={ChatScreen}
        options={{
          tabBarBadge: unreadDmCount > 0 ? unreadDmCount : undefined,
          tabBarIcon: ({ color, size }) => <MessageCircle color={color} size={size - 1} />,
        }}
      />
      <Tab.Screen
        name="Me"
        component={WalletScreen}
        options={{ tabBarIcon: ({ color, size }) => <User color={color} size={size - 1} /> }}
      />
    </Tab.Navigator>
  );
}

export default function RootNavigator() {
  const user = useAppStore((s) => s.user);
  const userId = user?.id;
  const dmBanner = useAppStore((s) => s.dmBanner);
  const incomingCall = useAppStore((s) => s.incomingCall);
  const setDmBanner = useAppStore((s) => s.setDmBanner);
  const setIncomingCall = useAppStore((s) => s.setIncomingCall);
  const setActiveCallSession = useAppStore((s) => s.setActiveCallSession);

  const [hasHydrated, setHasHydrated] = useState(false);

  useEffect(() => {
    const unsub = useAppStore.persist?.onFinishHydration?.(() => {
      setHasHydrated(true);
    });
    if (useAppStore.persist?.hasHydrated?.()) {
      setHasHydrated(true);
    } else {
      const timer = setTimeout(() => setHasHydrated(true), 300);
      return () => {
        clearTimeout(timer);
        unsub?.();
      };
    }
    return () => unsub?.();
  }, []);

  useEffect(() => {
    if (!userId) return;
    let active = true;
    const socket = getSocket();

    const onIncomingCall = (payload: {
      callRoomId: string;
      callerUserId: string;
      callerName: string;
      callerAvatar?: string;
      mode: 'voice' | 'video';
    }) => {
      if (!active || !payload?.callRoomId) return;
      startIncomingRingtone();
      setIncomingCall({
        callRoomId: payload.callRoomId,
        callerUserId: payload.callerUserId,
        callerName: payload.callerName || 'Indigo User',
        callerAvatar: payload.callerAvatar || '',
        mode: payload.mode === 'video' ? 'video' : 'voice',
      });
    };

    const onCallCleared = (payload: { callRoomId?: string }) => {
      const current = useAppStore.getState().incomingCall;
      if (current && (!payload?.callRoomId || current.callRoomId === payload.callRoomId)) {
        stopIncomingRingtone();
        setIncomingCall(null);
      }
    };

    const onCallAccepted = (payload: { callRoomId?: string }) => {
      if (payload?.callRoomId) {
        useAppStore.getState().setCallStatusEvent({
          callRoomId: payload.callRoomId,
          status: 'accepted',
          at: Date.now(),
        });
      }
    };

    const onCallRejected = (payload: { callRoomId?: string }) => {
      onCallCleared(payload);
      if (payload?.callRoomId) {
        useAppStore.getState().setCallStatusEvent({
          callRoomId: payload.callRoomId,
          status: 'rejected',
          at: Date.now(),
        });
      }
    };

    const onCallEnded = (payload: { callRoomId?: string }) => {
      onCallCleared(payload);
      if (payload?.callRoomId) {
        useAppStore.getState().setCallStatusEvent({
          callRoomId: payload.callRoomId,
          status: 'ended',
          at: Date.now(),
        });
      }
    };

    socket.on('call:incoming', onIncomingCall);
    socket.on('call:accepted', onCallAccepted);
    socket.on('call:ended', onCallEnded);
    socket.on('call:rejected', onCallRejected);
    void connectSocketWithAuth();

    const callChannel =
      supabase && isUuid(userId)
        ? supabase
            .channel(`user-call-${userId}`)
            .on('broadcast', { event: 'call:incoming' }, ({ payload }) => {
              onIncomingCall(payload as Parameters<typeof onIncomingCall>[0]);
            })
            .on('broadcast', { event: 'call:accepted' }, ({ payload }) => {
              onCallAccepted(payload as { callRoomId?: string });
            })
            .on('broadcast', { event: 'call:rejected' }, ({ payload }) => {
              onCallRejected(payload as { callRoomId?: string });
            })
            .on('broadcast', { event: 'call:ended' }, ({ payload }) => {
              onCallEnded(payload as { callRoomId?: string });
            })
            .on('broadcast', { event: 'call:video-request' }, ({ payload }) => {
              const p = payload as { callRoomId?: string };
              if (p?.callRoomId) {
                useAppStore.getState().setCallStatusEvent({
                  callRoomId: p.callRoomId,
                  status: 'video_request',
                  at: Date.now(),
                });
              }
            })
            .on('broadcast', { event: 'call:video-response' }, ({ payload }) => {
              const p = payload as { callRoomId?: string; accepted?: boolean };
              if (p?.callRoomId) {
                useAppStore.getState().setCallStatusEvent({
                  callRoomId: p.callRoomId,
                  status: p.accepted ? 'video_accepted' : 'video_declined',
                  at: Date.now(),
                });
              }
            })
            .subscribe()
        : null;

    return () => {
      active = false;
      stopIncomingRingtone();
      socket.off('call:incoming', onIncomingCall);
      socket.off('call:accepted', onCallAccepted);
      socket.off('call:ended', onCallEnded);
      socket.off('call:rejected', onCallRejected);
      if (callChannel) void supabase?.removeChannel(callChannel);
    };
  }, [userId, setIncomingCall]);

  useEffect(() => {
    if (!supabase) return;

    let roomsFetchTimer: ReturnType<typeof setTimeout> | null = null;
    const roomsChannel = supabase
      .channel('realtime-rooms')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'rooms' }, (payload) => {
        if (payload.eventType === 'UPDATE') {
           // Skip refetching immediately for pure listener count updates to avoid spam.
           // A debounce handles the rest.
        }
        if (roomsFetchTimer) clearTimeout(roomsFetchTimer);
        roomsFetchTimer = setTimeout(() => {
          void useAppStore.getState().fetchRooms();
        }, 2000);
      })
      .subscribe();

    const isUuidUser =
      userId && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(userId);

    let dmTimer: ReturnType<typeof setTimeout> | null = null;
    const dmChannel = isUuidUser
      ? supabase
          .channel(`realtime-global-dm-${userId}`)
          .on(
            'postgres_changes',
            { event: 'INSERT', schema: 'public', table: 'dm_messages' },
            (payload) => {
              const row = payload.new as {
                sender_id?: string;
                receiver_id?: string;
                text?: string;
              } | null;
              if (!row || row.receiver_id !== userId) return;
              const state = useAppStore.getState();
              state.setUnreadDmCount(state.unreadDmCount + 1);
              state.setDmBanner({
                senderId: row.sender_id || '',
                senderName: 'New Message',
                text: String(row.text || 'Sent you a message'),
              });
              if (dmTimer) clearTimeout(dmTimer);
              dmTimer = setTimeout(() => {
                useAppStore.getState().setDmBanner(null);
              }, 4200);
            },
          )
          .subscribe()
      : null;

    return () => {
      if (roomsFetchTimer) clearTimeout(roomsFetchTimer);
      if (dmTimer) clearTimeout(dmTimer);
      void supabase?.removeChannel(roomsChannel);
      if (dmChannel) void supabase?.removeChannel(dmChannel);
    };
  }, [userId]);

  const openChatFromBanner = () => {
    setDmBanner(null);
    if (navigationRef.isReady()) {
      (navigationRef as unknown as { navigate: (name: string, params?: object) => void }).navigate(
        'MainTabs',
        { screen: 'Chat' },
      );
    }
  };

  const acceptIncomingCall = () => {
    stopIncomingRingtone();
    if (!incomingCall) return;
    const accepted = incomingCall;
    getSocket().emit('call:accept', {
      callRoomId: accepted.callRoomId,
      callerUserId: accepted.callerUserId,
    });
    void sendCallBroadcast(accepted.callerUserId, 'call:accepted', {
      callRoomId: accepted.callRoomId,
    });
    setIncomingCall(null);
    useAppStore.getState().setCallStatusEvent(null);
    useAppStore.getState().setActiveCallSession({
      callRoomId: accepted.callRoomId,
      partnerId: accepted.callerUserId,
      partnerName: accepted.callerName,
      partnerAvatar: accepted.callerAvatar,
      mode: accepted.mode,
    });
    if (navigationRef.isReady()) {
      (navigationRef as unknown as { navigate: (name: string, params?: object) => void }).navigate(
        'MainTabs',
        { screen: 'Chat' },
      );
    }
  };

  const declineIncomingCall = () => {
    stopIncomingRingtone();
    if (!incomingCall) return;
    getSocket().emit('call:reject', {
      callRoomId: incomingCall.callRoomId,
      targetUserId: incomingCall.callerUserId,
    });
    void sendCallBroadcast(incomingCall.callerUserId, 'call:rejected', {
      callRoomId: incomingCall.callRoomId,
    });
    setIncomingCall(null);
  };

  if (!hasHydrated) {
    return (
      <View style={{ flex: 1, backgroundColor: '#05060A', justifyContent: 'center', alignItems: 'center' }}>
        <BootSplash />
      </View>
    );
  }

  return (
    <View style={{ flex: 1 }}>
      <NavigationContainer ref={navigationRef} linking={linking}>
        <Stack.Navigator screenOptions={{ headerShown: false }}>
          {!user ? (
            <Stack.Screen name="Auth" component={AuthScreen} />
          ) : (
            <>
              <Stack.Screen name="MainTabs" component={MainTabs} />
              <Stack.Screen name="VoiceRoom" component={VoiceRoomScreen} />
              <Stack.Screen name="NotFound" component={NotFoundScreen} />
            </>
          )}
        </Stack.Navigator>
      </NavigationContainer>

      {dmBanner ? (
        <TouchableOpacity
          activeOpacity={0.92}
          onPress={openChatFromBanner}
          style={styles.dmToastBanner}
        >
          <View style={styles.dmToastIcon}>
            <MessageCircle size={16} color="#05060A" />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.dmToastTitle} numberOfLines={1}>
              {dmBanner.senderName}
            </Text>
            <Text style={styles.dmToastBody} numberOfLines={1}>
              {dmBanner.text}
            </Text>
          </View>
          <Text style={styles.dmToastAction}>View</Text>
        </TouchableOpacity>
      ) : null}

      {incomingCall ? (
        <View style={[StyleSheet.absoluteFillObject, styles.incomingCallBackdrop, { zIndex: 99999, elevation: 99999 }]}>
          <View style={styles.incomingCallCard}>
            <View style={styles.incomingCallIconWrap}>
              {incomingCall?.mode === 'video' ? (
                <Video size={26} color="#F5D08A" />
              ) : (
                <Phone size={26} color="#34D399" />
              )}
            </View>
            <Text style={styles.incomingCallType}>
              {incomingCall?.mode === 'video' ? 'Incoming Video Call' : 'Incoming Voice Call'}
            </Text>
            <Text style={styles.incomingCallName} numberOfLines={1}>
              {incomingCall?.callerName || 'Indigo User'}
            </Text>
            <View style={styles.incomingCallActions}>
              <TouchableOpacity
                onPress={declineIncomingCall}
                style={[styles.incomingCallBtn, styles.incomingDeclineBtn]}
              >
                <PhoneOff size={18} color="#FFFFFF" />
                <Text style={styles.incomingCallBtnText}>Decline</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={acceptIncomingCall}
                style={[styles.incomingCallBtn, styles.incomingAcceptBtn]}
              >
                {incomingCall?.mode === 'video' ? (
                  <Video size={18} color="#05060A" />
                ) : (
                  <Phone size={18} color="#05060A" />
                )}
                <Text style={[styles.incomingCallBtnText, { color: '#05060A' }]}>Accept</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  centerPlus: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
    borderWidth: 2,
    borderColor: '#05060A',
  },
  studioScreen: { flex: 1, backgroundColor: '#05060A' },
  studioScroll: {
    width: '100%',
    maxWidth: 540,
    alignSelf: 'center',
    gap: 18,
  },
  studioHeader: { gap: 3 },
  studioTitle: { color: '#F8FAFC', fontSize: 24, fontWeight: '800', letterSpacing: -0.5 },
  studioSub: { color: '#94A3B8', fontSize: 13 },
  previewCard: {
    height: 176,
    borderRadius: 20,
    overflow: 'hidden',
    padding: 15,
    justifyContent: 'space-between',
    backgroundColor: '#11131D',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
  },
  previewTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  hostPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: 'rgba(5,6,10,0.68)',
    paddingHorizontal: 9,
    paddingVertical: 4.5,
    borderRadius: RADIUS.full,
  },
  hostAvatar: { width: 22, height: 22, borderRadius: 11 },
  hostName: { color: '#F8FAFC', fontSize: 12, fontWeight: '700' },
  coverSwitchBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(5,6,10,0.72)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADIUS.full,
  },
  coverSwitchText: { color: '#F8FAFC', fontSize: 11.5, fontWeight: '600' },
  previewBottom: { gap: 4 },
  inputLabel: { color: '#CBD5E1', fontSize: 11, fontWeight: '600' },
  titleInput: {
    color: '#F8FAFC',
    fontSize: 18,
    fontWeight: '700',
    paddingVertical: 4,
    paddingHorizontal: 0,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(245,208,138,0.4)',
  },
  section: { gap: 9 },
  sectionLabel: { color: '#94A3B8', fontSize: 12.5, fontWeight: '600' },
  modeGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 9 },
  modeCard: {
    width: '48.6%',
    backgroundColor: '#11131D',
    borderRadius: 16,
    paddingVertical: 13,
    paddingHorizontal: 10,
    alignItems: 'center',
    gap: 4,
  },
  modeCardActive: { backgroundColor: '#F5D08A' },
  modeTitle: { color: '#F8FAFC', fontSize: 12.5, fontWeight: '700', marginTop: 2 },
  modeTitleActive: { color: '#05060A' },
  modeSub: { color: '#64748B', fontSize: 10.5 },
  modeSubActive: { color: 'rgba(5,6,10,0.72)' },
  seatRow: { flexDirection: 'row', gap: 9 },
  seatChip: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    backgroundColor: '#11131D',
    paddingVertical: 11,
    borderRadius: 14,
  },
  seatChipActive: { backgroundColor: '#F5D08A' },
  seatText: { color: '#94A3B8', fontSize: 13, fontWeight: '700' },
  seatTextActive: { color: '#05060A', fontWeight: '800' },
  langRow: { gap: 8 },
  langChip: {
    backgroundColor: '#11131D',
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: RADIUS.full,
  },
  langChipActive: { backgroundColor: '#F5D08A' },
  langText: { color: '#94A3B8', fontSize: 12, fontWeight: '600' },
  langTextActive: { color: '#05060A', fontWeight: '700' },
  accessRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#11131D',
    paddingHorizontal: 14,
    paddingVertical: 13,
    borderRadius: 14,
  },
  accessRowActive: { backgroundColor: 'rgba(245,208,138,0.12)' },
  accessLeft: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  accessText: { color: '#CBD5E1', fontSize: 13, fontWeight: '600' },
  accessHint: { color: '#64748B', fontSize: 12, fontWeight: '600' },
  goLiveBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 15,
    borderRadius: RADIUS.full,
  },
  goLiveBtnText: { color: '#05060A', fontSize: 15, fontWeight: '800' },
  dmToastBanner: {
    position: 'absolute',
    top: 48,
    left: 16,
    right: 16,
    maxWidth: 460,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#131622',
    borderWidth: 1,
    borderColor: 'rgba(245,208,138,0.45)',
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 11,
    zIndex: 9999,
    elevation: 10,
  },
  dmToastIcon: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#F5D08A',
    alignItems: 'center',
    justifyContent: 'center',
  },
  dmToastTitle: { color: '#F8FAFC', fontSize: 13, fontWeight: '800' },
  dmToastBody: { color: '#CBD5E1', fontSize: 12, marginTop: 1 },
  dmToastAction: { color: '#F5D08A', fontSize: 12, fontWeight: '800' },
  incomingCallBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(5,6,10,0.82)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  incomingCallCard: {
    width: '100%',
    maxWidth: 340,
    backgroundColor: '#11131D',
    borderRadius: 24,
    borderWidth: 1,
    borderColor: 'rgba(245,208,138,0.32)',
    padding: 24,
    alignItems: 'center',
    gap: 10,
  },
  incomingCallIconWrap: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: 'rgba(245,208,138,0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  incomingCallType: { color: '#94A3B8', fontSize: 12, fontWeight: '700', letterSpacing: 0.4 },
  incomingCallName: { color: '#F8FAFC', fontSize: 20, fontWeight: '800' },
  incomingCallActions: {
    flexDirection: 'row',
    gap: 12,
    width: '100%',
    marginTop: 12,
  },
  incomingCallBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 13,
    borderRadius: RADIUS.full,
  },
  incomingDeclineBtn: { backgroundColor: '#EF4444' },
  incomingAcceptBtn: { backgroundColor: '#34D399' },
  incomingCallBtnText: { color: '#FFFFFF', fontSize: 14, fontWeight: '800' },
});
