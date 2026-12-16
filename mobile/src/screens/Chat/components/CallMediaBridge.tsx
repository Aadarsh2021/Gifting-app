import { useEffect, useRef } from 'react';
import { Platform } from 'react-native';
import { RoomOptions, Track } from 'livekit-client';
import type { TrackReference } from '@livekit/components-react';
import { AudioSession, useLocalParticipant, useRoomContext, useTracks } from '../../../services/livekit';

export const CALL_ROOM_OPTIONS: RoomOptions = {
  adaptiveStream: true,
  dynacast: true,
  publishDefaults: {
    simulcast: false, // CRITICAL: Disable multi-layer simulcast for 1v1 calls to prevent HW encoder freeze
    videoEncoding: {
      maxBitrate: 1_200_000,
      maxFramerate: 24,
    },
    audioPreset: {
      maxBitrate: 32_000,
    },
    dtx: true,
  },
};

export function CallMediaBridge({
  muted,
  speakerOn,
  videoEnabled,
  frontCamera,
  onTracks,
}: {
  muted: boolean;
  speakerOn: boolean;
  videoEnabled: boolean;
  frontCamera: boolean;
  onTracks: (tracks: TrackReference[]) => void;
}) {
  const { localParticipant } = useLocalParticipant();
  const room = useRoomContext();
  const tracks = useTracks([Track.Source.Camera]) as TrackReference[];
  const prevFrontRef = useRef(frontCamera);
  const prevTracksSigRef = useRef('');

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

    if (room?.remoteParticipants) {
      room.remoteParticipants.forEach((participant) => {
        participant.audioTrackPublications.forEach((pub) => {
          const track = pub.track as unknown as {
            setVolume?: (v: number) => void;
            mediaStreamTrack?: { enabled: boolean };
          } | undefined;
          if (track?.setVolume) track.setVolume(1);
          if (track?.mediaStreamTrack) track.mediaStreamTrack.enabled = true;
        });
      });
    }
  }, [room, speakerOn]);

  useEffect(() => {
    if (!localParticipant) return;
    void localParticipant.setMicrophoneEnabled(!muted, {
      noiseSuppression: true,
      echoCancellation: true,
      autoGainControl: true,
    });
    const micPub = localParticipant.getTrackPublication(Track.Source.Microphone);
    if (micPub?.track) {
      if (muted) {
        void micPub.track.mute();
      } else {
        void micPub.track.unmute();
      }
    }
  }, [localParticipant, muted]);

  useEffect(() => {
    if (!localParticipant) return;
    const facingMode = frontCamera ? 'user' : 'environment';
    const frontChanged = prevFrontRef.current !== frontCamera;
    prevFrontRef.current = frontCamera;

    const syncCamera = async () => {
      try {
        if (localParticipant.isCameraEnabled !== videoEnabled) {
          await localParticipant.setCameraEnabled(videoEnabled, { facingMode });
        } else if (frontChanged && videoEnabled) {
          const camPub = localParticipant.getTrackPublication(Track.Source.Camera);
          const localTrack = camPub?.track as unknown as {
            mediaStreamTrack?: { _switchCamera?: () => void };
            restartTrack?: (opts: { facingMode: 'user' | 'environment' }) => Promise<void>;
          } | undefined;
          if (Platform.OS !== 'web' && typeof localTrack?.mediaStreamTrack?._switchCamera === 'function') {
            localTrack.mediaStreamTrack._switchCamera();
          } else if (typeof localTrack?.restartTrack === 'function') {
            await localTrack.restartTrack({ facingMode }).catch(async () => {
              await localParticipant.setCameraEnabled(false);
              await new Promise((r) => setTimeout(r, 150));
              await localParticipant.setCameraEnabled(true, { facingMode });
            });
          } else {
            await localParticipant.setCameraEnabled(false);
            await new Promise((r) => setTimeout(r, 150));
            await localParticipant.setCameraEnabled(true, { facingMode });
          }
        }
      } catch (err) {
        console.warn('[CallMediaBridge] Camera sync warning:', err);
      }
    };

    void syncCamera();
  }, [localParticipant, videoEnabled, frontCamera]);

  useEffect(() => {
    const published = tracks.filter((t) => Boolean(t?.publication?.track));
    const sig = published
      .map(
        (t) =>
          `${t.participant?.identity ?? ''}:${t.publication?.trackSid ?? ''}:${Boolean(t.publication?.isMuted)}`,
      )
      .join('|');
    if (sig !== prevTracksSigRef.current) {
      prevTracksSigRef.current = sig;
      onTracks(published);
    }
  }, [tracks, onTracks]);

  return null;
}
