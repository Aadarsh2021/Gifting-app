import React, { useEffect, useRef, useState, useCallback, memo } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  TextInput,
  ScrollView,
  Modal,
  KeyboardAvoidingView,
  Platform,
  Animated,
  Easing,
  StyleSheet,
  useWindowDimensions,
  ActivityIndicator,
} from 'react-native';
import * as Haptics from 'expo-haptics';
import CachedImage from '../components/CachedImage';
import SkeletonBox from '../components/SkeletonBox';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { RouteProp, useNavigation, useRoute } from '@react-navigation/native';
import { LinearGradient } from '../components/LinearGradient';
import { AudioSession, LiveKitRoom, useLocalParticipant, useRoomContext, VideoTrack, useTracks } from '../services/livekit';
import type { TrackReference } from '@livekit/components-react';
import { Track } from 'livekit-client';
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
  Flag,
  ExternalLink,
} from 'lucide-react-native';
import { RADIUS } from '../theme/tokens';
import { RootStackParamList } from '../navigation/RootNavigator';
import { useAppStore } from '../store/useAppStore';
import { useGiftStore } from '../store/useGiftStore';
import { usePKStore } from '../store/usePKStore';
import { PROFANITY_BLOCKLIST } from '../data/catalog';
import { ChatMessage } from '../types';
import GiftTrayModal, { GiftRecipientOption } from '../components/GiftTrayModal';
import GiftAnimationOverlay from '../components/GiftAnimationOverlay';
// GAMES DISABLED — re-enable in v2
// import GreedyGameModal from '../components/GreedyGameModal';
// import RealGameModal from '../components/RealGameModal';
import PenaltyWheelModal, { PKWinner } from '../components/PenaltyWheelModal';
import UserProfileModal, { PublicProfileData } from '../components/UserProfileModal';
import ReportModal, { ReportTarget } from '../components/ReportModal';
import AppDialog, { AppDialogConfig } from '../components/AppDialog';
import { connectSocketWithAuth, getSocket } from '../services/socket';
import { fetchLiveKitToken, notifyPkInviteApi, sendHostHeartbeatApi } from '../services/api';
import { isUuid } from '../services/supabase';
import { ENV } from '../config/env';

import { RoomOptions, VideoPresets } from 'livekit-client';

const LIVEKIT_ROOM_OPTIONS: RoomOptions = {
  adaptiveStream: true, // Automatically manages video quality based on viewport size
  dynacast: true, // Pauses off-screen video streams saving CPU and data
  publishDefaults: {
    simulcast: true, // Host sends multiple resolutions; server picks best for each viewer
    videoEncoding: {
      maxBitrate: 1_200_000,
      maxFramerate: 30,
    },
    screenShareEncoding: {
      maxBitrate: 1_500_000,
      maxFramerate: 30,
    },
    audioPreset: {
      maxBitrate: 32_000, // Optimize for Voice/Speech
    },
    dtx: true, // Discontinuous Transmission: Stops sending packets when silent (Battery Saver!)
  },
};

const LIVEKIT_AUDIO_OPTIONS = { noiseSuppression: true, echoCancellation: true, autoGainControl: true };
const LIVEKIT_VIDEO_OPTIONS = { resolution: VideoPresets.h720 };

const SEAT_AVATARS = [
  'https://i.pravatar.cc/120?u=indigo-aarav',
  'https://i.pravatar.cc/120?u=indigo-kabir',
  'https://i.pravatar.cc/120?u=indigo-simran',
  'https://i.pravatar.cc/120?u=indigo-riya',
  'https://i.pravatar.cc/120?u=indigo-karthik',
];

const ROOM_WALLPAPERS: { name: string; colors: readonly [string, string, string] }[] = [
  { name: 'Obsidian', colors: ['#05060A', '#0D0F18', '#05060A'] },
  { name: 'Champagne', colors: ['#141008', '#261D0D', '#05060A'] },
  { name: 'Velvet Plum', colors: ['#0F0817', '#241238', '#05060A'] },
  { name: 'Emerald Night', colors: ['#04130F', '#0B2B22', '#05060A'] },
];

const BGM_TRACKS = ['Off', 'Bollywood Lo-Fi', 'Party Bass', 'Sufi Chill'] as const;
const SFX_TRIGGERS = [
  { label: 'Applause', emoji: '👏' },
  { label: 'Air Horn', emoji: '📣' },
  { label: 'Drumroll', emoji: '🥁' },
] as const;

const PK_MVPS = [
  { rank: 1, name: 'Aarav', avatar: 'https://i.pravatar.cc/100?u=indigo-aarav', color: '#F5D08A' },
  { rank: 2, name: 'Simran', avatar: 'https://i.pravatar.cc/100?u=indigo-simran', color: '#CBD5E1' },
  { rank: 3, name: 'Riya', avatar: 'https://i.pravatar.cc/100?u=indigo-riya', color: '#FB923C' },
];

const QUICK_REACTIONS = ['❤️', '🔥', '👏', '😂', '🥳', '😍'] as const;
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

export interface SeatInfo {
  seatNo: number;
  userId: string;
  userName: string;
  avatar: string;
  locked: boolean;
  muted: boolean;
  speaking: boolean;
  coinsEarned: number;
}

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

function FloatingEmoji({
  emoji,
  offsetX,
  onDone,
}: {
  emoji: string;
  offsetX: number;
  onDone: () => void;
}) {
  const prog = useRef(new Animated.Value(0)).current;
  const onDoneRef = useRef(onDone);
  onDoneRef.current = onDone;

  useEffect(() => {
    prog.setValue(0);
    const anim = Animated.timing(prog, {
      toValue: 1,
      duration: 1750,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: Platform.OS !== 'web',
    });
    anim.start(({ finished }) => {
      if (finished) onDoneRef.current();
    });
    const safety = setTimeout(() => onDoneRef.current(), 1850);
    return () => {
      clearTimeout(safety);
      anim.stop();
    };
  }, [prog]);

  const sway = (offsetX % 2 === 0 ? 1 : -1) * (10 + (offsetX % 18));
  const translateY = prog.interpolate({ inputRange: [0, 1], outputRange: [0, -260] });
  const translateX = prog.interpolate({
    inputRange: [0, 0.35, 0.7, 1],
    outputRange: [0, sway, -sway * 0.65, sway * 0.4],
  });
  const scale = prog.interpolate({
    inputRange: [0, 0.18, 0.6, 1],
    outputRange: [0.45, 1.38, 1.08, 0.9],
  });
  const opacity = prog.interpolate({ inputRange: [0, 0.12, 0.78, 1], outputRange: [0, 1, 0.92, 0] });

  return (
    <Animated.Text
      style={[
        styles.floatingEmoji,
        {
          right: 8 + offsetX,
          opacity,
          transform: [{ translateY }, { translateX }, { scale }],
        },
      ]}
    >
      {emoji}
    </Animated.Text>
  );
}

function LiveKitMediaSync({
  muted,
  speakerOn,
  aiNoiseCancel,
  isVideoRoom,
  camOn,
}: {
  muted: boolean;
  speakerOn: boolean;
  aiNoiseCancel: boolean;
  isVideoRoom: boolean;
  camOn: boolean;
}) {
  const { localParticipant } = useLocalParticipant();
  const room = useRoomContext();
  const prevNoiseRef = useRef(aiNoiseCancel);

  useEffect(() => {
    void AudioSession.startAudioSession();
    return () => {
      void AudioSession.stopAudioSession();
    };
  }, []);

  useEffect(() => {
    const outDevice = speakerOn
      ? Platform.OS === 'ios'
        ? 'force_speaker'
        : 'speaker'
      : Platform.OS === 'ios'
        ? 'default'
        : 'earpiece';
    void AudioSession.selectAudioOutput(outDevice).catch(() => undefined);
    void AudioSession.setDefaultRemoteAudioTrackVolume(speakerOn ? 1 : 0).catch(() => undefined);

    if (room?.remoteParticipants) {
      room.remoteParticipants.forEach((participant) => {
        participant.audioTrackPublications.forEach((pub) => {
          const track = pub.track as unknown as {
            setVolume?: (v: number) => void;
            mediaStreamTrack?: { enabled: boolean };
          } | undefined;
          if (track?.setVolume) track.setVolume(speakerOn ? 1 : 0);
          if (track?.mediaStreamTrack) track.mediaStreamTrack.enabled = speakerOn;
        });
      });
    }
  }, [room, speakerOn]);

  useEffect(() => {
    if (!localParticipant) return;
    const captureOpts = {
      noiseSuppression: aiNoiseCancel,
      echoCancellation: true,
      autoGainControl: true,
    };
    const micPub = localParticipant.getTrackPublication(Track.Source.Microphone);
    if (muted) {
      void localParticipant.setMicrophoneEnabled(false);
      if (micPub?.track) void micPub.track.mute();
    } else if (micPub?.track && prevNoiseRef.current !== aiNoiseCancel) {
      const localTrack = micPub.track as unknown as {
        restartTrack?: (opts: typeof captureOpts) => Promise<void>;
      };
      if (typeof localTrack.restartTrack === 'function') {
        void localTrack.restartTrack(captureOpts).catch(() => {
          void localParticipant.setMicrophoneEnabled(false).then(() => {
            void localParticipant.setMicrophoneEnabled(true, captureOpts);
            if (micPub?.track) void micPub.track.unmute();
          });
        });
      } else {
        void localParticipant.setMicrophoneEnabled(false).then(() => {
          void localParticipant.setMicrophoneEnabled(true, captureOpts);
          if (micPub?.track) void micPub.track.unmute();
        });
      }
    } else {
      void localParticipant.setMicrophoneEnabled(!muted, captureOpts);
      if (micPub?.track) {
        if (muted) void micPub.track.mute();
        else void micPub.track.unmute();
      }
    }
    prevNoiseRef.current = aiNoiseCancel;

    if (isVideoRoom) {
      void localParticipant.setCameraEnabled(camOn);
    }
  }, [localParticipant, muted, aiNoiseCancel, isVideoRoom, camOn]);

  return null;
}

type CameraTrackRef = TrackReference;

function LiveKitTrackBridge({
  onTracksChange,
}: {
  onTracksChange: (tracks: CameraTrackRef[]) => void;
}) {
  const tracks = useTracks([Track.Source.Camera]);
  useEffect(() => {
    const published = tracks.filter((t): t is TrackReference => Boolean(t.publication?.track));
    onTracksChange(published);
  }, [tracks, onTracksChange]);
  return null;
}

function LiveVideoTile({
  fallbackUri,
  camOn,
  style,
  cameraTracks,
  participantId,
  isLocalSeat,
  fallbackRemote,
}: {
  fallbackUri: string;
  camOn: boolean;
  style: any;
  cameraTracks: CameraTrackRef[];
  participantId?: string;
  isLocalSeat?: boolean;
  fallbackRemote?: boolean;
}) {
  const matchedTrack =
    cameraTracks.find((t) =>
      isLocalSeat
        ? t.participant.isLocal
        : participantId
          ? t.participant.identity === participantId
          : false,
    ) ??
    (fallbackRemote ? cameraTracks.find((t) => !t.participant.isLocal) : undefined);

  const canRenderTrack = Boolean(matchedTrack && (!isLocalSeat || camOn));

  if (canRenderTrack && matchedTrack) {
    return (
      <VideoTrack
        trackRef={matchedTrack}
        style={style}
        objectFit="cover"
      />
    );
  }

  return (
    <CachedImage
      source={fallbackUri}
      style={style}
      contentFit="cover"
    />
  );
}

const SeatAvatar = memo(function SeatAvatar({ uri, label, isSpeaking = false }: { uri?: string; label: string; isSpeaking?: boolean }) {
  const [failed, setFailed] = useState(false);

  // Neon pulsing ring for active speakers
  const pulseAnim = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (isSpeaking) {
      Animated.loop(
        Animated.sequence([
          Animated.timing(pulseAnim, { toValue: 1.15, duration: 400, useNativeDriver: true }),
          Animated.timing(pulseAnim, { toValue: 1, duration: 400, useNativeDriver: true })
        ])
      ).start();
    } else {
      pulseAnim.setValue(1);
    }
  }, [isSpeaking]);

  return (
    <View style={styles.seatAvatarWrap}>
      {isSpeaking && (
        <Animated.View
          style={[
            styles.speakingRing,
            { transform: [{ scale: pulseAnim }], borderColor: '#10B981' } // Emerald green glow
          ]}
        />
      )}
      {!failed && uri ? (
        <CachedImage
          source={uri}
          style={styles.seatAvatarImg}
          contentFit="cover"
          onError={() => setFailed(true)}
        />
      ) : (
        <Text style={styles.seatInitial}>{label.charAt(0).toUpperCase()}</Text>
      )}
    </View>
  );
});

SeatAvatar.displayName = 'SeatAvatar';

