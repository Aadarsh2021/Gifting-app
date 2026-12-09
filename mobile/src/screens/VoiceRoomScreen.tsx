import React, { useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  TextInput,
  ScrollView,
  Modal,
  KeyboardAvoidingView,
  Platform,
  Image,
  Animated,
  Easing,
  StyleSheet,
  Alert,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { RouteProp, useNavigation, useRoute } from '@react-navigation/native';
import { LinearGradient } from '../components/LinearGradient';
import { LiveKitRoom, useLocalParticipant } from '@livekit/react-native';
import {
  Mic,
  MicOff,
  Volume2,
  VolumeX,
  Video,
  VideoOff,
  Gamepad2,
  Gift,
  Send,
  X,
  Lock,
  Unlock,
  Swords,
  Users,
  Crown,
  Coins,
  UserMinus,
  ListChecks,
  Flame,
  User,
} from 'lucide-react-native';
import { COLORS, RADIUS, SPACING } from '../theme/tokens';
import { RootStackParamList } from '../navigation/RootNavigator';
import { useAppStore } from '../store/useAppStore';
import { useGiftStore } from '../store/useGiftStore';
import { usePKStore } from '../store/usePKStore';
import { PROFANITY_BLOCKLIST } from '../data/catalog';
import { ChatMessage, GiftDef, SeatInfo } from '../types';
import GiftTrayModal from '../components/GiftTrayModal';
import GiftAnimationOverlay from '../components/GiftAnimationOverlay';
import GreedyGameModal from '../components/GreedyGameModal';
import PenaltyWheelModal, { PKWinner } from '../components/PenaltyWheelModal';
import UserProfileModal, { PublicProfileData } from '../components/UserProfileModal';
import { getSocket } from '../services/socket';
import { fetchLiveKitToken } from '../services/api';
import { ENV } from '../config/env';

const LIVEKIT_AUDIO_OPTIONS = { noiseSuppression: true, echoCancellation: true };

const SEAT_AVATARS = [
  'https://i.pravatar.cc/120?u=indigo-aarav',
  'https://i.pravatar.cc/120?u=indigo-kabir',
  'https://i.pravatar.cc/120?u=indigo-simran',
  'https://i.pravatar.cc/120?u=indigo-riya',
  'https://i.pravatar.cc/120?u=indigo-karthik',
];

const QUICK_REACTIONS = ['❤️', '🔥', '👏', '😂'] as const;
const QUICK_CHIPS = ['GG!', 'Sing!', '2x Push!'] as const;

interface ProgramItem {
  id: string;
  label: string;
  votes: number;
}

const INITIAL_PROGRAMS: ProgramItem[] = [
  { id: 'pr-1', label: 'Sing Bollywood Hook', votes: 18 },
  { id: 'pr-2', label: '20 Push-Ups Live', votes: 14 },
  { id: 'pr-3', label: '30s Freestyle Rap', votes: 9 },
  { id: 'pr-4', label: 'Shayari Round', votes: 11 },
];

interface FloatingParticle {
  id: string;
  emoji: string;
  offsetX: number;
}

function FloatingEmoji({ emoji, offsetX, onDone }: { emoji: string; offsetX: number; onDone: () => void }) {
  const prog = useRef(new Animated.Value(0)).current;
  const onDoneRef = useRef(onDone);
  onDoneRef.current = onDone;

  useEffect(() => {
    Animated.timing(prog, {
      toValue: 1,
      duration: 1500,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start(() => onDoneRef.current());
  }, [prog]);

  const translateY = prog.interpolate({ inputRange: [0, 1], outputRange: [0, -210] });
  const scale = prog.interpolate({ inputRange: [0, 0.2, 1], outputRange: [0.5, 1.2, 0.9] });
  const opacity = prog.interpolate({ inputRange: [0, 0.75, 1], outputRange: [1, 0.9, 0] });

  return (
    <Animated.Text
      style={[
        styles.floatingEmoji,
        {
          right: 18 + offsetX,
          opacity,
          transform: [{ translateY }, { scale }],
        },
      ]}
    >
      {emoji}
    </Animated.Text>
  );
}

function LiveKitMicSync({ muted }: { muted: boolean }) {
  const { localParticipant } = useLocalParticipant();
  useEffect(() => {
    if (localParticipant) {
      void localParticipant.setMicrophoneEnabled(!muted);
    }
  }, [localParticipant, muted]);
  return null;
}

function SeatAvatar({ uri, label }: { uri?: string; label: string }) {
  const [failed, setFailed] = useState(false);
  if (uri && !failed) {
    return (
      <Image
        source={{ uri }}
        style={styles.seatAvatarImg}
        resizeMode="cover"
        onError={() => setFailed(true)}
      />
    );
  }
  return <Text style={styles.seatInitial}>{label.charAt(0).toUpperCase()}</Text>;
}

export default function VoiceRoomScreen() {
  const navigation = useNavigation();
  const route = useRoute<RouteProp<RootStackParamList, 'VoiceRoom'>>();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { user, followingIds, toggleFollow, updateBalances } = useAppStore();
  const { enqueueGift } = useGiftStore();
  const {
    status: pkStatus,
    mode: pkMode,
    opponentName,
    redScore,
    blueScore,
    secondsLeft,
    is2xBuff,
    startLocalPK,
    syncPK,
    resetPK,
  } = usePKStore();

  const hostName = route.params.hostName || 'Ananya';
  const totalSeats = route.params.seatCount ?? 12;
  const following = followingIds.includes(hostName);

  const [micMuted, setMicMuted] = useState(true);
  const [speakerOn, setSpeakerOn] = useState(true);
  const [camOn, setCamOn] = useState(true);
  const [lkToken, setLkToken] = useState<string | null>(null);
  const [giftModalVisible, setGiftModalVisible] = useState(false);
  const [giftRecipient, setGiftRecipient] = useState<string>(hostName);
  const [gameModalVisible, setGameModalVisible] = useState(false);
  const [listenersVisible, setListenersVisible] = useState(false);
  const [programVisible, setProgramVisible] = useState(false);
  const [selectedSeatNo, setSelectedSeatNo] = useState<number | null>(null);
  const [viewedProfile, setViewedProfile] = useState<PublicProfileData | null>(null);
  const [penaltyWinner, setPenaltyWinner] = useState<PKWinner | null>(null);
  const [chatInput, setChatInput] = useState('');
  const [mySeatNo, setMySeatNo] = useState<number | null>(null);
  const [invitedListeners, setInvitedListeners] = useState<string[]>([]);
  const [particles, setParticles] = useState<FloatingParticle[]>([]);
  const [programs, setPrograms] = useState<ProgramItem[]>(INITIAL_PROGRAMS);
  const [votedProgramId, setVotedProgramId] = useState<string | null>(null);

  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'sys-1',
      user: 'System',
      text: 'AI Noise Cancellation & 3-Strike Safety active. Tap any open seat to join mic!',
      kind: 'system',
    },
    {
      id: 'c1',
      user: 'Aarav',
      vipBadge: 'VIP 4',
      text: "Let's play Greedy or start a 1v1 Video PK!",
      kind: 'chat',
    },
  ]);

  const chatScrollRef = useRef<ScrollView>(null);
  const speakPulse = useRef(new Animated.Value(0.6)).current;
  const buffPulse = useRef(new Animated.Value(0.65)).current;

  const [seats, setSeats] = useState<SeatInfo[]>(() =>
    Array.from({ length: totalSeats }, (_, idx) => ({
      seatNo: idx + 1,
      label:
        idx === 0
          ? hostName
          : idx < Math.min(5, totalSeats - 1)
            ? ['Kabir', 'Zoya', 'Rohan', 'Aarav'][idx - 1]
            : idx === totalSeats - 1
              ? 'VIP Seat'
              : 'Open',
      occupied: idx < Math.min(5, totalSeats - 1),
      locked: idx === totalSeats - 1,
      muted: idx !== 0 && idx !== 1,
      speaking: idx === 0 || idx === 1,
    })),
  );

  const selectedSeat = seats.find((s) => s.seatNo === selectedSeatNo) ?? null;

  useEffect(() => {
    const anim = Animated.loop(
      Animated.sequence([
        Animated.timing(speakPulse, { toValue: 1, duration: 750, useNativeDriver: true }),
        Animated.timing(speakPulse, { toValue: 0.5, duration: 750, useNativeDriver: true }),
      ]),
    );
    anim.start();
    return () => anim.stop();
  }, [speakPulse]);

  useEffect(() => {
    if (!is2xBuff) return;
    const anim = Animated.loop(
      Animated.sequence([
        Animated.timing(buffPulse, { toValue: 1, duration: 400, useNativeDriver: true }),
        Animated.timing(buffPulse, { toValue: 0.55, duration: 400, useNativeDriver: true }),
      ]),
    );
    anim.start();
    return () => anim.stop();
  }, [buffPulse, is2xBuff]);

  // Auto-start 1v1 Video PK when entering a PK category room
  useEffect(() => {
    if (route.params.category === 'PK') {
      startLocalPK('video');
    }
  }, [route.params.category, startLocalPK]);

  // Local PK countdown + simulated rival pushes when backend socket is offline
  useEffect(() => {
    if (pkStatus !== 'running') return;
    const t = setInterval(() => {
      const state = usePKStore.getState();
      if (state.status !== 'running') return;
      const nextSec = Math.max(0, state.secondsLeft - 1);
      if (nextSec === 0) {
        const w: PKWinner =
          state.redScore > state.blueScore
            ? 'red'
            : state.blueScore > state.redScore
              ? 'blue'
              : 'draw';
        state.syncPK({ status: 'finished', secondsLeft: 0, winner: w });
        setPenaltyWinner(w);
      } else {
        const opponentBoost = nextSec % 6 === 0 ? (nextSec <= 30 ? 80 : 40) : 0;
        state.syncPK({
          secondsLeft: nextSec,
          is2xBuff: nextSec <= 30,
          blueScore: state.blueScore + opponentBoost,
        });
      }
    }, 1000);
    return () => clearInterval(t);
  }, [pkStatus]);

  useEffect(() => {
    let active = true;
    fetchLiveKitToken({
      roomId: route.params.roomId,
      userId: user?.id ?? 'guest',
      userName: user?.name ?? 'Guest',
      canPublish: true,
    })
      .then((token) => {
        if (active) setLkToken(token);
      })
      .catch(() => {
        // Offline / demo fallback when local LiveKit server is not running
      });

    const socket = getSocket();
    socket.connect();
    socket.emit('room:join', { roomId: route.params.roomId });

    const onChat = (payload: { user: string; text: string }) => {
      setMessages((prev) => [
        ...prev.slice(-30),
        { id: `sock-${Date.now()}`, user: payload.user, text: payload.text, kind: 'chat' },
      ]);
    };

    const onGiftReceived = (payload: {
      giftId: number;
      giftName?: string;
      senderId: string;
      senderName?: string;
      coins: number;
      multiplier?: number;
      ledger?: { host_points?: number; lucky_bonus?: number };
    }) => {
      if (payload.senderId === user?.id) return;
      const hostPoints = payload.ledger?.host_points ?? Math.floor((payload.coins * 75) / 100);
      const luckyBonus = payload.ledger?.lucky_bonus ?? 0;
      enqueueGift({
        id: `rx-${Date.now()}`,
        giftId: payload.giftId,
        name: payload.giftName ?? 'Gift',
        comboCount: 1,
        coinsSpent: payload.coins,
        hostPoints,
        luckyBonus,
        multiplier: payload.multiplier ?? 1,
        senderName: payload.senderName ?? 'Guest',
        roomId: route.params.roomId,
      });
      updateBalances(0, hostPoints);
    };

    const onPKUpdate = (payload: { redScore: number; blueScore: number; secondsLeft: number; is2xBuff: boolean }) => {
      syncPK({ status: 'running', ...payload });
    };

    const onPKEnded = (payload: { winner: PKWinner }) => {
      syncPK({ status: 'finished', winner: payload.winner });
      setPenaltyWinner(payload.winner);
    };

    socket.on('chat:message', onChat);
    socket.on('gift:received', onGiftReceived);
    socket.on('pk:update', onPKUpdate);
    socket.on('pk:ended', onPKEnded);

    return () => {
      active = false;
      socket.off('chat:message', onChat);
      socket.off('gift:received', onGiftReceived);
      socket.off('pk:update', onPKUpdate);
      socket.off('pk:ended', onPKEnded);
      socket.disconnect();
      resetPK();
    };
  }, [route.params.roomId, user?.id, user?.name, enqueueGift, syncPK, resetPK, updateBalances]);

  const spawnReaction = (emoji: string) => {
    const id = `p-${Date.now()}-${Math.random()}`;
    const offsetX = Math.floor(Math.random() * 28);
    setParticles((prev) => [...prev.slice(-10), { id, emoji, offsetX }]);
  };

  const handleSeatPress = (seat: SeatInfo) => {
    if (seat.seatNo === mySeatNo) {
      setSeats((prev) =>
        prev.map((s) =>
          s.seatNo === seat.seatNo
            ? { ...s, occupied: false, label: 'Open', muted: true, speaking: false }
            : s,
        ),
      );
      setMySeatNo(null);
      setMicMuted(true);
      return;
    }

    if (seat.locked || seat.occupied) {
      setSelectedSeatNo(seat.seatNo);
      return;
    }

    const myName = user?.name ?? 'You';
    setSeats((prev) =>
      prev.map((s) => {
        if (s.seatNo === mySeatNo) {
          return { ...s, occupied: false, label: 'Open', muted: true, speaking: false };
        }
        if (s.seatNo === seat.seatNo) {
          return { ...s, occupied: true, label: myName, muted: false, speaking: true };
        }
        return s;
      }),
    );
    setMySeatNo(seat.seatNo);
    setMicMuted(false);
  };

  const toggleSeatLock = (seatNo: number) => {
    setSeats((prev) => prev.map((s) => (s.seatNo === seatNo ? { ...s, locked: !s.locked } : s)));
  };

  const toggleSeatMute = (seatNo: number) => {
    setSeats((prev) =>
      prev.map((s) =>
        s.seatNo === seatNo ? { ...s, muted: !s.muted, speaking: s.muted } : s,
      ),
    );
  };

  const removeFromSeat = (seatNo: number) => {
    if (seatNo === 1) return;
    setSeats((prev) =>
      prev.map((s) =>
        s.seatNo === seatNo
          ? { ...s, occupied: false, label: 'Open', muted: true, speaking: false }
          : s,
      ),
    );
    if (seatNo === mySeatNo) {
      setMySeatNo(null);
      setMicMuted(true);
    }
    setSelectedSeatNo(null);
  };

  const inviteListenerToMic = (listenerName: string) => {
    const openSeat = seats.find((s) => !s.occupied && !s.locked);
    if (!openSeat) {
      Alert.alert('All Seats Full', 'Unlock or clear a seat first.');
      return;
    }
    setSeats((prev) =>
      prev.map((s) =>
        s.seatNo === openSeat.seatNo
          ? { ...s, occupied: true, label: listenerName, muted: false, speaking: true }
          : s,
      ),
    );
    setInvitedListeners((prev) => [...prev, listenerName]);
    setMessages((prev) => [
      ...prev.slice(-30),
      { id: `inv-${Date.now()}`, user: 'System', text: `${listenerName} joined Mic #${openSeat.seatNo}!`, kind: 'system' },
    ]);
  };

  const toggleMic = () => {
    const nextMuted = !micMuted;
    setMicMuted(nextMuted);
    if (mySeatNo !== null) {
      setSeats((prev) =>
        prev.map((s) =>
          s.seatNo === mySeatNo ? { ...s, muted: nextMuted, speaking: !nextMuted } : s,
        ),
      );
    }
  };

  const sendChat = (overrideText?: string) => {
    const trimmed = (overrideText ?? chatInput).trim();
    if (!trimmed) return;
    if (PROFANITY_BLOCKLIST.some((w) => trimmed.toLowerCase().includes(w))) {
      Alert.alert('3-Strike Warning', 'Please keep room chat respectful. Warning 1/3.');
      return;
    }
    const msg = { roomId: route.params.roomId, user: user?.name ?? 'Guest', text: trimmed };
    getSocket().emit('chat:message', msg);
    setMessages((prev) => [
      ...prev.slice(-30),
      {
        id: String(Date.now()),
        user: msg.user,
        vipBadge: user?.vipDaysLeft ? 'VIP 4' : undefined,
        text: msg.text,
        kind: 'chat',
      },
    ]);
    if (!overrideText) setChatInput('');
  };

  const handleGiftSent = (
    gift: GiftDef,
    combo: number,
    luckyBonus: number,
    multiplier: number,
    recipient: string,
    actualCost: number,
  ) => {
    const totalCost = actualCost;
    const hostPoints = Math.floor((totalCost * 75) / 100);
    enqueueGift({
      id: String(Date.now()),
      giftId: gift.id,
      name: gift.name,
      comboCount: combo,
      coinsSpent: totalCost,
      hostPoints,
      luckyBonus,
      multiplier,
      senderName: user?.name ?? 'Guest',
      roomId: route.params.roomId,
    });
    if (pkStatus === 'running') {
      const state = usePKStore.getState();
      const applied = state.is2xBuff ? totalCost * 2 : totalCost;
      state.syncPK({ redScore: state.redScore + applied });
      getSocket().emit('pk:score', { roomId: route.params.roomId, side: 'red', delta: totalCost });
    }
    setMessages((prev) => [
      ...prev.slice(-30),
      {
        id: `gift-${Date.now()}`,
        user: user?.name ?? 'Guest',
        text: `sent ${gift.name} x${combo} to ${recipient}${multiplier > 1 ? ` (${multiplier}x Lucky +${luckyBonus}!)` : ''}`,
        kind: 'gift',
      },
    ]);
  };

  const togglePK = () => {
    if (pkStatus === 'running') {
      const w: PKWinner = redScore > blueScore ? 'red' : blueScore > redScore ? 'blue' : 'draw';
      resetPK();
      setPenaltyWinner(w);
    } else {
      startLocalPK('video');
      getSocket().emit('pk:start', { roomId: route.params.roomId });
    }
  };

  const voteProgram = (id: string) => {
    if (votedProgramId === id) return;
    setPrograms((prev) =>
      prev.map((p) => {
        if (p.id === id) return { ...p, votes: p.votes + 1 };
        if (p.id === votedProgramId) return { ...p, votes: Math.max(0, p.votes - 1) };
        return p;
      }),
    );
    setVotedProgramId(id);
  };

  const totalPK = Math.max(1, redScore + blueScore);
  const redPct = Math.round((redScore / totalPK) * 100);
  const totalVotes = Math.max(1, programs.reduce((sum, p) => sum + p.votes, 0));
  const isCompact = width < 360;
  const isTablet = width >= 600;
  const seatWidth = isTablet ? '15.5%' : '23.2%';

  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <View
        style={[
          styles.container,
          {
            paddingTop: Math.max(insets.top + 8, 16),
            paddingBottom: Math.max(insets.bottom + 10, 16),
            paddingHorizontal: isCompact ? 12 : 16,
          },
        ]}
      >
        {lkToken ? (
          <LiveKitRoom
            serverUrl={ENV.LIVEKIT_URL}
            token={lkToken}
            connect
            audio={LIVEKIT_AUDIO_OPTIONS}
            onError={() => setLkToken(null)}
          >
            <LiveKitMicSync muted={micMuted} />
          </LiveKitRoom>
        ) : null}

        {/* Top-Pinned Global Mega Gift Marquee */}
        <LinearGradient
          colors={[COLORS.accentIndigo, '#7C3AED']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 0 }}
          style={styles.globalMarquee}
        >
          <Text style={styles.globalMarqueeText} numberOfLines={1}>
            Global: Rahul sent Royal Castle to Ananya • 75% Fair Host Split!
          </Text>
        </LinearGradient>

        {/* Room Top Bar */}
        <View style={styles.topBar}>
          <View style={styles.hostLeft}>
            <TouchableOpacity
              style={styles.hostAvatar}
              onPress={() => setViewedProfile({ name: hostName, avatar: SEAT_AVATARS[0] })}
            >
              <SeatAvatar uri={SEAT_AVATARS[0]} label={hostName} />
            </TouchableOpacity>
            <TouchableOpacity
              style={{ flexShrink: 1 }}
              onPress={() => setViewedProfile({ name: hostName, avatar: SEAT_AVATARS[0] })}
            >
              <Text style={styles.roomTitle} numberOfLines={1}>{route.params.title}</Text>
              <Text style={styles.roomSub} numberOfLines={1}>ID: {route.params.roomId} • AI Noise Cancel</Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => toggleFollow(hostName)}
              style={[styles.followPill, following && styles.followingPill]}
            >
              <Text style={styles.followText}>{following ? 'Following' : '+ Follow'}</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.topRight}>
            <TouchableOpacity style={styles.taskMiniPill} onPress={() => setProgramVisible(true)}>
              <ListChecks size={12} color={COLORS.gold} />
            </TouchableOpacity>
            <View style={styles.coinMiniPill}>
              <Coins size={11} color={COLORS.gold} />
              <Text style={styles.coinMiniText}>{(user?.coins ?? 0).toLocaleString()}</Text>
            </View>
            <TouchableOpacity style={styles.viewerPill} onPress={() => setListenersVisible(true)}>
              <Users size={11} color={COLORS.textPrimary} />
              <Text style={styles.viewerText}>1.2k</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={() => navigation.goBack()} style={styles.closeBtn}>
              <X size={16} color={COLORS.textPrimary} />
            </TouchableOpacity>
          </View>
        </View>

        {/* 1v1 Video PK Split-Screen Stage + Live Timer */}
        {pkStatus === 'running' ? (
          <View style={styles.pkStageBox}>
            <View style={styles.pkHeaderRow}>
              <View style={styles.pkModeToggle}>
                <TouchableOpacity
                  onPress={() => syncPK({ mode: 'video' })}
                  style={[styles.pkModeBtn, pkMode === 'video' && styles.pkModeBtnActive]}
                >
                  <Video size={11} color={pkMode === 'video' ? '#FFFFFF' : COLORS.textSecondary} />
                  <Text style={[styles.pkModeText, pkMode === 'video' && { color: '#FFFFFF' }]}>
                    1v1 Video PK
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => syncPK({ mode: 'voice' })}
                  style={[styles.pkModeBtn, pkMode === 'voice' && styles.pkModeBtnActive]}
                >
                  <Mic size={11} color={pkMode === 'voice' ? '#FFFFFF' : COLORS.textSecondary} />
                  <Text style={[styles.pkModeText, pkMode === 'voice' && { color: '#FFFFFF' }]}>
                    Voice PK
                  </Text>
                </TouchableOpacity>
              </View>

              <Animated.View
                style={[
                  styles.pkTimerPill,
                  is2xBuff && { borderColor: COLORS.gold, borderWidth: 1, opacity: buffPulse },
                ]}
              >
                <Flame size={12} color={is2xBuff ? COLORS.gold : COLORS.accentMagenta} />
                <Text style={styles.pkTimerText}>
                  {Math.floor(secondsLeft / 60)}:{String(secondsLeft % 60).padStart(2, '0')}
                </Text>
                {is2xBuff ? <Text style={styles.buffTag}>2x BUFF!</Text> : null}
              </Animated.View>
            </View>

            {pkMode === 'video' ? (
              <View style={styles.videoSplitRow}>
                {/* Red Squad Video Feed */}
                <LinearGradient colors={['#4C1D95', '#9D174D']} style={styles.videoTile}>
                  {camOn ? (
                    <Image
                      source={{ uri: SEAT_AVATARS[0] }}
                      style={styles.videoFeedImg}
                      resizeMode="cover"
                    />
                  ) : (
                    <View style={styles.camOffBox}>
                      <VideoOff size={22} color={COLORS.textSecondary} />
                      <Text style={styles.camOffText}>Camera Off</Text>
                    </View>
                  )}
                  <LinearGradient
                    colors={['rgba(0,0,0,0.55)', 'transparent', 'rgba(0,0,0,0.82)']}
                    style={StyleSheet.absoluteFillObject}
                  />
                  <View style={styles.videoTopTags}>
                    <View style={styles.redLiveBadge}>
                      <Text style={styles.liveBadgeText}>RED • LIVE</Text>
                    </View>
                    <TouchableOpacity onPress={() => setCamOn((c) => !c)} style={styles.camToggleBtn}>
                      {camOn ? <Video size={11} color="#FFFFFF" /> : <VideoOff size={11} color="#FFFFFF" />}
                    </TouchableOpacity>
                  </View>
                  <View style={styles.videoBottomMeta}>
                    <Text style={styles.videoHostName} numberOfLines={1}>
                      {redScore >= blueScore ? '👑 ' : ''}{hostName}
                    </Text>
                    <Text style={styles.videoScoreRed}>{redScore.toLocaleString()}</Text>
                  </View>
                </LinearGradient>

                {/* Center VS Emblem */}
                <View style={styles.vsBadge}>
                  <Text style={styles.vsText}>VS</Text>
                </View>

                {/* Blue Squad Video Feed */}
                <LinearGradient colors={['#1E1B4B', '#1D4ED8']} style={styles.videoTile}>
                  <Image
                    source={{ uri: SEAT_AVATARS[1] }}
                    style={styles.videoFeedImg}
                    resizeMode="cover"
                  />
                  <LinearGradient
                    colors={['rgba(0,0,0,0.55)', 'transparent', 'rgba(0,0,0,0.82)']}
                    style={StyleSheet.absoluteFillObject}
                  />
                  <View style={styles.videoTopTags}>
                    <View style={styles.blueLiveBadge}>
                      <Text style={styles.liveBadgeText}>BLUE • PK</Text>
                    </View>
                  </View>
                  <View style={styles.videoBottomMeta}>
                    <Text style={styles.videoHostName} numberOfLines={1}>
                      {blueScore > redScore ? '👑 ' : ''}{opponentName}
                    </Text>
                    <Text style={styles.videoScoreBlue}>{blueScore.toLocaleString()}</Text>
                  </View>
                </LinearGradient>
              </View>
            ) : null}

            <View style={styles.pkScoreLine}>
              <Text style={[styles.pkScore, { color: COLORS.accentMagenta }]}>
                Red {redScore.toLocaleString()}
              </Text>
              <Text style={styles.pkLeadNote}>
                {redScore >= blueScore ? 'Red Squad Leading' : 'Blue Squad Leading'}
              </Text>
              <Text style={[styles.pkScore, { color: COLORS.accentIndigoGlow }]}>
                {blueScore.toLocaleString()} Blue
              </Text>
            </View>

            <View style={styles.pkTrack}>
              <View style={[styles.pkRed, { width: `${redPct}%` as `${number}%` }]} />
              <View style={styles.pkDivider} />
            </View>
          </View>
        ) : (
          /* Responsive Mic Seat Grid when not in full Video PK */
          <View style={styles.seatGrid}>
            {seats.map((seat, idx) => {
              const isHost = seat.seatNo === 1;
              const isMe = seat.seatNo === mySeatNo;
              const ringColor = isHost
                ? COLORS.gold
                : isMe
                  ? COLORS.emerald
                  : seat.speaking
                    ? seat.seatNo % 2 === 0
                      ? COLORS.accentIndigoGlow
                      : COLORS.accentMagenta
                    : COLORS.borderSubtle;

              return (
                <TouchableOpacity
                  key={seat.seatNo}
                  style={[styles.seatItem, { width: seatWidth }]}
                  activeOpacity={0.8}
                  onPress={() => handleSeatPress(seat)}
                  onLongPress={() => toggleSeatLock(seat.seatNo)}
                >
                  <View style={styles.seatCircleWrap}>
                    {seat.speaking && seat.occupied ? (
                      <Animated.View
                        style={[
                          styles.speakHalo,
                          { borderColor: ringColor, opacity: speakPulse },
                        ]}
                      />
                    ) : null}
                    <View style={[styles.seatCircle, { borderColor: ringColor }]}>
                      {seat.occupied ? (
                        <SeatAvatar
                          uri={!isMe ? SEAT_AVATARS[idx % SEAT_AVATARS.length] : undefined}
                          label={seat.label}
                        />
                      ) : seat.locked ? (
                        <Lock size={16} color={COLORS.gold} />
                      ) : (
                        <Mic size={16} color={COLORS.textSecondary} />
                      )}
                    </View>
                    {isHost ? (
                      <View style={styles.crownPin}>
                        <Crown size={9} color="#2A1700" />
                      </View>
                    ) : seat.occupied && seat.muted ? (
                      <View style={styles.mutePin}>
                        <MicOff size={9} color="#FFFFFF" />
                      </View>
                    ) : null}
                  </View>

                  <View
                    style={[
                      styles.seatBadge,
                      isHost && { backgroundColor: COLORS.gold },
                      isMe && { backgroundColor: COLORS.emerald },
                    ]}
                  >
                    <Text
                      style={[
                        styles.seatLabel,
                        (isHost || isMe) && { color: COLORS.bgPrimary },
                      ]}
                      numberOfLines={1}
                    >
                      {isHost ? 'Host' : isMe ? 'You' : seat.label}
                    </Text>
                  </View>
                </TouchableOpacity>
              );
            })}
          </View>
        )}

        {/* Floating Live Chat + Reaction Particles */}
        <View style={styles.chatAreaWrap}>
          <ScrollView
            ref={chatScrollRef}
            style={styles.chatBox}
            contentContainerStyle={styles.chatContent}
            onContentSizeChange={() => chatScrollRef.current?.scrollToEnd({ animated: true })}
            showsVerticalScrollIndicator={false}
          >
            {messages.map((m) => (
              <View
                key={m.id}
                style={[
                  styles.chatBubble,
                  m.kind === 'gift' && styles.chatBubbleGift,
                  m.kind === 'system' && styles.chatBubbleSys,
                ]}
              >
                <Text style={styles.chatLine}>
                  {m.vipBadge ? <Text style={styles.vipChatTag}>[{m.vipBadge}] </Text> : null}
                  <Text
                    style={[
                      styles.chatUser,
                      m.kind === 'gift' && { color: COLORS.gold },
                      m.kind === 'system' && { color: COLORS.emerald },
                    ]}
                  >
                    {m.user}:{' '}
                  </Text>
                  {m.text}
                </Text>
              </View>
            ))}
          </ScrollView>

          <View style={styles.particlesLayer} pointerEvents="none">
            {particles.map((p) => (
              <FloatingEmoji
                key={p.id}
                emoji={p.emoji}
                offsetX={p.offsetX}
                onDone={() => setParticles((prev) => prev.filter((item) => item.id !== p.id))}
              />
            ))}
          </View>
        </View>

        {/* Quick Reaction & Chat Strip */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.reactionBar}
          contentContainerStyle={styles.reactionBarContent}
        >
          {QUICK_REACTIONS.map((emoji) => (
            <TouchableOpacity
              key={emoji}
              style={styles.emojiBtn}
              onPress={() => spawnReaction(emoji)}
            >
              <Text style={styles.emojiText}>{emoji}</Text>
            </TouchableOpacity>
          ))}
          {QUICK_CHIPS.map((chip) => (
            <TouchableOpacity
              key={chip}
              style={styles.quickChip}
              onPress={() => sendChat(chip)}
            >
              <Text style={styles.quickChipText}>{chip}</Text>
            </TouchableOpacity>
          ))}
          <TouchableOpacity style={styles.programChip} onPress={() => setProgramVisible(true)}>
            <ListChecks size={12} color={COLORS.gold} />
            <Text style={styles.programChipText}>Vote Task</Text>
          </TouchableOpacity>
        </ScrollView>

        {/* Chat Input */}
        <View style={styles.chatInputRow}>
          <TextInput
            style={styles.input}
            placeholder="Say hi in room..."
            placeholderTextColor={COLORS.textSecondary}
            value={chatInput}
            onChangeText={setChatInput}
            onSubmitEditing={() => sendChat()}
            returnKeyType="send"
          />
          <TouchableOpacity style={styles.sendChatBtn} onPress={() => sendChat()}>
            <Send size={15} color={COLORS.textPrimary} />
          </TouchableOpacity>
        </View>

        {/* Bottom Action Dock */}
        <View style={styles.dock}>
          <View style={styles.dockLeft}>
            <TouchableOpacity
              onPress={toggleMic}
              style={[styles.iconCircle, !micMuted && { backgroundColor: COLORS.accentIndigo }]}
            >
              {micMuted ? <MicOff size={17} color={COLORS.textPrimary} /> : <Mic size={17} color={COLORS.textPrimary} />}
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.iconCircle, !speakerOn && { borderColor: COLORS.danger }]}
              onPress={() => setSpeakerOn((s) => !s)}
            >
              {speakerOn ? (
                <Volume2 size={17} color={COLORS.emerald} />
              ) : (
                <VolumeX size={17} color={COLORS.textSecondary} />
              )}
            </TouchableOpacity>
            <TouchableOpacity style={styles.iconCircle} onPress={() => setGameModalVisible(true)}>
              <Gamepad2 size={17} color={COLORS.emerald} />
            </TouchableOpacity>
          </View>

          <View style={styles.dockRight}>
            <TouchableOpacity onPress={togglePK} style={styles.pkPill}>
              <Swords size={14} color={COLORS.textPrimary} />
              <Text style={styles.pkPillText}>
                {pkStatus === 'running' ? 'End PK' : 'Video PK'}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => {
                setGiftRecipient(hostName);
                setGiftModalVisible(true);
              }}
              style={styles.giftCircle}
            >
              <Gift size={19} color={COLORS.bgPrimary} />
            </TouchableOpacity>
          </View>
        </View>

        <GiftAnimationOverlay />
        <GiftTrayModal
          visible={giftModalVisible}
          roomId={route.params.roomId}
          targetRecipient={giftRecipient}
          onClose={() => setGiftModalVisible(false)}
          onGiftSent={handleGiftSent}
        />
        <GreedyGameModal visible={gameModalVisible} onClose={() => setGameModalVisible(false)} />
        <PenaltyWheelModal visible={!!penaltyWinner} winner={penaltyWinner} onClose={() => setPenaltyWinner(null)} />

        {/* Viewer Program List Modal */}
        <Modal
          visible={programVisible}
          transparent
          animationType="slide"
          onRequestClose={() => setProgramVisible(false)}
        >
          <View style={styles.sheetBackdrop}>
            <View style={[styles.actionSheet, { paddingBottom: Math.max(insets.bottom + 16, 22) }]}>
              <View style={styles.sheetTop}>
                <Text style={styles.sheetTitle}>Viewer Program List (Vote Next Task)</Text>
                <TouchableOpacity onPress={() => setProgramVisible(false)} style={styles.closeBtn}>
                  <X size={16} color={COLORS.textSecondary} />
                </TouchableOpacity>
              </View>
              {programs.map((item) => {
                const voted = votedProgramId === item.id;
                const pct = Math.round((item.votes / totalVotes) * 100);
                return (
                  <TouchableOpacity
                    key={item.id}
                    onPress={() => voteProgram(item.id)}
                    style={[styles.programRow, voted && styles.programRowActive]}
                  >
                    <View style={styles.programRowTop}>
                      <Text style={styles.actionBtnText}>{item.label}</Text>
                      <Text style={styles.programVotes}>
                        {item.votes} votes ({pct}%)
                      </Text>
                    </View>
                    <View style={styles.programTrack}>
                      <View style={[styles.programFill, { width: `${pct}%` as `${number}%` }]} />
                    </View>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>
        </Modal>

        {/* Seat Actions Modal */}
        <Modal
          visible={!!selectedSeat}
          transparent
          animationType="slide"
          onRequestClose={() => setSelectedSeatNo(null)}
        >
          <View style={styles.sheetBackdrop}>
            <View style={[styles.actionSheet, { paddingBottom: Math.max(insets.bottom + 16, 22) }]}>
              {selectedSeat ? (
                <>
                  <View style={styles.sheetTop}>
                    <Text style={styles.sheetTitle}>
                      Seat #{selectedSeat.seatNo} • {selectedSeat.occupied ? selectedSeat.label : selectedSeat.locked ? 'Locked' : 'Open'}
                    </Text>
                    <TouchableOpacity onPress={() => setSelectedSeatNo(null)} style={styles.closeBtn}>
                      <X size={16} color={COLORS.textSecondary} />
                    </TouchableOpacity>
                  </View>

                  {selectedSeat.occupied ? (
                    <View style={styles.actionList}>
                      <TouchableOpacity
                        style={styles.actionBtn}
                        onPress={() => {
                          const target = selectedSeat.label;
                          setSelectedSeatNo(null);
                          setViewedProfile({ name: target });
                        }}
                      >
                        <User size={16} color={COLORS.accentIndigoGlow} />
                        <Text style={styles.actionBtnText}>View {selectedSeat.label}&apos;s Profile</Text>
                      </TouchableOpacity>

                      <TouchableOpacity
                        style={styles.actionBtn}
                        onPress={() => {
                          const target = selectedSeat.label;
                          setSelectedSeatNo(null);
                          setGiftRecipient(target);
                          setGiftModalVisible(true);
                        }}
                      >
                        <Gift size={16} color={COLORS.gold} />
                        <Text style={styles.actionBtnText}>Send Gift to {selectedSeat.label}</Text>
                      </TouchableOpacity>

                      <TouchableOpacity
                        style={styles.actionBtn}
                        onPress={() => toggleSeatMute(selectedSeat.seatNo)}
                      >
                        {selectedSeat.muted ? (
                          <Mic size={16} color={COLORS.emerald} />
                        ) : (
                          <MicOff size={16} color={COLORS.textSecondary} />
                        )}
                        <Text style={styles.actionBtnText}>
                          {selectedSeat.muted ? 'Unmute Mic' : 'Mute Mic'}
                        </Text>
                      </TouchableOpacity>

                      {selectedSeat.seatNo !== 1 ? (
                        <TouchableOpacity
                          style={[styles.actionBtn, styles.dangerBtn]}
                          onPress={() => removeFromSeat(selectedSeat.seatNo)}
                        >
                          <UserMinus size={16} color={COLORS.danger} />
                          <Text style={[styles.actionBtnText, { color: COLORS.danger }]}>
                            Remove from Seat
                          </Text>
                        </TouchableOpacity>
                      ) : null}
                    </View>
                  ) : null}

                  <TouchableOpacity
                    style={styles.actionBtn}
                    onPress={() => {
                      toggleSeatLock(selectedSeat.seatNo);
                      setSelectedSeatNo(null);
                    }}
                  >
                    {selectedSeat.locked ? (
                      <Unlock size={16} color={COLORS.emerald} />
                    ) : (
                      <Lock size={16} color={COLORS.gold} />
                    )}
                    <Text style={styles.actionBtnText}>
                      {selectedSeat.locked ? 'Unlock Seat' : 'Lock Seat'}
                    </Text>
                  </TouchableOpacity>
                </>
              ) : null}
            </View>
          </View>
        </Modal>

        {/* Room Listeners Modal */}
        <Modal
          visible={listenersVisible}
          transparent
          animationType="slide"
          onRequestClose={() => setListenersVisible(false)}
        >
          <View style={styles.sheetBackdrop}>
            <View style={[styles.actionSheet, { paddingBottom: Math.max(insets.bottom + 16, 22) }]}>
              <View style={styles.sheetTop}>
                <Text style={styles.sheetTitle}>Room Listeners (1.2k Online)</Text>
                <TouchableOpacity onPress={() => setListenersVisible(false)} style={styles.closeBtn}>
                  <X size={16} color={COLORS.textSecondary} />
                </TouchableOpacity>
              </View>
              {['Simran', 'Meera', 'Vikram', 'Neha'].map((listener) => {
                const alreadyInvited = invitedListeners.includes(listener);
                return (
                  <View key={listener} style={styles.listenerRow}>
                    <TouchableOpacity
                      style={styles.listenerInfo}
                      onPress={() => {
                        setListenersVisible(false);
                        setViewedProfile({ name: listener });
                      }}
                    >
                      <View style={styles.listenerAv}>
                        <Text style={styles.seatInitial}>{listener.charAt(0)}</Text>
                      </View>
                      <Text style={styles.listenerName}>{listener}</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      disabled={alreadyInvited}
                      onPress={() => inviteListenerToMic(listener)}
                      style={[styles.inviteBtn, alreadyInvited && styles.invitedBtn]}
                    >
                      <Text style={[styles.inviteBtnText, alreadyInvited && { color: COLORS.bgPrimary }]}>
                        {alreadyInvited ? 'On Mic' : '+ Invite to Mic'}
                      </Text>
                    </TouchableOpacity>
                  </View>
                );
              })}
            </View>
          </View>
        </Modal>

        <UserProfileModal
          visible={!!viewedProfile}
          profile={viewedProfile}
          onClose={() => setViewedProfile(null)}
          onSendGift={(recipient) => {
            setGiftRecipient(recipient);
            setGiftModalVisible(true);
          }}
        />
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: COLORS.bgPrimary },
  container: { flex: 1, width: '100%', maxWidth: 820, alignSelf: 'center', gap: 8 },
  globalMarquee: { paddingVertical: 6, paddingHorizontal: 12, borderRadius: RADIUS.full },
  globalMarqueeText: { color: COLORS.textPrimary, fontSize: 11.5, fontWeight: '700', textAlign: 'center' },
  topBar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  hostLeft: { flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1, minWidth: 0 },
  hostAvatar: { width: 36, height: 36, borderRadius: 18, backgroundColor: COLORS.gold, alignItems: 'center', justifyContent: 'center', overflow: 'hidden', borderWidth: 1.5, borderColor: COLORS.gold },
  roomTitle: { color: COLORS.textPrimary, fontSize: 14, fontWeight: '800' },
  roomSub: { color: COLORS.emerald, fontSize: 10, fontWeight: '600' },
  followPill: { backgroundColor: COLORS.accentIndigo, paddingHorizontal: 9, paddingVertical: 4, borderRadius: RADIUS.full },
  followingPill: { backgroundColor: 'rgba(255,255,255,0.12)' },
  followText: { color: COLORS.textPrimary, fontSize: 10.5, fontWeight: '700' },
  topRight: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  taskMiniPill: { width: 28, height: 28, borderRadius: 14, backgroundColor: COLORS.bgCard, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: 'rgba(245,158,11,0.35)' },
  coinMiniPill: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: COLORS.bgCard, paddingHorizontal: 8, paddingVertical: 5, borderRadius: RADIUS.full, borderWidth: 1, borderColor: 'rgba(245,158,11,0.35)' },
  coinMiniText: { color: COLORS.goldSoft, fontSize: 10.5, fontWeight: '800' },
  viewerPill: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: COLORS.bgCard, paddingHorizontal: 8, paddingVertical: 5, borderRadius: RADIUS.full, borderWidth: 1, borderColor: COLORS.borderSubtle },
  viewerText: { color: COLORS.textPrimary, fontSize: 11, fontWeight: '700' },
  closeBtn: { width: 30, height: 30, borderRadius: 15, backgroundColor: COLORS.bgCard, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: COLORS.borderSubtle },
  pkStageBox: {
    backgroundColor: COLORS.bgCard,
    padding: 10,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: 'rgba(236,72,153,0.4)',
    gap: 8,
  },
  pkHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  pkModeToggle: { flexDirection: 'row', backgroundColor: COLORS.bgPrimary, borderRadius: RADIUS.full, padding: 2, gap: 2 },
  pkModeBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 9, paddingVertical: 4, borderRadius: RADIUS.full },
  pkModeBtnActive: { backgroundColor: COLORS.accentMagentaDeep },
  pkModeText: { color: COLORS.textSecondary, fontSize: 10.5, fontWeight: '800' },
  pkTimerPill: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: COLORS.bgPrimary, paddingHorizontal: 10, paddingVertical: 4, borderRadius: RADIUS.full },
  pkTimerText: { color: COLORS.textPrimary, fontSize: 12, fontWeight: '800' },
  buffTag: { color: COLORS.gold, fontSize: 10, fontWeight: '900' },
  videoSplitRow: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 150 },
  videoTile: { flex: 1, height: '100%', borderRadius: RADIUS.md, overflow: 'hidden', justifyContent: 'space-between', padding: 8, borderWidth: 1, borderColor: 'rgba(255,255,255,0.14)' },
  videoFeedImg: { ...StyleSheet.absoluteFillObject },
  camOffBox: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center', gap: 4, backgroundColor: COLORS.bgPrimary },
  camOffText: { color: COLORS.textSecondary, fontSize: 11, fontWeight: '700' },
  videoTopTags: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  redLiveBadge: { backgroundColor: COLORS.accentMagentaDeep, paddingHorizontal: 7, paddingVertical: 2, borderRadius: RADIUS.full },
  blueLiveBadge: { backgroundColor: COLORS.accentIndigo, paddingHorizontal: 7, paddingVertical: 2, borderRadius: RADIUS.full },
  liveBadgeText: { color: '#FFFFFF', fontSize: 9, fontWeight: '800' },
  camToggleBtn: { width: 24, height: 24, borderRadius: 12, backgroundColor: 'rgba(0,0,0,0.6)', alignItems: 'center', justifyContent: 'center' },
  videoBottomMeta: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 4 },
  videoHostName: { color: '#FFFFFF', fontSize: 11.5, fontWeight: '800', flexShrink: 1 },
  videoScoreRed: { color: '#F472B6', fontSize: 12, fontWeight: '900' },
  videoScoreBlue: { color: '#93C5FD', fontSize: 12, fontWeight: '900' },
  vsBadge: { position: 'absolute', left: '50%', marginLeft: -16, zIndex: 5, width: 32, height: 32, borderRadius: 16, backgroundColor: COLORS.gold, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: COLORS.bgCard },
  vsText: { color: '#2A1700', fontSize: 11, fontWeight: '900' },
  pkScoreLine: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  pkScore: { fontSize: 12, fontWeight: '800' },
  pkLeadNote: { color: COLORS.textSecondary, fontSize: 10.5, fontWeight: '700' },
  pkTrack: { height: 8, backgroundColor: COLORS.accentIndigo, borderRadius: RADIUS.full, overflow: 'hidden', flexDirection: 'row' },
  pkRed: { height: '100%', backgroundColor: COLORS.accentMagenta },
  pkDivider: { width: 2, height: '100%', backgroundColor: COLORS.textPrimary },
  seatGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 10, paddingVertical: 2 },
  seatItem: { alignItems: 'center', gap: 4 },
  seatCircleWrap: { width: 58, height: 58, alignItems: 'center', justifyContent: 'center' },
  speakHalo: { position: 'absolute', width: 58, height: 58, borderRadius: 29, borderWidth: 2 },
  seatCircle: { width: 52, height: 52, borderRadius: 26, backgroundColor: COLORS.bgCard, borderWidth: 2, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  seatAvatarImg: { width: '100%', height: '100%' },
  seatInitial: { color: COLORS.textPrimary, fontWeight: '800', fontSize: 16 },
  crownPin: { position: 'absolute', top: 0, right: 0, width: 17, height: 17, borderRadius: 8.5, backgroundColor: COLORS.gold, alignItems: 'center', justifyContent: 'center' },
  mutePin: { position: 'absolute', bottom: 0, right: 0, width: 17, height: 17, borderRadius: 8.5, backgroundColor: COLORS.danger, alignItems: 'center', justifyContent: 'center' },
  seatBadge: { backgroundColor: COLORS.bgCard, paddingHorizontal: 7, paddingVertical: 2, borderRadius: RADIUS.full, maxWidth: '100%' },
  seatLabel: { color: COLORS.textSecondary, fontSize: 10, fontWeight: '700' },
  chatAreaWrap: { flex: 1, position: 'relative' },
  chatBox: { flex: 1, backgroundColor: 'rgba(22, 30, 46, 0.5)', borderRadius: RADIUS.md, borderWidth: 1, borderColor: COLORS.borderSubtle },
  chatContent: { padding: 10, gap: 6 },
  chatBubble: { alignSelf: 'flex-start', backgroundColor: 'rgba(11,15,25,0.58)', paddingHorizontal: 10, paddingVertical: 5, borderRadius: RADIUS.sm },
  chatBubbleGift: { backgroundColor: 'rgba(245,158,11,0.14)', borderWidth: 1, borderColor: 'rgba(245,158,11,0.35)' },
  chatBubbleSys: { backgroundColor: 'rgba(16,185,129,0.12)' },
  chatLine: { color: COLORS.textPrimary, fontSize: 12, lineHeight: 17 },
  vipChatTag: { color: COLORS.gold, fontWeight: '900', fontSize: 10.5 },
  chatUser: { color: COLORS.goldSoft, fontWeight: '800' },
  particlesLayer: { ...StyleSheet.absoluteFillObject, justifyContent: 'flex-end' },
  floatingEmoji: { position: 'absolute', bottom: 8, fontSize: 22 },
  reactionBar: { flexGrow: 0 },
  reactionBarContent: { alignItems: 'center', gap: 6, paddingVertical: 2 },
  emojiBtn: { backgroundColor: COLORS.bgCard, paddingHorizontal: 10, paddingVertical: 5, borderRadius: RADIUS.full, borderWidth: 1, borderColor: 'rgba(255,255,255,0.08)' },
  emojiText: { fontSize: 14 },
  quickChip: { backgroundColor: 'rgba(99,102,241,0.18)', borderWidth: 1, borderColor: 'rgba(99,102,241,0.4)', paddingHorizontal: 11, paddingVertical: 5, borderRadius: RADIUS.full },
  quickChipText: { color: COLORS.textPrimary, fontSize: 11.5, fontWeight: '700' },
  programChip: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: 'rgba(245,158,11,0.14)', borderWidth: 1, borderColor: COLORS.gold, paddingHorizontal: 11, paddingVertical: 5, borderRadius: RADIUS.full },
  programChipText: { color: COLORS.gold, fontSize: 11.5, fontWeight: '800' },
  chatInputRow: { flexDirection: 'row', gap: 8 },
  input: { flex: 1, backgroundColor: COLORS.bgCard, color: COLORS.textPrimary, paddingHorizontal: 14, paddingVertical: 9, borderRadius: RADIUS.full, borderWidth: 1, borderColor: COLORS.borderSubtle, fontSize: 13 },
  sendChatBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: COLORS.accentIndigo, alignItems: 'center', justifyContent: 'center' },
  dock: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  dockLeft: { flexDirection: 'row', gap: 10 },
  iconCircle: { width: 42, height: 42, borderRadius: 21, backgroundColor: COLORS.bgCard, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: COLORS.borderSubtle },
  dockRight: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  pkPill: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: COLORS.accentMagentaDeep, paddingHorizontal: 14, paddingVertical: 10, borderRadius: RADIUS.full },
  pkPillText: { color: COLORS.textPrimary, fontWeight: '800', fontSize: 12.5 },
  giftCircle: { width: 44, height: 44, borderRadius: 22, backgroundColor: COLORS.gold, alignItems: 'center', justifyContent: 'center' },
  sheetBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.7)', justifyContent: 'flex-end' },
  actionSheet: {
    width: '100%',
    maxWidth: 520,
    alignSelf: 'center',
    backgroundColor: COLORS.bgCard,
    borderTopLeftRadius: RADIUS.lg,
    borderTopRightRadius: RADIUS.lg,
    padding: SPACING.lg,
    gap: 10,
  },
  sheetTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 },
  sheetTitle: { color: COLORS.textPrimary, fontSize: 16, fontWeight: '800' },
  actionList: { gap: 8 },
  actionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: COLORS.bgPrimary,
    paddingHorizontal: 14,
    paddingVertical: 13,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
  },
  dangerBtn: { borderColor: 'rgba(186,26,26,0.45)', backgroundColor: 'rgba(186,26,26,0.1)' },
  actionBtnText: { color: COLORS.textPrimary, fontSize: 14, fontWeight: '700' },
  programRow: {
    backgroundColor: COLORS.bgPrimary,
    padding: 12,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
    gap: 8,
  },
  programRowActive: { borderColor: COLORS.gold, backgroundColor: 'rgba(245,158,11,0.12)' },
  programRowTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  programVotes: { color: COLORS.gold, fontSize: 12, fontWeight: '800' },
  programTrack: { height: 6, backgroundColor: '#2C303B', borderRadius: 3, overflow: 'hidden' },
  programFill: { height: '100%', backgroundColor: COLORS.accentIndigoGlow, borderRadius: 3 },
  listenerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: COLORS.bgPrimary,
    padding: 12,
    borderRadius: RADIUS.md,
  },
  listenerInfo: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  listenerAv: { width: 32, height: 32, borderRadius: 16, backgroundColor: COLORS.accentIndigo, alignItems: 'center', justifyContent: 'center' },
  listenerName: { color: COLORS.textPrimary, fontSize: 14, fontWeight: '700' },
  inviteBtn: { backgroundColor: COLORS.accentIndigo, paddingHorizontal: 12, paddingVertical: 6, borderRadius: RADIUS.full },
  invitedBtn: { backgroundColor: COLORS.emerald },
  inviteBtnText: { color: '#FFFFFF', fontSize: 11.5, fontWeight: '800' },
});
