import React, { useEffect, useMemo, useRef, useState, useCallback } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  Modal,
  KeyboardAvoidingView,
  Platform,
  PermissionsAndroid,
  Linking,
  Animated,
  Easing,
  StyleSheet,
  useWindowDimensions,
  ActivityIndicator,
} from 'react-native';
import CachedImage from '../components/CachedImage';
import { FeatureErrorBoundary } from '../components/FeatureErrorBoundary';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { RouteProp, useNavigation, useRoute } from '@react-navigation/native';
import { AndroidAudioTypePresets, AudioSession, LiveKitRoom, useLocalParticipant, useRoomContext, useTracks } from '../services/livekit';
import type { TrackReference } from '@livekit/components-react';
import { ConnectionState, RoomEvent, Track } from 'livekit-client';
import {
  Flag,
  Gift,
  LogOut,
  Megaphone,
  Mic,
  MicOff,
  SwitchCamera,
  UserMinus,
  Video,
  VideoOff,
  Lock,
  Unlock,
  X,
} from 'lucide-react-native';

import { ENV } from '../config/env';
import { PROFANITY_BLOCKLIST } from '../data/catalog';
import { RootStackParamList } from '../navigation/RootNavigator';
import { useAppStore } from '../store/useAppStore';
import { usePKStore } from '../store/usePKStore';
import { useGiftStore } from '../store/useGiftStore';
import { GiftRecipientOption, PKGiftContext } from '../components/GiftTrayModal';
import UserProfileModal, { PublicProfileData } from '../components/UserProfileModal';
import ReportModal, { ReportTarget } from '../components/ReportModal';
import AppDialog, { AppDialogConfig } from '../components/AppDialog';
import { getSocket } from '../services/socket';

import { SeatInfo, ProgramItem } from './VoiceRoom/types';
import {
  LIVEKIT_ROOM_OPTIONS,
  ROOM_WALLPAPERS,
  BGM_TRACKS,
  INITIAL_PROGRAMS,
  SEAT_AVATARS,
} from './VoiceRoom/constants';
import { useLiveKitRoom, LiveKitConnectionStatus } from './VoiceRoom/hooks/useLiveKitRoom';
import { useVoiceRoomSocket } from './VoiceRoom/hooks/useVoiceRoomSocket';
import { useRoomSeats } from './VoiceRoom/hooks/useRoomSeats';
import { useRoomPK } from './VoiceRoom/hooks/useRoomPK';

import { RoomTopBar } from './VoiceRoom/components/RoomTopBar';
import { SeatGrid } from './VoiceRoom/components/SeatGrid';
import { ChatDock } from './VoiceRoom/components/ChatDock';
import { BottomDock } from './VoiceRoom/components/BottomDock';
import { PalaceBackdrop } from './VoiceRoom/components/PalaceBackdrop';
import { PKModals } from './VoiceRoom/components/PKModals';
import { PKBar } from './VoiceRoom/components/PKBar';
import { VideoStage } from './VoiceRoom/components/VideoStage';
import { GiftOverlays } from './VoiceRoom/components/GiftOverlays';
import { RoomModals, RoomListenerItem } from './VoiceRoom/components/RoomModals';
import { RoomConnectionBanner } from './VoiceRoom/components/RoomConnectionBanner';
import { buildPkGiftState, resolvePkRole } from './VoiceRoom/utils/pkGiftContext';
import {
  computePkStageLayout,
  computeVideoRoomLayout,
  computeVoiceRoomLayout,
} from './VoiceRoom/utils/roomLayout';

