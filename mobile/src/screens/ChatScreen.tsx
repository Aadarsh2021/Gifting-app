import React, { useEffect, useMemo, useRef, useState, useCallback, memo } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  Modal,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
  useWindowDimensions,
  ActivityIndicator,
} from 'react-native';
import * as Haptics from 'expo-haptics';
import CachedImage from '../components/CachedImage';
import SkeletonBox from '../components/SkeletonBox';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from '../components/LinearGradient';
import AppBackground from '../components/AppBackground';
import { APP_THEMES } from '../theme/tokens';
import {
  Search,
  Send,
  X,
  Volume2,
  VolumeX,
  Phone,
  Video,
  VideoOff,
  RefreshCw,
  Mic,
  MicOff,
  PhoneOff,
  Plus,
  Bell,
  Flag,
  MessageCircle,
} from 'lucide-react-native';
import { useFocusEffect } from '@react-navigation/native';
import { COLORS, RADIUS, SPACING } from '../theme/tokens';
import { useAppStore } from '../store/useAppStore';
import UserProfileModal, { PublicProfileData } from '../components/UserProfileModal';
import ReportModal, { ReportTarget } from '../components/ReportModal';
import AppDialog, { AppDialogConfig } from '../components/AppDialog';
import { isUuid, sendCallBroadcast, supabase } from '../services/supabase';
import { fetchLiveKitToken, markDmReadApi, notifyDmApi, sendDmApi } from '../services/api';
import { LiveKitRoom, VideoTrack } from '../services/livekit';
import { connectSocketWithAuth, getSocket } from '../services/socket';
import { ENV } from '../config/env';
import type { TrackReference } from '@livekit/components-react';
import { formatDmTime } from '../utils/format';
import { CALL_ROOM_OPTIONS, CallMediaBridge } from './Chat/components/CallMediaBridge';
import { chatStyles as styles } from './Chat/styles';

interface DmMessage {
  id: string;
  fromMe: boolean;
  text: string;
  time: string;
  isRead?: boolean;
}

interface ChatThread {
  id: string;
  partnerId?: string;
  name: string;
  badge: string;
  avatar: string;
  online: boolean;
  isGroup?: boolean;
  unread: number;
  time: string;
  messages: DmMessage[];
}





function ThreadAvatar({ uri, name }: { uri: string; name: string }) {
  const [failed, setFailed] = useState(false);
  if (uri && !failed) {
    return (
      <CachedImage
        source={uri}
        style={styles.avatarImg}
        contentFit="cover"
        onError={() => setFailed(true)}
      />
    );
  }
  return <Text style={styles.avatarText}>{name.charAt(0)}</Text>;
}

const QUICK_REPLIES = ['Join my room', 'Ready for PK?', 'On my way'];


