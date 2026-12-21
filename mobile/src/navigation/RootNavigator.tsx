import React, { useEffect, useState } from 'react';
import {
  createNavigationContainerRef,
  getStateFromPath,
  LinkingOptions,
  NavigationContainer,
} from '@react-navigation/native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  Text,
  View,
  TouchableOpacity,
  Linking,
  StyleSheet,
} from 'react-native';
import { FeatureErrorBoundary, withFeatureBoundary } from '../components/FeatureErrorBoundary';
import { LinearGradient } from '../components/LinearGradient';
import { FEATURES } from '../config/features';
import {
  PartyPopper,
  Sparkles,
  Plus,
  MessageCircle,
  User,
  Video,
  Phone,
  PhoneOff,
} from 'lucide-react-native';
import { COLORS, GRADIENTS, RADIUS, SIZES } from '../theme/tokens';
import AuthScreen from '../screens/AuthScreen';
import ExploreScreen from '../screens/ExploreScreen';
import VoiceRoomScreen from '../screens/VoiceRoomScreen';
import WalletScreen from '../screens/WalletScreen';
import MomentsScreen from '../screens/MomentsScreen';
import ChatScreen from '../screens/ChatScreen';
import NotFoundScreen from '../screens/NotFoundScreen';
import RankingsScreen from '../screens/RankingsScreen';
import WalletRechargeScreen from '../screens/WalletRechargeScreen';
import GiftsStoreScreen from '../screens/GiftsStoreScreen';
import SettingsScreen from '../screens/SettingsScreen';
import GoLiveLauncher from '../screens/GoLiveLauncher';
import BootSplash from '../components/BootSplash';
import { useAppStore } from '../store/useAppStore';
import { RoomCategory, VideoLayoutMode } from '../types';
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
    notice?: string;
  };
  Rankings: undefined;
  WalletRecharge: undefined;
  GiftsStore: undefined;
  Settings: undefined;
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

const Tab = createBottomTabNavigator();
const Stack = createNativeStackNavigator<RootStackParamList>();

const SafeExploreScreen = withFeatureBoundary(ExploreScreen, 'Party Rooms');
const SafeMomentsScreen = withFeatureBoundary(MomentsScreen, 'Moments');
const SafeChatScreen = withFeatureBoundary(ChatScreen, 'Chat');
const SafeWalletScreen = withFeatureBoundary(WalletScreen, 'Profile & Wallet');
const SafeVoiceRoomScreen = withFeatureBoundary(VoiceRoomScreen, 'Live Room');
const SafeRankingsScreen = withFeatureBoundary(RankingsScreen, 'Rankings');
const SafeWalletRechargeScreen = withFeatureBoundary(WalletRechargeScreen, 'My Wallet');
const SafeGiftsStoreScreen = withFeatureBoundary(GiftsStoreScreen, 'Gifts Store');
const SafeSettingsScreen = withFeatureBoundary(SettingsScreen, 'Settings');
const SafeNotFoundScreen = withFeatureBoundary(NotFoundScreen, 'Page');