function LiveKitMediaSync({
  muted,
  audioPermissionGranted,
  audioPermissionChecked,
  cameraPermissionGranted,
  speakerOn,
  aiNoiseCancel,
  isVideoActive,
  camOn,
  facingMode,
  onConnectionStateChange,
  onActiveSpeakersChange,
  onParticipantsChange,
}: {
  muted: boolean;
  audioPermissionGranted: boolean;
  audioPermissionChecked: boolean;
  cameraPermissionGranted: boolean;
  speakerOn: boolean;
  aiNoiseCancel: boolean;
  isVideoActive: boolean;
  camOn: boolean;
  facingMode: 'user' | 'environment';
  onConnectionStateChange?: (status: LiveKitConnectionStatus, errorMsg?: string) => void;
  onActiveSpeakersChange?: (speakerIds: Set<string>) => void;
  onParticipantsChange?: (participantIds: Set<string>) => void;
}) {
  const { localParticipant } = useLocalParticipant();
  const room = useRoomContext();
  const prevNoiseRef = useRef(aiNoiseCancel);
  const prevFacingRef = useRef(facingMode);
  const hadConnectionAttemptRef = useRef(false);
  const mediaOpQueueRef = useRef<Promise<void>>(Promise.resolve());
  const micOpSeqRef = useRef(0);
  const camOpSeqRef = useRef(0);
  const [isRoomConnected, setIsRoomConnected] = useState(
    () => room?.state === ConnectionState.Connected,
  );

  useEffect(() => {
    if (!room) return;
    const syncState = (state: ConnectionState) => {
      setIsRoomConnected(state === ConnectionState.Connected);
      if (!onConnectionStateChange) return;
      if (state === ConnectionState.Connected) {
        hadConnectionAttemptRef.current = true;
        onConnectionStateChange('connected');
      } else if (state === ConnectionState.Reconnecting) {
        hadConnectionAttemptRef.current = true;
        onConnectionStateChange('reconnecting');
      } else if (state === ConnectionState.Connecting) {
        hadConnectionAttemptRef.current = true;
        onConnectionStateChange('connecting');
      } else if (state === ConnectionState.Disconnected) {
        if (hadConnectionAttemptRef.current) {
          onConnectionStateChange('disconnected', 'Disconnected from room media');
        }
      }
    };
    syncState(room.state);
    room.on(RoomEvent.ConnectionStateChanged, syncState);
    return () => {
      room.off(RoomEvent.ConnectionStateChanged, syncState);
    };
  }, [room, onConnectionStateChange]);

  useEffect(() => {
    if (!room || !onActiveSpeakersChange) return;
    const handleSpeakers = (speakers: { identity?: string }[]) => {
      const next = new Set<string>();
      for (const p of speakers) {
        if (p?.identity) next.add(p.identity);
      }
      onActiveSpeakersChange(next);
    };
    room.on(RoomEvent.ActiveSpeakersChanged, handleSpeakers);
    return () => {
      room.off(RoomEvent.ActiveSpeakersChanged, handleSpeakers);
      onActiveSpeakersChange(new Set());
    };
  }, [room, onActiveSpeakersChange]);

  useEffect(() => {
    if (!room || !onParticipantsChange) return;
    const syncParticipants = () => {
      const next = new Set<string>();
      if (room.localParticipant?.identity) {
        next.add(room.localParticipant.identity);
      }
      room.remoteParticipants?.forEach((p) => {
        if (p?.identity) next.add(p.identity);
      });
      onParticipantsChange(next);
    };
    syncParticipants();
    room.on(RoomEvent.ParticipantConnected, syncParticipants);
    room.on(RoomEvent.ParticipantDisconnected, syncParticipants);
    room.on(RoomEvent.ConnectionStateChanged, syncParticipants);
    return () => {
      room.off(RoomEvent.ParticipantConnected, syncParticipants);
      room.off(RoomEvent.ParticipantDisconnected, syncParticipants);
      room.off(RoomEvent.ConnectionStateChanged, syncParticipants);
      onParticipantsChange(new Set());
    };
  }, [room, onParticipantsChange]);

  useEffect(() => {
    if (!room) return;
    const onParticipantConnected = (p: { identity?: string; audioTrackPublications?: Map<string, unknown> }) => {
      console.log('[LiveKit Audio] remote_participant_joined', {
        identity: p?.identity,
        audioPubs: p?.audioTrackPublications?.size ?? 0,
      });
    };
    const onTrackPublished = (pub: { kind?: string; source?: string; trackSid?: string }, p: { identity?: string }) => {
      if (pub?.kind === Track.Kind.Audio) {
        console.log('[LiveKit Audio] remote_audio_published', {
          identity: p?.identity,
          trackSid: pub?.trackSid,
          source: pub?.source,
        });
      }
    };
    const onTrackSubscribed = (
      track: { kind?: string; sid?: string; mediaStreamTrack?: { enabled: boolean } },
      pub: { trackSid?: string; isMuted?: boolean },
      p: { identity?: string },
    ) => {
      if (track?.kind === Track.Kind.Audio) {
        console.log('[LiveKit Audio] remote_audio_subscribed', {
          identity: p?.identity,
          trackSid: pub?.trackSid ?? track?.sid,
          isMuted: pub?.isMuted,
          mediaStreamEnabled: track?.mediaStreamTrack?.enabled,
          speakerOn,
        });
      }
    };
    const onTrackSubscriptionFailed = (trackSid: string, p: { identity?: string }, reason?: unknown) => {
      console.warn('[LiveKit Audio] track_subscription_failed', {
        identity: p?.identity,
        trackSid,
        reason: reason instanceof Error ? reason.message : String(reason ?? ''),
      });
    };
    const onLocalTrackPublished = (pub: { kind?: string; trackSid?: string; isMuted?: boolean }) => {
      if (pub?.kind === Track.Kind.Audio) {
        console.log('[LiveKit Audio] local_audio_published', {
          trackSid: pub?.trackSid,
          isMuted: pub?.isMuted,
        });
      }
    };
    const onAudioPlaybackChanged = () => {
      console.log('[LiveKit Audio] playback_status_changed', {
        canPlaybackAudio: room.canPlaybackAudio,
      });
    };

    room.on(RoomEvent.ParticipantConnected, onParticipantConnected);
    room.on(RoomEvent.TrackPublished, onTrackPublished as never);
    room.on(RoomEvent.TrackSubscribed, onTrackSubscribed as never);
    room.on(RoomEvent.TrackSubscriptionFailed, onTrackSubscriptionFailed as never);
    room.on(RoomEvent.LocalTrackPublished, onLocalTrackPublished as never);
    room.on(RoomEvent.AudioPlaybackStatusChanged, onAudioPlaybackChanged);
    return () => {
      room.off(RoomEvent.ParticipantConnected, onParticipantConnected);
      room.off(RoomEvent.TrackPublished, onTrackPublished as never);
      room.off(RoomEvent.TrackSubscribed, onTrackSubscribed as never);
      room.off(RoomEvent.TrackSubscriptionFailed, onTrackSubscriptionFailed as never);
      room.off(RoomEvent.LocalTrackPublished, onLocalTrackPublished as never);
      room.off(RoomEvent.AudioPlaybackStatusChanged, onAudioPlaybackChanged);
    };
  }, [room, speakerOn, isRoomConnected]);

  useEffect(() => {
    let active = true;
    const syncAudioRoute = async () => {
      try {
        if (Platform.OS === 'ios') {
          const outDevice = speakerOn ? 'force_speaker' : 'default';
          await AudioSession.selectAudioOutput(outDevice);
          console.log('[LiveKit Audio] ios_audio_output_selected', { outDevice });
          return;
        }
        const outputs = await AudioSession.getAudioOutputs().catch((err) => {
          console.warn('[LiveKit Audio] getAudioOutputs_failed', err);
          return [] as string[];
        });
        if (!active) return;
        let selected: string;
        if (outputs.includes('bluetooth')) {
          selected = 'bluetooth';
        } else if (outputs.includes('headset')) {
          selected = 'headset';
        } else {
          selected = speakerOn ? 'speaker' : 'earpiece';
        }
        await AudioSession.selectAudioOutput(selected);
        console.log('[LiveKit Audio] android_audio_output_selected', { outputs, selected, speakerOn });
      } catch (err) {
        console.warn('[LiveKit Audio] selectAudioOutput_failed', err);
      }
    };
    void syncAudioRoute();
    void AudioSession.setDefaultRemoteAudioTrackVolume(speakerOn ? 1 : 0).catch((err) => {
      console.warn('[LiveKit Audio] setDefaultRemoteAudioTrackVolume_failed', err);
    });

    const applyRemoteVolume = () => {
      if (!room?.remoteParticipants) return;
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
    };

    applyRemoteVolume();
    if (!room) {
      return () => {
        active = false;
      };
    }
    room.on(RoomEvent.TrackSubscribed, applyRemoteVolume);
    return () => {
      active = false;
      room.off(RoomEvent.TrackSubscribed, applyRemoteVolume);
    };
  }, [room, speakerOn, isRoomConnected]);

  useEffect(() => {
    if (!localParticipant || !isRoomConnected) return;
    if (!muted && !audioPermissionChecked) return;

    const seq = ++micOpSeqRef.current;
    const captureOpts = {
      noiseSuppression: aiNoiseCancel,
      echoCancellation: true,
      autoGainControl: true,
    };
    const shouldMuteMic = muted || !audioPermissionGranted;
    const noiseChanged = prevNoiseRef.current !== aiNoiseCancel;
    prevNoiseRef.current = aiNoiseCancel;

    mediaOpQueueRef.current = mediaOpQueueRef.current.then(async () => {
      if (seq !== micOpSeqRef.current) return;
      const micPub = localParticipant.getTrackPublication(Track.Source.Microphone);
      console.log('[LiveKit Audio] sync_local_mic', {
        isRoomConnected,
        muted,
        audioPermissionGranted,
        audioPermissionChecked,
        shouldMuteMic,
        hasMicPub: Boolean(micPub),
        micPubMuted: micPub?.isMuted,
        isMicrophoneEnabled: localParticipant.isMicrophoneEnabled,
      });

      if (shouldMuteMic) {
        if (!localParticipant.isMicrophoneEnabled && (!micPub || micPub.isMuted)) {
          return;
        }
        try {
          await localParticipant.setMicrophoneEnabled(false);
          if (micPub?.track && !micPub.isMuted) {
            await micPub.track.mute();
          }
        } catch (err) {
          console.warn('[LiveKit Audio] disable_mic_failed', err);
        }
        return;
      }

      if (micPub?.track && noiseChanged) {
        const localTrack = micPub.track as unknown as {
          restartTrack?: (opts: typeof captureOpts) => Promise<void>;
        };
        try {
          if (typeof localTrack.restartTrack === 'function') {
            await localTrack.restartTrack(captureOpts);
          } else {
            await localParticipant.setMicrophoneEnabled(false);
            await localParticipant.setMicrophoneEnabled(true, captureOpts);
          }
          if (micPub.isMuted) await micPub.track.unmute();
        } catch {
          try {
            await localParticipant.setMicrophoneEnabled(false);
            await localParticipant.setMicrophoneEnabled(true, captureOpts);
          } catch (err) {
            console.warn('[LiveKit Audio] setMicrophoneEnabled_failed', err);
          }
        }
        return;
      }

      if (localParticipant.isMicrophoneEnabled && micPub?.track && !micPub.isMuted) {
        return;
      }

      try {
        const pub = await localParticipant.setMicrophoneEnabled(true, captureOpts);
        console.log('[LiveKit Audio] setMicrophoneEnabled_success', {
          trackSid: pub?.trackSid,
          isMuted: pub?.isMuted,
          isMicrophoneEnabled: localParticipant.isMicrophoneEnabled,
        });
        if (pub?.track && pub.isMuted) {
          await pub.track.unmute();
        }
      } catch (err) {
        console.warn('[LiveKit Audio] setMicrophoneEnabled_failed', err);
      }
    });
  }, [localParticipant, isRoomConnected, muted, audioPermissionGranted, audioPermissionChecked, aiNoiseCancel]);

  useEffect(() => {
    if (!localParticipant || !isRoomConnected) return;

    const seq = ++camOpSeqRef.current;
    const shouldEnableCam = isVideoActive && camOn && cameraPermissionGranted;
    const facingChanged = prevFacingRef.current !== facingMode;
    prevFacingRef.current = facingMode;
    const camOpts = {
      facingMode,
      resolution: { width: 1280, height: 720, frameRate: 30 },
    };

    mediaOpQueueRef.current = mediaOpQueueRef.current.then(async () => {
      if (seq !== camOpSeqRef.current) return;
      const camPub = localParticipant.getTrackPublication(Track.Source.Camera);

      if (!shouldEnableCam) {
        if (!localParticipant.isCameraEnabled && (!camPub || camPub.isMuted)) {
          return;
        }
        await localParticipant.setCameraEnabled(false).catch(() => undefined);
        return;
      }

      if (camPub?.track && facingChanged) {
        const localCam = camPub.track as unknown as {
          restartTrack?: (opts: typeof camOpts) => Promise<void>;
        };
        try {
          if (typeof localCam.restartTrack === 'function') {
            await localCam.restartTrack(camOpts);
          } else {
            await localParticipant.setCameraEnabled(false);
            await localParticipant.setCameraEnabled(true, camOpts);
          }
        } catch {
          await localParticipant.setCameraEnabled(false).catch(() => undefined);
          await localParticipant.setCameraEnabled(true, camOpts).catch(() => undefined);
        }
        return;
      }

      if (localParticipant.isCameraEnabled && camPub?.track && !camPub.isMuted) {
        return;
      }

      try {
        const pub = await localParticipant.setCameraEnabled(true, camOpts);
        console.log('[LiveKit Video] setCameraEnabled_success', {
          trackSid: pub?.trackSid,
          isMuted: pub?.isMuted,
          isCameraEnabled: localParticipant.isCameraEnabled,
        });
      } catch (err) {
        console.warn('[LiveKit Video] setCameraEnabled_failed', err);
      }
    });
  }, [localParticipant, isRoomConnected, isVideoActive, camOn, cameraPermissionGranted, facingMode]);

  return null;
}

