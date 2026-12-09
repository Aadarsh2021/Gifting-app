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
  Palette,
  Hand,
  Music,
  Zap,
  Check,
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

const ROOM_WALLPAPERS: { name: string; colors: readonly [string, string, string] }[] = [
  { name: 'Midnight Indigo', colors: ['#0B0F19', '#1E1B4B', '#0B0F19'] },
  { name: 'Neon Club', colors: ['#170B2B', '#4C1D95', '#831843'] },
  { name: 'Royal Gold', colors: ['#1C1406', '#422006', '#0B0F19'] },
  { name: 'Emerald Lounge', colors: ['#041C16', '#064E3B', '#0B0F19'] },
];

const BGM_TRACKS = ['Off', 'Bollywood Lo-Fi', 'Party Bass', 'Sufi Chill'] as const;
const SFX_TRIGGERS = [
  { label: 'Applause', emoji: '👏' },
  { label: 'Air Horn', emoji: '📣' },
  { label: 'Drumroll', emoji: '🥁' },
] as const;

const PK_MVPS = [
  { rank: 1, name: 'Aarav', avatar: 'https://i.pravatar.cc/100?u=indigo-aarav', color: COLORS.gold },
  { rank: 2, name: 'Simran', avatar: 'https://i.pravatar.cc/100?u=indigo-simran', color: '#CBD5E1' },
  { rank: 3, name: 'Riya', avatar: 'https://i.pravatar.cc/100?u=indigo-riya', color: '#FB923C' },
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

function formatSeatCoins(coins?: number): string {
  if (!coins || coins <= 0) return '0';
  if (coins >= 1000) return `${(coins / 1000).toFixed(1)}k`;
  return String(coins);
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
  const { user, followingIds, toggleFollow, updateBalances, equippedRide } = useAppStore();
  const { enqueueGift, triggerEntrance } = useGiftStore();
  const {
    status: pkStatus,
    mode: pkMode,
    opponentName,
    redScore,
    blueScore,
    fourWaySquads,
    fourWayTargetIdx,
    secondsLeft,
    is2xBuff,
    startLocalPK,
    setFourWayTarget,
    boostFourWaySquad,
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
  const [micQueueVisible, setMicQueueVisible] = useState(false);
  const [stageDeckVisible, setStageDeckVisible] = useState(false);
  const [selectedSeatNo, setSelectedSeatNo] = useState<number | null>(null);
  const [viewedProfile, setViewedProfile] = useState<PublicProfileData | null>(null);
  const [penaltyWinner, setPenaltyWinner] = useState<PKWinner | null>(null);
  const [chatInput, setChatInput] = useState('');
  const [mySeatNo, setMySeatNo] = useState<number | null>(null);
  const [invitedListeners, setInvitedListeners] = useState<string[]>([]);
  const [micQueue, setMicQueue] = useState<string[]>(['Priya', 'Dev']);
  const [wallpaperIdx, setWallpaperIdx] = useState(0);
  const [activeBgm, setActiveBgm] = useState<(typeof BGM_TRACKS)[number]>('Bollywood Lo-Fi');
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
      coinsEarned:
        idx === 0
          ? 4800
          : idx < Math.min(5, totalSeats - 1)
            ? [1950, 1420, 860, 540][idx - 1]
            : 0,
    })),
  );

  const selectedSeat = seats.find((s) => s.seatNo === selectedSeatNo) ?? null;

  useEffect(() => {
    triggerEntrance({
      userName: user?.name || 'DJ Sir',
      vipTier: user?.vipTier ?? 4,
      rideName: equippedRide,
    });
  }, [triggerEntrance, user?.name, user?.vipTier, equippedRide]);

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
      startLocalPK('video', undefined, hostName);
    }
  }, [route.params.category, startLocalPK, hostName]);

  // Local PK countdown + simulated rival pushes when backend socket is offline
  useEffect(() => {
    if (pkStatus !== 'running') return;
    const t = setInterval(() => {
      const state = usePKStore.getState();
      if (state.status !== 'running') return;
      const nextSec = Math.max(0, state.secondsLeft - 1);
      if (nextSec === 0) {
        let w: PKWinner =
          state.redScore > state.blueScore
            ? 'red'
            : state.blueScore > state.redScore
              ? 'blue'
              : 'draw';
        if (state.mode === 'fourway') {
          const sorted = [...state.fourWaySquads].sort((a, b) => b.score - a.score);
          w = sorted[0]?.id === 'sq-0' ? 'red' : 'blue';
        }
        state.syncPK({ status: 'finished', secondsLeft: 0, winner: w });
        setPenaltyWinner(w);
      } else {
        const opponentBoost = nextSec % 6 === 0 ? (nextSec <= 30 ? 80 : 40) : 0;
        const nextFourWay =
          nextSec % 5 === 0
            ? state.fourWaySquads.map((sq, idx) =>
                idx === 0 ? sq : { ...sq, score: sq.score + (idx === 1 ? 35 : 25) * (nextSec <= 30 ? 2 : 1) },
              )
            : state.fourWaySquads;
        state.syncPK({
          secondsLeft: nextSec,
          is2xBuff: nextSec <= 30,
          blueScore: state.blueScore + opponentBoost,
          fourWaySquads: nextFourWay,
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

    const onGiftError = (payload: { message?: string }) => {
      if (payload?.message) {
        Alert.alert('Gift Failed', payload.message);
      }
    };

    socket.on('chat:message', onChat);
    socket.on('gift:received', onGiftReceived);
    socket.on('gift:error', onGiftError);
    socket.on('pk:update', onPKUpdate);
    socket.on('pk:ended', onPKEnded);

    return () => {
      active = false;
      socket.off('chat:message', onChat);
      socket.off('gift:received', onGiftReceived);
      socket.off('gift:error', onGiftError);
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
            ? { ...s, occupied: false, label: 'Open', muted: true, speaking: false, coinsEarned: 0 }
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
          return { ...s, occupied: false, label: 'Open', muted: true, speaking: false, coinsEarned: 0 };
        }
        if (s.seatNo === seat.seatNo) {
          return { ...s, occupied: true, label: myName, muted: false, speaking: true, coinsEarned: 0 };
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
          ? { ...s, occupied: false, label: 'Open', muted: true, speaking: false, coinsEarned: 0 }
          : s,
      ),
    );
    if (seatNo === mySeatNo) {
      setMySeatNo(null);
      setMicMuted(true);
    }
    setSelectedSeatNo(null);
  };

  const acceptMicRequest = (requester: string) => {
    const openSeat = seats.find((s) => !s.occupied && !s.locked);
    if (!openSeat) {
      Alert.alert('No Open Seat', 'Unlock or clear a seat before accepting.');
      return;
    }
    setSeats((prev) =>
      prev.map((s) =>
        s.seatNo === openSeat.seatNo
          ? { ...s, occupied: true, label: requester, muted: false, speaking: true, coinsEarned: 0 }
          : s,
      ),
    );
    setMicQueue((prev) => prev.filter((item) => item !== requester));
    setMessages((prev) => [
      ...prev.slice(-30),
      { id: `mq-${Date.now()}`, user: 'System', text: `${requester} accepted onto Mic #${openSeat.seatNo}!`, kind: 'system' },
    ]);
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
          ? { ...s, occupied: true, label: listenerName, muted: false, speaking: true, coinsEarned: 0 }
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
    // Live seat earnings counter increment
    setSeats((prev) =>
      prev.map((s) => {
        if (!s.occupied) return s;
        const matchesRecipient =
          s.label === recipient || (s.seatNo === 1 && recipient === hostName);
        return matchesRecipient
          ? { ...s, coinsEarned: (s.coinsEarned ?? 0) + totalCost }
          : s;
      }),
    );

    if (pkStatus === 'running') {
      const state = usePKStore.getState();
      const applied = state.is2xBuff ? totalCost * 2 : totalCost;
      if (state.mode === 'fourway') {
        boostFourWaySquad(state.fourWayTargetIdx, applied);
      } else {
        state.syncPK({ redScore: state.redScore + applied });
      }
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
      let w: PKWinner = redScore > blueScore ? 'red' : blueScore > redScore ? 'blue' : 'draw';
      if (pkMode === 'fourway') {
        const sorted = [...fourWaySquads].sort((a, b) => b.score - a.score);
        w = sorted[0]?.id === 'sq-0' ? 'red' : 'blue';
      }
      resetPK();
      setPenaltyWinner(w);
    } else {
      startLocalPK('video', undefined, hostName);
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

  const triggerSfx = (label: string, emoji: string) => {
    spawnReaction(emoji);
    setMessages((prev) => [
      ...prev.slice(-30),
      { id: `sfx-${Date.now()}`, user: 'DJ Deck', text: `${emoji} Played ${label}!`, kind: 'system' },
    ]);
  };

  const totalPK = Math.max(1, redScore + blueScore);
  const redPct = Math.round((redScore / totalPK) * 100);
  const clampedClashPct = Math.min(88, Math.max(12, redPct));
  const totalVotes = Math.max(1, programs.reduce((sum, p) => sum + p.votes, 0));
  const isCompact = width < 360;
  const isTablet = width >= 600;
  const seatWidth =
    totalSeats > 15
      ? isTablet
        ? '13.5%'
        : '18.6%'
      : isTablet
        ? '15.5%'
        : '23.2%';
  const fourWayRanks = [...fourWaySquads]
    .sort((a, b) => b.score - a.score)
    .map((s) => s.id);

  const wallpaper = ROOM_WALLPAPERS[wallpaperIdx] ?? ROOM_WALLPAPERS[0];

  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <LinearGradient
        colors={wallpaper.colors}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={StyleSheet.absoluteFillObject}
      />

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
              <Text style={styles.roomSub} numberOfLines={1}>
                ID: {route.params.roomId} • {activeBgm === 'Off' ? 'AI Noise Cancel' : `♪ ${activeBgm}`}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => toggleFollow(hostName)}
              style={[styles.followPill, following && styles.followingPill]}
            >
              <Text style={styles.followText}>{following ? 'Following' : '+ Follow'}</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.topRight}>
            <TouchableOpacity
              style={styles.taskMiniPill}
              onPress={() => setStageDeckVisible(true)}
              hitSlop={{ top: 10, bottom: 10, left: 8, right: 8 }}
              accessibilityRole="button"
              accessibilityLabel="Room themes and audio deck"
            >
              <Palette size={12} color={COLORS.accentMagenta} />
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.taskMiniPill}
              onPress={() => setProgramVisible(true)}
              hitSlop={{ top: 10, bottom: 10, left: 8, right: 8 }}
              accessibilityRole="button"
              accessibilityLabel="Vote next task"
            >
              <ListChecks size={12} color={COLORS.gold} />
            </TouchableOpacity>
            <View style={styles.coinMiniPill}>
              <Coins size={11} color={COLORS.gold} />
              <Text style={styles.coinMiniText}>{(user?.coins ?? 0).toLocaleString()}</Text>
            </View>
            <TouchableOpacity
              style={styles.viewerPill}
              onPress={() => setListenersVisible(true)}
              hitSlop={{ top: 8, bottom: 8, left: 6, right: 6 }}
              accessibilityRole="button"
              accessibilityLabel="View room listeners"
            >
              <Users size={11} color={COLORS.textPrimary} />
              <Text style={styles.viewerText}>1.2k</Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => navigation.goBack()}
              style={styles.closeBtn}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              accessibilityRole="button"
              accessibilityLabel="Leave voice room"
            >
              <X size={16} color={COLORS.textPrimary} />
            </TouchableOpacity>
          </View>
        </View>

        {/* 1v1 Video PK / Voice PK / 4-Way PK Stage */}
        {pkStatus === 'running' ? (
          <Animated.View
            style={[
              styles.pkStageBox,
              is2xBuff && {
                borderColor: COLORS.gold,
                borderWidth: 2,
              },
            ]}
          >
            <View style={styles.pkHeaderRow}>
              <View style={styles.pkModeToggle}>
                <TouchableOpacity
                  onPress={() => syncPK({ mode: 'video' })}
                  style={[styles.pkModeBtn, pkMode === 'video' && styles.pkModeBtnActive]}
                >
                  <Video size={10} color={pkMode === 'video' ? '#FFFFFF' : COLORS.textSecondary} />
                  <Text style={[styles.pkModeText, pkMode === 'video' && { color: '#FFFFFF' }]}>
                    1v1 Video
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => syncPK({ mode: 'voice' })}
                  style={[styles.pkModeBtn, pkMode === 'voice' && styles.pkModeBtnActive]}
                >
                  <Mic size={10} color={pkMode === 'voice' ? '#FFFFFF' : COLORS.textSecondary} />
                  <Text style={[styles.pkModeText, pkMode === 'voice' && { color: '#FFFFFF' }]}>
                    Voice PK
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => syncPK({ mode: 'fourway' })}
                  style={[styles.pkModeBtn, pkMode === 'fourway' && styles.pkModeBtnActive]}
                >
                  <Swords size={10} color={pkMode === 'fourway' ? '#FFFFFF' : COLORS.textSecondary} />
                  <Text style={[styles.pkModeText, pkMode === 'fourway' && { color: '#FFFFFF' }]}>
                    4-Way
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
                {is2xBuff ? <Text style={styles.buffTag}>2x!</Text> : null}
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
                    <TouchableOpacity
                      onPress={() => setCamOn((c) => !c)}
                      style={styles.camToggleBtn}
                      hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
                      accessibilityRole="button"
                      accessibilityLabel={camOn ? 'Turn off camera' : 'Turn on camera'}
                    >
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
            ) : pkMode === 'fourway' ? (
              <View style={styles.fourWayGrid}>
                {fourWaySquads.map((sq, idx) => {
                  const rank = fourWayRanks.indexOf(sq.id) + 1;
                  const isTarget = fourWayTargetIdx === idx;
                  return (
                    <TouchableOpacity
                      key={sq.id}
                      activeOpacity={0.85}
                      onPress={() => {
                        setFourWayTarget(idx);
                        setGiftRecipient(sq.name);
                      }}
                      style={[styles.fourWayTile, isTarget && styles.fourWayTileActive]}
                    >
                      <Image source={{ uri: sq.avatar }} style={styles.videoFeedImg} resizeMode="cover" />
                      <LinearGradient
                        colors={['rgba(0,0,0,0.6)', 'transparent', 'rgba(0,0,0,0.85)']}
                        style={StyleSheet.absoluteFillObject}
                      />
                      <View style={styles.videoTopTags}>
                        <View style={[styles.rankTag, rank === 1 && { backgroundColor: COLORS.gold }]}>
                          <Text style={[styles.rankTagText, rank === 1 && { color: '#2A1700' }]}>
                            #{rank}
                          </Text>
                        </View>
                        {isTarget ? (
                          <View style={styles.targetTag}>
                            <Text style={styles.targetTagText}>TARGET</Text>
                          </View>
                        ) : null}
                      </View>
                      <View style={styles.videoBottomMeta}>
                        <Text style={styles.videoHostName} numberOfLines={1}>{sq.name}</Text>
                        <Text style={styles.fourWayScore}>{sq.score.toLocaleString()}</Text>
                      </View>
                    </TouchableOpacity>
                  );
                })}
              </View>
            ) : null}

            {pkMode !== 'fourway' ? (
              <>
                <View style={styles.pkScoreLine}>
                  <Text style={[styles.pkScore, { color: COLORS.accentMagenta }]}>
                    Red {redScore.toLocaleString()}
                  </Text>
                  <Text style={styles.pkLeadNote}>
                    {is2xBuff
                      ? '⚡ 2X CLIMAX BUFF ACTIVE!'
                      : redScore >= blueScore
                        ? 'Red Squad Leading'
                        : 'Blue Squad Leading'}
                  </Text>
                  <Text style={[styles.pkScore, { color: COLORS.accentIndigoGlow }]}>
                    {blueScore.toLocaleString()} Blue
                  </Text>
                </View>

                {/* PK Progress Bar + Dynamic Lightning Clash Spark */}
                <View style={styles.pkBarWrap}>
                  <View style={styles.pkTrack}>
                    <View style={[styles.pkRed, { width: `${redPct}%` as `${number}%` }]} />
                  </View>
                  <View style={[styles.clashSparkBadge, { left: `${clampedClashPct}%` as `${number}%` }]}>
                    <Zap size={10} color="#2A1700" />
                  </View>
                </View>
              </>
            ) : (
              <Text style={styles.fourWayHint}>
                Tap any tile to target gifts • Rank #4 gets Penalty Wheel!
              </Text>
            )}

            {/* Top 3 MVP Supporters Strip */}
            <View style={styles.mvpRow}>
              <Text style={styles.mvpLabel}>MVP Supporters:</Text>
              <View style={styles.mvpList}>
                {PK_MVPS.map((mvp) => (
                  <TouchableOpacity
                    key={mvp.rank}
                    style={styles.mvpItem}
                    onPress={() => setViewedProfile({ name: mvp.name, avatar: mvp.avatar })}
                  >
                    <View style={[styles.mvpAvatarRing, { borderColor: mvp.color }]}>
                      <Image source={{ uri: mvp.avatar }} style={styles.mvpAvatarImg} />
                    </View>
                    <Text style={styles.mvpName}>{mvp.name}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>
          </Animated.View>
        ) : null}

        {/* Responsive Mic Seat Grid (visible in normal rooms AND Voice PK mode) */}
        {pkStatus !== 'running' || pkMode === 'voice' ? (
          <ScrollView
            showsVerticalScrollIndicator={false}
            style={totalSeats > 15 ? { maxHeight: 204, flexGrow: 0 } : { flexGrow: 0 }}
            contentContainerStyle={styles.seatGrid}
          >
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

                  {seat.occupied ? (
                    <View style={styles.seatCoinsPill}>
                      <Coins size={8} color={COLORS.gold} />
                      <Text style={styles.seatCoinsText}>{formatSeatCoins(seat.coinsEarned)}</Text>
                    </View>
                  ) : null}
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        ) : null}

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
          <TouchableOpacity
            style={styles.sendChatBtn}
            onPress={() => sendChat()}
            hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
            accessibilityRole="button"
            accessibilityLabel="Send chat message"
          >
            <Send size={15} color={COLORS.textPrimary} />
          </TouchableOpacity>
        </View>

        {/* Bottom Action Dock */}
        <View style={styles.dock}>
          <View style={styles.dockLeft}>
            <TouchableOpacity
              onPress={toggleMic}
              style={[styles.iconCircle, !micMuted && { backgroundColor: COLORS.accentIndigo }]}
              hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
              accessibilityRole="button"
              accessibilityLabel={micMuted ? 'Unmute microphone' : 'Mute microphone'}
            >
              {micMuted ? <MicOff size={17} color={COLORS.textPrimary} /> : <Mic size={17} color={COLORS.textPrimary} />}
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.iconCircle, !speakerOn && { borderColor: '#F87171' }]}
              onPress={() => setSpeakerOn((s) => !s)}
              hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
              accessibilityRole="button"
              accessibilityLabel={speakerOn ? 'Mute speaker' : 'Unmute speaker'}
            >
              {speakerOn ? (
                <Volume2 size={17} color={COLORS.emerald} />
              ) : (
                <VolumeX size={17} color={COLORS.textSecondary} />
              )}
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.iconCircle}
              onPress={() => setMicQueueVisible(true)}
              hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
              accessibilityRole="button"
              accessibilityLabel="Open mic request queue"
            >
              <Hand size={17} color={COLORS.gold} />
              {micQueue.length > 0 ? (
                <View style={styles.queueCountBadge}>
                  <Text style={styles.queueCountText}>{micQueue.length}</Text>
                </View>
              ) : null}
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.iconCircle}
              onPress={() => setGameModalVisible(true)}
              hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
              accessibilityRole="button"
              accessibilityLabel="Open room mini-games"
            >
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
              hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
              accessibilityRole="button"
              accessibilityLabel="Open gift tray"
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

        {/* Room Stage Wallpaper + BGM / SFX Deck Modal */}
        <Modal
          visible={stageDeckVisible}
          transparent
          animationType="slide"
          onRequestClose={() => setStageDeckVisible(false)}
        >
          <View style={styles.sheetBackdrop}>
            <View style={[styles.actionSheet, { paddingBottom: Math.max(insets.bottom + 16, 22) }]}>
              <View style={styles.sheetTop}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <Music size={16} color={COLORS.gold} />
                  <Text style={styles.sheetTitle}>Room Stage &amp; DJ Soundboard</Text>
                </View>
                <TouchableOpacity
                  onPress={() => setStageDeckVisible(false)}
                  style={styles.closeBtn}
                  hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                  accessibilityRole="button"
                  accessibilityLabel="Close room soundboard"
                >
                  <X size={16} color={COLORS.textSecondary} />
                </TouchableOpacity>
              </View>

              <Text style={styles.deckLabel}>Room Wallpaper</Text>
              <View style={styles.themeGrid}>
                {ROOM_WALLPAPERS.map((wp, idx) => {
                  const active = wallpaperIdx === idx;
                  return (
                    <TouchableOpacity
                      key={wp.name}
                      style={[styles.themeCard, active && styles.themeCardActive]}
                      onPress={() => setWallpaperIdx(idx)}
                    >
                      <LinearGradient colors={wp.colors} style={styles.themeSwatch} />
                      <Text style={styles.themeName} numberOfLines={1}>{wp.name}</Text>
                      {active ? <Check size={12} color={COLORS.gold} /> : null}
                    </TouchableOpacity>
                  );
                })}
              </View>

              <Text style={styles.deckLabel}>Background Music (BGM)</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
                {BGM_TRACKS.map((track) => {
                  const active = activeBgm === track;
                  return (
                    <TouchableOpacity
                      key={track}
                      style={[styles.bgmChip, active && styles.bgmChipActive]}
                      onPress={() => setActiveBgm(track)}
                    >
                      <Text style={[styles.bgmText, active && { color: '#FFFFFF' }]}>{track}</Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>

              <Text style={styles.deckLabel}>Live Room Sound FX</Text>
              <View style={styles.sfxRow}>
                {SFX_TRIGGERS.map((sfx) => (
                  <TouchableOpacity
                    key={sfx.label}
                    style={styles.sfxBtn}
                    onPress={() => triggerSfx(sfx.label, sfx.emoji)}
                  >
                    <Text style={styles.sfxEmoji}>{sfx.emoji}</Text>
                    <Text style={styles.sfxText}>{sfx.label}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>
          </View>
        </Modal>

        {/* Mic Request Queue Modal */}
        <Modal
          visible={micQueueVisible}
          transparent
          animationType="slide"
          onRequestClose={() => setMicQueueVisible(false)}
        >
          <View style={styles.sheetBackdrop}>
            <View style={[styles.actionSheet, { paddingBottom: Math.max(insets.bottom + 16, 22) }]}>
              <View style={styles.sheetTop}>
                <Text style={styles.sheetTitle}>Mic Request Queue ({micQueue.length})</Text>
                <TouchableOpacity
                  onPress={() => setMicQueueVisible(false)}
                  style={styles.closeBtn}
                  hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                  accessibilityRole="button"
                  accessibilityLabel="Close mic queue"
                >
                  <X size={16} color={COLORS.textSecondary} />
                </TouchableOpacity>
              </View>

              {micQueue.length === 0 ? (
                <Text style={styles.emptyQueueText}>No listeners waiting for mic right now.</Text>
              ) : (
                micQueue.map((requester) => (
                  <View key={requester} style={styles.listenerRow}>
                    <TouchableOpacity
                      style={styles.listenerInfo}
                      onPress={() => {
                        setMicQueueVisible(false);
                        setViewedProfile({ name: requester });
                      }}
                    >
                      <View style={styles.listenerAv}>
                        <Text style={styles.seatInitial}>{requester.charAt(0)}</Text>
                      </View>
                      <View>
                        <Text style={styles.listenerName}>{requester}</Text>
                        <Text style={{ color: COLORS.textSecondary, fontSize: 11 }}>Waiting to speak</Text>
                      </View>
                    </TouchableOpacity>
                    <View style={{ flexDirection: 'row', gap: 6 }}>
                      <TouchableOpacity
                        style={styles.dismissBtn}
                        onPress={() => setMicQueue((prev) => prev.filter((item) => item !== requester))}
                      >
                        <Text style={styles.dismissBtnText}>Dismiss</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={styles.inviteBtn}
                        onPress={() => acceptMicRequest(requester)}
                      >
                        <Text style={styles.inviteBtnText}>Accept</Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                ))
              )}

              <TouchableOpacity
                style={styles.requestSelfBtn}
                onPress={() => {
                  const me = user?.name || 'DJ Sir';
                  if (micQueue.includes(me)) return;
                  setMicQueue((prev) => [...prev, me]);
                }}
              >
                <Hand size={14} color={COLORS.gold} />
                <Text style={styles.requestSelfText}>Raise Hand (Join Queue)</Text>
              </TouchableOpacity>
            </View>
          </View>
        </Modal>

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
                <TouchableOpacity
                  onPress={() => setProgramVisible(false)}
                  style={styles.closeBtn}
                  hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                  accessibilityRole="button"
                  accessibilityLabel="Close task list"
                >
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
                    <TouchableOpacity
                      onPress={() => setSelectedSeatNo(null)}
                      style={styles.closeBtn}
                      hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                      accessibilityRole="button"
                      accessibilityLabel="Close seat actions"
                    >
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
                          <UserMinus size={16} color="#F87171" />
                          <Text style={[styles.actionBtnText, { color: '#F87171' }]}>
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
                <TouchableOpacity
                  onPress={() => setListenersVisible(false)}
                  style={styles.closeBtn}
                  hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                  accessibilityRole="button"
                  accessibilityLabel="Close listeners list"
                >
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
    backgroundColor: 'rgba(22, 30, 46, 0.92)',
    padding: 10,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: 'rgba(236,72,153,0.45)',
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
  videoSplitRow: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 146 },
  videoTile: { flex: 1, height: '100%', borderRadius: RADIUS.md, overflow: 'hidden', justifyContent: 'space-between', padding: 8, borderWidth: 1, borderColor: 'rgba(255,255,255,0.14)' },
  videoFeedImg: { ...StyleSheet.absoluteFillObject },
  camOffBox: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center', gap: 4, backgroundColor: COLORS.bgPrimary },
  camOffText: { color: COLORS.textSecondary, fontSize: 11, fontWeight: '700' },
  videoTopTags: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  redLiveBadge: { backgroundColor: COLORS.accentMagentaDeep, paddingHorizontal: 7, paddingVertical: 2, borderRadius: RADIUS.full },
  blueLiveBadge: { backgroundColor: COLORS.accentIndigo, paddingHorizontal: 7, paddingVertical: 2, borderRadius: RADIUS.full },
  liveBadgeText: { color: '#FFFFFF', fontSize: 10, fontWeight: '800' },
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
  pkBarWrap: { position: 'relative', justifyContent: 'center', paddingVertical: 4 },
  pkTrack: { height: 9, backgroundColor: COLORS.accentIndigo, borderRadius: RADIUS.full, overflow: 'hidden', flexDirection: 'row' },
  pkRed: { height: '100%', backgroundColor: COLORS.accentMagenta },
  clashSparkBadge: {
    position: 'absolute',
    marginLeft: -9,
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: COLORS.gold,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
  },
  mvpRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  mvpLabel: { color: COLORS.textSecondary, fontSize: 10.5, fontWeight: '700' },
  mvpList: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  mvpItem: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  mvpAvatarRing: { width: 20, height: 20, borderRadius: 10, borderWidth: 1.5, overflow: 'hidden' },
  mvpAvatarImg: { width: '100%', height: '100%' },
  mvpName: { color: COLORS.textPrimary, fontSize: 10.5, fontWeight: '700' },
  fourWayGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  fourWayTile: {
    width: '48.8%',
    height: 92,
    borderRadius: RADIUS.md,
    overflow: 'hidden',
    justifyContent: 'space-between',
    padding: 7,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.14)',
    backgroundColor: COLORS.bgPrimary,
  },
  fourWayTileActive: { borderColor: COLORS.gold, borderWidth: 2 },
  rankTag: { backgroundColor: 'rgba(0,0,0,0.65)', paddingHorizontal: 7, paddingVertical: 2, borderRadius: RADIUS.full },
  rankTagText: { color: '#FFFFFF', fontSize: 10, fontWeight: '900' },
  targetTag: { backgroundColor: COLORS.accentMagentaDeep, paddingHorizontal: 6, paddingVertical: 2, borderRadius: RADIUS.full },
  targetTagText: { color: '#FFFFFF', fontSize: 9.5, fontWeight: '900' },
  fourWayScore: { color: COLORS.gold, fontSize: 11.5, fontWeight: '900' },
  fourWayHint: { color: COLORS.textSecondary, fontSize: 10.5, fontWeight: '700', textAlign: 'center' },
  seatGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 10, paddingVertical: 2 },
  seatItem: { alignItems: 'center', gap: 3 },
  seatCircleWrap: { width: 58, height: 58, alignItems: 'center', justifyContent: 'center' },
  speakHalo: { position: 'absolute', width: 58, height: 58, borderRadius: 29, borderWidth: 2 },
  seatCircle: { width: 52, height: 52, borderRadius: 26, backgroundColor: COLORS.bgCard, borderWidth: 2, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  seatAvatarImg: { width: '100%', height: '100%' },
  seatInitial: { color: COLORS.textPrimary, fontWeight: '800', fontSize: 16 },
  crownPin: { position: 'absolute', top: 0, right: 0, width: 17, height: 17, borderRadius: 8.5, backgroundColor: COLORS.gold, alignItems: 'center', justifyContent: 'center' },
  mutePin: { position: 'absolute', bottom: 0, right: 0, width: 17, height: 17, borderRadius: 8.5, backgroundColor: COLORS.danger, alignItems: 'center', justifyContent: 'center' },
  seatBadge: { backgroundColor: COLORS.bgCard, paddingHorizontal: 7, paddingVertical: 2, borderRadius: RADIUS.full, maxWidth: '100%' },
  seatLabel: { color: COLORS.textSecondary, fontSize: 10, fontWeight: '700' },
  seatCoinsPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    backgroundColor: 'rgba(245,158,11,0.14)',
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: RADIUS.full,
  },
  seatCoinsText: { color: COLORS.goldSoft, fontSize: 9, fontWeight: '800' },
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
  dockLeft: { flexDirection: 'row', gap: 8 },
  iconCircle: { width: 40, height: 40, borderRadius: 20, backgroundColor: COLORS.bgCard, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: COLORS.borderSubtle },
  queueCountBadge: {
    position: 'absolute',
    top: -3,
    right: -3,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: COLORS.accentMagenta,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 3,
  },
  queueCountText: { color: '#FFFFFF', fontSize: 9, fontWeight: '900' },
  dockRight: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  pkPill: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: COLORS.accentMagentaDeep, paddingHorizontal: 13, paddingVertical: 10, borderRadius: RADIUS.full },
  pkPillText: { color: COLORS.textPrimary, fontWeight: '800', fontSize: 12 },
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
  deckLabel: { color: COLORS.textSecondary, fontSize: 11.5, fontWeight: '800', marginTop: 2 },
  themeGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  themeCard: {
    width: '48.6%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.bgPrimary,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
    padding: 8,
  },
  themeCardActive: { borderColor: COLORS.gold, backgroundColor: 'rgba(245,158,11,0.14)' },
  themeSwatch: { width: 22, height: 22, borderRadius: 6, borderWidth: 1, borderColor: 'rgba(255,255,255,0.2)' },
  themeName: { color: COLORS.textPrimary, fontSize: 12, fontWeight: '700', flex: 1 },
  bgmChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.bgPrimary,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
  },
  bgmChipActive: { backgroundColor: COLORS.accentIndigo, borderColor: COLORS.accentIndigoGlow },
  bgmText: { color: COLORS.textSecondary, fontSize: 12, fontWeight: '700' },
  sfxRow: { flexDirection: 'row', gap: 8 },
  sfxBtn: {
    flex: 1,
    alignItems: 'center',
    gap: 4,
    paddingVertical: 10,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.bgPrimary,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
  },
  sfxEmoji: { fontSize: 20 },
  sfxText: { color: COLORS.textPrimary, fontSize: 11.5, fontWeight: '700' },
  emptyQueueText: { color: COLORS.textSecondary, fontSize: 13, textAlign: 'center', paddingVertical: 14 },
  dismissBtn: { backgroundColor: 'rgba(255,255,255,0.1)', paddingHorizontal: 10, paddingVertical: 6, borderRadius: RADIUS.full },
  dismissBtnText: { color: COLORS.textSecondary, fontSize: 11, fontWeight: '700' },
  requestSelfBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: 'rgba(245,158,11,0.14)',
    borderWidth: 1,
    borderColor: COLORS.gold,
    paddingVertical: 11,
    borderRadius: RADIUS.full,
    marginTop: 4,
  },
  requestSelfText: { color: COLORS.gold, fontSize: 13, fontWeight: '800' },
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