export default function VoiceRoomScreen() {
  const navigation = useNavigation();
  const route = useRoute<RouteProp<RootStackParamList, 'VoiceRoom'>>();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const {
    user,
    rooms,
    followingIds,
    blockedUsers,
    blockedUserIds,
    toggleFollow,
    updateBalances,
    endRoom,
    equippedRide,
    equippedChatBubble,
    equippedMicWave,
  } = useAppStore();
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
  const currentRoom = rooms.find((r) => r.id === route.params.roomId);
  const hostUserId = currentRoom?.hostId;
  const isRoomHost = Boolean(
    (user?.id && hostUserId && user.id === hostUserId) ||
      (!hostUserId && user?.name === hostName),
  );
  const totalSeats = route.params.seatCount ?? currentRoom?.maxSeats ?? 12;
  const following = followingIds.includes(hostName);

  const roomCategory = route.params.category ?? currentRoom?.category ?? 'Party';
  const isVideoRoom = roomCategory === 'Video';
  const isGameRoom = roomCategory === 'Game';
  const [micMuted, setMicMuted] = useState(false);
  const [speakerOn, setSpeakerOn] = useState(true);
  const [aiNoiseCancel, setAiNoiseCancel] = useState(true);
  const [camOn, setCamOn] = useState(true);
  const [cameraTracks, setCameraTracks] = useState<CameraTrackRef[]>([]);

  // Directly use the room's video layout, no state toggle for the user.
  const videoLayout = route.params.videoLayout ?? 'solo';

  const [lkToken, setLkToken] = useState<string | null>(null);
  const [giftModalVisible, setGiftModalVisible] = useState(false);
  const [giftRecipient, setGiftRecipient] = useState<string>(hostName);
  // GAMES DISABLED — re-enable in v2
  // const [gameModalVisible, setGameModalVisible] = useState(false);
  // const [selectedStageGame, setSelectedStageGame] = useState<'Greedy' | 'Dice' | 'Ludo'>('Greedy');
  // const [realGameVisible, setRealGameVisible] = useState(false);
  // const [stageRoundState, setStageRoundState] = useState<{
  //   secondsLeft: number;
  //   totalPool: number;
  //   betsCount: number;
  //   lastResultText?: string;
  // } | null>(null);
  const [listenersVisible, setListenersVisible] = useState(false);
  const [programVisible, setProgramVisible] = useState(false);
  const [micQueueVisible, setMicQueueVisible] = useState(false);
  const [stageDeckVisible, setStageDeckVisible] = useState(false);
  const [selectedSeatNo, setSelectedSeatNo] = useState<number | null>(null);
  const [viewedProfile, setViewedProfile] = useState<PublicProfileData | null>(null);
  const [reportTarget, setReportTarget] = useState<ReportTarget | null>(null);
  const [penaltyWinner, setPenaltyWinner] = useState<PKWinner | null>(null);
  const [dialog, setDialog] = useState<AppDialogConfig | null>(null);
  const [chatInput, setChatInput] = useState('');
  const [mySeatNo, setMySeatNo] = useState<number | null>(null);
  const [liveListeners, setLiveListeners] = useState<number>(Math.max(1, currentRoom?.listeners ?? 1));
  const mySeatNoRef = useRef<number | null>(null);
  const localGuestIdRef = useRef(`guest-${Math.random().toString(36).slice(2, 8)}`);
  const participantId = user?.id && user.id !== 'demo-user' ? user.id : localGuestIdRef.current;
  const [invitedListeners, setInvitedListeners] = useState<string[]>([]);
  const [micQueue, setMicQueue] = useState<
    { userId: string; userName: string; avatar: string; requestedAt: number }[]
  >([]);
  const [wallpaperIdx, setWallpaperIdx] = useState(0);
  const [seatReactions, setSeatReactions] = useState<Record<number, string>>({});
  const [vipEntryBanner, setVipEntryBanner] = useState<string | null>(null);
  const [activeBgm, setActiveBgm] = useState<(typeof BGM_TRACKS)[number]>('Bollywood Lo-Fi');
  const [particles, setParticles] = useState<FloatingParticle[]>([]);
  const [programs, setPrograms] = useState<ProgramItem[]>(INITIAL_PROGRAMS);
  const [votedProgramId, setVotedProgramId] = useState<string | null>(null);

  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'sys-1',
      user: 'Room',
      text: 'Tap any open seat to hop on the mic.',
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
      userId: idx === 0 ? 'host' : '',
      userName: idx === 0 ? hostName : 'Open',
      avatar: idx === 0 ? SEAT_AVATARS[0] : '',
      locked: idx === totalSeats - 1,
      muted: idx !== 0,
      speaking: idx === 0,
      coinsEarned: idx === 0 ? 4800 : 0,
    }))
  );

  const lastTapRef = useRef(0);
  const hasJoinedRef = useRef(false);
  const handleScreenTap = () => {
    const now = Date.now();
    const DOUBLE_TAP_DELAY = 300;

    if (now - lastTapRef.current < DOUBLE_TAP_DELAY) {
      const randomEmoji = ['❤️', '🔥', '💖', '✨'][Math.floor(Math.random() * 4)];
      spawnReaction(randomEmoji);
    }

    lastTapRef.current = now;
  };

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

  useEffect(() => {
    if (roomCategory === 'PK') {
      startLocalPK('video', undefined, hostName);
    }
  }, [roomCategory, startLocalPK, hostName]);

  useEffect(() => {
    if (roomCategory === 'Game') {
      // GAMES DISABLED — re-enable in v2
      // setGameModalVisible(true);
    }
  }, [roomCategory]);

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
                idx === 0
                  ? sq
                  : {
                      ...sq,
                      score: sq.score + (idx === 1 ? 35 : 25) * (nextSec <= 30 ? 2 : 1),
                    },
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
    let autoJoined = false;

    if (!lkToken) {
      fetchLiveKitToken({
        roomId: route.params.roomId,
        userId: participantId,
        userName: user?.name ?? 'Guest',
        canPublish: true,
      })
        .then((token) => {
          if (active) setLkToken(token);
        })
        .catch((err) => {
          console.warn('LiveKit token fetch failed (Ensure backend is running on port 4000):', err);
        });
    }

    const socket = getSocket();
    const handleSocketReconnect = () => {
      if (hasJoinedRef.current) {
        console.log('[Socket] Reconnected! Resyncing room state...');
        socket.emit('room:join', { roomId: route.params.roomId, seatCount: totalSeats });
        void useAppStore.getState().hydrateFromSupabase();
      }
    };

    void connectSocketWithAuth().then((authedSocket) => {
      if (active) {
        authedSocket.emit('room:join', { roomId: route.params.roomId, seatCount: totalSeats });
      }
    });

    const applySeats = (seatList: SeatInfo[]) => {
      setSeats(seatList);
      const me = seatList.find((s) => s.userId === participantId);
      if (!me) {
        mySeatNoRef.current = null;
        setMySeatNo(null);
        setMicMuted(true);
      } else {
        mySeatNoRef.current = me.seatNo;
        setMySeatNo(me.seatNo);
        setMicMuted(me.muted);
      }
    };

    const onRoomJoined = (payload: {
      roomId: string;
      seats?: SeatInfo[];
      listeners?: number;
      themeId?: string;
      micQueue?: { userId: string; userName: string; avatar: string; requestedAt: number }[];
      pk?: {
        mode?: 'voice' | 'video' | 'fourway';
        opponentName?: string;
        redScore: number;
        blueScore: number;
        fourWayScores?: number[];
        secondsLeft: number;
        is2xBuff: boolean;
      } | null;
    }) => {
      if (typeof payload.listeners === 'number' && payload.listeners > 0) {
        setLiveListeners(payload.listeners);
      }
      if (payload.themeId) {
        const idx = ROOM_WALLPAPERS.findIndex((wp) => wp.name === payload.themeId);
        if (idx >= 0) setWallpaperIdx(idx);
      }
      if (Array.isArray(payload.micQueue)) {
        setMicQueue(payload.micQueue);
      }
      if (user?.vipTier && user.vipTier > 0) {
        const rideText = equippedRide || 'Royal Entrance';
        setVipEntryBanner(`👑 VIP ${user.name} arrived (${rideText})`);
        setTimeout(() => setVipEntryBanner(null), 4000);
        triggerEntrance({
          userName: user.name,
          rideName: rideText,
          vipTier: user.vipTier,
        });
      }
      if (payload.pk) {
        const currentFourWay = usePKStore.getState().fourWaySquads;
        const nextFourWay = Array.isArray(payload.pk.fourWayScores)
          ? currentFourWay.map((sq, idx) => ({
              ...sq,
              score: payload.pk?.fourWayScores?.[idx] ?? sq.score,
            }))
          : currentFourWay;
        syncPK({
          status: 'running',
          mode: payload.pk.mode ?? 'voice',
          opponentName: payload.pk.opponentName,
          redScore: payload.pk.redScore,
          blueScore: payload.pk.blueScore,
          fourWaySquads: nextFourWay,
          secondsLeft: payload.pk.secondsLeft,
          is2xBuff: payload.pk.is2xBuff,
        });
      }
      if (!payload.seats || payload.seats.length === 0) return;
      hasJoinedRef.current = true;
      applySeats(payload.seats);
      if (!autoJoined) {
        autoJoined = true;
        const alreadySeated = payload.seats.some((s) => s.userId === participantId);
        const seat1 = payload.seats[0];
        if (!alreadySeated && seat1 && !seat1.userId && !seat1.locked) {
          socket.emit('seat:join', {
            roomId: route.params.roomId,
            seatNo: 1,
            user: {
              id: participantId,
              name: user?.name ?? 'Guest',
              avatar: user?.avatar ?? '',
            },
          });
        }
      }
    };

    const onSeatUpdate = (payload: SeatInfo[]) => {
      applySeats(payload);
    };

    const onChat = (payload: { clientMsgId?: string; user: string; userId?: string; text: string }) => {
      setMessages((prev) => {
        if (payload.clientMsgId && prev.some((m) => m.id === payload.clientMsgId)) {
          return prev;
        }
        return [
          ...prev.slice(-30),
          {
            id: payload.clientMsgId || `sock-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            user: payload.user,
            userId: payload.userId,
            text: payload.text,
            kind: 'chat',
          },
        ];
      });
    };

    const onGiftReceived = (payload: {
      giftId: number;
      giftName?: string;
      combo?: number;
      senderId: string;
      senderName?: string;
      receiverId?: string;
      allSeats?: boolean;
      coins: number;
      multiplier?: number;
      senderNewBalance?: number | null;
      ledger?: { host_points?: number; lucky_bonus?: number };
    }) => {
      const luckyBonus = payload.ledger?.lucky_bonus ?? 0;
      if (payload.senderId === user?.id) {
        if (typeof payload.senderNewBalance === 'number') {
          // Trust server's authoritative balance
          useAppStore.getState().setCoins(payload.senderNewBalance);
        }
        if (luckyBonus > 0) {
          useAppStore.getState().addTransaction({
            title: 'Lucky Gift Bonus',
            amount: `+${luckyBonus.toLocaleString()} Coins`,
            kind: 'credit',
          });
          setMessages((prev) => [
            ...prev.slice(-30),
            {
              id: `rx-lucky-${Date.now()}`,
              user: 'Lucky Bonus',
              text: `You won ${payload.multiplier ?? 2}x Lucky (+${luckyBonus.toLocaleString()} Coins)!`,
              kind: 'system',
            },
          ]);
        }
        return;
      }
      if (payload.senderId === participantId) {
        if (luckyBonus > 0) {
          updateBalances(luckyBonus, 0);
          setMessages((prev) => [
            ...prev.slice(-30),
            {
              id: `rx-lucky-${Date.now()}`,
              user: 'Lucky Bonus',
              text: `You won ${payload.multiplier ?? 2}x Lucky (+${luckyBonus.toLocaleString()} Coins)!`,
              kind: 'system',
            },
          ]);
        }
        return;
      }
      const hostPoints = payload.ledger?.host_points ?? Math.floor((payload.coins * 75) / 100);
      const recipientLabel = payload.allSeats
        ? 'All Seats'
        : payload.receiverId || hostName;
      const baseGiftName =
        (payload.giftName ?? 'Gift').replace(/\s+x\d+$/i, '').trim() || 'Gift';
      enqueueGift({
        id: `rx-${Date.now()}`,
        giftId: payload.giftId,
        name: baseGiftName,
        comboCount: payload.combo ?? 1,
        coinsSpent: payload.coins,
        hostPoints,
        luckyBonus,
        multiplier: payload.multiplier ?? 1,
        senderName: payload.senderName ?? 'Guest',
        recipientName: recipientLabel,
        roomId: route.params.roomId,
      });
      setSeats((prev) =>
        prev.map((s) => {
          if (!s.userId) return s;
          const matchesRecipient =
            payload.allSeats ||
            s.userName === recipientLabel ||
            (s.seatNo === 1 && recipientLabel === hostName);
          return matchesRecipient
            ? { ...s, coinsEarned: (s.coinsEarned ?? 0) + payload.coins }
            : s;
        }),
      );
      setMessages((prev) => [
        ...prev.slice(-30),
        {
          id: `rx-gift-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          user: payload.senderName ?? 'Guest',
          userId: payload.senderId,
          text: `sent ${payload.giftName ?? 'Gift'} to ${recipientLabel}`,
          kind: 'gift',
        },
      ]);
      if (
        !payload.allSeats &&
        payload.receiverId &&
        (payload.receiverId === user?.id ||
          (payload.receiverId === user?.name && payload.senderId !== user?.id))
      ) {
        updateBalances(0, hostPoints);
      }
    };

    const onPKUpdate = (payload: {
      mode?: 'voice' | 'video' | 'fourway';
      opponentName?: string;
      redScore: number;
      blueScore: number;
      fourWayScores?: number[];
      secondsLeft: number;
      is2xBuff: boolean;
    }) => {
      const currentFourWay = usePKStore.getState().fourWaySquads;
      const nextFourWay = Array.isArray(payload.fourWayScores)
        ? currentFourWay.map((sq, idx) => ({
            ...sq,
            score: payload.fourWayScores?.[idx] ?? sq.score,
          }))
        : currentFourWay;
      syncPK({
        status: 'running',
        mode: payload.mode,
        opponentName: payload.opponentName,
        redScore: payload.redScore,
        blueScore: payload.blueScore,
        fourWaySquads: nextFourWay,
        secondsLeft: payload.secondsLeft,
        is2xBuff: payload.is2xBuff,
      });
    };

    const onRoomListeners = (payload: { roomId: string; count: number }) => {
      if (payload.roomId === route.params.roomId && typeof payload.count === 'number') {
        setLiveListeners(Math.max(1, payload.count));
      }
    };

    const onPKEnded = (payload: { winner: PKWinner }) => {
      syncPK({ status: 'finished', winner: payload.winner });
      setPenaltyWinner(payload.winner);
    };

    const onPKInvite = (payload: { fromName?: string }) => {
      if (payload?.fromName) {
        setMessages((prev) => [
          ...prev.slice(-30),
          {
            id: `pk-inv-${Date.now()}`,
            user: 'PK Arena',
            text: `${payload.fromName} started a PK Battle challenge!`,
            kind: 'system',
          },
        ]);
      }
    };

    const onGiftError = (payload: { message?: string }) => {
      void useAppStore.getState().hydrateFromSupabase();
      if (payload?.message) {
        setDialog({
          title: 'Gift not sent',
          message: payload.message,
          tone: 'danger',
          confirmLabel: 'OK',
        });
      }
    };

    const onThemeUpdated = (payload: { roomId?: string; themeId?: string }) => {
      if (!payload?.themeId) return;
      const idx = ROOM_WALLPAPERS.findIndex((wp) => wp.name === payload.themeId);
      if (idx >= 0) setWallpaperIdx(idx);
    };

    const onSeatReaction = (payload: {
      seatNo?: number | null;
      emoji?: string;
      senderId?: string;
      userId?: string;
    }) => {
      if (!payload?.emoji) return;
      const fromId = payload.senderId || payload.userId;
      if (fromId && (fromId === participantId || fromId === user?.id)) return;

      const id = `rx-p-${Date.now()}-${Math.random()}`;
      const offsetX = Math.floor(Math.random() * 52);
      setParticles((prev) => [...prev.slice(-14), { id, emoji: payload.emoji!, offsetX }]);

      if (payload.seatNo && Number(payload.seatNo) > 0) {
        const sNo = Number(payload.seatNo);
        setSeatReactions((prev) => ({ ...prev, [sNo]: payload.emoji! }));
        setTimeout(() => {
          setSeatReactions((prev) => {
            const next = { ...prev };
            delete next[sNo];
            return next;
          });
        }, 2500);
      }
    };

    const onMicQueue = (
      list: { userId: string; userName: string; avatar: string; requestedAt: number }[],
    ) => {
      if (Array.isArray(list)) setMicQueue(list);
    };

    const onMicResolved = (payload: { approved?: boolean; seatNo?: number }) => {
      if (payload?.approved && payload?.seatNo) {
        setDialog({
          title: 'Mic Approved',
          message: `Host invited you onto Seat #${payload.seatNo}!`,
          tone: 'success',
          confirmLabel: 'Nice',
        });
      }
    };

    /* GAMES DISABLED — re-enable in v2
    const onRoomGameState = (state: {
      roundId: string;
      gameType: string;
      secondsLeft: number;
      betsCount: number;
      totalPool: number;
    }) => {
      if (!active || !state) return;
      setStageRoundState((prev) => ({
        secondsLeft: state.secondsLeft,
        totalPool: state.totalPool,
        betsCount: state.betsCount,
        lastResultText: prev?.lastResultText,
      }));
    };

    const onRoomGameResult = (payload: {
      roundId?: string;
      gameType?: 'greedy' | 'dice';
      winningOption?: { id: number; label: string; mult: number };
      winners?: { userId: string; userName: string; payout: number }[];
    }) => {
      if (!active || !payload?.winningOption) return;
      const winOpt = payload.winningOption;
      const gameLabel = payload.gameType === 'dice' ? '🎲 Dice Round' : '🎡 Greedy Round';
      const winnersList = (payload.winners || [])
        .slice(0, 3)
        .map((w) => `${w.userName} (+${w.payout.toLocaleString()})`)
        .join(', ');
      setStageRoundState({
        secondsLeft: 0,
        totalPool: 0,
        betsCount: 0,
        lastResultText: winnersList
          ? `${winOpt.label} (${winOpt.mult}x) • ${winnersList}`
          : `${winOpt.label} (${winOpt.mult}x) • Next round open!`,
      });
      setMessages((prev) => [
        ...prev.slice(-45),
        {
          id: `rg-${payload.roundId || Date.now()}`,
          user: 'Room Game',
          text: winnersList
            ? `${gameLabel}: ${winOpt.label} (${winOpt.mult}x) • Winners: ${winnersList}`
            : `${gameLabel}: ${winOpt.label} (${winOpt.mult}x) • Next round ready!`,
          kind: 'system',
        },
      ]);
    };
    */

    const onRoomEnded = (payload: { roomId?: string }) => {
      if (payload?.roomId && payload.roomId !== route.params.roomId) return;
      if (!active || isRoomHost) return;
      setDialog({
        title: 'Live Ended',
        message: 'Host closed this live room.',
        tone: 'info',
        confirmLabel: 'Exit',
        onConfirm: () => {
          if (navigation.canGoBack()) navigation.goBack();
          else navigation.navigate('Explore' as never);
        },
      });
    };

    socket.on('connect', handleSocketReconnect);
    socket.on('room:joined', onRoomJoined);
    socket.on('room:listeners', onRoomListeners);
    socket.on('seat:update', onSeatUpdate);
    socket.on('chat:message', onChat);
    socket.on('gift:received', onGiftReceived);
    socket.on('gift:error', onGiftError);
    socket.on('pk:update', onPKUpdate);
    socket.on('pk:ended', onPKEnded);
    socket.on('pk:invite', onPKInvite);
    socket.on('room:theme_updated', onThemeUpdated);
    socket.on('seat:reaction', onSeatReaction);
    socket.on('mic:queue', onMicQueue);
    socket.on('mic:resolved', onMicResolved);
    // GAMES DISABLED — re-enable in v2
    // socket.on('room:game:state', onRoomGameState);
    // socket.on('room:game:result', onRoomGameResult);
    socket.on('room:ended', onRoomEnded);

    const heartbeatTimer = isRoomHost
      ? setInterval(() => {
          void sendHostHeartbeatApi();
        }, 30000)
      : null;

    return () => {
      active = false;
      if (heartbeatTimer) clearInterval(heartbeatTimer);
      if (mySeatNoRef.current !== null) {
        socket.emit('seat:leave', {
          roomId: route.params.roomId,
          seatNo: mySeatNoRef.current,
        });
      }
      socket.emit('room:leave', { roomId: route.params.roomId });
      socket.off('connect', handleSocketReconnect);
      socket.off('room:joined', onRoomJoined);
      socket.off('room:listeners', onRoomListeners);
      socket.off('seat:update', onSeatUpdate);
      socket.off('chat:message', onChat);
      socket.off('gift:received', onGiftReceived);
      socket.off('gift:error', onGiftError);
      socket.off('pk:update', onPKUpdate);
      socket.off('pk:ended', onPKEnded);
      socket.off('pk:invite', onPKInvite);
      socket.off('room:theme_updated', onThemeUpdated);
      socket.off('seat:reaction', onSeatReaction);
      socket.off('mic:queue', onMicQueue);
      socket.off('mic:resolved', onMicResolved);
      // GAMES DISABLED — re-enable in v2
      // socket.off('room:game:state', onRoomGameState);
      // socket.off('room:game:result', onRoomGameResult);
      socket.off('room:ended', onRoomEnded);
      resetPK();
    };
  }, [route.params.roomId, participantId, totalSeats, user?.id, user?.name, user?.avatar, enqueueGift, syncPK, resetPK, updateBalances]);

  const spawnReaction = (emoji: string) => {
    const id = `p-${Date.now()}-${Math.random()}`;
    const offsetX = Math.floor(Math.random() * 52);
    setParticles((prev) => [...prev.slice(-14), { id, emoji, offsetX }]);
    if (mySeatNo !== null) {
      const sNo = mySeatNo;
      setSeatReactions((prev) => ({ ...prev, [sNo]: emoji }));
      setTimeout(() => {
        setSeatReactions((prev) => {
          const next = { ...prev };
          delete next[sNo];
          return next;
        });
      }, 2500);
    }
    getSocket().emit('seat:reaction', {
      roomId: route.params.roomId,
      seatNo: mySeatNo,
      emoji,
      senderId: participantId,
      senderName: user?.name ?? 'Guest',
    });
  };

  const seatActionPendingRef = useRef(false);
  const handleSeatPress = (seat: SeatInfo) => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    if (seatActionPendingRef.current) return;
    seatActionPendingRef.current = true;
    setTimeout(() => { seatActionPendingRef.current = false; }, 400);

    if (seat.seatNo === mySeatNo) {
      getSocket().emit('seat:leave', { roomId: route.params.roomId, seatNo: seat.seatNo });
      return;
    }

    if (seat.locked || seat.userId) {
      setSelectedSeatNo(seat.seatNo);
      return;
    }

    getSocket().emit('seat:join', {
      roomId: route.params.roomId,
      seatNo: seat.seatNo,
      user: { id: participantId, name: user?.name ?? 'You', avatar: user?.avatar ?? '' },
    });
  };

  const toggleSeatLock = (seatNo: number) => {
    const seat = seats.find((s) => s.seatNo === seatNo);
    if (!seat) return;
    getSocket().emit('seat:lock', {
      roomId: route.params.roomId,
      seatNo,
      locked: !seat.locked,
    });
  };

  const toggleSeatMute = (seatNo: number) => {
    const seat = seats.find((s) => s.seatNo === seatNo);
    if (!seat) return;
    getSocket().emit('seat:mute', {
      roomId: route.params.roomId,
      seatNo,
      muted: !seat.muted,
    });
  };

  const removeFromSeat = (seatNo: number) => {
    if (seatNo === 1) return;
    getSocket().emit('seat:leave', { roomId: route.params.roomId, seatNo });
    setSelectedSeatNo(null);
  };

  const acceptMicRequest = (requester: {
    userId: string;
    userName: string;
    avatar: string;
  }) => {
    const openSeat = seats.find((s) => !s.userId && !s.locked);
    if (!openSeat) {
      setMicQueueVisible(false);
      setDialog({
        title: 'No open seat',
        message: 'Unlock or clear a seat before accepting someone on mic.',
        tone: 'info',
        confirmLabel: 'OK',
      });
      return;
    }
    getSocket().emit('mic:resolve', {
      roomId: route.params.roomId,
      targetUserId: requester.userId,
      approve: true,
    });
    setMessages((prev) => [
      ...prev.slice(-30),
      {
        id: `mq-${Date.now()}`,
        user: 'Room',
        text: `${requester.userName} hopped on Seat #${openSeat.seatNo}.`,
        kind: 'system',
      },
    ]);
  };

  const inviteListenerToMic = (listenerName: string) => {
    const openSeat = seats.find((s) => !s.userId && !s.locked);
    if (!openSeat) {
      setListenersVisible(false);
      setDialog({
        title: 'All seats full',
        message: 'Unlock or clear a seat first.',
        tone: 'info',
        confirmLabel: 'OK',
      });
      return;
    }
    getSocket().emit('seat:join', {
      roomId: route.params.roomId,
      seatNo: openSeat.seatNo,
      user: { id: `user-${Date.now()}`, name: listenerName, avatar: '' },
    });
    setInvitedListeners((prev) => [...prev, listenerName]);
    setMessages((prev) => [
      ...prev.slice(-30),
      {
        id: `inv-${Date.now()}`,
        user: 'Room',
        text: `${listenerName} joined Seat #${openSeat.seatNo}.`,
        kind: 'system',
      },
    ]);
  };

  const toggleMic = () => {
    if (mySeatNo !== null) {
      const nextMuted = !micMuted;
      getSocket().emit('seat:mute', {
        roomId: route.params.roomId,
        seatNo: mySeatNo,
        muted: nextMuted,
      });
    }
  };

  const sendChat = (overrideText?: string) => {
    const trimmed = (overrideText ?? chatInput).trim();
    if (!trimmed) return;
    if (PROFANITY_BLOCKLIST.some((w) => trimmed.toLowerCase().includes(w))) {
      setDialog({
        title: 'Keep chat respectful',
        message: 'Your message triggered the room word filter (Strike 1/3).',
        tone: 'danger',
        confirmLabel: 'Got it',
      });
      return;
    }
    const clientMsgId = `${participantId}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const msg = {
      clientMsgId,
      roomId: route.params.roomId,
      user: user?.name ?? 'Guest',
      userId: user?.id,
      text: trimmed,
    };
    getSocket().emit('chat:message', msg);
    setMessages((prev) => [
      ...prev.slice(-30),
      {
        id: clientMsgId,
        user: msg.user,
        userId: msg.userId,
        vipBadge: user?.vipDaysLeft ? 'VIP 4' : undefined,
        text: msg.text,
        kind: 'chat',
      },
    ]);
    if (!overrideText) setChatInput('');
  };

  const handleGiftSent = (
    gift: any,
    combo: number,
    luckyBonus: number,
    multiplier: number,
    recipient: string,
    actualCost: number,
    selectedOption?: GiftRecipientOption,
  ) => {
    const totalCost = actualCost;
    const hostPoints = Math.floor((totalCost * 75) / 100);
    const giftLabel = gift.name.replace(/\bRoyal\b/g, 'Velvet');
    enqueueGift({
      id: String(Date.now()),
      giftId: gift.id,
      name: giftLabel,
      comboCount: combo,
      coinsSpent: totalCost,
      hostPoints,
      luckyBonus,
      multiplier,
      senderName: user?.name ?? 'Guest',
      recipientName: recipient,
      roomId: route.params.roomId,
    });
    setSeats((prev) =>
      prev.map((s) => {
        if (!s.userId) return s;
        const matchesRecipient =
          s.userName === recipient || (s.seatNo === 1 && recipient === hostName);
        return matchesRecipient
          ? { ...s, coinsEarned: (s.coinsEarned ?? 0) + totalCost }
          : s;
      }),
    );

    if (pkStatus === 'running') {
      const state = usePKStore.getState();
      const applied = totalCost; // FIX: Strictly use exact total cost, no 2x buff or extra multipliers.
      if (state.mode === 'fourway') {
        const targetIdx = selectedOption?.fourWayIdx ?? state.fourWayTargetIdx;
        state.setFourWayTarget(targetIdx);
        boostFourWaySquad(targetIdx, applied);
      } else {
        const targetSide = selectedOption?.pkSide === 'blue' ? 'blue' : 'red';
        if (targetSide === 'blue') {
          state.syncPK({ blueScore: state.blueScore + applied });
        } else {
          state.syncPK({ redScore: state.redScore + applied });
        }
      }
    }
    setMessages((prev) => [
      ...prev.slice(-30),
      {
        id: `gift-${Date.now()}`,
        user: user?.name ?? 'Guest',
        userId: user?.id,
        text: `sent ${giftLabel} x${combo} to ${recipient}${
          multiplier > 1 ? ` (${multiplier}x Lucky +${luckyBonus}!)` : ''
        }`,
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
      getSocket().emit('pk:end', { roomId: route.params.roomId });
      setPenaltyWinner(w);
    } else {
      startLocalPK(isVideoRoom ? 'video' : 'voice', undefined, hostName);
      getSocket().emit('pk:start', {
        roomId: route.params.roomId,
        mode: isVideoRoom ? 'video' : 'voice',
        opponentName: opponentName || 'Opponent',
      });
      void notifyPkInviteApi({
        targetName: opponentName || 'Opponent',
        roomId: route.params.roomId,
        roomTitle: route.params.title,
      });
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
      { id: `sfx-${Date.now()}`, user: 'Deck', text: `${emoji} Played ${label}`, kind: 'system' },
    ]);
  };

  const totalPK = Math.max(1, redScore + blueScore);
  const redPct = Math.round((redScore / totalPK) * 100);
  const clampedClashPct = Math.min(88, Math.max(12, redPct));
  const totalVotes = Math.max(1, programs.reduce((sum, p) => sum + p.votes, 0));

  const isCompact = width < 360;
  const isShort = height < 660;
  const isTablet = width >= 600;
  const containerPad = isCompact ? 12 : 16;
  const containerWidth = Math.min(width, 820) - containerPad * 2;
  const cols = totalSeats > 15 ? (isTablet ? 6 : 5) : isTablet ? 6 : 4;
  const seatGap = totalSeats > 15 ? 6 : 8;
  const seatItemWidth = Math.floor((containerWidth - seatGap * (cols - 1)) / cols);
  const seatCircleSize = totalSeats > 15 ? (isCompact ? 42 : 46) : isCompact ? 46 : 52;

  const modalMaxH = Math.min(height * 0.72, 480);
  const sheetWidth = Math.min(width, 520);
  const themeCardWidth = Math.floor((sheetWidth - 36 - 8) / 2);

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

      <TouchableOpacity
        activeOpacity={1}
        style={StyleSheet.absoluteFillObject}
        onPress={handleScreenTap}
      >
        <View
          style={[
            styles.container,
            {
              paddingTop: Math.max(insets.top + 8, 16),
              paddingBottom: Math.max(insets.bottom + 10, 16),
              paddingHorizontal: containerPad,
            },
          ]}
        >
        {lkToken ? (
          <LiveKitRoom
            serverUrl={ENV.LIVEKIT_URL}
            token={lkToken}
            connect
            audioVolume={speakerOn ? 1 : 0}
            options={LIVEKIT_ROOM_OPTIONS}
            audio={{
              noiseSuppression: aiNoiseCancel,
              echoCancellation: true,
              autoGainControl: true,
            }}
            video={isVideoRoom ? LIVEKIT_VIDEO_OPTIONS : false}
            onError={(err) => {
              console.error('LiveKit Error:', err);
              // setLkToken(null); // REMOVED: Do not clear token on transient errors, let LiveKit auto-reconnect
            }}
          >
            <LiveKitMediaSync
              muted={micMuted || mySeatNo === null}
              speakerOn={speakerOn}
              aiNoiseCancel={aiNoiseCancel}
              isVideoRoom={isVideoRoom}
              camOn={camOn && mySeatNo !== null}
            />
            <LiveKitTrackBridge onTracksChange={setCameraTracks} />
          </LiveKitRoom>
        ) : null}

        {/* Room Top Bar */}
        <View style={styles.topBar}>
          <View style={styles.hostLeft}>
            <TouchableOpacity
              style={styles.hostAvatar}
              onPress={() =>
                setViewedProfile({
                  name: hostName,
                  userId: hostUserId,
                  avatar: currentRoom?.hostAvatar || SEAT_AVATARS[0],
                })
              }
            >
              <SeatAvatar uri={currentRoom?.hostAvatar || SEAT_AVATARS[0]} label={hostName} isSpeaking={Boolean(seats[0]?.speaking)} />
            </TouchableOpacity>
            <TouchableOpacity
              style={{ flexShrink: 1, minWidth: 0 }}
              onPress={() =>
                setViewedProfile({
                  name: hostName,
                  userId: hostUserId,
                  avatar: currentRoom?.hostAvatar || SEAT_AVATARS[0],
                })
              }
            >
              <Text style={styles.roomTitle} numberOfLines={1}>
                {route.params.title}
              </Text>
              <Text style={styles.roomSub} numberOfLines={1}>
                {isGameRoom ? '🎮 Game Room • ' : ''}
                {route.params.roomId} • {activeBgm === 'Off' ? 'Clean Audio' : `♪ ${activeBgm}`}
              </Text>
            </TouchableOpacity>
            {isRoomHost ? (
              <View style={[styles.followPill, { backgroundColor: 'rgba(245,208,138,0.18)', borderColor: 'rgba(245,208,138,0.45)', borderWidth: 1 }]}>
                <Text style={[styles.followText, { color: '#F5D08A' }]}>HOST</Text>
              </View>
            ) : (
              <TouchableOpacity
                onPress={() => toggleFollow(hostName, hostUserId)}
                style={[styles.followPill, following && styles.followingPill]}
              >
                <Text style={[styles.followText, following && { color: '#CBD5E1' }]}>
                  {following ? 'Following' : '+ Follow'}
                </Text>
              </TouchableOpacity>
            )}
          </View>

          <View style={styles.topRight}>
            {!isRoomHost ? (
              <TouchableOpacity
                style={styles.topIconBtn}
                onPress={() =>
                  setReportTarget({
                    label: 'Room',
                    roomId: route.params.roomId,
                    targetName: hostName,
                    targetUserId: hostUserId,
                  })
                }
                hitSlop={{ top: 10, bottom: 10, left: 6, right: 6 }}
                accessibilityRole="button"
                accessibilityLabel="Report room"
              >
                <Flag size={13} color="#F87171" />
              </TouchableOpacity>
            ) : (
              <TouchableOpacity
                style={styles.topIconBtn}
                onPress={() => setStageDeckVisible(true)}
                hitSlop={{ top: 10, bottom: 10, left: 6, right: 6 }}
                accessibilityRole="button"
                accessibilityLabel="Room themes and audio deck"
              >
                <Palette size={13} color="#F5D08A" />
              </TouchableOpacity>
            )}
            {!isCompact ? (
              <TouchableOpacity
                style={styles.topIconBtn}
                onPress={() => setProgramVisible(true)}
                hitSlop={{ top: 10, bottom: 10, left: 6, right: 6 }}
                accessibilityRole="button"
                accessibilityLabel="Vote next task"
              >
                <ListChecks size={13} color="#F5D08A" />
              </TouchableOpacity>
            ) : null}
            <TouchableOpacity
              style={styles.viewerPill}
              onPress={() => setListenersVisible(true)}
              hitSlop={{ top: 8, bottom: 8, left: 6, right: 6 }}
              accessibilityRole="button"
              accessibilityLabel="View room listeners"
            >
              <Users size={11} color="#F8FAFC" />
              <Text style={styles.viewerText}>{liveListeners}</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.closeBtn}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              accessibilityRole="button"
              accessibilityLabel={isRoomHost ? 'End room' : 'Exit room'}
              onPress={() => {
                if (isRoomHost) {
                  setDialog({
                    title: 'End Live Room?',
                    message: 'Kya aap is live room ko sabke liye band karna chahte hain?',
                    tone: 'danger',
                    cancelLabel: 'Stay',
                    confirmLabel: 'End Room',
                    onConfirm: async () => {
                      void endRoom(route.params.roomId);
                      getSocket().emit('room:end', { roomId: route.params.roomId });
                      if (navigation.canGoBack()) navigation.goBack();
                      else navigation.navigate('Explore' as never);
                    },
                  });
                } else {
                  if (navigation.canGoBack()) navigation.goBack();
                  else navigation.navigate('Explore' as never);
                }
              }}
            >
              <X size={16} color="#F8FAFC" />
            </TouchableOpacity>
          </View>
        </View>

        {!lkToken ? (
          <View style={styles.connectingOverlay}>
            <ActivityIndicator color="#F5D08A" size="small" />
            <Text style={styles.connectingText}>Connecting to room...</Text>
          </View>
        ) : null}

        {vipEntryBanner ? (
          <View style={styles.vipEntryBanner}>
            <Text style={styles.vipEntryBannerText} numberOfLines={1}>
              {vipEntryBanner}
            </Text>
          </View>
        ) : null}

        {/* 1v1 Video PK / Voice PK / 4-Way PK Stage */}
        {pkStatus === 'running' && pkMode !== 'voice' ? (
          <Animated.View
            style={[
              styles.pkStageBox,
              is2xBuff && {
                borderColor: '#FF2A55', // TikTok style aggressive pink/red for 2x HYPE
                borderWidth: 2,
                shadowColor: '#FF2A55',
                shadowOffset: { width: 0, height: 0 },
                shadowOpacity: 0.8,
                shadowRadius: 10,
                elevation: 10,
              },
            ]}
          >
            {is2xBuff && (
               <View style={{position: 'absolute', top: -12, left: '50%', transform: [{translateX: -40}], backgroundColor: '#FF2A55', paddingHorizontal: 12, paddingVertical: 2, borderRadius: 10, zIndex: 10}}>
                 <Text style={{color: 'white', fontWeight: 'bold', fontSize: 12}}>🔥 2X POINTS 🔥</Text>
               </View>
            )}
            <View style={styles.pkHeaderRow}>
              <View style={styles.pkModeToggle}>
                <TouchableOpacity
                  onPress={() => {
                    syncPK({ mode: 'video' });
                    getSocket().emit('pk:mode', { roomId: route.params.roomId, mode: 'video' });
                  }}
                  style={[styles.pkModeBtn, pkMode === 'video' && styles.pkModeBtnActive]}
                >
                  <Video size={10} color={pkMode === 'video' ? '#05060A' : '#94A3B8'} />
                  <Text style={[styles.pkModeText, pkMode === 'video' && { color: '#05060A' }]}>
                    Video
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => {
                    syncPK({ mode: 'fourway' });
                    getSocket().emit('pk:mode', { roomId: route.params.roomId, mode: 'fourway' });
                  }}
                  style={[styles.pkModeBtn, pkMode === 'fourway' && styles.pkModeBtnActive]}
                >
                  <Swords size={10} color={pkMode === 'fourway' ? '#05060A' : '#94A3B8'} />
                  <Text style={[styles.pkModeText, pkMode === 'fourway' && { color: '#05060A' }]}>
                    4-Way
                  </Text>
                </TouchableOpacity>
              </View>

              <Animated.View
                style={[
                  styles.pkTimerPill,
                  is2xBuff && { borderColor: '#F5D08A', borderWidth: 1, opacity: buffPulse },
                ]}
              >
                <Flame size={12} color={is2xBuff ? '#F5D08A' : '#F472B6'} />
                <Text style={styles.pkTimerText}>
                  {Math.floor(secondsLeft / 60)}:{String(secondsLeft % 60).padStart(2, '0')}
                </Text>
                {is2xBuff ? <Text style={styles.buffTag}>2x</Text> : null}
              </Animated.View>
            </View>

            {pkMode === 'video' ? (
              <View style={[styles.videoSplitRow, isShort && { height: 124 }]}>
                <View style={styles.videoTile}>
                  {camOn ? (
                    <LiveVideoTile
                      fallbackUri={SEAT_AVATARS[0]}
                      camOn={camOn}
                      style={styles.videoFeedImg}
                      cameraTracks={cameraTracks}
                      participantId={seats[0]?.userId}
                      isLocalSeat={mySeatNo === 1 || seats[0]?.userId === participantId}
                    />
                  ) : (
                    <View style={styles.camOffBox}>
                      <VideoOff size={22} color="#64748B" />
                      <Text style={styles.camOffText}>Camera off</Text>
                    </View>
                  )}
                  <LinearGradient
                    colors={['rgba(5,6,10,0.55)', 'transparent', 'rgba(5,6,10,0.88)']}
                    style={StyleSheet.absoluteFillObject}
                  />
                  <View style={styles.videoTopTags}>
                    <View style={styles.redLiveBadge}>
                      <Text style={styles.liveBadgeText}>Red</Text>
                    </View>
                    <TouchableOpacity
                      onPress={() => setCamOn((c) => !c)}
                      style={styles.camToggleBtn}
                      hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
                      accessibilityRole="button"
                      accessibilityLabel={camOn ? 'Turn off camera' : 'Turn on camera'}
                    >
                      {camOn ? (
                        <Video size={11} color="#F8FAFC" />
                      ) : (
                        <VideoOff size={11} color="#F8FAFC" />
                      )}
                    </TouchableOpacity>
                  </View>
                  <View style={styles.videoBottomMeta}>
                    <Text style={styles.videoHostName} numberOfLines={1}>
                      {redScore >= blueScore ? '👑 ' : ''}
                      {hostName}
                    </Text>
                    <Text style={styles.videoScoreRed}>{redScore.toLocaleString()}</Text>
                  </View>
                </View>

                <View style={styles.vsBadge}>
                  <Text style={styles.vsText}>VS</Text>
                </View>

                <View style={styles.videoTile}>
                  <LiveVideoTile
                    fallbackUri={SEAT_AVATARS[1]}
                    camOn
                    style={styles.videoFeedImg}
                    cameraTracks={cameraTracks}
                    participantId={seats[1]?.userId}
                    fallbackRemote
                  />
                  <LinearGradient
                    colors={['rgba(5,6,10,0.55)', 'transparent', 'rgba(5,6,10,0.88)']}
                    style={StyleSheet.absoluteFillObject}
                  />
                  <View style={styles.videoTopTags}>
                    <View style={styles.blueLiveBadge}>
                      <Text style={styles.liveBadgeText}>Blue</Text>
                    </View>
                  </View>
                  <View style={styles.videoBottomMeta}>
                    <Text style={styles.videoHostName} numberOfLines={1}>
                      {blueScore > redScore ? '👑 ' : ''}
                      {opponentName}
                    </Text>
                    <Text style={styles.videoScoreBlue}>{blueScore.toLocaleString()}</Text>
                  </View>
                </View>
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
                      <CachedImage
                        source={sq.avatar}
                        style={styles.videoFeedImg}
                        contentFit="cover"
                      />
                      <LinearGradient
                        colors={['rgba(5,6,10,0.58)', 'transparent', 'rgba(5,6,10,0.88)']}
                        style={StyleSheet.absoluteFillObject}
                      />
                      <View style={styles.videoTopTags}>
                        <View style={[styles.rankTag, rank === 1 && { backgroundColor: '#F5D08A' }]}>
                          <Text style={[styles.rankTagText, rank === 1 && { color: '#05060A' }]}>
                            #{rank}
                          </Text>
                        </View>
                        {isTarget ? (
                          <View style={styles.targetTag}>
                            <Text style={styles.targetTagText}>Target</Text>
                          </View>
                        ) : null}
                      </View>
                      <View style={styles.videoBottomMeta}>
                        <Text style={styles.videoHostName} numberOfLines={1}>
                          {sq.name}
                        </Text>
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
                  <Text style={[styles.pkScore, { color: '#F472B6' }]}>
                    Red {redScore.toLocaleString()}
                  </Text>
                  <Text style={styles.pkLeadNote}>
                    {is2xBuff
                      ? '2x Bonus Active'
                      : redScore >= blueScore
                        ? 'Red Leading'
                        : 'Blue Leading'}
                  </Text>
                  <Text style={[styles.pkScore, { color: '#818CF8' }]}>
                    {blueScore.toLocaleString()} Blue
                  </Text>
                </View>

                <View style={styles.pkBarWrap}>
                  <View style={styles.pkTrack}>
                    <View style={[styles.pkRed, { width: `${redPct}%` as `${number}%` }]} />
                  </View>
                  <View
                    style={[styles.clashSparkBadge, { left: `${clampedClashPct}%` as `${number}%` }]}
                  >
                    <Zap size={10} color="#05060A" />
                  </View>
                </View>
              </>
            ) : (
              <Text style={styles.fourWayHint}>
                Tap a squad to send gifts • #4 gets the Penalty Wheel
              </Text>
            )}

            <View style={styles.mvpRow}>
              <Text style={styles.mvpLabel}>Top Supporters</Text>
              <View style={styles.mvpList}>
                {PK_MVPS.map((mvp) => (
                  <TouchableOpacity
                    key={mvp.rank}
                    style={styles.mvpItem}
                    onPress={() => setViewedProfile({ name: mvp.name, avatar: mvp.avatar })}
                  >
                    <View style={[styles.mvpAvatarRing, { borderColor: mvp.color }]}>
                      <CachedImage source={mvp.avatar} style={styles.mvpAvatarImg} contentFit="cover" />
                    </View>
                    <Text style={styles.mvpName}>{mvp.name}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>
          </Animated.View>
        ) : null}

        {/* Voice PK Top Bar (Replaces full stage to save space) */}
        {pkStatus === 'running' && pkMode === 'voice' ? (
          <View style={[styles.pkHeaderRow, { marginBottom: 12 }]}>
             <View style={styles.pkModeToggle}>
                <TouchableOpacity
                  onPress={() => syncPK({ mode: 'voice' })}
                  style={[styles.pkModeBtn, styles.pkModeBtnActive]}
                >
                  <Mic size={10} color="#05060A" />
                  <Text style={[styles.pkModeText, { color: '#05060A' }]}>
                    Voice
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => syncPK({ mode: 'video' })}
                  style={styles.pkModeBtn}
                >
                  <Video size={10} color="#94A3B8" />
                  <Text style={styles.pkModeText}>
                    Video
                  </Text>
                </TouchableOpacity>
             </View>

             <View style={{ flex: 1, marginHorizontal: 12 }}>
                <View style={[styles.pkScoreLine, { marginBottom: 4 }]}>
                  <Text style={[styles.pkScore, { color: '#F472B6' }]}>{redScore.toLocaleString()}</Text>
                  <Text style={styles.pkLeadNote}>
                    {is2xBuff ? '2x Bonus!' : redScore >= blueScore ? 'Red Lead' : 'Blue Lead'}
                  </Text>
                  <Text style={[styles.pkScore, { color: '#818CF8' }]}>{blueScore.toLocaleString()}</Text>
                </View>
                <View style={[styles.pkBarWrap, { marginTop: 0 }]}>
                  <View style={styles.pkTrack}>
                    <View style={[styles.pkRed, { width: `${redPct}%` as `${number}%` }]} />
                  </View>
                  <View
                    style={[styles.clashSparkBadge, { left: `${clampedClashPct}%` as `${number}%` }]}
                  >
                    <Zap size={10} color="#05060A" />
                  </View>
                </View>
             </View>

             <Animated.View
                style={[
                  styles.pkTimerPill,
                  is2xBuff && { borderColor: '#F5D08A', borderWidth: 1, opacity: buffPulse },
                ]}
              >
                <Flame size={12} color={is2xBuff ? '#F5D08A' : '#F472B6'} />
                <Text style={styles.pkTimerText}>
                  {Math.floor(secondsLeft / 60)}:{String(secondsLeft % 60).padStart(2, '0')}
                </Text>
              </Animated.View>
          </View>
        ) : null}

        {/* Video Live Stage (Solo / 4-Cam Grid / Panel) */}
        {isVideoRoom && pkStatus !== 'running' ? (
          <View style={styles.videoStageCard}>
            <View style={styles.videoStageBar}>
              <View style={styles.videoLivePill}>
                <View style={styles.videoLiveDot} />
                <Text style={styles.videoLiveLabel}>VIDEO LIVE</Text>
              </View>

              <TouchableOpacity
                onPress={() => setCamOn((c) => !c)}
                style={styles.camToggleBtn}
                accessibilityRole="button"
                accessibilityLabel={camOn ? 'Turn off camera' : 'Turn on camera'}
              >
                {camOn ? <Video size={12} color="#F8FAFC" /> : <VideoOff size={12} color="#F87171" />}
              </TouchableOpacity>
            </View>

            {videoLayout === 'solo' ? (
              <TouchableOpacity
                activeOpacity={0.9}
                onPress={() => handleSeatPress(seats[0])}
                style={[styles.soloCamFrame, isShort && { height: 150 }]}
              >
                {mySeatNo === 1 && !camOn ? (
                  <View style={styles.camOffBox}>
                    <VideoOff size={26} color="#64748B" />
                    <Text style={styles.camOffText}>Host camera paused</Text>
                  </View>
                ) : (
                  <LiveVideoTile
                    fallbackUri={seats[0]?.avatar || SEAT_AVATARS[0]}
                    camOn={mySeatNo === 1 ? camOn : true}
                    style={styles.videoFeedImg}
                    cameraTracks={cameraTracks}
                    participantId={seats[0]?.userId}
                    isLocalSeat={mySeatNo === 1 || seats[0]?.userId === participantId}
                  />
                )}
                <LinearGradient
                  colors={['rgba(5,6,10,0.45)', 'transparent', 'rgba(5,6,10,0.9)']}
                  style={StyleSheet.absoluteFillObject}
                />
                <View style={styles.videoBottomMeta}>
                  <Text style={styles.videoHostName}>👑 {hostName}</Text>
                  <View style={styles.seatCoinsPill}>
                    <Coins size={9} color="#F5D08A" />
                    <Text style={styles.seatCoinsText}>{formatSeatCoins(seats[0]?.coinsEarned)}</Text>
                  </View>
                </View>
              </TouchableOpacity>
            ) : videoLayout === 'panel' ? (
              <View style={styles.panelWrap}>
                <TouchableOpacity
                  activeOpacity={0.9}
                  onPress={() => handleSeatPress(seats[0])}
                  style={[styles.panelMainCam, isShort && { height: 112 }]}
                >
                  {mySeatNo === 1 && !camOn ? (
                    <View style={styles.camOffBox}>
                      <VideoOff size={22} color="#64748B" />
                      <Text style={styles.camOffText}>Camera off</Text>
                    </View>
                  ) : (
                    <LiveVideoTile
                      fallbackUri={seats[0]?.avatar || SEAT_AVATARS[0]}
                      camOn={mySeatNo === 1 ? camOn : true}
                      style={styles.videoFeedImg}
                      cameraTracks={cameraTracks}
                      participantId={seats[0]?.userId}
                      isLocalSeat={mySeatNo === 1 || seats[0]?.userId === participantId}
                    />
                  )}
                  <LinearGradient
                    colors={['transparent', 'rgba(5,6,10,0.88)']}
                    style={StyleSheet.absoluteFillObject}
                  />
                  <View style={styles.videoBottomMeta}>
                    <Text style={styles.videoHostName}>👑 {hostName}</Text>
                    <Text style={styles.seatCoinsText}>{formatSeatCoins(seats[0]?.coinsEarned)}</Text>
                  </View>
                </TouchableOpacity>
                <View style={styles.panelGuestRow}>
                  {seats.slice(1, 4).map((seat, idx) => {
                    const isMe = seat.seatNo === mySeatNo;
                    return (
                      <TouchableOpacity
                        key={seat.seatNo}
                        activeOpacity={0.85}
                        onPress={() => handleSeatPress(seat)}
                        style={styles.panelGuestTile}
                      >
                        {seat.userId ? (
                          <>
                            {isMe && !camOn ? (
                              <View style={styles.camOffBox}>
                                <VideoOff size={16} color="#64748B" />
                              </View>
                            ) : (
                              <LiveVideoTile
                                fallbackUri={seat.avatar || SEAT_AVATARS[(idx + 1) % SEAT_AVATARS.length]}
                                camOn={isMe ? camOn : true}
                                style={styles.videoFeedImg}
                                cameraTracks={cameraTracks}
                                participantId={seat.userId}
                                isLocalSeat={isMe}
                              />
                            )}
                            <LinearGradient
                              colors={['transparent', 'rgba(5,6,10,0.88)']}
                              style={StyleSheet.absoluteFillObject}
                            />
                            <View style={styles.videoBottomMeta}>
                              <Text style={styles.videoGuestName} numberOfLines={1}>
                                {isMe ? 'You' : seat.userName}
                              </Text>
                            </View>
                          </>
                        ) : (
                          <View style={styles.joinCamBox}>
                            <Video size={14} color="#F5D08A" />
                            <Text style={styles.joinCamText}>+ Join</Text>
                          </View>
                        )}
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>
            ) : (
              <View style={styles.fourWayGrid}>
                {seats.slice(0, 4).map((seat, idx) => {
                  const isHost = seat.seatNo === 1;
                  const isMe = seat.seatNo === mySeatNo;
                  return (
                    <TouchableOpacity
                      key={seat.seatNo}
                      activeOpacity={0.86}
                      onPress={() => handleSeatPress(seat)}
                      style={[styles.fourWayTile, isHost && styles.fourWayTileActive]}
                    >
                      {seat.userId ? (
                        <>
                          {isMe && !camOn ? (
                            <View style={styles.camOffBox}>
                              <VideoOff size={18} color="#64748B" />
                              <Text style={styles.camOffText}>Cam off</Text>
                            </View>
                          ) : (
                            <LiveVideoTile
                              fallbackUri={seat.avatar || SEAT_AVATARS[idx % SEAT_AVATARS.length]}
                              camOn={isMe ? camOn : true}
                              style={styles.videoFeedImg}
                              cameraTracks={cameraTracks}
                              participantId={seat.userId}
                              isLocalSeat={isMe}
                            />
                          )}
                          <LinearGradient
                            colors={['rgba(5,6,10,0.45)', 'transparent', 'rgba(5,6,10,0.88)']}
                            style={StyleSheet.absoluteFillObject}
                          />
                          <View style={styles.videoBottomMeta}>
                            <Text style={styles.videoHostName} numberOfLines={1}>
                              {isHost ? `👑 ${hostName}` : isMe ? 'You' : seat.userName}
                            </Text>
                            <Text style={styles.fourWayScore}>{formatSeatCoins(seat.coinsEarned)}</Text>
                          </View>
                        </>
                      ) : (
                        <View style={styles.joinCamBox}>
                          <Video size={16} color="#F5D08A" />
                          <Text style={styles.joinCamText}>+ Join Cam</Text>
                        </View>
                      )}
                    </TouchableOpacity>
                  );
                })}
              </View>
            )}
          </View>
        ) : null}

        {/* GAMES DISABLED — re-enable in v2
        {isGameRoom && pkStatus !== 'running' ? (
          <LinearGradient
            colors={['#0E2926', '#161332', '#0B0D16']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.gameStageCard}
          >
            <View style={styles.gameStageTopRow}>
              <View style={styles.gameStageBadge}>
                <Gamepad2 size={11} color="#05060A" />
                <Text style={styles.gameStageBadgeText}>LIVE GAME ARENA</Text>
              </View>
              <View style={styles.gameStageLivePill}>
                <View style={styles.gameStageLiveDot} />
                <Text style={styles.gameStageLiveText}>
                  {stageRoundState && stageRoundState.secondsLeft > 0
                    ? `⏱ ${stageRoundState.secondsLeft}s • Pot 🪙 ${stageRoundState.totalPool.toLocaleString()}`
                    : '3 Tables Open'}
                </Text>
              </View>
            </View>

            <View style={styles.gameTableRow}>
              {(
                [
                  { id: 'Greedy', emoji: '🎡', title: 'Greedy Wheel', mult: 'Up to 10x', accent: '#F5D08A' },
                  { id: 'Dice', emoji: '🎲', title: 'Lucky Dice', mult: '1.9x Payout', accent: '#34D399' },
                  { id: 'Ludo', emoji: '♟️', title: 'Party Ludo', mult: '3.6x Pot', accent: '#F472B6' },
                ] as const
              ).map((tbl) => (
                <TouchableOpacity
                  key={tbl.id}
                  activeOpacity={0.88}
                  onPress={() => {
                    setSelectedStageGame(tbl.id);
                    setGameModalVisible(true);
                  }}
                  style={[styles.gameTableTile, { borderColor: `${tbl.accent}45` }]}
                >
                  <Text style={{ fontSize: 22 }}>{tbl.emoji}</Text>
                  <Text style={styles.gameTableTitle} numberOfLines={1}>{tbl.title}</Text>
                  <View style={[styles.gameTableMultPill, { backgroundColor: `${tbl.accent}20` }]}>
                    <Text style={[styles.gameTableMultText, { color: tbl.accent }]}>{tbl.mult}</Text>
                  </View>
                </TouchableOpacity>
              ))}
            </View>

            <View style={styles.gameStageBottomRow}>
              <Text style={styles.gameStageSub} numberOfLines={1}>
                {stageRoundState?.lastResultText
                  ? `Last: ${stageRoundState.lastResultText}`
                  : 'Hop on mic & tap any table to bet with the room'}
              </Text>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <TouchableOpacity
                  onPress={() => setGameModalVisible(true)}
                  activeOpacity={0.9}
                  style={styles.gameStagePlayBtn}
                  accessibilityRole="button"
                  accessibilityLabel="Open game arena"
                >
                  <Gamepad2 size={13} color="#05060A" />
                  <Text style={styles.gameStagePlayText}>Enter Table</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => setRealGameVisible(true)}
                  activeOpacity={0.9}
                  style={[styles.gameStagePlayBtn, { backgroundColor: '#34D399' }]}
                  accessibilityRole="button"
                  accessibilityLabel="Open real game feed"
                >
                  <ExternalLink size={13} color="#05060A" />
                  <Text style={styles.gameStagePlayText}>Real Feed</Text>
                </TouchableOpacity>
              </View>
            </View>
          </LinearGradient>
        ) : null}
        /GAMES DISABLED */}

        {/* Responsive Mic Seat Grid */}
        {(!isVideoRoom && pkStatus !== 'running') || (pkStatus === 'running' && pkMode === 'voice') ? (
          <ScrollView
            showsVerticalScrollIndicator={false}
            style={totalSeats > 15 ? { maxHeight: isShort ? 172 : 208, flexGrow: 0 } : { flexGrow: 0 }}
            contentContainerStyle={[styles.seatGrid, { gap: seatGap }]}
          >
            {seats.map((seat, idx) => {
              const isHost = seat.seatNo === 1;
              const isMe = seat.seatNo === mySeatNo;
              const myWaveColor =
                equippedMicWave === 'solar'
                  ? '#F5D08A'
                  : equippedMicWave === 'neon'
                    ? '#818CF8'
                    : equippedMicWave === 'crimson'
                      ? '#FB7185'
                      : '#34D399';
              const ringColor = isMe
                ? myWaveColor
                : isHost
                  ? '#F5D08A'
                  : seat.speaking
                    ? seat.seatNo % 2 === 0
                      ? '#818CF8'
                      : '#F472B6'
                    : 'rgba(255,255,255,0.12)';

              return (
                <TouchableOpacity
                  key={seat.seatNo}
                  style={[styles.seatItem, { width: seatItemWidth }]}
                  activeOpacity={0.82}
                  onPress={() => handleSeatPress(seat)}
                  onLongPress={() => toggleSeatLock(seat.seatNo)}
                >
                  <View
                    style={[
                      styles.seatCircleWrap,
                      { width: seatCircleSize + 6, height: seatCircleSize + 6 },
                    ]}
                  >
                    {seat.speaking && seat.userId ? (
                      <Animated.View
                        style={[
                          styles.speakHalo,
                          {
                            width: seatCircleSize + 6,
                            height: seatCircleSize + 6,
                            borderRadius: (seatCircleSize + 6) / 2,
                            borderColor: ringColor,
                            opacity: speakPulse,
                          },
                        ]}
                      />
                    ) : null}
                    <View
                      style={[
                        styles.seatCircle,
                        {
                          width: seatCircleSize,
                          height: seatCircleSize,
                          borderRadius: seatCircleSize / 2,
                          borderColor: ringColor,
                        },
                      ]}
                    >
                      {seat.userId ? (
                        <SeatAvatar
                          uri={!isMe ? (seat.avatar || SEAT_AVATARS[idx % SEAT_AVATARS.length]) : undefined}
                          label={seat.userName}
                          isSpeaking={seat.speaking}
                        />
                      ) : seat.locked ? (
                        <Lock size={15} color="#F5D08A" />
                      ) : (
                        <Mic size={15} color="#64748B" />
                      )}
                    </View>
                    {isHost ? (
                      <View style={styles.crownPin}>
                        <Crown size={9} color="#05060A" />
                      </View>
                    ) : seat.userId && seat.muted ? (
                      <View style={styles.mutePin}>
                        <MicOff size={9} color="#FFFFFF" />
                      </View>
                    ) : null}
                    {seatReactions[seat.seatNo] ? (
                      <View style={styles.seatReactionBubble}>
                        <Text style={{ fontSize: 15 }}>{seatReactions[seat.seatNo]}</Text>
                      </View>
                    ) : null}
                  </View>

                  <View
                    style={[
                      styles.seatBadge,
                      isHost && { backgroundColor: '#F5D08A' },
                      isMe && { backgroundColor: '#34D399' },
                    ]}
                  >
                    <Text
                      style={[
                        styles.seatLabel,
                        (isHost || isMe) && { color: '#05060A' },
                      ]}
                      numberOfLines={1}
                    >
                      {isHost ? 'Host' : isMe ? 'You' : seat.userName}
                    </Text>
                  </View>

                  {seat.userId ? (
                    <View style={styles.seatCoinsPill}>
                      <Coins size={8} color="#F5D08A" />
                      <Text style={styles.seatCoinsText}>{formatSeatCoins(seat.coinsEarned)}</Text>
                    </View>
                  ) : null}
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        ) : null}

        {/* Translucent Barrage Chat + Floating Reaction Particles */}
        <View style={styles.chatAreaWrap}>
          <ScrollView
            ref={chatScrollRef}
            style={styles.chatBox}
            contentContainerStyle={styles.chatContent}
            onContentSizeChange={() => chatScrollRef.current?.scrollToEnd({ animated: true })}
            showsVerticalScrollIndicator={false}
          >
            {messages
              .filter(
                (m) =>
                  !blockedUsers.includes(m.user) &&
                  !(m.userId && blockedUserIds.includes(m.userId)),
              )
              .map((m) => {
                const isOwnChat =
                  m.kind === 'chat' &&
                  ((m.userId && user?.id && m.userId === user.id) ||
                    (user?.name && m.user === user.name));
                const ownBubbleStyle =
                  isOwnChat && equippedChatBubble !== 'default'
                    ? equippedChatBubble === 'gold'
                      ? { backgroundColor: 'rgba(245,208,138,0.16)', borderWidth: 1, borderColor: 'rgba(245,208,138,0.45)' }
                      : equippedChatBubble === 'neon'
                        ? { backgroundColor: 'rgba(129,140,248,0.18)', borderWidth: 1, borderColor: 'rgba(129,140,248,0.48)' }
                        : { backgroundColor: 'rgba(251,113,133,0.18)', borderWidth: 1, borderColor: 'rgba(251,113,133,0.48)' }
                    : undefined;
                return (
              <View
                key={m.id}
                style={[
                  styles.chatBubble,
                  m.kind === 'gift' && styles.chatBubbleGift,
                  m.kind === 'system' && styles.chatBubbleSys,
                  ownBubbleStyle,
                ]}
              >
                <Text style={styles.chatLine}>
                  {m.vipBadge ? <Text style={styles.vipChatTag}>[{m.vipBadge}] </Text> : null}
                  <Text
                    style={[
                      styles.chatUser,
                      m.kind === 'gift' && { color: '#F5D08A' },
                      m.kind === 'system' && { color: '#34D399' },
                    ]}
                  >
                    {m.user}:{' '}
                  </Text>
                  {m.text}
                </Text>
              </View>
                );
              })}
          </ScrollView>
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
            <ListChecks size={12} color="#F5D08A" />
            <Text style={styles.programChipText}>Vote Task</Text>
          </TouchableOpacity>
        </ScrollView>

        {/* Chat Input */}
        <View style={styles.chatInputRow}>
          <TextInput
            style={styles.input}
            placeholder="Say something..."
            placeholderTextColor="#64748B"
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
            <Send size={15} color="#05060A" />
          </TouchableOpacity>
        </View>

        {/* Bottom Action Dock */}
        <View style={styles.dock}>
          <View style={styles.dockLeft}>
            <TouchableOpacity
              onPress={toggleMic}
              style={[
                styles.iconCircle,
                micMuted
                  ? { backgroundColor: 'rgba(239, 68, 68, 0.25)', borderColor: '#EF4444', borderWidth: 1 }
                  : { backgroundColor: '#F5D08A' },
              ]}
              hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
              accessibilityRole="button"
              accessibilityLabel={micMuted ? 'Unmute microphone' : 'Mute microphone'}
            >
              {micMuted ? (
                <MicOff size={17} color="#EF4444" />
              ) : (
                <Mic size={17} color="#05060A" />
              )}
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.iconCircle, !speakerOn && { borderColor: '#F87171', borderWidth: 1 }]}
              onPress={() => setSpeakerOn((s) => !s)}
              hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
              accessibilityRole="button"
              accessibilityLabel={speakerOn ? 'Mute speaker' : 'Unmute speaker'}
            >
              {speakerOn ? (
                <Volume2 size={17} color="#34D399" />
              ) : (
                <VolumeX size={17} color="#94A3B8" />
              )}
            </TouchableOpacity>
            {isRoomHost ? (
              <TouchableOpacity
                style={styles.iconCircle}
                onPress={() => setMicQueueVisible(true)}
                hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                accessibilityRole="button"
                accessibilityLabel="Open mic request queue"
              >
                <Hand size={17} color="#F5D08A" />
                {micQueue.length > 0 ? (
                  <View style={styles.queueCountBadge}>
                    <Text style={styles.queueCountText}>{micQueue.length}</Text>
                  </View>
                ) : null}
              </TouchableOpacity>
            ) : null}
            {/* GAMES DISABLED — re-enable in v2
            <TouchableOpacity
              style={styles.iconCircle}
              onPress={() => setGameModalVisible(true)}
              hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
              accessibilityRole="button"
              accessibilityLabel="Open room mini-games"
            >
              <Gamepad2 size={17} color="#F8FAFC" />
            </TouchableOpacity>
            */}
          </View>

          <View style={styles.dockRight}>
            {isRoomHost ? (
              <TouchableOpacity
                onPress={togglePK}
                style={[styles.pkPill, pkStatus === 'running' && styles.pkPillRunning]}
              >
                <Swords size={14} color={pkStatus === 'running' ? '#F8FAFC' : '#F5D08A'} />
                <Text style={[styles.pkPillText, pkStatus === 'running' && { color: '#05060A' }]}>
                  {pkStatus === 'running' ? 'End PK' : isVideoRoom ? 'Video PK' : 'Voice PK'}
                </Text>
              </TouchableOpacity>
            ) : null}
            <TouchableOpacity
              onPress={() => {
                setGiftRecipient(hostName);
                setGiftModalVisible(true);
              }}
              activeOpacity={0.9}
              hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
              accessibilityRole="button"
              accessibilityLabel="Open gift tray"
            >
              <LinearGradient
                colors={['#FDE68A', '#E5A93C']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={styles.giftCircle}
              >
                <Gift size={19} color="#05060A" />
              </LinearGradient>
            </TouchableOpacity>
          </View>
        </View>

        {vipEntryBanner ? (
          <View style={styles.vipEntryBanner}>
            <Text style={styles.vipEntryBannerText} numberOfLines={1}>
              {vipEntryBanner}
            </Text>
          </View>
        ) : null}

        <GiftTrayModal
          visible={giftModalVisible}
          roomId={route.params.roomId}
          targetRecipient={giftRecipient}
          recipientOptions={
            pkStatus === 'running'
              ? pkMode === 'fourway'
                ? fourWaySquads.map((sq, idx) => ({
                    id: sq.id,
                    name: sq.name,
                    badge: `#${idx + 1}`,
                    accentColor: ['#EC4899', '#3B82F6', '#F59E0B', '#10B981'][idx] ?? '#F5D08A',
                    fourWayIdx: idx,
                  }))
                : [
                    {
                      id: 'pk-red',
                      name: hostName,
                      badge: 'RED',
                      accentColor: '#EC4899',
                      pkSide: 'red' as const,
                    },
                    {
                      id: 'pk-blue',
                      name: opponentName || 'Opponent',
                      badge: 'BLUE',
                      accentColor: '#3B82F6',
                      pkSide: 'blue' as const,
                    },
                    ...seats
                      .filter((s) => Boolean(s.userId) && s.userName && s.userName !== hostName)
                      .map((s) => ({
                        id: `seat-${s.seatNo}`,
                        name: s.userName || `Seat ${s.seatNo}`,
                        badge: `S${s.seatNo}`,
                        accentColor: '#F5D08A',
                        pkSide: 'red' as const,
                      })),
                  ]
              : [
                  {
                    id: `host-${hostName}`,
                    name: hostName,
                    badge: 'HOST',
                    accentColor: '#F5D08A',
                  },
                  ...seats
                    .filter((s) => Boolean(s.userId) && s.userName && s.userName !== hostName)
                    .map((s) => ({
                      id: `seat-${s.seatNo}`,
                      name: s.userName || `Seat ${s.seatNo}`,
                      badge: `S${s.seatNo}`,
                      accentColor: '#34D399',
                    })),
                ]
          }
          onClose={() => setGiftModalVisible(false)}
          onGiftSent={handleGiftSent}
        />
        {/* GAMES DISABLED — re-enable in v2
        <GreedyGameModal
          visible={gameModalVisible}
          roomId={route.params.roomId}
          initialGame={selectedStageGame}
          onClose={() => setGameModalVisible(false)}
        />
        */}
        <PenaltyWheelModal
          visible={!!penaltyWinner}
          winner={penaltyWinner}
          onClose={() => setPenaltyWinner(null)}
        />

        {/* Room Stage Wallpaper + BGM / SFX Deck Modal */}
        <Modal
          visible={stageDeckVisible}
          transparent
          animationType="slide"
          onRequestClose={() => setStageDeckVisible(false)}
        >
          <View style={styles.sheetBackdrop}>
            <View
              style={[
                styles.actionSheet,
                { paddingBottom: Math.max(insets.bottom + 16, 22) },
              ]}
            >
              <View style={styles.sheetHandle} />
              <View style={styles.sheetTop}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <Music size={16} color="#F5D08A" />
                  <Text style={styles.sheetTitle}>Stage &amp; Soundboard</Text>
                </View>
                <TouchableOpacity
                  onPress={() => setStageDeckVisible(false)}
                  style={styles.sheetCloseBtn}
                  hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                  accessibilityRole="button"
                  accessibilityLabel="Close room soundboard"
                >
                  <X size={16} color="#94A3B8" />
                </TouchableOpacity>
              </View>

              <ScrollView
                showsVerticalScrollIndicator={false}
                style={{ maxHeight: modalMaxH }}
                contentContainerStyle={{ gap: 12 }}
              >
                <View style={{ gap: 8 }}>
                  <Text style={styles.deckLabel}>AI Audio &amp; Noise Cancellation</Text>
                  <TouchableOpacity
                    activeOpacity={0.85}
                    onPress={() => setAiNoiseCancel((v) => !v)}
                    style={[
                      styles.bgmChip,
                      aiNoiseCancel && styles.bgmChipActive,
                      { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 10 },
                    ]}
                  >
                    <Text style={[styles.bgmText, aiNoiseCancel && { color: '#05060A' }]}>
                      AI Noise Cancellation (Echo + Background Filter)
                    </Text>
                    <Text style={[styles.bgmText, aiNoiseCancel && { color: '#05060A' }]}>
                      {aiNoiseCancel ? 'ON ✓' : 'OFF'}
                    </Text>
                  </TouchableOpacity>
                </View>

                <View style={{ gap: 8 }}>
                  <Text style={styles.deckLabel}>Room Theme</Text>
                  <View style={styles.themeGrid}>
                    {ROOM_WALLPAPERS.map((wp, idx) => {
                      const active = wallpaperIdx === idx;
                      return (
                        <TouchableOpacity
                          key={wp.name}
                          style={[
                            styles.themeCard,
                            { width: themeCardWidth },
                            active && styles.themeCardActive,
                          ]}
                          onPress={() => {
                            setWallpaperIdx(idx);
                            getSocket().emit('room:theme', {
                              roomId: route.params.roomId,
                              themeId: wp.name,
                            });
                          }}
                        >
                          <LinearGradient colors={wp.colors} style={styles.themeSwatch} />
                          <Text style={styles.themeName} numberOfLines={1}>
                            {wp.name}
                          </Text>
                          {active ? <Check size={13} color="#F5D08A" /> : null}
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </View>

                <View style={{ gap: 8 }}>
                  <Text style={styles.deckLabel}>Background Music</Text>
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={{ gap: 8 }}
                  >
                    {BGM_TRACKS.map((track) => {
                      const active = activeBgm === track;
                      return (
                        <TouchableOpacity
                          key={track}
                          style={[styles.bgmChip, active && styles.bgmChipActive]}
                          onPress={() => setActiveBgm(track)}
                        >
                          <Text style={[styles.bgmText, active && { color: '#05060A' }]}>
                            {track}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </ScrollView>
                </View>

                <View style={{ gap: 8 }}>
                  <Text style={styles.deckLabel}>Sound Effects</Text>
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
              </ScrollView>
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
            <View
              style={[
                styles.actionSheet,
                { paddingBottom: Math.max(insets.bottom + 16, 22) },
              ]}
            >
              <View style={styles.sheetHandle} />
              <View style={styles.sheetTop}>
                <Text style={styles.sheetTitle}>Mic Queue ({micQueue.length})</Text>
                <TouchableOpacity
                  onPress={() => setMicQueueVisible(false)}
                  style={styles.sheetCloseBtn}
                  hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                  accessibilityRole="button"
                  accessibilityLabel="Close mic queue"
                >
                  <X size={16} color="#94A3B8" />
                </TouchableOpacity>
              </View>

              <ScrollView
                showsVerticalScrollIndicator={false}
                style={{ maxHeight: modalMaxH }}
                contentContainerStyle={{ gap: 8 }}
              >
                {micQueue.length === 0 ? (
                  <Text style={styles.emptyQueueText}>No one is waiting for the mic right now.</Text>
                ) : (
                  micQueue.map((requester) => (
                    <View key={requester.userId} style={styles.listenerRow}>
                      <TouchableOpacity
                        style={styles.listenerInfo}
                        onPress={() => {
                          setMicQueueVisible(false);
                          setViewedProfile({
                            userId: requester.userId,
                            name: requester.userName,
                            avatar: requester.avatar,
                          });
                        }}
                      >
                        <View style={styles.listenerAv}>
                          <Text style={styles.listenerInitial}>
                            {requester.userName.charAt(0)}
                          </Text>
                        </View>
                        <View>
                          <Text style={styles.listenerName}>{requester.userName}</Text>
                          <Text style={{ color: '#94A3B8', fontSize: 11 }}>Waiting to speak</Text>
                        </View>
                      </TouchableOpacity>
                      {isRoomHost ? (
                        <View style={{ flexDirection: 'row', gap: 6 }}>
                          <TouchableOpacity
                            style={styles.dismissBtn}
                            onPress={() =>
                              getSocket().emit('mic:resolve', {
                                roomId: route.params.roomId,
                                targetUserId: requester.userId,
                                approve: false,
                              })
                            }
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
                      ) : null}
                    </View>
                  ))
                )}
              </ScrollView>

              {!isRoomHost ? (
                <TouchableOpacity
                  style={styles.requestSelfBtn}
                  onPress={() => {
                    if (micQueue.some((item) => item.userId === participantId)) return;
                    getSocket().emit('mic:request', {
                      roomId: route.params.roomId,
                      userName: user?.name || 'Listener',
                      avatar: user?.avatar || '',
                    });
                  }}
                >
                  <Hand size={14} color="#05060A" />
                  <Text style={styles.requestSelfText}>
                    {micQueue.some((item) => item.userId === participantId)
                      ? 'Request Sent (Waiting...)'
                      : 'Raise Hand (Join Queue)'}
                  </Text>
                </TouchableOpacity>
              ) : null}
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
            <View
              style={[
                styles.actionSheet,
                { paddingBottom: Math.max(insets.bottom + 16, 22) },
              ]}
            >
              <View style={styles.sheetHandle} />
              <View style={styles.sheetTop}>
                <Text style={styles.sheetTitle}>Vote Next Room Task</Text>
                <TouchableOpacity
                  onPress={() => setProgramVisible(false)}
                  style={styles.sheetCloseBtn}
                  hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                  accessibilityRole="button"
                  accessibilityLabel="Close task list"
                >
                  <X size={16} color="#94A3B8" />
                </TouchableOpacity>
              </View>
              <ScrollView
                showsVerticalScrollIndicator={false}
                style={{ maxHeight: modalMaxH }}
                contentContainerStyle={{ gap: 8 }}
              >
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
              </ScrollView>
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
            <View
              style={[
                styles.actionSheet,
                { paddingBottom: Math.max(insets.bottom + 16, 22) },
              ]}
            >
              <View style={styles.sheetHandle} />
              {selectedSeat ? (
                <>
                  <View style={styles.sheetTop}>
                    <Text style={styles.sheetTitle}>
                      Seat #{selectedSeat.seatNo} •{' '}
                      {selectedSeat.userId
                        ? selectedSeat.userName
                        : selectedSeat.locked
                          ? 'Locked'
                          : 'Open'}
                    </Text>
                    <TouchableOpacity
                      onPress={() => setSelectedSeatNo(null)}
                      style={styles.sheetCloseBtn}
                      hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                      accessibilityRole="button"
                      accessibilityLabel="Close seat actions"
                    >
                      <X size={16} color="#94A3B8" />
                    </TouchableOpacity>
                  </View>

                  {selectedSeat.userId ? (
                    <View style={styles.actionList}>
                      <TouchableOpacity
                        style={styles.actionBtn}
                        onPress={() => {
                          const target = selectedSeat.userName;
                          const targetUserId = isUuid(selectedSeat.userId)
                            ? selectedSeat.userId
                            : undefined;
                          setSelectedSeatNo(null);
                          setViewedProfile({
                            name: target,
                            userId: targetUserId,
                            avatar: selectedSeat.avatar || SEAT_AVATARS[0],
                          });
                        }}
                      >
                        <User size={16} color="#F5D08A" />
                        <Text style={styles.actionBtnText}>
                          View {selectedSeat.userName}&apos;s Profile
                        </Text>
                      </TouchableOpacity>

                      <TouchableOpacity
                        style={styles.actionBtn}
                        onPress={() => {
                          const target = selectedSeat.userName;
                          setSelectedSeatNo(null);
                          setGiftRecipient(target);
                          setGiftModalVisible(true);
                        }}
                      >
                        <Gift size={16} color="#F5D08A" />
                        <Text style={styles.actionBtnText}>
                          Send Gift to {selectedSeat.userName}
                        </Text>
                      </TouchableOpacity>

                      <TouchableOpacity
                        style={styles.actionBtn}
                        onPress={() => toggleSeatMute(selectedSeat.seatNo)}
                      >
                        {selectedSeat.muted ? (
                          <Mic size={16} color="#34D399" />
                        ) : (
                          <MicOff size={16} color="#94A3B8" />
                        )}
                        <Text style={styles.actionBtnText}>
                          {selectedSeat.muted ? 'Unmute Mic' : 'Mute Mic'}
                        </Text>
                      </TouchableOpacity>

                      {selectedSeat.seatNo !== mySeatNo ? (
                        <TouchableOpacity
                          style={[styles.actionBtn, styles.dangerBtn]}
                          onPress={() => {
                            const targetName = selectedSeat.userName;
                            const targetUserId = isUuid(selectedSeat.userId)
                              ? selectedSeat.userId
                              : undefined;
                            setSelectedSeatNo(null);
                            setReportTarget({
                              label: targetName,
                              targetName,
                              targetUserId,
                              roomId: route.params.roomId,
                            });
                          }}
                        >
                          <Flag size={16} color="#F87171" />
                          <Text style={[styles.actionBtnText, { color: '#F87171' }]}>
                            Report or Block {selectedSeat.userName}
                          </Text>
                        </TouchableOpacity>
                      ) : null}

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
                      <Unlock size={16} color="#34D399" />
                    ) : (
                      <Lock size={16} color="#F5D08A" />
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
            <View
              style={[
                styles.actionSheet,
                { paddingBottom: Math.max(insets.bottom + 16, 22) },
              ]}
            >
              <View style={styles.sheetHandle} />
              <View style={styles.sheetTop}>
                <Text style={styles.sheetTitle}>Listeners ({liveListeners} Online)</Text>
                <TouchableOpacity
                  onPress={() => setListenersVisible(false)}
                  style={styles.sheetCloseBtn}
                  hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                  accessibilityRole="button"
                  accessibilityLabel="Close listeners list"
                >
                  <X size={16} color="#94A3B8" />
                </TouchableOpacity>
              </View>
              <ScrollView
                showsVerticalScrollIndicator={false}
                style={{ maxHeight: modalMaxH }}
                contentContainerStyle={{ gap: 8 }}
              >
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
                          <Text style={styles.listenerInitial}>{listener.charAt(0)}</Text>
                        </View>
                        <Text style={styles.listenerName}>{listener}</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        disabled={alreadyInvited}
                        onPress={() => inviteListenerToMic(listener)}
                        style={[styles.inviteBtn, alreadyInvited && styles.invitedBtn]}
                      >
                        <Text
                          style={[styles.inviteBtnText, alreadyInvited && { color: '#05060A' }]}
                        >
                          {alreadyInvited ? 'On Mic' : '+ Invite'}
                        </Text>
                      </TouchableOpacity>
                    </View>
                  );
                })}
              </ScrollView>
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

        <ReportModal
          visible={!!reportTarget}
          target={reportTarget}
          onClose={() => setReportTarget(null)}
          onSubmitted={(blockedToo) => {
            setDialog({
              title: blockedToo ? 'Reported & Blocked' : 'Report Submitted',
              message: blockedToo
                ? 'Our safety team has received your report and blocked this user.'
                : 'Thank you. Our moderation team will review this report.',
              tone: 'info',
              confirmLabel: 'OK',
            });
          }}
        />

        <AppDialog dialog={dialog} onClose={() => setDialog(null)} />
        <View
          style={[
            styles.particlesLayer,
            { bottom: Math.max(insets.bottom + 112, 124) },
          ]}
          pointerEvents="none"
        >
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
      </TouchableOpacity>
      <GiftAnimationOverlay />
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#05060A' },
  container: { flex: 1, width: '100%', maxWidth: 820, alignSelf: 'center', gap: 8 },
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  hostLeft: { flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1, minWidth: 0 },
  hostAvatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#171A26',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    borderWidth: 1.5,
    borderColor: '#F5D08A',
  },
  roomTitle: { color: '#F8FAFC', fontSize: 14, fontWeight: '800' },
  roomSub: { color: '#94A3B8', fontSize: 10.5, fontWeight: '600' },
  followPill: {
    backgroundColor: '#F5D08A',
    paddingHorizontal: 9,
    paddingVertical: 4.5,
    borderRadius: RADIUS.full,
  },
  followingPill: { backgroundColor: '#171A26' },
  followText: { color: '#05060A', fontSize: 10.5, fontWeight: '800' },
  topRight: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  topIconBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: 'rgba(255,255,255,0.08)',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.05)',
  },
  viewerPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(255,255,255,0.08)',
    paddingHorizontal: 10,
    paddingVertical: 5.5,
    borderRadius: RADIUS.full,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.05)',
  },
  viewerText: { color: '#F8FAFC', fontSize: 11.5, fontWeight: '700' },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(255,255,255,0.08)',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.05)',
  },
  pkStageBox: {
    backgroundColor: 'rgba(17,19,29,0.92)',
    padding: 10,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(245,208,138,0.28)',
    gap: 8,
  },
  gameStageCard: {
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 11,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: 'rgba(52,211,153,0.4)',
  },
  gameStageTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  gameStageLivePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(5,6,10,0.65)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: RADIUS.full,
  },
  gameStageLiveDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#34D399',
  },
  gameStageLiveText: {
    color: '#E2E8F0',
    fontSize: 10.5,
    fontWeight: '800',
  },
  gameTableRow: {
    flexDirection: 'row',
    gap: 8,
  },
  gameTableTile: {
    flex: 1,
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(13,15,24,0.82)',
    borderWidth: 1,
    borderRadius: 14,
    paddingVertical: 9,
    paddingHorizontal: 6,
  },
  gameTableTitle: {
    color: '#F8FAFC',
    fontSize: 11.5,
    fontWeight: '800',
  },
  gameTableMultPill: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: RADIUS.full,
  },
  gameTableMultText: {
    fontSize: 9.5,
    fontWeight: '900',
  },
  gameStageBottomRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  gameStageBadge: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#34D399',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADIUS.full,
  },
  gameStageBadgeText: {
    color: '#05060A',
    fontSize: 9.5,
    fontWeight: '900',
    letterSpacing: 0.4,
  },
  gameStageSub: {
    flex: 1,
    color: '#CBD5E1',
    fontSize: 11,
    fontWeight: '600',
  },
  gameStagePlayBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#F5D08A',
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: RADIUS.full,
  },
  gameStagePlayText: {
    color: '#05060A',
    fontSize: 12,
    fontWeight: '900',
  },
  pkHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  pkModeToggle: {
    flexDirection: 'row',
    backgroundColor: '#0D0F18',
    borderRadius: RADIUS.full,
    padding: 2,
    gap: 2,
  },
  pkModeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: RADIUS.full,
  },
  pkModeBtnActive: { backgroundColor: '#F5D08A' },
  pkModeText: { color: '#94A3B8', fontSize: 10.5, fontWeight: '800' },
  pkTimerPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#0D0F18',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: RADIUS.full,
  },
  pkTimerText: { color: '#F8FAFC', fontSize: 12, fontWeight: '800' },
  buffTag: { color: '#F5D08A', fontSize: 10, fontWeight: '900' },
  videoSplitRow: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 146 },
  videoTile: {
    flex: 1,
    height: '100%',
    borderRadius: 14,
    overflow: 'hidden',
    justifyContent: 'space-between',
    padding: 8,
    backgroundColor: '#0D0F18',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
  },
  videoFeedImg: { ...StyleSheet.absoluteFillObject },
  camOffBox: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    backgroundColor: '#0D0F18',
  },
  camOffText: { color: '#94A3B8', fontSize: 11, fontWeight: '700' },
  videoTopTags: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  redLiveBadge: {
    backgroundColor: '#DB2777',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: RADIUS.full,
  },
  blueLiveBadge: {
    backgroundColor: '#4F46E5',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: RADIUS.full,
  },
  liveBadgeText: { color: '#FFFFFF', fontSize: 10, fontWeight: '800' },
  camToggleBtn: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: 'rgba(5,6,10,0.65)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  videoBottomMeta: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 4,
  },
  videoHostName: { color: '#F8FAFC', fontSize: 11.5, fontWeight: '800', flexShrink: 1 },
  videoScoreRed: { color: '#F472B6', fontSize: 12, fontWeight: '900' },
  videoScoreBlue: { color: '#93C5FD', fontSize: 12, fontWeight: '900' },
  vsBadge: {
    position: 'absolute',
    left: '50%',
    marginLeft: -15,
    zIndex: 5,
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: '#F5D08A',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#11131D',
  },
  vsText: { color: '#05060A', fontSize: 10.5, fontWeight: '900' },
  pkScoreLine: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  pkScore: { fontSize: 12, fontWeight: '800' },
  pkLeadNote: { color: '#94A3B8', fontSize: 10.5, fontWeight: '700' },
  pkBarWrap: { position: 'relative', justifyContent: 'center', paddingVertical: 4 },
  pkTrack: {
    height: 8,
    backgroundColor: '#4F46E5',
    borderRadius: RADIUS.full,
    overflow: 'hidden',
    flexDirection: 'row',
  },
  pkRed: { height: '100%', backgroundColor: '#EC4899' },
  clashSparkBadge: {
    position: 'absolute',
    marginLeft: -9,
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: '#F5D08A',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: '#05060A',
  },
  mvpRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  mvpLabel: { color: '#94A3B8', fontSize: 10.5, fontWeight: '700' },
  mvpList: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  mvpItem: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  mvpAvatarRing: { width: 20, height: 20, borderRadius: 10, borderWidth: 1.5, overflow: 'hidden' },
  mvpAvatarImg: { width: '100%', height: '100%' },
  mvpName: { color: '#F8FAFC', fontSize: 10.5, fontWeight: '700' },
  fourWayGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  fourWayTile: {
    width: '48.8%',
    height: 92,
    borderRadius: 12,
    overflow: 'hidden',
    justifyContent: 'space-between',
    padding: 7,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
    backgroundColor: '#0D0F18',
  },
  fourWayTileActive: { borderColor: '#F5D08A', borderWidth: 2 },
  rankTag: {
    backgroundColor: 'rgba(5,6,10,0.72)',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: RADIUS.full,
  },
  rankTagText: { color: '#F8FAFC', fontSize: 10, fontWeight: '900' },
  targetTag: {
    backgroundColor: '#F5D08A',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: RADIUS.full,
  },
  targetTagText: { color: '#05060A', fontSize: 9.5, fontWeight: '800' },
  fourWayScore: { color: '#F5D08A', fontSize: 11.5, fontWeight: '900' },
  fourWayHint: { color: '#94A3B8', fontSize: 10.5, fontWeight: '600', textAlign: 'center' },
  seatGrid: { flexDirection: 'row', flexWrap: 'wrap', paddingVertical: 2 },
  seatItem: { alignItems: 'center', gap: 3 },
  seatCircleWrap: { alignItems: 'center', justifyContent: 'center' },
  speakHalo: { position: 'absolute', borderWidth: 1.8 },
  seatCircle: {
    backgroundColor: '#11131D',
    borderWidth: 1.8,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  seatAvatarWrap: {
    width: '100%',
    height: '100%',
    borderRadius: 22,
    justifyContent: 'center',
    alignItems: 'center',
  },
  speakingRing: {
    ...StyleSheet.absoluteFillObject,
    borderRadius: 22,
    borderWidth: 2,
    borderColor: 'transparent',
  },
  seatAvatarImg: { width: '100%', height: '100%', borderRadius: 22 },
  seatInitial: { color: '#F8FAFC', fontWeight: '800', fontSize: 15 },
  crownPin: {
    position: 'absolute',
    top: 0,
    right: 0,
    width: 17,
    height: 17,
    borderRadius: 8.5,
    backgroundColor: '#F5D08A',
    alignItems: 'center',
    justifyContent: 'center',
  },
  mutePin: {
    position: 'absolute',
    bottom: 0,
    right: 0,
    width: 17,
    height: 17,
    borderRadius: 8.5,
    backgroundColor: '#DC2626',
    alignItems: 'center',
    justifyContent: 'center',
  },
  seatBadge: {
    backgroundColor: '#11131D',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: RADIUS.full,
    maxWidth: '100%',
  },
  seatLabel: { color: '#CBD5E1', fontSize: 10, fontWeight: '700' },
  seatCoinsPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    backgroundColor: 'rgba(245,208,138,0.12)',
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: RADIUS.full,
  },
  seatCoinsText: { color: '#F5D08A', fontSize: 9, fontWeight: '800' },
  chatAreaWrap: { flex: 1, position: 'relative' },
  chatBox: {
    flex: 1,
    backgroundColor: 'rgba(13, 15, 24, 0.56)',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.06)',
  },
  chatContent: { padding: 10, gap: 6 },
  chatBubble: {
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(5,6,10,0.62)',
    paddingHorizontal: 10,
    paddingVertical: 5.5,
    borderRadius: 10,
  },
  chatBubbleGift: {
    backgroundColor: 'rgba(245,208,138,0.12)',
    borderWidth: 1,
    borderColor: 'rgba(245,208,138,0.28)',
  },
  chatBubbleSys: { backgroundColor: 'rgba(52,211,153,0.1)' },
  chatLine: { color: '#F8FAFC', fontSize: 12, lineHeight: 17 },
  vipChatTag: { color: '#F5D08A', fontWeight: '800', fontSize: 10.5 },
  chatUser: { color: '#F5D08A', fontWeight: '800' },
  particlesLayer: {
    position: 'absolute',
    right: 14,
    width: 120,
    height: 300,
    justifyContent: 'flex-end',
    zIndex: 900,
    elevation: 900,
  },
  floatingEmoji: { position: 'absolute', bottom: 4, fontSize: 30 },
  reactionBar: { flexGrow: 0 },
  reactionBarContent: { alignItems: 'center', gap: 6, paddingVertical: 2 },
  emojiBtn: {
    backgroundColor: '#11131D',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADIUS.full,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.06)',
  },
  emojiText: { fontSize: 14 },
  quickChip: {
    backgroundColor: '#171A26',
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: RADIUS.full,
  },
  quickChipText: { color: '#CBD5E1', fontSize: 11.5, fontWeight: '700' },
  programChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(245,208,138,0.12)',
    borderWidth: 1,
    borderColor: 'rgba(245,208,138,0.3)',
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: RADIUS.full,
  },
  programChipText: { color: '#F5D08A', fontSize: 11.5, fontWeight: '700' },
  chatInputRow: { flexDirection: 'row', gap: 8 },
  input: {
    flex: 1,
    backgroundColor: '#11131D',
    color: '#F8FAFC',
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: RADIUS.full,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.07)',
    fontSize: 13,
  },
  sendChatBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#F5D08A',
    alignItems: 'center',
    justifyContent: 'center',
  },
  dock: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  dockLeft: { flexDirection: 'row', gap: 8 },
  iconCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#11131D',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
  },
  queueCountBadge: {
    position: 'absolute',
    top: -3,
    right: -3,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: '#F5D08A',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 3,
  },
  queueCountText: { color: '#05060A', fontSize: 9, fontWeight: '900' },
  dockRight: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  pkPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#171A26',
    borderWidth: 1,
    borderColor: 'rgba(245,208,138,0.35)',
    paddingHorizontal: 13,
    paddingVertical: 10,
    borderRadius: RADIUS.full,
  },
  pkPillRunning: {
    backgroundColor: '#DC2626',
    borderColor: '#DC2626',
  },
  pkPillText: { color: '#F5D08A', fontWeight: '800', fontSize: 12 },
  giftCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheetBackdrop: { flex: 1, backgroundColor: 'rgba(11, 15, 25, 0.85)', justifyContent: 'flex-end' },
  actionSheet: {
    width: '100%',
    maxWidth: 520,
    alignSelf: 'center',
    backgroundColor: '#11131D',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 18,
    paddingTop: 10,
    borderTopWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
    gap: 12,
  },
  sheetHandle: {
    width: 38,
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(255,255,255,0.18)',
    alignSelf: 'center',
  },
  sheetTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  sheetTitle: { color: '#F8FAFC', fontSize: 16.5, fontWeight: '800' },
  sheetCloseBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: '#171A26',
    alignItems: 'center',
    justifyContent: 'center',
  },
  deckLabel: { color: '#94A3B8', fontSize: 12, fontWeight: '600' },
  themeGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  themeCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#171A26',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.06)',
    padding: 9,
  },
  themeCardActive: {
    borderColor: '#F5D08A',
    backgroundColor: 'rgba(245,208,138,0.1)',
  },
  themeSwatch: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.18)',
  },
  themeName: { color: '#F8FAFC', fontSize: 12, fontWeight: '700', flex: 1 },
  bgmChip: {
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: RADIUS.full,
    backgroundColor: '#171A26',
  },
  bgmChipActive: { backgroundColor: '#F5D08A' },
  bgmText: { color: '#CBD5E1', fontSize: 12, fontWeight: '700' },
  sfxRow: { flexDirection: 'row', gap: 8 },
  sfxBtn: {
    flex: 1,
    alignItems: 'center',
    gap: 4,
    paddingVertical: 11,
    borderRadius: 12,
    backgroundColor: '#171A26',
  },
  sfxEmoji: { fontSize: 20 },
  sfxText: { color: '#F8FAFC', fontSize: 11.5, fontWeight: '700' },
  emptyQueueText: { color: '#94A3B8', fontSize: 13, textAlign: 'center', paddingVertical: 16 },
  dismissBtn: {
    backgroundColor: '#1F2433',
    paddingHorizontal: 11,
    paddingVertical: 6.5,
    borderRadius: RADIUS.full,
  },
  dismissBtnText: { color: '#CBD5E1', fontSize: 11.5, fontWeight: '700' },
  requestSelfBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#F5D08A',
    paddingVertical: 12,
    borderRadius: RADIUS.full,
    marginTop: 2,
  },
  requestSelfText: { color: '#05060A', fontSize: 13.5, fontWeight: '800' },
  actionList: { gap: 8 },
  actionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#171A26',
    paddingHorizontal: 14,
    paddingVertical: 13,
    borderRadius: 14,
  },
  dangerBtn: { backgroundColor: 'rgba(248,113,113,0.1)' },
  actionBtnText: { color: '#F8FAFC', fontSize: 14, fontWeight: '700' },
  programRow: {
    backgroundColor: '#171A26',
    padding: 13,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.05)',
    gap: 8,
  },
  programRowActive: {
    borderColor: '#F5D08A',
    backgroundColor: 'rgba(245,208,138,0.1)',
  },
  programRowTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  programVotes: { color: '#F5D08A', fontSize: 12, fontWeight: '800' },
  programTrack: { height: 6, backgroundColor: '#0D0F18', borderRadius: 3, overflow: 'hidden' },
  programFill: { height: '100%', backgroundColor: '#F5D08A', borderRadius: 3 },
  listenerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#171A26',
    padding: 12,
    borderRadius: 14,
  },
  listenerInfo: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  listenerAv: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: 'rgba(245,208,138,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  listenerInitial: { color: '#F5D08A', fontWeight: '800', fontSize: 14 },
  listenerName: { color: '#F8FAFC', fontSize: 14, fontWeight: '700' },
  inviteBtn: {
    backgroundColor: '#F5D08A',
    paddingHorizontal: 13,
    paddingVertical: 6.5,
    borderRadius: RADIUS.full,
  },
  invitedBtn: { backgroundColor: '#34D399' },
  inviteBtnText: { color: '#05060A', fontSize: 11.5, fontWeight: '800' },
  videoStageCard: {
    backgroundColor: 'rgba(13, 15, 24, 0.88)',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: 'rgba(245, 208, 138, 0.2)',
    padding: 10,
    gap: 8,
    marginBottom: 8,
  },
  videoStageBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
  },
  videoLivePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(225, 29, 116, 0.2)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: RADIUS.full,
  },
  videoLiveDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#FB7185' },
  videoLiveLabel: { color: '#FDA4AF', fontSize: 10, fontWeight: '800', letterSpacing: 0.4 },
  soloCamFrame: {
    height: 184,
    borderRadius: 14,
    overflow: 'hidden',
    backgroundColor: '#11131D',
    justifyContent: 'flex-end',
  },
  panelWrap: { gap: 6 },
  panelMainCam: {
    height: 132,
    borderRadius: 12,
    overflow: 'hidden',
    backgroundColor: '#11131D',
    justifyContent: 'flex-end',
  },
  panelGuestRow: { flexDirection: 'row', gap: 6 },
  panelGuestTile: {
    flex: 1,
    height: 68,
    borderRadius: 10,
    overflow: 'hidden',
    backgroundColor: '#11131D',
    justifyContent: 'flex-end',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
  },
  videoGuestName: { color: '#F8FAFC', fontSize: 10.5, fontWeight: '700' },
  joinCamBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    backgroundColor: 'rgba(23, 26, 38, 0.9)',
  },
  joinCamText: { color: '#F5D08A', fontSize: 11, fontWeight: '700' },
  seatReactionBubble: {
    position: 'absolute',
    top: -10,
    left: -6,
    zIndex: 25,
    elevation: 25,
    backgroundColor: 'rgba(13, 15, 24, 0.94)',
    borderRadius: 12,
    paddingHorizontal: 5,
    paddingVertical: 2,
    borderWidth: 1,
    borderColor: 'rgba(245, 208, 138, 0.45)',
  },
  vipEntryBanner: {
    marginHorizontal: 14,
    marginBottom: 6,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: RADIUS.full,
    backgroundColor: 'rgba(245, 208, 138, 0.16)',
    borderWidth: 1,
    borderColor: 'rgba(245, 208, 138, 0.45)',
    alignSelf: 'center',
  },
  vipEntryBannerText: {
    color: '#FDE68A',
    fontSize: 12,
    fontWeight: '800',
  },
  connectingOverlay: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: 'rgba(13, 15, 24, 0.85)',
    borderWidth: 1,
    borderColor: 'rgba(245, 208, 138, 0.3)',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: RADIUS.full,
    alignSelf: 'center',
    marginVertical: 4,
  },
  connectingText: {
    color: '#F5D08A',
    fontSize: 12,
    fontWeight: '700',
  },
});