function LiveKitTrackBridge({
  onTracksChange,
}: {
  onTracksChange: (tracks: TrackReference[]) => void;
}) {
  const tracks = useTracks([Track.Source.Camera]);
  useEffect(() => {
    const published = tracks.filter((t): t is TrackReference => Boolean(t.publication?.track));
    onTracksChange(published);
  }, [tracks, onTracksChange]);
  return null;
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
    endRoom,
    equippedRide,
    equippedChatBubble,
    equippedMicWave,
  } = useAppStore();

  const hostName = route.params.hostName || 'Ananya';
  const currentRoom = rooms.find((r) => r.id === route.params.roomId);
  const initialHostUserId = currentRoom?.hostId;
  const isInitialRoomHost = Boolean(
    (user?.id && initialHostUserId && user.id === initialHostUserId) ||
    (!initialHostUserId && user?.name === hostName),
  );
  const totalSeats = route.params.seatCount ?? currentRoom?.maxSeats ?? 12;
  const following = followingIds.includes(hostName);

  const roomCategory = route.params.category ?? currentRoom?.category ?? 'Party';
  const isVideoRoom = roomCategory === 'Video';
  const videoLayout = route.params.videoLayout ?? 'solo';

  const localGuestIdRef = useRef(`guest-${Math.random().toString(36).slice(2, 8)}`);
  const participantId = user?.id && user.id !== 'demo-user' ? user.id : localGuestIdRef.current;

  // Local Modal & Dialog States
  const [giftModalVisible, setGiftModalVisible] = useState(false);
  const [giftRecipient, setGiftRecipient] = useState<string>(hostName);
  const [listenersVisible, setListenersVisible] = useState(false);
  const [programVisible, setProgramVisible] = useState(false);
  const [micQueueVisible, setMicQueueVisible] = useState(false);
  const [stageDeckVisible, setStageDeckVisible] = useState(false);
  const [selectedSeatNo, setSelectedSeatNo] = useState<number | null>(null);
  const [viewedProfile, setViewedProfile] = useState<PublicProfileData | null>(null);
  const [reportTarget, setReportTarget] = useState<ReportTarget | null>(null);
  const [dialog, setDialog] = useState<AppDialogConfig | null>(null);
  const [chatInput, setChatInput] = useState('');
  const [activeBgm, setActiveBgm] = useState<(typeof BGM_TRACKS)[number]>('Bollywood Lo-Fi');
  const [programs, setPrograms] = useState<ProgramItem[]>(INITIAL_PROGRAMS);
  const [votedProgramId, setVotedProgramId] = useState<string | null>(null);
  const [micMuted, setMicMuted] = useState(false);
  const [livekitParticipantIds, setLivekitParticipantIds] = useState<Set<string>>(() => new Set());

  const chatScrollRef = useRef<ScrollView>(null);
  const allowExitRef = useRef(false);
  const speakPulse = useRef(new Animated.Value(0.6)).current;
  const buffPulse = useRef(new Animated.Value(0.65)).current;

  // 1. Voice Room Socket Hook
  const {
    seats,
    setSeats,
    messages,
    setMessages,
    sendChat,
    mySeatNo,
    seatSettledSeq,
    roomJoined,
    roomError,
    resolvedHostId,
    roomNotice,
    setRoomNotice,
    liveListeners,
    listenersList,
    wallpaperIdx,
    setWallpaperIdx,
    vipEntryBanner,
    micQueue,
    seatReactions,
    particles,
    setParticles,
    spawnReaction,
  } = useVoiceRoomSocket({
    roomId: route.params.roomId,
    totalSeats,
    hostName,
    hostUserId: initialHostUserId,
    isRoomHost: isInitialRoomHost,
    participantId,
    user,
    equippedRide,
    initialNotice: route.params.notice,
    setMicMuted,
    setDialog,
    navigation,
  });

  const hostUserId = initialHostUserId ?? resolvedHostId;
  const isRoomHost = Boolean(
    (user?.id && hostUserId && user.id === hostUserId) ||
    (!hostUserId && user?.name === hostName),
  );

  const confirmEndLiveRoom = useCallback(() => {
    setDialog({
      title: 'End Live Room?',
      message: 'Kya aap is live room ko sabke liye band karna chahte hain?',
      tone: 'danger',
      cancelLabel: 'Stay',
      confirmLabel: 'End Room',
      onConfirm: async () => {
        allowExitRef.current = true;
        getSocket().emit('room:end', { roomId: route.params.roomId });
        await endRoom(route.params.roomId).catch(() => undefined);
        if (navigation.canGoBack()) navigation.goBack();
        else navigation.navigate('Explore' as never);
      },
    });
  }, [endRoom, navigation, route.params.roomId]);

  useEffect(() => {
    if (!isRoomHost) return;
    const unsubscribe = navigation.addListener('beforeRemove', (e) => {
      if (allowExitRef.current) return;
      e.preventDefault();
      confirmEndLiveRoom();
    });
    return unsubscribe;
  }, [confirmEndLiveRoom, isRoomHost, navigation]);

  const [audioSessionReady, setAudioSessionReady] = useState(false);

  // Manage AudioSession at screen level so sub->pub LiveKitRoom remounts do not race start/stop
  useEffect(() => {
    let mounted = true;
    const initAudioSession = async () => {
      try {
        await AudioSession.configureAudio({
          android: {
            preferredOutputList: ['bluetooth', 'headset', 'speaker', 'earpiece'],
            audioTypeOptions: AndroidAudioTypePresets.communication,
          },
          ios: {
            defaultOutput: 'speaker',
          },
        });
        await AudioSession.startAudioSession();
        console.log('[LiveKit Audio] audio_session_started');
      } catch (err) {
        console.warn('[LiveKit Audio] audio_session_start_failed', err);
      } finally {
        if (mounted) setAudioSessionReady(true);
      }
    };
    void initAudioSession();
    return () => {
      mounted = false;
      setAudioSessionReady(false);
      void AudioSession.stopAudioSession().catch(() => undefined);
    };
  }, []);

  // 2. LiveKit Room Hook
  const {
    lkToken,
    lkCanPublish,
    lkStatus,
    lkError,
    lkRetryTick,
    retryLiveKit,
    handleRoomStateChange,
    speakerOn,
    setSpeakerOn,
    aiNoiseCancel,
    setAiNoiseCancel,
    camOn,
    setCamOn,
    facingMode,
    toggleCameraFacing,
    cameraTracks,
    setCameraTracks,
    activeSpeakerIds,
    setActiveSpeakerIds,
  } = useLiveKitRoom({
    roomId: route.params.roomId,
    participantId,
    userName: user?.name ?? 'Guest',
    roomJoined,
    roomError,
    isHost: isRoomHost,
    mySeatNo,
  });

  const requestAndroidPermission = useCallback(
    async (kind: 'camera' | 'audio'): Promise<boolean> => {
      if (Platform.OS !== 'android') return true;
      const perm =
        kind === 'camera'
          ? PermissionsAndroid.PERMISSIONS.CAMERA
          : PermissionsAndroid.PERMISSIONS.RECORD_AUDIO;
      try {
        const already = await PermissionsAndroid.check(perm);
        if (already) return true;
        const result = await PermissionsAndroid.request(perm);
        if (result === PermissionsAndroid.RESULTS.GRANTED) return true;
      } catch {
        // Fall through to denied dialog
      }
      setDialog({
        title: kind === 'camera' ? 'Camera Permission Needed' : 'Microphone Permission Needed',
        message:
          kind === 'camera'
            ? 'Allow camera access in Settings to broadcast video in this room.'
            : 'Allow microphone access in Settings to speak on a seat.',
        tone: 'gold',
        confirmLabel: 'Open Settings',
        cancelLabel: 'Cancel',
        onConfirm: () => {
          void Linking.openSettings();
        },
      });
      return false;
    },
    [setDialog],
  );

  const handleToggleCam = useCallback(async () => {
    if (camOn) {
      setCamOn(false);
      return;
    }
    const granted = await requestAndroidPermission('camera');
    if (granted) {
      setCamOn(true);
    }
  }, [camOn, requestAndroidPermission, setCamOn]);

  // 3. Room Seats Interaction Hook
  const {
    handleSeatPress,
    switchingSeatNo,
    toggleSeatLock,
    toggleSeatMute,
    removeFromSeat,
    leaveSeat,
    lockAllSeats,
    inviteToSeat,
    acceptMicRequest,
  } = useRoomSeats({
    roomId: route.params.roomId,
    mySeatNo,
    seatSettledSeq,
    participantId,
    user,
    seats,
    setSelectedSeatNo,
    setMicQueueVisible,
    setDialog,
    setMessages,
  });

  // 4. Room PK Battle Hook
  const {
    pkStatus,
    pkMode,
    challengerId,
    challengerName,
    opponentId,
    opponentName,
    opponentAvatar,
    redScore,
    blueScore,
    fourWaySquads,
    fourWayTargetIdx,
    supporters,
    lastScoreEvent,
    countdownSeconds,
    secondsLeft,
    is2xBuff,
    winner,
    pendingRequest,
    lastOpponent,
    resultDismissed,
    pkPickerVisible,
    setPkPickerVisible,
    setFourWayTarget,
    togglePK,
    sendPKRequest,
    cancelPKRequest,
    acceptPKRequest,
    rejectPKRequest,
    rematchPK,
    closeResultModal,
  } = useRoomPK({
    roomId: route.params.roomId,
    roomTitle: route.params.title,
    hostName,
    isVideoRoom,
  });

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

  const lastTapRef = useRef(0);
  const handleScreenTap = () => {
    const now = Date.now();
    if (now - lastTapRef.current < 300) {
      const randomEmoji = ['❤️', '🔥', '💖', '✨'][Math.floor(Math.random() * 4)];
      spawnReaction(randomEmoji);
    }
    lastTapRef.current = now;
  };

  const inviteListenerToMic = (listener: RoomListenerItem) => {
    if (!isRoomHost) return;
    const openSeat = seats.find((s) => s.seatNo > 1 && !s.userId && !s.locked) ??
      seats.find((s) => s.seatNo > 1 && !s.userId);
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
    inviteToSeat(listener.userId, openSeat.seatNo);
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

  const handleSendChat = useCallback(
    (overrideText?: string) => {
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
      sendChat(trimmed);
      if (!overrideText) setChatInput('');
    },
    [chatInput, sendChat],
  );

  const toggleMic = () => {
    if (mySeatNo !== null) {
      const socket = getSocket();
      if (!socket.connected) {
        setDialog({
          title: 'Connection Lost',
          message: 'Reconnecting to room. Please try again in a moment.',
          tone: 'info',
          confirmLabel: 'OK',
        });
        return;
      }
      const nextMuted = !micMuted;
      socket.emit('seat:mute', {
        roomId: route.params.roomId,
        seatNo: mySeatNo,
        muted: nextMuted,
      });
    } else {
      setMicQueueVisible(true);
    }
  };

  // Gift animations, balance, ledger, and PK scores update exclusively on server gift:received ack
  const handleGiftSent = () => {
    setGiftModalVisible(false);
  };

  const effectiveSeats = useMemo(
    () =>
      seats.map((s) => ({
        ...s,
        speaking: Boolean(s.userId && !s.muted && activeSpeakerIds.has(s.userId)),
      })),
    [seats, activeSpeakerIds],
  );

  const isVideoActive = isVideoRoom || (pkStatus === 'running' && pkMode === 'video');

  const [permissionDenied, setPermissionDenied] = useState(false);
  const [audioPermissionGranted, setAudioPermissionGranted] = useState(Platform.OS !== 'android');
  const [audioPermissionChecked, setAudioPermissionChecked] = useState(Platform.OS !== 'android');
  const [cameraPermissionGranted, setCameraPermissionGranted] = useState(Platform.OS !== 'android');

  useEffect(() => {
    if (mySeatNo === null) {
      setPermissionDenied(false);
      return;
    }
    let active = true;
    void (async () => {
      const hasAudio = await requestAndroidPermission('audio');
      console.log('[LiveKit Audio] mic_permission_status', { mySeatNo, hasAudio });
      if (!active) return;
      setAudioPermissionGranted(hasAudio);
      setAudioPermissionChecked(true);
      let denied = false;
      if (!hasAudio) {
        setMicMuted(true);
        denied = true;
      }
      if (isVideoActive && camOn) {
        const hasCam = await requestAndroidPermission('camera');
        console.log('[LiveKit Video] cam_permission_status', { mySeatNo, hasCam });
        if (!active) return;
        setCameraPermissionGranted(hasCam);
        if (!hasCam) {
          setCamOn(false);
          denied = true;
        }
      }
      if (active) setPermissionDenied(denied);
    })();
    return () => {
      active = false;
    };
  }, [mySeatNo, isVideoActive, camOn, requestAndroidPermission, setCamOn, setMicMuted]);
  const selectedSeat = effectiveSeats.find((s) => s.seatNo === selectedSeatNo) ?? null;
  const isCompact = width < 360;
  const isShort = height < 660;
  const isTablet = width >= 600;
  const containerPad = isCompact ? 12 : 16;
  const containerWidth = Math.min(width, 820) - containerPad * 2;
  const modalMaxH = Math.min(height * 0.72, 480);
  const sheetWidth = Math.min(width, 520);
  const themeCardWidth = Math.floor((sheetWidth - 36 - 8) / 2);
  const totalVotes = Math.max(1, programs.reduce((sum, p) => sum + p.votes, 0));
  const fourWayRanks = [...fourWaySquads].sort((a, b) => b.score - a.score).map((s) => s.id);
  const wallpaper = ROOM_WALLPAPERS[wallpaperIdx] ?? ROOM_WALLPAPERS[0];

  const isPk1v1Active =
    (pkStatus === 'running' || pkStatus === 'countdown') &&
    (pkMode === 'voice' || pkMode === 'video');
  const pkRoleInfo = useMemo(
    () =>
      resolvePkRole({
        userId: user?.id || participantId,
        hostUserId,
        isPk1v1Active,
        challengerId,
        opponentId,
        mySeatNo,
      }),
    [user?.id, participantId, hostUserId, isPk1v1Active, challengerId, opponentId, mySeatNo],
  );
  const pkLayout = useMemo(
    () =>
      computePkStageLayout({
        width,
        height,
        topInset: insets.top,
        bottomInset: insets.bottom,
        hasNotice: Boolean(roomNotice),
        hasSupporters: Boolean(supporters?.red?.length || supporters?.blue?.length),
      }),
    [width, height, insets.top, insets.bottom, roomNotice, supporters],
  );
  const occupiedVideoCount = useMemo(
    () => Math.max(1, effectiveSeats.filter((s) => Boolean(s.userId)).length),
    [effectiveSeats],
  );
  const voiceLayoutResult = useMemo(
    () =>
      computeVoiceRoomLayout({
        width,
        height,
        topInset: insets.top,
        bottomInset: insets.bottom,
        totalSeats,
        hasNotice: Boolean(roomNotice),
        hasAudienceStrip: true,
      }),
    [width, height, insets.top, insets.bottom, totalSeats, roomNotice],
  );
  const videoLayoutResult = useMemo(
    () =>
      computeVideoRoomLayout({
        width,
        height,
        topInset: insets.top,
        bottomInset: insets.bottom,
        activeParticipantCount: occupiedVideoCount,
        hasNotice: Boolean(roomNotice),
      }),
    [width, height, insets.top, insets.bottom, occupiedVideoCount, roomNotice],
  );
  const { pkContext, recipientOptions } = useMemo(() => {
    const cameraTrackParticipantIds = new Set<string>();
    for (const t of cameraTracks) {
      const identity = t?.participant?.identity;
      if (identity) cameraTrackParticipantIds.add(identity);
    }
    return buildPkGiftState({
      isPk1v1Active,
      pkMode,
      pkStatus,
      challengerId,
      challengerName,
      opponentId,
      opponentName,
      opponentAvatar,
      hostUserId,
      hostName,
      hostAvatar: currentRoom?.hostAvatar,
      seats: effectiveSeats,
      listenersList,
      livekitParticipantIds,
      cameraTrackParticipantIds,
      currentUserId: user?.id,
      participantId,
    });
  }, [
    isPk1v1Active,
    pkMode,
    pkStatus,
    challengerId,
    challengerName,
    opponentId,
    opponentName,
    opponentAvatar,
    hostUserId,
    hostName,
    currentRoom?.hostAvatar,
    effectiveSeats,
    listenersList,
    livekitParticipantIds,
    cameraTracks,
    user?.id,
    participantId,
  ]);

  useEffect(() => {
    if (!__DEV__ || !giftModalVisible || !isPk1v1Active) return;
    console.info('[PK-GIFT] state', {
      challengerId,
      opponentId,
      pkContext,
      recipientOptions: recipientOptions.map((o) => ({
        id: o.id,
        pkSide: o.pkSide,
        available: o.available,
      })),
      seatUserIds: effectiveSeats.filter((s) => s.userId).map((s) => ({ seatNo: s.seatNo, userId: s.userId })),
      listenerUserIds: listenersList.map((l) => l.userId),
      livekitParticipantIds: Array.from(livekitParticipantIds),
    });
  }, [
    giftModalVisible,
    isPk1v1Active,
    challengerId,
    opponentId,
    pkContext,
    recipientOptions,
    effectiveSeats,
    listenersList,
    livekitParticipantIds,
  ]);

  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <PalaceBackdrop wallpaperColors={wallpaper.colors} />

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
              key={`${route.params.roomId}:${lkCanPublish ? 'pub' : 'sub'}:${lkRetryTick}`}
              serverUrl={ENV.LIVEKIT_URL}
              token={lkToken}
              connect={audioSessionReady}
              audioVolume={speakerOn ? 1 : 0}
              options={LIVEKIT_ROOM_OPTIONS}
              audio={false}
              video={false}
              onError={(err) => {
                console.error('LiveKit Error:', err);
                handleRoomStateChange('failed', err instanceof Error ? err.message : 'Audio error');
              }}
            >
              <LiveKitMediaSync
                muted={micMuted || mySeatNo === null || !lkCanPublish}
                audioPermissionGranted={audioPermissionGranted}
                audioPermissionChecked={audioPermissionChecked}
                cameraPermissionGranted={cameraPermissionGranted}
                speakerOn={speakerOn}
                aiNoiseCancel={aiNoiseCancel}
                isVideoActive={isVideoActive}
                camOn={camOn && mySeatNo !== null && lkCanPublish}
                facingMode={facingMode}
                onConnectionStateChange={handleRoomStateChange}
                onActiveSpeakersChange={setActiveSpeakerIds}
                onParticipantsChange={setLivekitParticipantIds}
              />
              <LiveKitTrackBridge onTracksChange={setCameraTracks} />
            </LiveKitRoom>
          ) : null}

          {/* Top Bar Component */}
          <RoomTopBar
            title={route.params.title}
            roomId={route.params.roomId}
            hostName={hostName}
            hostUserId={hostUserId}
            hostAvatar={currentRoom?.hostAvatar}
            hostSpeaking={Boolean(effectiveSeats[0]?.speaking)}
            isRoomHost={isRoomHost}
            category={route.params.category || currentRoom?.category}
            language={currentRoom?.lang}
            isFamilyOnly={Boolean(currentRoom?.isFamilyOnly)}
            activeBgm={activeBgm}
            following={following}
            liveListeners={liveListeners}
            isCompact={isCompact}
            onOpenHostProfile={() =>
              setViewedProfile({
                name: hostName,
                userId: hostUserId,
                avatar: currentRoom?.hostAvatar || SEAT_AVATARS[0],
              })
            }
            onToggleFollow={() => toggleFollow(hostName, hostUserId)}
            onReport={() =>
              setReportTarget({
                label: 'Room',
                roomId: route.params.roomId,
                targetName: hostName,
                targetUserId: hostUserId,
              })
            }
            onStageDeck={() => setStageDeckVisible(true)}
            onProgram={() => setProgramVisible(true)}
            onListeners={() => setListenersVisible(true)}
            onExit={() => {
              if (isRoomHost) {
                confirmEndLiveRoom();
              } else {
                allowExitRef.current = true;
                if (navigation.canGoBack()) navigation.goBack();
                else navigation.navigate('Explore' as never);
              }
            }}
          />

          {roomNotice ? (
            <View style={styles.noticePill}>
              <Megaphone size={12} color="#F5D08A" />
              <Text style={styles.noticePillText} numberOfLines={2}>
                {roomNotice}
              </Text>
            </View>
          ) : null}

          <RoomConnectionBanner
            roomError={roomError}
            roomJoined={roomJoined}
            lkToken={lkToken}
            lkStatus={lkStatus}
            lkError={lkError}
            permissionDenied={permissionDenied}
            onRetry={retryLiveKit}
            onExit={() => {
              if (navigation.canGoBack()) navigation.goBack();
              else navigation.navigate('Explore' as never);
            }}
          />

          {/* PK Battle Bar */}
          <PKBar
            pkStatus={pkStatus}
            pkMode={pkMode}
            redScore={redScore}
            blueScore={blueScore}
            fourWaySquads={fourWaySquads}
            fourWayTargetIdx={fourWayTargetIdx}
            fourWayRanks={fourWayRanks}
            supporters={supporters}
            lastScoreEvent={lastScoreEvent}
            secondsLeft={secondsLeft}
            is2xBuff={is2xBuff}
            buffPulse={buffPulse}
            challengerId={challengerId}
            challengerName={challengerName}
            opponentId={opponentId}
            opponentName={opponentName}
            opponentAvatar={opponentAvatar}
            hostName={hostName}
            isRoomHost={isRoomHost}
            isRedFighter={pkRoleInfo.isRedFighter}
            isBlueFighter={pkRoleInfo.isBlueFighter}
            isLandscape={pkLayout.isLandscape}
            pkVideoTileHeight={pkLayout.pkVideoTileHeight}
            camOn={camOn}
            setCamOn={setCamOn}
            cameraTracks={cameraTracks}
            seats={effectiveSeats}
            mySeatNo={mySeatNo}
            participantId={participantId}
            roomId={route.params.roomId}
            syncPK={usePKStore.getState().syncPK}
            getSocket={getSocket}
            setFourWayTarget={setFourWayTarget}
            isShort={isShort}
          />

          {/* Video Live Stage (Adaptive 1 / Split / 2x2 / Paginated) */}
          {isVideoRoom && pkStatus !== 'running' ? (
            <VideoStage
              videoLayout={videoLayout}
              seats={effectiveSeats}
              mySeatNo={mySeatNo}
              hostName={hostName}
              participantId={participantId}
              camOn={camOn}
              facingMode={facingMode}
              cameraTracks={cameraTracks}
              onSeatPress={handleSeatPress}
              stageHeight={videoLayoutResult.stageHeight}
              tileHeight={videoLayoutResult.tileHeight}
              gridModeOverride={videoLayoutResult.gridMode}
              isLandscape={videoLayoutResult.isLandscape}
              lkStatus={lkStatus}
            />
          ) : null}

          {/* Seat Grid Component */}
          {(!isVideoRoom && pkStatus !== 'running') || (pkStatus === 'running' && pkMode === 'voice') ? (
            <SeatGrid
              seats={effectiveSeats}
              mySeatNo={mySeatNo}
              totalSeats={totalSeats}
              containerWidth={containerWidth}
              isCompact={isCompact}
              isShort={isShort}
              isTablet={isTablet}
              equippedMicWave={equippedMicWave}
              speakPulse={speakPulse}
              seatReactions={seatReactions}
              seatGridMaxHeight={voiceLayoutResult.seatGridMaxHeight}
              colsOverride={voiceLayoutResult.cols}
              seatGapOverride={voiceLayoutResult.seatGap}
              seatCircleSizeOverride={voiceLayoutResult.seatCircleSize}
              hostAvatarSizeOverride={voiceLayoutResult.hostAvatarSize}
              listenersCount={liveListeners}
              listenersPreview={listenersList}
              switchingSeatNo={switchingSeatNo}
              onOpenListeners={() => setListenersVisible(true)}
              onSeatPress={handleSeatPress}
              onSeatLongPress={(seatNo) => {
                if (isRoomHost && seatNo !== 1) toggleSeatLock(seatNo);
              }}
            />
          ) : null}

          {/* Chat Dock */}
          <ChatDock
            messages={messages}
            chatInput={chatInput}
            setChatInput={setChatInput}
            onSendChat={handleSendChat}
            onQuickReaction={spawnReaction}
            onVoteTask={() => setProgramVisible(true)}
            chatScrollRef={chatScrollRef}
            blockedUsers={blockedUsers}
            blockedUserIds={blockedUserIds}
            user={user}
            equippedChatBubble={equippedChatBubble}
            chatAreaHeight={
              pkStatus === 'running' && pkMode === 'video'
                ? pkLayout.chatAreaHeight
                : isVideoRoom
                  ? videoLayoutResult.chatAreaHeight
                  : voiceLayoutResult.chatAreaHeight
            }
          />

          {/* Bottom Dock */}
          <BottomDock
            micMuted={micMuted}
            isOnSeat={mySeatNo !== null}
            speakerOn={speakerOn}
            isRoomHost={isRoomHost}
            canSendGifts={pkRoleInfo.canSendGifts}
            pkRoleLabel={
              pkRoleInfo.isRedFighter
                ? 'RED TEAM'
                : pkRoleInfo.isBlueFighter
                  ? 'BLUE TEAM'
                  : undefined
            }
            isVideoRoom={isVideoRoom}
            camOn={camOn}
            pkStatus={pkStatus}
            micQueueLength={micQueue.length}
            onToggleMic={toggleMic}
            onToggleSpeaker={() => setSpeakerOn(!speakerOn)}
            onToggleCam={() => void handleToggleCam()}
            onFlipCam={toggleCameraFacing}
            onMicQueue={() => setMicQueueVisible(true)}
            onTogglePK={togglePK}
            onOpenGiftTray={() => {
              if (!pkRoleInfo.canSendGifts) return;
              setGiftRecipient(recipientOptions[0]?.id || recipientOptions[0]?.name || hostName);
              setGiftModalVisible(true);
            }}
          />
        </View>

        {/* Floating Heart Particles */}
        <View pointerEvents="none" style={styles.particlesLayer}>
          {particles.map((p) => (
            <FloatingEmoji
              key={p.id}
              emoji={p.emoji}
              offsetX={p.offsetX}
              onDone={() => setParticles((prev) => prev.filter((item) => item.id !== p.id))}
            />
          ))}
        </View>
      </TouchableOpacity>

      {/* Gift Overlays */}
      <GiftOverlays
        giftModalVisible={giftModalVisible}
        roomId={route.params.roomId}
        giftRecipient={giftRecipient}
        recipientOptions={recipientOptions}
        pkContext={pkContext}
        isVideoStage={isVideoRoom || (pkStatus === 'running' && pkMode === 'video')}
        vipEntryBanner={vipEntryBanner}
        onCloseGiftModal={() => setGiftModalVisible(false)}
        onGiftSent={handleGiftSent}
      />

      {/* PK Request, Countdown & Result Modals */}
      <PKModals
        pickerVisible={pkPickerVisible}
        onClosePicker={() => setPkPickerVisible(false)}
        seats={effectiveSeats}
        listenersList={listenersList}
        participantId={participantId}
        isVideoRoom={isVideoRoom}
        onSendRequest={sendPKRequest}
        pendingRequest={pendingRequest}
        onCancelRequest={cancelPKRequest}
        onAcceptRequest={acceptPKRequest}
        onRejectRequest={rejectPKRequest}
        pkStatus={pkStatus}
        countdownSeconds={countdownSeconds}
        hostName={hostName}
        opponentName={opponentName}
        redScore={redScore}
        blueScore={blueScore}
        winner={winner}
        resultDismissed={resultDismissed}
        isRoomHost={isRoomHost}
        lastOpponent={lastOpponent}
        onRematch={rematchPK}
        onCloseResult={closeResultModal}
      />

      {/* Seat Options Modal */}
      <Modal
        visible={Boolean(selectedSeat)}
        transparent
        animationType="slide"
        onRequestClose={() => setSelectedSeatNo(null)}
      >
        <View style={styles.sheetBackdrop}>
          <View style={styles.actionSheet}>
            <View style={styles.sheetHeader}>
              <Text style={styles.sheetTitle}>Seat #{selectedSeat?.seatNo}</Text>
              <TouchableOpacity onPress={() => setSelectedSeatNo(null)} style={styles.sheetCloseBtn}>
                <X size={16} color="#94A3B8" />
              </TouchableOpacity>
            </View>

            {selectedSeat?.userId ? (
              <View style={styles.sheetUserCard}>
                <Text style={styles.sheetName}>{selectedSeat.userName}</Text>
                <TouchableOpacity
                  onPress={() => {
                    setViewedProfile({
                      name: selectedSeat.userName,
                      userId: selectedSeat.userId,
                      avatar: selectedSeat.avatar,
                    });
                    setSelectedSeatNo(null);
                  }}
                  style={styles.profileBtn}
                >
                  <Text style={styles.profileBtnText}>View Profile</Text>
                </TouchableOpacity>
              </View>
            ) : null}

            {selectedSeat?.userId ? (
              <View style={styles.sheetActionsGroup}>
                {pkRoleInfo.canSendGifts &&
                selectedSeat.userId !== user?.id &&
                selectedSeat.userId !== participantId ? (
                  <TouchableOpacity
                    style={styles.sheetActionItem}
                    onPress={() => {
                      const target = selectedSeat.userId || selectedSeat.userName;
                      setSelectedSeatNo(null);
                      setGiftRecipient(target);
                      setGiftModalVisible(true);
                    }}
                  >
                    <Gift size={16} color="#F5D08A" />
                    <Text style={styles.sheetActionText}>Send Gift to {selectedSeat.userName}</Text>
                  </TouchableOpacity>
                ) : null}

                {selectedSeat.seatNo === mySeatNo ? (
                  <>
                    <TouchableOpacity
                      style={styles.sheetActionItem}
                      onPress={() => {
                        toggleMic();
                        setSelectedSeatNo(null);
                      }}
                    >
                      {micMuted ? <Mic size={16} color="#34D399" /> : <MicOff size={16} color="#CBD5E1" />}
                      <Text style={styles.sheetActionText}>
                        {micMuted ? 'Unmute My Mic' : 'Mute My Mic'}
                      </Text>
                    </TouchableOpacity>

                    {isVideoActive ? (
                      <>
                        <TouchableOpacity
                          style={styles.sheetActionItem}
                          onPress={() => {
                            setCamOn((c) => !c);
                            setSelectedSeatNo(null);
                          }}
                        >
                          {camOn ? <VideoOff size={16} color="#F87171" /> : <Video size={16} color="#34D399" />}
                          <Text style={styles.sheetActionText}>
                            {camOn ? 'Turn Camera Off' : 'Turn Camera On'}
                          </Text>
                        </TouchableOpacity>
                        {camOn ? (
                          <TouchableOpacity
                            style={styles.sheetActionItem}
                            onPress={() => {
                              toggleCameraFacing();
                              setSelectedSeatNo(null);
                            }}
                          >
                            <SwitchCamera size={16} color="#F5D08A" />
                            <Text style={styles.sheetActionText}>Switch Camera (Front / Back)</Text>
                          </TouchableOpacity>
                        ) : null}
                      </>
                    ) : null}

                    {selectedSeat.seatNo !== 1 ? (
                      <TouchableOpacity
                        style={[styles.sheetActionItem, styles.sheetActionDanger]}
                        onPress={() => leaveSeat(selectedSeat.seatNo)}
                      >
                        <LogOut size={16} color="#F87171" />
                        <Text style={[styles.sheetActionText, { color: '#F87171' }]}>
                          Step Down (Leave Seat)
                        </Text>
                      </TouchableOpacity>
                    ) : null}
                  </>
                ) : (
                  <TouchableOpacity
                    style={[styles.sheetActionItem, styles.sheetActionDanger]}
                    onPress={() => {
                      const targetName = selectedSeat.userName;
                      const targetUserId = selectedSeat.userId;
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
                    <Text style={[styles.sheetActionText, { color: '#F87171' }]}>
                      Report or Block {selectedSeat.userName}
                    </Text>
                  </TouchableOpacity>
                )}
              </View>
            ) : null}

            {isRoomHost ? (
              <View style={styles.sheetActionsGroup}>
                {selectedSeat &&
                selectedSeat.seatNo !== 1 &&
                (!hostUserId || selectedSeat.userId !== hostUserId) ? (
                  <TouchableOpacity
                    style={styles.sheetActionItem}
                    onPress={() => {
                      if (selectedSeatNo) toggleSeatLock(selectedSeatNo);
                      setSelectedSeatNo(null);
                    }}
                  >
                    {selectedSeat.locked ? (
                      <Unlock size={16} color="#F5D08A" />
                    ) : (
                      <Lock size={16} color="#F5D08A" />
                    )}
                    <Text style={styles.sheetActionText}>
                      {selectedSeat.locked ? 'Unlock Seat' : 'Lock Seat'}
                    </Text>
                  </TouchableOpacity>
                ) : null}

                {selectedSeat?.userId && selectedSeat.seatNo !== 1 ? (
                  <>
                    <TouchableOpacity
                      style={styles.sheetActionItem}
                      onPress={() => {
                        if (selectedSeatNo) toggleSeatMute(selectedSeatNo);
                        setSelectedSeatNo(null);
                      }}
                    >
                      {selectedSeat.muted ? <Mic size={16} color="#34D399" /> : <MicOff size={16} color="#CBD5E1" />}
                      <Text style={styles.sheetActionText}>
                        {selectedSeat.muted ? 'Unmute Speaker' : 'Mute Speaker'}
                      </Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={[styles.sheetActionItem, styles.sheetActionDanger]}
                      onPress={() => {
                        if (selectedSeatNo) removeFromSeat(selectedSeatNo);
                      }}
                    >
                      <UserMinus size={16} color="#EF4444" />
                      <Text style={[styles.sheetActionText, { color: '#EF4444' }]}>
                        Remove from Seat
                      </Text>
                    </TouchableOpacity>
                  </>
                ) : null}
              </View>
            ) : null}
          </View>
        </View>
      </Modal>

      {/* Additional Modals (isolated so a modal error never crashes the live room) */}
      <FeatureErrorBoundary featureName="RoomModals" compact>
        <UserProfileModal
          profile={viewedProfile}
          visible={Boolean(viewedProfile)}
          onClose={() => setViewedProfile(null)}
        />
        <ReportModal
          target={reportTarget}
          visible={Boolean(reportTarget)}
          onClose={() => setReportTarget(null)}
        />
        <RoomModals
          roomId={route.params.roomId}
          bottomInset={insets.bottom}
          modalMaxH={modalMaxH}
          themeCardWidth={themeCardWidth}
          isRoomHost={isRoomHost}
          participantId={participantId}
          userName={user?.name}
          userAvatar={user?.avatar}
          stageDeckVisible={stageDeckVisible}
          onCloseStageDeck={() => setStageDeckVisible(false)}
          aiNoiseCancel={aiNoiseCancel}
          onToggleAiNoiseCancel={() => setAiNoiseCancel((v) => !v)}
          wallpaperIdx={wallpaperIdx}
          onSelectWallpaper={setWallpaperIdx}
          activeBgm={activeBgm}
          onSelectBgm={setActiveBgm}
          onTriggerSfx={triggerSfx}
          roomNotice={roomNotice}
          onUpdateNotice={(notice) => {
            setRoomNotice(notice);
            getSocket().emit('room:notice', { roomId: route.params.roomId, notice });
          }}
          onLockAllSeats={lockAllSeats}
          micQueueVisible={micQueueVisible}
          onCloseMicQueue={() => setMicQueueVisible(false)}
          micQueue={micQueue}
          onAcceptMicRequest={acceptMicRequest}
          programVisible={programVisible}
          onCloseProgram={() => setProgramVisible(false)}
          programs={programs}
          votedProgramId={votedProgramId}
          totalVotes={totalVotes}
          onVoteProgram={voteProgram}
          listenersVisible={listenersVisible}
          onCloseListeners={() => setListenersVisible(false)}
          liveListeners={liveListeners}
          listenersList={listenersList}
          seats={seats}
          onInviteListenerToMic={inviteListenerToMic}
          onOpenProfile={setViewedProfile}
        />
      </FeatureErrorBoundary>
      <AppDialog dialog={dialog} onClose={() => setDialog(null)} />
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: '#05060A',
  },
  container: {
    flex: 1,
    justifyContent: 'space-between',
  },
  noticePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    alignSelf: 'stretch',
    backgroundColor: 'rgba(24, 14, 34, 0.86)',
    borderWidth: 1,
    borderColor: 'rgba(245, 208, 138, 0.42)',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 12,
    marginBottom: 6,
  },
  noticePillText: {
    color: '#FEF3C7',
    fontSize: 11.5,
    fontWeight: '600',
    flexShrink: 1,
  },
  connectingOverlay: {
    position: 'absolute',
    top: 140,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: 'rgba(5,6,10,0.85)',
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 999,
    zIndex: 10,
  },
  connectingText: {
    color: '#F5D08A',
    fontSize: 12,
    fontWeight: '700',
    flexShrink: 1,
  },
  retryPill: {
    backgroundColor: '#F5D08A',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  retryPillText: {
    color: '#05060A',
    fontSize: 11,
    fontWeight: '800',
  },
  particlesLayer: {
    position: 'absolute',
    right: 16,
    bottom: 92,
    width: 120,
    height: 300,
    justifyContent: 'flex-end',
    zIndex: 900,
    elevation: 900,
  },
  floatingEmoji: {
    position: 'absolute',
    bottom: 4,
    fontSize: 30,
  },
  sheetBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(11, 15, 25, 0.85)',
    justifyContent: 'flex-end',
  },
  actionSheet: {
    width: '100%',
    maxWidth: 520,
    alignSelf: 'center',
    backgroundColor: '#11131D',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 20,
  },
  sheetHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  sheetTitle: {
    color: '#F8FAFC',
    fontSize: 16,
    fontWeight: '800',
  },
  sheetCloseBtn: {
    padding: 4,
  },
  sheetUserCard: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.05)',
    padding: 12,
    borderRadius: 12,
    marginBottom: 16,
  },
  sheetName: {
    color: '#F8FAFC',
    fontSize: 14,
    fontWeight: '700',
  },
  profileBtn: {
    backgroundColor: '#F5D08A',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
  },
  profileBtnText: {
    color: '#05060A',
    fontSize: 12,
    fontWeight: '800',
  },
  sheetActionsGroup: {
    gap: 8,
  },
  sheetActionItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.06)',
  },
  sheetActionDanger: {
    borderBottomWidth: 0,
  },
  sheetActionText: {
    color: '#F8FAFC',
    fontSize: 14,
    fontWeight: '600',
  },
});