export default function ChatScreen() {
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const {
    user,
    rooms,
    followingIds,
    blockedUsers,
    blockedUserIds,
    activeCallSession,
    setActiveCallSession,
    callStatusEvent,
    setCallStatusEvent,
    setUnreadDmCount,
    setDmBanner,
  } = useAppStore();

  const [inboxTab, setInboxTab] = useState<'All' | 'Friends' | 'Groups'>('All');
  const [searchOpen, setSearchOpen] = useState(false);
  const [threads, setThreads] = useState<ChatThread[]>([]);
  const [remoteContacts, setRemoteContacts] = useState<
    { partnerId?: string; name: string; badge: string; avatar: string }[]
  >([]);
  const [query, setQuery] = useState('');
  const [activeId, setActiveId] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [newChatOpen, setNewChatOpen] = useState(false);
  const [viewedProfile, setViewedProfile] = useState<PublicProfileData | null>(null);
  const [reportTarget, setReportTarget] = useState<ReportTarget | null>(null);
  const [dialog, setDialog] = useState<AppDialogConfig | null>(null);

  // 1v1 Voice & Video Call State
  const [callTarget, setCallTarget] = useState<ChatThread | null>(null);
  const [callMode, setCallMode] = useState<'voice' | 'video'>('voice');
  const [callCameraOn, setCallCameraOn] = useState(false);
  const [callFrontCamera, setCallFrontCamera] = useState(true);
  const [callState, setCallState] = useState<'ringing' | 'connected'>('ringing');
  const [callSeconds, setCallSeconds] = useState(0);
  const [callMuted, setCallMuted] = useState(false);
  const [callSpeaker, setCallSpeaker] = useState(true);
  const [callRoomId, setCallRoomId] = useState<string | null>(null);
  const [callLkToken, setCallLkToken] = useState<string | null>(null);
  const [callTracks, setCallTracks] = useState<TrackReference[]>([]);
  const [swapCallViews, setSwapCallViews] = useState(false);
  const [videoUpgradeRequest, setVideoUpgradeRequest] = useState(false);
  const [awaitingVideoUpgrade, setAwaitingVideoUpgrade] = useState(false);
  const replyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const dmScrollRef = useRef<ScrollView>(null);
  const callStateRef = useRef(callState);
  const callSecondsRef = useRef(callSeconds);
  const callModeRef = useRef(callMode);
  const callRoomIdRef = useRef(callRoomId);
  const callTargetRef = useRef(callTarget);
  callStateRef.current = callState;
  callSecondsRef.current = callSeconds;
  callModeRef.current = callMode;
  callRoomIdRef.current = callRoomId;
  callTargetRef.current = callTarget;

  const endCurrentCall = React.useCallback(
    (notifyPeer = true) => {
      const activeRoomId = callRoomIdRef.current;
      const activeTarget = callTargetRef.current;
      const activeState = callStateRef.current;
      const activeSeconds = callSecondsRef.current;
      const activeMode = callModeRef.current;
      const currentUser = useAppStore.getState().user;

      if (notifyPeer && activeRoomId && activeTarget?.partnerId) {
        getSocket().emit('call:end', {
          callRoomId: activeRoomId,
          targetUserId: activeTarget.partnerId,
        });
        void sendCallBroadcast(activeTarget.partnerId, 'call:ended', {
          callRoomId: activeRoomId,
        });

        // Persist call log entry into DM chat
        const label =
          activeState === 'connected' && activeSeconds > 0
            ? `[CALL_LOG]:${activeMode}:ended:${Math.floor(activeSeconds / 60)}m ${activeSeconds % 60}s`
            : `[CALL_LOG]:${activeMode}:missed:0s`;
        const targetId = activeTarget.partnerId;
        if (currentUser && isUuid(currentUser.id) && isUuid(targetId)) {
          void sendDmApi(targetId, label).catch((err) => {
            console.warn('[ChatScreen] sendDm call log API failed:', err);
          });
        }
        setThreads((prev) =>
          prev.map((t) =>
            t.partnerId === targetId
              ? {
                ...t,
                time: 'Now',
                messages: [
                  ...t.messages,
                  { id: `call-${Date.now()}`, fromMe: true, text: label, time: 'Now' },
                ],
              }
              : t,
          ),
        );
      }
      setCallTarget(null);
      setCallRoomId(null);
      setCallLkToken(null);
      setCallTracks([]);
      setSwapCallViews(false);
      setVideoUpgradeRequest(false);
      setAwaitingVideoUpgrade(false);
      setActiveCallSession(null);
      setCallStatusEvent(null);
    },
    [setActiveCallSession, setCallStatusEvent],
  );

  const [callStarting, setCallStarting] = useState(false);

  const startCall = (target: ChatThread, mode: 'voice' | 'video') => {
    if (callStarting) return;
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    if (!target.partnerId || !isUuid(target.partnerId)) {
      setDialog({
        title: 'Call Unavailable',
        message: 'Live voice/video call sirf real Indigo users ke saath available hai.',
        tone: 'info',
        confirmLabel: 'OK',
      });
      return;
    }
    setCallStarting(true);
    setTimeout(() => setCallStarting(false), 1500);
    const partnerId = target.partnerId;
    const myId = user?.id || 'guest';
    const roomId = `call-${[myId, partnerId].sort().join('-')}-${Date.now()}`;
    setActiveId(null);
    setCallMode(mode);
    setCallCameraOn(mode === 'video');
    setCallFrontCamera(true);
    setCallMuted(false);
    setCallSpeaker(true);
    setCallSeconds(0);
    setCallState('ringing');
    setSwapCallViews(false);
    setCallRoomId(roomId);
    setCallTarget(target);

    const invitePayload = {
      callRoomId: roomId,
      callerUserId: myId,
      targetUserId: partnerId,
      callerName: user?.name || 'Indigo User',
      callerAvatar: user?.avatar || '',
      mode,
    };

    void connectSocketWithAuth().then((authedSocket) => {
      authedSocket.emit('call:invite', invitePayload);
    });
    void sendCallBroadcast(partnerId, 'call:incoming', invitePayload);

    void fetchLiveKitToken({
      roomId,
      userId: myId,
      userName: user?.name || 'Indigo User',
      canPublish: true,
    })
      .then((token) => setCallLkToken(token))
      .catch((err) => {
        console.error('Call token fetch failed:', err);
        endCurrentCall(true);
        setDialog({
          title: 'Connection Failed',
          message: 'Could not start the call. Check your internet and try again.',
          tone: 'danger',
          confirmLabel: 'OK',
        });
      });
  };

  const activeModalOpenRef = useRef(false);
  activeModalOpenRef.current = Boolean(activeId || newChatOpen);

  useEffect(() => {
    if (!activeCallSession) return;
    const currentUser = useAppStore.getState().user;
    if (!currentUser) return;
    const session = activeCallSession;
    setActiveCallSession(null);

    const openSession = () => {
      setCallMode(session.mode);
      setCallCameraOn(session.mode === 'video');
      setCallFrontCamera(true);
      setCallMuted(false);
      setCallSpeaker(true);
      setCallSeconds(0);
      setCallState('connected');
      setCallRoomId(session.callRoomId);
      setCallTarget({
        id: `dm-${session.partnerId}`,
        partnerId: session.partnerId,
        name: session.partnerName,
        badge: 'Live',
        avatar: session.partnerAvatar || `https://i.pravatar.cc/120?u=${session.partnerId}`,
        online: true,
        unread: 0,
        time: 'Now',
        messages: [],
      });

      void fetchLiveKitToken({
        roomId: session.callRoomId,
        userId: currentUser.id,
        userName: currentUser.name,
        canPublish: true,
      })
        .then((token) => setCallLkToken(token))
        .catch((err) => {
          console.error('Call token fetch failed:', err);
          endCurrentCall(true);
          setDialog({
            title: 'Connection Failed',
            message: 'Could not start the call. Check your internet and try again.',
            tone: 'danger',
            confirmLabel: 'OK',
          });
        });
    };

    if (activeModalOpenRef.current) {
      setActiveId(null);
      setNewChatOpen(false);
      setTimeout(openSession, 120);
      return;
    }
    openSession();
  }, [activeCallSession, setActiveCallSession]);

  useEffect(() => {
    if (!callStatusEvent || !callRoomId || callStatusEvent.callRoomId !== callRoomId) return;
    const status = callStatusEvent.status;
    setCallStatusEvent(null);
    if (status === 'accepted') {
      setCallState('connected');
    } else if (status === 'video_request') {
      setVideoUpgradeRequest(true);
    } else if (status === 'video_accepted') {
      setAwaitingVideoUpgrade(false);
      setCallMode('video');
      setCallCameraOn(true);
    } else if (status === 'video_declined') {
      setAwaitingVideoUpgrade(false);
      setDialog({
        title: 'Video Declined',
        message: `${callTarget?.name || 'Partner'} chose to stay on voice call.`,
        tone: 'info',
        confirmLabel: 'OK',
      });
    } else if (status === 'rejected') {
      endCurrentCall(false);
      setDialog({
        title: 'Call Declined',
        message: 'User is busy or declined the call.',
        tone: 'info',
        confirmLabel: 'OK',
      });
    } else if (status === 'busy') {
      endCurrentCall(false);
      setDialog({
        title: 'User Busy',
        message: `${callTarget?.name || 'User'} is currently on another call.`,
        tone: 'info',
        confirmLabel: 'OK',
      });
    } else if (status === 'missed') {
      endCurrentCall(false);
      setDialog({
        title: 'No Answer',
        message: `${callTarget?.name || 'User'} did not answer.`,
        tone: 'info',
        confirmLabel: 'OK',
      });
    } else if (status === 'ended') {
      endCurrentCall(false);
    }
  }, [callStatusEvent, callRoomId, endCurrentCall, setCallStatusEvent]);

  const isCompact = width < 360;
  const isTablet = width >= 600;
  const isShort = height < 640;
  const horizontalPad = isTablet ? 24 : isCompact ? 14 : 16;

  useEffect(() => {
    return () => {
      if (replyTimerRef.current) clearTimeout(replyTimerRef.current);
    };
  }, []);

  // 1v1 Call Signalling Listeners for Caller & Recipient Sync
  useEffect(() => {
    if (!callRoomId || !callTarget) return;
    const socket = getSocket();

    const onAccepted = (payload: { callRoomId?: string }) => {
      if (!payload?.callRoomId || payload.callRoomId === callRoomId) {
        setCallState('connected');
      }
    };

    const onEndedOrRejected = (payload: { callRoomId?: string }) => {
      if (!payload?.callRoomId || payload.callRoomId === callRoomId) {
        endCurrentCall(false);
      }
    };

    const onVideoRequest = (payload: { callRoomId?: string }) => {
      if (!payload?.callRoomId || payload.callRoomId === callRoomId) {
        setVideoUpgradeRequest(true);
      }
    };

    const onVideoResponse = (payload: { callRoomId?: string; accepted?: boolean }) => {
      if (!payload?.callRoomId || payload.callRoomId === callRoomId) {
        setAwaitingVideoUpgrade(false);
        if (payload?.accepted) {
          setCallMode('video');
          setCallCameraOn(true);
        } else {
          setDialog({
            title: 'Video Declined',
            message: `${callTarget.name} chose to stay on voice call.`,
            tone: 'info',
            confirmLabel: 'OK',
          });
        }
      }
    };

    const onCallBusy = (payload: { callRoomId?: string }) => {
      if (!payload?.callRoomId || payload.callRoomId === callRoomId) {
        endCurrentCall(false);
        setDialog({
          title: 'User Busy',
          message: `${callTarget.name} is currently on another call.`,
          tone: 'info',
          confirmLabel: 'OK',
        });
      }
    };

    const onCallMissed = (payload: { callRoomId?: string }) => {
      if (!payload?.callRoomId || payload.callRoomId === callRoomId) {
        endCurrentCall(false);
        setDialog({
          title: 'No Answer',
          message: `${callTarget.name} did not answer.`,
          tone: 'info',
          confirmLabel: 'OK',
        });
      }
    };

    socket.on('call:accepted', onAccepted);
    socket.on('call:ended', onEndedOrRejected);
    socket.on('call:rejected', onEndedOrRejected);
    socket.on('call:busy', onCallBusy);
    socket.on('call:missed', onCallMissed);
    socket.on('call:video-request', onVideoRequest);
    socket.on('call:video-response', onVideoResponse);

    return () => {
      socket.off('call:accepted', onAccepted);
      socket.off('call:ended', onEndedOrRejected);
      socket.off('call:rejected', onEndedOrRejected);
      socket.off('call:busy', onCallBusy);
      socket.off('call:missed', onCallMissed);
      socket.off('call:video-request', onVideoRequest);
      socket.off('call:video-response', onVideoResponse);
    };
  }, [callRoomId, callTarget, endCurrentCall]);

  useEffect(() => {
    if (!callTarget || callState !== 'connected') return;
    const tick = setInterval(() => setCallSeconds((s) => s + 1), 1000);
    return () => clearInterval(tick);
  }, [callTarget, callState]);

  const loadDmsFromSupabase = React.useCallback(async () => {
    if (!supabase || !user || !isUuid(user.id)) return;
    try {
      const [dmRes, usersRes] = await Promise.all([
        supabase
          .from('dm_messages')
          .select('*')
          .or(`sender_id.eq.${user.id},receiver_id.eq.${user.id}`)
          .order('created_at', { ascending: true })
          .limit(120),
        supabase.rpc('list_public_profiles', { p_limit: 20 }),
      ]);

      const directory = new Map<string, { name: string; avatar: string; badge: string }>();
      const contactsList: { partnerId?: string; name: string; badge: string; avatar: string }[] = [];
      for (const u of usersRes.data ?? []) {
        const uid = String(u.id);
        const name = String(u.name || 'Indigo User');
        const avatar = String(u.avatar_url || `https://i.pravatar.cc/120?u=${uid}`);
        const badge = String(u.language || 'Hindi');
        directory.set(uid, { name, avatar, badge });
        if (uid !== user.id) {
          contactsList.push({ partnerId: uid, name, badge, avatar });
        }
      }
      if (contactsList.length > 0) {
        setRemoteContacts(contactsList);
      }

      const isPartnerOnline = (pid?: string) => {
        if (!pid) return false;
        const liveRooms = useAppStore.getState().rooms;
        return liveRooms.some((r) => r.hostId === pid);
      };

      const grouped = new Map<string, ChatThread>();
      for (const m of dmRes.data ?? []) {
        const senderId = String(m.sender_id);
        const receiverId = String(m.receiver_id);
        const partnerId = senderId === user.id ? receiverId : senderId;
        const info = directory.get(partnerId) ?? {
          name: 'Indigo Host',
          avatar: `https://i.pravatar.cc/120?u=${partnerId}`,
          badge: 'Host',
        };
        const msgTime = formatDmTime(m.created_at ? String(m.created_at) : null);
        const existing = grouped.get(partnerId) ?? {
          id: `dm-${partnerId}`,
          partnerId,
          name: info.name,
          badge: info.badge,
          avatar: info.avatar,
          online: isPartnerOnline(partnerId),
          unread: 0,
          time: msgTime,
          messages: [],
        };
        existing.time = msgTime;
        existing.messages.push({
          id: String(m.id),
          fromMe: senderId === user.id,
          text: String(m.text || ''),
          time: msgTime,
          isRead: Boolean((m as { is_read?: boolean }).is_read),
        });
        grouped.set(partnerId, existing);
      }

      const remoteThreads = Array.from(grouped.values()).reverse();
      setThreads(remoteThreads);
    } catch {
      // Graceful offline fallback
    }
  }, [user]);

  useFocusEffect(
    React.useCallback(() => {
      setUnreadDmCount(0);
      setDmBanner(null);
      void loadDmsFromSupabase();
    }, [loadDmsFromSupabase, setUnreadDmCount, setDmBanner]),
  );

  useEffect(() => {
    if (!supabase || !user || !isUuid(user.id)) return;
    const channel = supabase
      .channel(`realtime-dms-${user.id}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'dm_messages' },
        (payload) => {
          const row = payload.new as { sender_id?: string; receiver_id?: string } | null;
          if (row?.sender_id === user.id || row?.receiver_id === user.id) {
            void loadDmsFromSupabase();
          }
        },
      )
      .subscribe();
    return () => {
      void supabase?.removeChannel(channel);
    };
  }, [user, loadDmsFromSupabase]);

  useEffect(() => {
    if (!user || !isUuid(user.id)) return;
    const socket = getSocket();
    const onDmRead = (payload: { senderId?: string; receiverId?: string }) => {
      if (payload?.senderId !== user.id || !payload?.receiverId) return;
      const partnerId = payload.receiverId;
      setThreads((prev) =>
        prev.map((t) =>
          t.partnerId === partnerId
            ? {
                ...t,
                messages: t.messages.map((m) => (m.fromMe ? { ...m, isRead: true } : m)),
              }
            : t,
        ),
      );
    };
    socket.on('dm:read', onDmRead);
    return () => {
      socket.off('dm:read', onDmRead);
    };
  }, [user]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const unblocked = threads.filter(
      (t) =>
        !blockedUsers.includes(t.name) &&
        !(t.partnerId && blockedUserIds.includes(t.partnerId)),
    );
    const byTab = unblocked.filter((t) => {
      if (inboxTab === 'Friends') {
        return (
          !t.isGroup &&
          ((Boolean(t.partnerId) && followingIds.includes(t.partnerId!)) ||
            followingIds.includes(t.name))
        );
      }
      if (inboxTab === 'Groups') {
        return Boolean(t.isGroup);
      }
      return true;
    });
    if (!q) return byTab;
    return byTab.filter((t) => {
      const lastText = t.messages[t.messages.length - 1]?.text ?? '';
      return (
        t.name.toLowerCase().includes(q) ||
        t.badge.toLowerCase().includes(q) ||
        lastText.toLowerCase().includes(q)
      );
    });
  }, [threads, query, inboxTab, followingIds, blockedUsers, blockedUserIds]);

  const activeThread = useMemo(
    () => threads.find((t) => t.id === activeId) ?? null,
    [threads, activeId],
  );

  useEffect(() => {
    if (activeThread) {
      const t = setTimeout(() => dmScrollRef.current?.scrollToEnd({ animated: false }), 60);
      return () => clearTimeout(t);
    }
  }, [activeThread?.id, activeThread?.messages.length]);

  const openThread = (id: string) => {
    setActiveId(id);
    setThreads((prev) => prev.map((t) => (t.id === id ? { ...t, unread: 0 } : t)));
    const targetThread = threads.find((t) => t.id === id);
    if (targetThread?.partnerId && isUuid(targetThread.partnerId)) {
      void markDmReadApi(targetThread.partnerId).catch((err) => {
        console.warn('[ChatScreen] markDmRead API failed:', err);
      });
    }
  };

  const startThreadWith = (contact: { partnerId?: string; name: string; badge: string; avatar: string }) => {
    const existing = threads.find(
      (t) => (contact.partnerId && t.partnerId === contact.partnerId) || t.name === contact.name,
    );
    if (existing) {
      setNewChatOpen(false);
      openThread(existing.id);
      return;
    }
    const id = contact.partnerId ? `dm-${contact.partnerId}` : `t-${Date.now()}`;
    const livePartner = Boolean(
      contact.partnerId && rooms.some((r) => r.hostId === contact.partnerId),
    );
    const created: ChatThread = {
      id,
      partnerId: contact.partnerId,
      name: contact.name,
      badge: contact.badge,
      avatar: contact.avatar,
      online: livePartner,
      unread: 0,
      time: 'Now',
      messages: contact.partnerId
        ? []
        : [{ id: `m-${Date.now()}`, fromMe: false, text: 'Hey! Up for a voice room?', time: 'Now' }],
    };
    setThreads((prev) => [created, ...prev]);
    setNewChatOpen(false);
    setActiveId(id);
  };

  const sendDm = (overrideText?: string) => {
    const text = (overrideText ?? draft).trim();
    if (!text || !activeThread) return;
    const threadId = activeThread.id;
    const partnerId = activeThread.partnerId;
    const msg: DmMessage = {
      id: `dm-${Date.now()}`,
      fromMe: true,
      text,
      time: 'Now',
    };
    setThreads((prev) =>
      prev.map((t) =>
        t.id === threadId
          ? { ...t, time: 'Now', messages: [...t.messages, msg] }
          : t,
      ),
    );
    if (!overrideText) setDraft('');

    if (user && isUuid(user.id) && partnerId && isUuid(partnerId)) {
      void sendDmApi(partnerId, text).catch((err) => {
        console.warn('[ChatScreen] sendDm API failed:', err);
      });
      return;
    }

    if (replyTimerRef.current) clearTimeout(replyTimerRef.current);
    replyTimerRef.current = setTimeout(() => {
      replyTimerRef.current = null;
      const replies = [
        'Sounds good, hopping on the mic now.',
        'Send me the room invite!',
        'Let’s go! Ready for tonight.',
      ];
      const reply = replies[Math.floor(Math.random() * replies.length)];
      setThreads((prev) =>
        prev.map((t) =>
          t.id === threadId
            ? {
              ...t,
              time: 'Now',
              messages: [
                ...t.messages,
                { id: `rx-${Date.now()}`, fromMe: false, text: reply, time: 'Now' },
              ],
            }
            : t,
        ),
      );
    }, 850);
  };

    return (
    <View style={styles.screen}>
      <AppBackground />
      <View style={[styles.shell, { paddingTop: Math.max(insets.top + 8, 16) }]}>
        {/* Header */}
        <View style={[styles.headerRow, { paddingHorizontal: horizontalPad }]}>
          <Text style={[styles.chatHeader, { color: '#F5D08A' }]}>Chats</Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16 }}>
            <TouchableOpacity
              onPress={() => {
                setSearchOpen((prev) => {
                  if (prev) setQuery('');
                  return !prev;
                });
              }}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              accessibilityLabel="Search conversations"
            >
              <Search size={22} color={searchOpen ? '#F5D08A' : '#CBD5E1'} />
            </TouchableOpacity>
            <TouchableOpacity onPress={() => setNewChatOpen(true)} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }} accessibilityLabel="New conversation">
              <Plus size={24} color="#CBD5E1" />
            </TouchableOpacity>
          </View>
        </View>

        {searchOpen ? (
          <View style={{ paddingHorizontal: horizontalPad, marginBottom: 10 }}>
            <View style={[styles.searchBar, { borderWidth: 1, borderColor: 'rgba(245,208,138,0.25)' }]}>
              <Search size={16} color="#94A3B8" />
              <TextInput
                value={query}
                onChangeText={setQuery}
                placeholder="Search chats by name or message..."
                placeholderTextColor="#64748B"
                style={styles.searchInput}
                autoFocus
                returnKeyType="search"
              />
              {query.length > 0 ? (
                <TouchableOpacity
                  onPress={() => setQuery('')}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                  accessibilityLabel="Clear search"
                >
                  <X size={16} color="#94A3B8" />
                </TouchableOpacity>
              ) : null}
            </View>
          </View>
        ) : null}

        {/* Inbox Tabs */}
        <View style={[styles.tabBar, { paddingHorizontal: horizontalPad }]}>
          {(['All', 'Friends', 'Groups'] as const).map((tab) => {
            const active = inboxTab === tab;
            return (
              <TouchableOpacity key={tab} onPress={() => setInboxTab(tab)} style={styles.tabBtn} activeOpacity={0.85}>
                {active ? (
                  <LinearGradient colors={['#FDE68A', '#E5A93C']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={{ paddingHorizontal: 16, paddingVertical: 6, borderRadius: 20 }}>
                     <Text style={[styles.tabText, { color: '#05060A', fontWeight: '800' }]}>{tab}</Text>
                  </LinearGradient>
                ) : (
                  <View style={{ paddingHorizontal: 16, paddingVertical: 6, borderRadius: 20, backgroundColor: 'rgba(255,255,255,0.05)' }}>
                     <Text style={[styles.tabText, { color: '#CBD5E1' }]}>{tab}</Text>
                  </View>
                )}
              </TouchableOpacity>
            );
          })}
        </View>

        <ScrollView
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ paddingBottom: Math.max(insets.bottom + 24, 30) }}
        >
          {filtered.length === 0 ? (
             <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', marginTop: 100, paddingHorizontal: 24 }}>
                <MessageCircle size={48} color="rgba(255,255,255,0.1)" />
                <Text style={{ color: '#64748B', fontSize: 15, marginTop: 12, textAlign: 'center' }}>
                  {query.trim()
                    ? 'No matching conversations'
                    : inboxTab === 'Groups'
                      ? 'No group chats yet'
                      : inboxTab === 'Friends'
                        ? 'No friend conversations yet'
                        : 'No conversations yet'}
                </Text>
             </View>
          ) : filtered.map((t) => {
            const lastMsg = t.messages[t.messages.length - 1];
            const isOnline =
              t.online ||
              Boolean(t.partnerId && rooms.some((r) => r.hostId === t.partnerId));
            return (
              <TouchableOpacity key={t.id} activeOpacity={0.85} style={[styles.threadRow, { paddingHorizontal: horizontalPad, paddingVertical: 12 }]} onPress={() => openThread(t.id)}>
                <View style={[styles.avatarWrap, { width: 56, height: 56 }]}>
                  <View style={[styles.avatar, { width: 56, height: 56, borderRadius: 28, borderWidth: 1.5, borderColor: 'rgba(245,208,138,0.45)' }]}>
                    <ThreadAvatar uri={t.avatar} name={t.name} />
                  </View>
                  {isOnline ? <View style={styles.statusDot} /> : null}
                </View>

                <View style={[styles.threadMid, { marginLeft: 12 }]}>
                  <Text style={[styles.chatName, { fontSize: 17, color: '#FBF6EC' }]} numberOfLines={1}>
                    {t.name}
                  </Text>
                  <Text style={[styles.chatPreview, { marginTop: 4 }, t.unread > 0 && { color: '#E2E8F0', fontWeight: '700' }]} numberOfLines={1}>
                    {lastMsg?.fromMe ? `You: ${lastMsg.text}` : lastMsg?.text || 'No messages'}
                  </Text>
                </View>

                <View style={[styles.rightCol, { alignItems: 'flex-end', justifyContent: 'center' }]}>
                  <Text style={[styles.chatTime, { marginBottom: 6 }]}>{t.time}</Text>
                  {t.unread > 0 ? (
                    <View style={[styles.unreadBadge, { backgroundColor: '#F5D08A' }]}>
                      <Text style={[styles.unreadText, { color: '#05060A' }]}>{t.unread}</Text>
                    </View>
                  ) : null}
                </View>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>
      {/* 1v1 DM Sheet... keeping it unchanged to preserve functionality, but actually let's just use substring up to the Modal and append Modal. Wait, where does Modal start? */}
      <Modal
        visible={!!activeThread}
        transparent
        animationType="slide"
        onRequestClose={() => setActiveId(null)}
      >
        <KeyboardAvoidingView
          style={styles.backdrop}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <View
            style={[
              styles.sheet,
              {
                maxWidth: isTablet ? 560 : 500,
                height: Math.min(Math.round(height * 0.82), 620),
                paddingHorizontal: horizontalPad,
                paddingBottom: Math.max(insets.bottom + 14, 20),
              },
            ]}
          >
            <View style={styles.handle} />
            {activeThread ? (
              <>
                <View style={styles.dmHeader}>
                  <TouchableOpacity
                    style={styles.dmLeft}
                    onPress={() => {
                      const profile = { name: activeThread.name, avatar: activeThread.avatar };
                      setActiveId(null);
                      setViewedProfile(profile);
                    }}
                  >
                    <View style={styles.avatarSmall}>
                      <ThreadAvatar uri={activeThread.avatar} name={activeThread.name} />
                    </View>
                    <View style={{ flexShrink: 1 }}>
                      <Text style={styles.dmName} numberOfLines={1}>
                        {activeThread.name}
                      </Text>
                      <Text style={[styles.dmStatus, !activeThread.online && { color: '#64748B' }]}>
                        {activeThread.online ? 'Active now' : 'Offline'}
                      </Text>
                    </View>
                  </TouchableOpacity>
                  <View style={styles.dmActions}>
                    <TouchableOpacity
                      style={styles.callIconBtn}
                      onPress={() => {
                        const target = activeThread;
                        setActiveId(null);
                        setReportTarget({
                          targetName: target.name,
                          targetUserId: target.partnerId,
                          label: target.name,
                        });
                      }}
                      accessibilityRole="button"
                      accessibilityLabel={`Report or block ${activeThread.name}`}
                    >
                      <Flag size={14} color="#F87171" />
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={styles.callIconBtn}
                      onPress={() => startCall(activeThread, 'voice')}
                      accessibilityRole="button"
                      accessibilityLabel={`Voice call ${activeThread.name}`}
                    >
                      <Phone size={15} color="#F8FAFC" />
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={styles.voipBtn}
                      onPress={() => startCall(activeThread, 'video')}
                      accessibilityRole="button"
                      accessibilityLabel={`Video call ${activeThread.name}`}
                    >
                      <Video size={15} color="#05060A" />
                    </TouchableOpacity>
                    <TouchableOpacity
                      onPress={() => setActiveId(null)}
                      style={styles.closeBtn}
                      hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                      accessibilityRole="button"
                      accessibilityLabel="Close chat"
                    >
                      <X size={16} color={COLORS.textSecondary} />
                    </TouchableOpacity>
                  </View>
                </View>

                <ScrollView
                  ref={dmScrollRef}
                  style={styles.dmList}
                  keyboardShouldPersistTaps="handled"
                  showsVerticalScrollIndicator={false}
                  contentContainerStyle={{ gap: 8, paddingVertical: 6 }}
                  onContentSizeChange={() => dmScrollRef.current?.scrollToEnd({ animated: true })}
                >
                  {activeThread.messages.map((m) => {
                    if (m.text.startsWith('[CALL_LOG]:')) {
                      const [, modePart, statusPart, durPart] = m.text.split(':');
                      const isMissed = statusPart === 'missed';
                      const label =
                        modePart === 'video'
                          ? isMissed
                            ? 'Missed Video Call'
                            : `Video Call • ${durPart}`
                          : isMissed
                            ? 'Missed Voice Call'
                            : `Voice Call • ${durPart}`;
                      return (
                        <View key={m.id} style={styles.callLogPill}>
                          {modePart === 'video' ? (
                            <Video size={13} color={isMissed ? '#FB7185' : '#34D399'} />
                          ) : (
                            <Phone size={13} color={isMissed ? '#FB7185' : '#34D399'} />
                          )}
                          <Text
                            style={[
                              styles.callLogText,
                              isMissed && { color: '#FDA4AF' },
                            ]}
                          >
                            {label} · {m.time}
                          </Text>
                        </View>
                      );
                    }
                    return (
                      <View
                        key={m.id}
                        style={[styles.bubble, m.fromMe ? styles.bubbleMe : styles.bubbleThem]}
                      >
                        <Text style={[styles.bubbleText, m.fromMe && { color: '#05060A' }]}>
                          {m.text}
                        </Text>
                        <Text style={[styles.bubbleTime, m.fromMe && { color: 'rgba(5,6,10,0.55)' }]}>
                          {m.time}{m.fromMe && m.isRead ? ' · Read' : ''}
                        </Text>
                      </View>
                    );
                  })}
                </ScrollView>

                <ScrollView
                  horizontal
                  keyboardShouldPersistTaps="handled"
                  showsHorizontalScrollIndicator={false}
                  style={{ flexGrow: 0 }}
                  contentContainerStyle={styles.quickReplyRow}
                >
                  {QUICK_REPLIES.map((qr) => (
                    <TouchableOpacity key={qr} style={styles.quickChip} onPress={() => sendDm(qr)}>
                      <Text style={styles.quickChipText}>{qr}</Text>
                    </TouchableOpacity>
                  ))}
                </ScrollView>

                <View style={styles.dmInputRow}>
                  <TextInput
                    value={draft}
                    onChangeText={setDraft}
                    placeholder={`Message ${activeThread.name}...`}
                    placeholderTextColor="#5C6478"
                    returnKeyType="send"
                    onSubmitEditing={() => sendDm()}
                    style={styles.dmInput}
                  />
                  <TouchableOpacity
                    style={styles.sendBtn}
                    onPress={() => sendDm()}
                    hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                    accessibilityRole="button"
                    accessibilityLabel="Send message"
                  >
                    <Send size={15} color="#05060A" />
                  </TouchableOpacity>
                </View>
              </>
            ) : null}
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* New Chat Contact Picker Modal */}
      <Modal
        visible={newChatOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setNewChatOpen(false)}
      >
        <View style={styles.backdrop}>
          <View
            style={[
              styles.newChatSheet,
              {
                maxWidth: isTablet ? 520 : 480,
                maxHeight: Math.min(Math.round(height * 0.72), 460),
                paddingHorizontal: horizontalPad,
                paddingBottom: Math.max(insets.bottom + 16, 22),
              },
            ]}
          >
            <View style={styles.handle} />
            <View style={styles.dmHeader}>
              <Text style={styles.dmName}>New message</Text>
              <TouchableOpacity
                onPress={() => setNewChatOpen(false)}
                style={styles.closeBtn}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              >
                <X size={16} color={COLORS.textSecondary} />
              </TouchableOpacity>
            </View>
            <ScrollView showsVerticalScrollIndicator={false} style={{ flexGrow: 0 }}>
              {[...remoteContacts, ]
                .filter((c) => !blockedUsers.includes(c.name))
                .map((c) => (
                  <TouchableOpacity
                    key={`${c.partnerId ?? c.name}`}
                    style={styles.newContactRow}
                    onPress={() => startThreadWith(c)}
                  >
                    <View style={styles.avatarSmall}>
                      <ThreadAvatar uri={c.avatar} name={c.name} />
                    </View>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={styles.chatName} numberOfLines={1}>
                        {c.name}
                      </Text>
                      <Text style={styles.chatPreview} numberOfLines={1}>
                        {c.badge}
                      </Text>
                    </View>
                  </TouchableOpacity>
                ))}
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* 1v1 Voice & Video Call Modal */}
      <Modal
        visible={!!callTarget}
        transparent
        animationType="none"
        statusBarTranslucent
        onRequestClose={() => endCurrentCall(true)}
      >
        <View style={styles.callOverlay}>
          {callLkToken && callState === 'connected' ? (
            <LiveKitRoom
              serverUrl={ENV.LIVEKIT_URL}
              token={callLkToken}
              connect
              options={CALL_ROOM_OPTIONS}
              audioVolume={1}
              audio={{
                noiseSuppression: true,
                echoCancellation: true,
                autoGainControl: true,
              }}
              video={false}
            >
              <CallMediaBridge
                muted={callMuted}
                speakerOn={callSpeaker}
                videoEnabled={callMode === 'video' && callCameraOn}
                frontCamera={callFrontCamera}
                onTracks={setCallTracks}
              />
            </LiveKitRoom>
          ) : null}
          {callTarget ? (
            callMode === 'video' ? (
              (() => {
                const remoteTrack = callTracks.find((t) => !t.participant.isLocal);
                const localTrack = callTracks.find((t) => t.participant.isLocal);
                const mainTrack = swapCallViews ? (callCameraOn ? localTrack : undefined) : remoteTrack;
                const pipTrack = swapCallViews ? remoteTrack : (callCameraOn ? localTrack : undefined);
                const mainFallbackUri = swapCallViews
                  ? user?.avatar || 'https://i.pravatar.cc/200?u=indigo-you'
                  : callTarget.avatar;
                const pipFallbackUri = swapCallViews
                  ? callTarget.avatar
                  : user?.avatar || 'https://i.pravatar.cc/200?u=indigo-you';

                return (
                  <View style={styles.videoStage}>
                    {/* Main Video Feed (Remote by default, Local when swapped) */}
                    {callState === 'connected' && mainTrack ? (
                      <VideoTrack
                        trackRef={mainTrack}
                        style={styles.remoteVideoBg}
                        objectFit="cover"
                        zOrder={0}
                        mirror={mainTrack?.participant?.isLocal ? callFrontCamera : false}
                      />
                    ) : (
                      <CachedImage
                        source={mainFallbackUri}
                        style={styles.remoteVideoBg}
                        contentFit="cover"
                        blurRadius={callState === 'ringing' ? 8 : 0}
                      />
                    )}
                    <LinearGradient
                      colors={['rgba(5,6,10,0.75)', 'rgba(5,6,10,0.12)', 'rgba(5,6,10,0.88)']}
                      locations={[0, 0.45, 1]}
                      style={StyleSheet.absoluteFillObject}
                    />

                    {/* Top Info + Floating Tap-to-Swap PiP Preview */}
                    <View
                      style={[
                        styles.videoTopBar,
                        {
                          paddingTop: Math.max(insets.top + 12, 22),
                          paddingHorizontal: horizontalPad,
                        },
                      ]}
                    >
                      <View style={styles.videoMeta}>
                        <Text style={styles.videoName} numberOfLines={1}>
                          {swapCallViews ? `${user?.name || 'You'} (You)` : callTarget.name}
                        </Text>
                        <Text style={styles.videoTimer}>
                          {callState === 'ringing'
                            ? 'Video calling...'
                            : `${String(Math.floor(callSeconds / 60)).padStart(2, '0')}:${String(callSeconds % 60).padStart(2, '0')}`}
                        </Text>
                      </View>

                      <TouchableOpacity
                        activeOpacity={0.9}
                        onPress={() => setSwapCallViews((v) => !v)}
                        style={[
                          styles.selfPip,
                          isCompact && { width: 80, height: 112 },
                        ]}
                      >
                        {swapCallViews || callCameraOn ? (
                          <>
                            {callState === 'connected' && pipTrack ? (
                              <VideoTrack
                                trackRef={pipTrack}
                                style={styles.selfPipImg}
                                objectFit="cover"
                                zOrder={1}
                                mirror={pipTrack?.participant?.isLocal ? callFrontCamera : false}
                              />
                            ) : (
                              <CachedImage
                                source={pipFallbackUri}
                                style={styles.selfPipImg}
                                contentFit="cover"
                              />
                            )}
                            <View style={styles.selfPipTag}>
                              <Text style={styles.selfPipTagText} numberOfLines={1}>
                                {swapCallViews ? callTarget.name : callFrontCamera ? 'Front' : 'Rear'}
                              </Text>
                            </View>
                          </>
                        ) : (
                          <View style={styles.selfPipOff}>
                            <VideoOff size={18} color="#94A3B8" />
                            <Text style={styles.selfPipOffText}>Cam off</Text>
                          </View>
                        )}
                      </TouchableOpacity>
                    </View>

                    {/* Bottom Video Controls */}
                    <View
                      style={[
                        styles.videoDock,
                        {
                          paddingBottom: Math.max(insets.bottom + 20, 28),
                          paddingHorizontal: horizontalPad,
                        },
                      ]}
                    >
                      <View style={[styles.callControls, { marginTop: 0 }, isCompact && { gap: 12 }]}>
                        <TouchableOpacity
                          style={[
                            styles.callCtrlBtn,
                            callMuted && { backgroundColor: 'rgba(239, 68, 68, 0.25)', borderColor: '#EF4444', borderWidth: 1 },
                          ]}
                          onPress={() => setCallMuted((m) => !m)}
                          activeOpacity={0.8}
                        >
                          {callMuted ? <MicOff size={20} color="#EF4444" /> : <Mic size={20} color="#F8FAFC" />}
                          <Text style={[styles.callCtrlLabel, callMuted && { color: '#EF4444', fontWeight: '800' }]}>
                            {callMuted ? 'Mic Off' : 'Mute'}
                          </Text>
                        </TouchableOpacity>

                        <TouchableOpacity
                          style={[styles.callCtrlBtn, !callCameraOn && styles.callCtrlActive]}
                          onPress={() => setCallCameraOn((c) => !c)}
                        >
                          {callCameraOn ? <Video size={20} color="#F8FAFC" /> : <VideoOff size={20} color="#F8FAFC" />}
                          <Text style={styles.callCtrlLabel}>{callCameraOn ? 'Cam' : 'Cam off'}</Text>
                        </TouchableOpacity>

                        <TouchableOpacity
                          style={[styles.callCtrlBtn, !callCameraOn && { opacity: 0.45 }]}
                          disabled={!callCameraOn}
                          onPress={() => setCallFrontCamera((f) => !f)}
                        >
                          <RefreshCw size={19} color="#F8FAFC" />
                          <Text style={styles.callCtrlLabel}>{callFrontCamera ? 'Front' : 'Rear'}</Text>
                        </TouchableOpacity>

                        <TouchableOpacity
                          style={[styles.callCtrlBtn, callSpeaker && styles.callCtrlActive]}
                          onPress={() => setCallSpeaker((s) => !s)}
                        >
                          {callSpeaker ? <Volume2 size={20} color="#F8FAFC" /> : <VolumeX size={20} color="#F8FAFC" />}
                          <Text style={styles.callCtrlLabel}>{callSpeaker ? 'Speaker' : 'Earpiece'}</Text>
                        </TouchableOpacity>

                        <TouchableOpacity
                          style={[styles.callCtrlBtn, styles.hangupBtn]}
                          onPress={() => endCurrentCall(true)}
                        >
                          <PhoneOff size={20} color="#FFFFFF" />
                          <Text style={styles.callCtrlLabel}>End</Text>
                        </TouchableOpacity>
                      </View>
                    </View>
                  </View>
                );
              })()
            ) : (
              <ScrollView
                showsVerticalScrollIndicator={false}
                contentContainerStyle={[
                  styles.callScroll,
                  {
                    paddingTop: Math.max(insets.top + 20, 28),
                    paddingBottom: Math.max(insets.bottom + 24, 32),
                  },
                ]}
              >
                <View style={styles.callCard}>
                  <View
                    style={[
                      styles.callAvatar,
                      isShort && { width: 84, height: 84, borderRadius: 42 },
                    ]}
                  >
                    <ThreadAvatar uri={callTarget.avatar} name={callTarget.name} />
                  </View>
                  <Text style={styles.callName}>{callTarget.name}</Text>
                  <Text style={styles.callStatus}>
                    {callState === 'ringing'
                      ? 'Ringing...'
                      : awaitingVideoUpgrade
                        ? 'Requesting video switch...'
                        : `${String(Math.floor(callSeconds / 60)).padStart(2, '0')}:${String(callSeconds % 60).padStart(2, '0')}`}
                  </Text>

                  {videoUpgradeRequest ? (
                    <View style={styles.videoUpgradeCard}>
                      <Text style={styles.videoUpgradeTitle}>
                        {callTarget.name} wants to switch to Video Call
                      </Text>
                      <View style={styles.videoUpgradeActions}>
                        <TouchableOpacity
                          style={[styles.videoUpgradeBtn, styles.videoUpgradeDecline]}
                          onPress={() => {
                            setVideoUpgradeRequest(false);
                            if (callRoomId) {
                              getSocket().emit('call:video-response', {
                                callRoomId,
                                targetUserId: callTarget.partnerId,
                                accepted: false,
                              });
                              if (callTarget.partnerId) {
                                void sendCallBroadcast(callTarget.partnerId, 'call:video-response', {
                                  callRoomId,
                                  accepted: false,
                                });
                              }
                            }
                          }}
                        >
                          <Text style={styles.videoUpgradeBtnText}>Decline</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={[styles.videoUpgradeBtn, styles.videoUpgradeAccept]}
                          onPress={() => {
                            setVideoUpgradeRequest(false);
                            setCallMode('video');
                            setCallCameraOn(true);
                            if (callRoomId) {
                              getSocket().emit('call:video-response', {
                                callRoomId,
                                targetUserId: callTarget.partnerId,
                                accepted: true,
                              });
                              if (callTarget.partnerId) {
                                void sendCallBroadcast(callTarget.partnerId, 'call:video-response', {
                                  callRoomId,
                                  accepted: true,
                                });
                              }
                            }
                          }}
                        >
                          <Text style={[styles.videoUpgradeBtnText, { color: '#05060A' }]}>
                            Accept Video
                          </Text>
                        </TouchableOpacity>
                      </View>
                    </View>
                  ) : null}

                  <View style={[styles.callControls, isCompact && { gap: 12 }]}>
                    <TouchableOpacity
                      style={[styles.callCtrlBtn, callMuted && styles.callCtrlActive]}
                      onPress={() => setCallMuted((m) => !m)}
                    >
                      {callMuted ? <MicOff size={20} color="#F8FAFC" /> : <Mic size={20} color="#F8FAFC" />}
                      <Text style={styles.callCtrlLabel}>{callMuted ? 'Muted' : 'Mic'}</Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={[styles.callCtrlBtn, awaitingVideoUpgrade && styles.callCtrlActive]}
                      disabled={callState !== 'connected' || awaitingVideoUpgrade}
                      onPress={() => {
                        if (!callRoomId || callState !== 'connected') return;
                        setAwaitingVideoUpgrade(true);
                        getSocket().emit('call:video-request', {
                          callRoomId,
                          targetUserId: callTarget.partnerId,
                          requesterName: user?.name || 'Partner',
                        });
                        if (callTarget.partnerId) {
                          void sendCallBroadcast(callTarget.partnerId, 'call:video-request', {
                            callRoomId,
                          });
                        }
                      }}
                    >
                      <Video size={20} color="#F8FAFC" />
                      <Text style={styles.callCtrlLabel}>
                        {awaitingVideoUpgrade ? 'Asking...' : 'Video'}
                      </Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={[styles.callCtrlBtn, callSpeaker && styles.callCtrlActive]}
                      onPress={() => setCallSpeaker((s) => !s)}
                    >
                      {callSpeaker ? <Volume2 size={20} color="#F8FAFC" /> : <VolumeX size={20} color="#F8FAFC" />}
                      <Text style={styles.callCtrlLabel}>Speaker</Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={[styles.callCtrlBtn, styles.hangupBtn]}
                      onPress={() => endCurrentCall(true)}
                    >
                      <PhoneOff size={20} color="#FFFFFF" />
                      <Text style={styles.callCtrlLabel}>End</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              </ScrollView>
            )
          ) : null}
        </View>
      </Modal>

      <UserProfileModal
        visible={!!viewedProfile}
        profile={viewedProfile}
        onClose={() => setViewedProfile(null)}
      />

      <ReportModal
        visible={!!reportTarget}
        target={reportTarget}
        onClose={() => setReportTarget(null)}
        onSubmitted={(blockedToo) =>
          setDialog({
            title: blockedToo ? 'Reported & Blocked' : 'Report Submitted',
            message: blockedToo
              ? 'Messages from this user are now hidden.'
              : 'Our moderation team will review this within 24 hours.',
            tone: 'success',
            confirmLabel: 'Done',
          })
        }
      />

      <AppDialog dialog={dialog} onClose={() => setDialog(null)} />
    </View>
  );
}