function MainTabs() {
  const insets = useSafeAreaInsets();
  const unreadDmCount = useAppStore((s) => s.unreadDmCount);
  const bottomPad = Math.max(insets.bottom, 8);

  return (
    <Tab.Navigator
      screenOptions={{
        headerShown: false,
        tabBarStyle: {
          backgroundColor: COLORS.bgPrimary,
          borderTopColor: COLORS.borderSubtle,
          borderTopWidth: StyleSheet.hairlineWidth,
          height: SIZES.tabBarHeight + bottomPad,
          paddingBottom: bottomPad,
          paddingTop: 6,
        },
        tabBarActiveTintColor: COLORS.gold,
        tabBarInactiveTintColor: COLORS.textMutedAccessible,
        tabBarLabelStyle: { fontSize: 11, fontWeight: '600' },
      }}
    >
      {FEATURES.party && (
        <Tab.Screen
          name="Party"
          component={SafeExploreScreen}
          options={{ tabBarIcon: ({ color, size }) => <PartyPopper color={color} size={size - 1} /> }}
        />
      )}
      {FEATURES.moments && (
        <Tab.Screen
          name="Moments"
          component={SafeMomentsScreen}
          options={{ tabBarIcon: ({ color, size }) => <Sparkles color={color} size={size - 1} /> }}
        />
      )}
      {FEATURES.goLive && (
        <Tab.Screen
          name="GoLive"
          options={{
            tabBarLabel: () => null,
            tabBarIcon: () => (
              <LinearGradient
                colors={GRADIENTS.goldButton}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={styles.centerPlus}
              >
                <Plus size={22} color={COLORS.textOnGold} strokeWidth={2.4} />
              </LinearGradient>
            ),
          }}
        >
          {() => (
            <FeatureErrorBoundary featureName="Go Live">
              <GoLiveLauncher />
            </FeatureErrorBoundary>
          )}
        </Tab.Screen>
      )}
      {FEATURES.chat && (
        <Tab.Screen
          name="Chat"
          component={SafeChatScreen}
          options={{
            tabBarBadge: unreadDmCount > 0 ? unreadDmCount : undefined,
            tabBarIcon: ({ color, size }) => <MessageCircle color={color} size={size - 1} />,
          }}
        />
      )}
      {FEATURES.wallet && (
        <Tab.Screen
          name="Me"
          component={SafeWalletScreen}
          options={{ tabBarIcon: ({ color, size }) => <User color={color} size={size - 1} /> }}
        />
      )}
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
  const [sessionChecked, setSessionChecked] = useState(!supabase);
  const [passwordRecovery, setPasswordRecovery] = useState(false);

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
    if (!hasHydrated) return;
    if (!supabase) {
      setSessionChecked(true);
      return;
    }

    let active = true;
    supabase.auth
      .getSession()
      .then(async ({ data }) => {
        if (!active) return;
        const currentUser = useAppStore.getState().user;
        if (!data.session) {
          if (currentUser && isUuid(currentUser.id)) {
            useAppStore.getState().logout();
          }
        } else if (!currentUser && data.session.user?.id) {
          await useAppStore.getState().hydrateFromSupabase();
        }
      })
      .catch(() => {
        // Keep current hydrated state on transient storage errors
      })
      .finally(() => {
        if (active) setSessionChecked(true);
      });

    const { data: authSub } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_OUT') {
        setPasswordRecovery(false);
        if (useAppStore.getState().user) {
          useAppStore.getState().logout();
        }
      } else if (event === 'PASSWORD_RECOVERY') {
        setPasswordRecovery(true);
      }
    });

    return () => {
      active = false;
      authSub.subscription.unsubscribe();
    };
  }, [hasHydrated]);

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
      const state = useAppStore.getState();
      if (
        state.incomingCall?.callRoomId === payload.callRoomId ||
        state.activeCallSession?.callRoomId === payload.callRoomId
      ) {
        return;
      }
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

    const onCallBusy = (payload: { callRoomId?: string }) => {
      onCallCleared(payload);
      if (payload?.callRoomId) {
        useAppStore.getState().setCallStatusEvent({
          callRoomId: payload.callRoomId,
          status: 'busy',
          at: Date.now(),
        });
      }
    };

    const onCallMissed = (payload: { callRoomId?: string }) => {
      onCallCleared(payload);
      if (payload?.callRoomId) {
        useAppStore.getState().setCallStatusEvent({
          callRoomId: payload.callRoomId,
          status: 'missed',
          at: Date.now(),
        });
      }
    };

    socket.on('call:incoming', onIncomingCall);
    socket.on('call:accepted', onCallAccepted);
    socket.on('call:ended', onCallEnded);
    socket.on('call:rejected', onCallRejected);
    socket.on('call:busy', onCallBusy);
    socket.on('call:missed', onCallMissed);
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
      socket.off('call:busy', onCallBusy);
      socket.off('call:missed', onCallMissed);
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

  if (!hasHydrated || !sessionChecked) {
    return (
      <View style={{ flex: 1, backgroundColor: COLORS.bgPrimary, justifyContent: 'center', alignItems: 'center' }}>
        <BootSplash />
      </View>
    );
  }

  return (
    <View style={{ flex: 1 }}>
      <NavigationContainer ref={navigationRef} linking={linking}>
        <Stack.Navigator screenOptions={{ headerShown: false }}>
          {!user || passwordRecovery ? (
            <Stack.Screen name="Auth">
              {() => (
                <FeatureErrorBoundary featureName="Sign In">
                  <AuthScreen
                    passwordRecovery={passwordRecovery}
                    onPasswordRecoveryDone={() => setPasswordRecovery(false)}
                  />
                </FeatureErrorBoundary>
              )}
            </Stack.Screen>
          ) : (
            <>
              <Stack.Screen name="MainTabs" component={MainTabs} />
              {FEATURES.voiceRoom && <Stack.Screen name="VoiceRoom" component={SafeVoiceRoomScreen} />}
              <Stack.Screen name="Rankings" component={SafeRankingsScreen} />
              <Stack.Screen name="WalletRecharge" component={SafeWalletRechargeScreen} />
              <Stack.Screen name="GiftsStore" component={SafeGiftsStoreScreen} />
              <Stack.Screen name="Settings" component={SafeSettingsScreen} />
              <Stack.Screen name="NotFound" component={SafeNotFoundScreen} />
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
            <MessageCircle size={16} color={COLORS.textOnGold} />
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
                <Video size={26} color={COLORS.gold} />
              ) : (
                <Phone size={26} color={COLORS.success} />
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
                  <Video size={18} color={COLORS.textOnGold} />
                ) : (
                  <Phone size={18} color={COLORS.textOnGold} />
                )}
                <Text style={[styles.incomingCallBtnText, { color: COLORS.textOnGold }]}>Accept</Text>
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
    width: 46,
    height: 46,
    borderRadius: 23,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
    borderWidth: 2,
    borderColor: COLORS.bgPrimary,
  },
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
    backgroundColor: COLORS.bgCardElevated,
    borderWidth: 1,
    borderColor: COLORS.goldBorder,
    borderRadius: RADIUS.md,
    paddingHorizontal: 14,
    paddingVertical: 11,
    zIndex: 9999,
    elevation: 10,
  },
  dmToastIcon: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: COLORS.gold,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dmToastTitle: { color: COLORS.textPrimary, fontSize: 13, fontWeight: '700' },
  dmToastBody: { color: COLORS.textSecondary, fontSize: 12, marginTop: 1 },
  dmToastAction: { color: COLORS.gold, fontSize: 12, fontWeight: '700' },
  incomingCallBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(9, 9, 13, 0.84)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  incomingCallCard: {
    width: '100%',
    maxWidth: 340,
    backgroundColor: COLORS.bgCardElevated,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    padding: 24,
    alignItems: 'center',
    gap: 10,
  },
  incomingCallIconWrap: {
    width: 58,
    height: 58,
    borderRadius: 29,
    backgroundColor: COLORS.goldSubtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  incomingCallType: { color: COLORS.textMutedAccessible, fontSize: 12, fontWeight: '600', letterSpacing: 0.4 },
  incomingCallName: { color: COLORS.textPrimary, fontSize: 20, fontWeight: '700' },
  incomingCallActions: {
    flexDirection: 'row',
    gap: 12,
    width: '100%',
    marginTop: 12,
  },
  incomingCallBtn: {
    flex: 1,
    minHeight: SIZES.touchTargetMin,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 12,
    borderRadius: RADIUS.sm + 2,
  },
  incomingDeclineBtn: { backgroundColor: '#DC2626' },
  incomingAcceptBtn: { backgroundColor: COLORS.success },
  incomingCallBtnText: { color: '#FFFFFF', fontSize: 14, fontWeight: '700' },
});
