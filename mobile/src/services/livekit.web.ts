import '@expo/metro-runtime';
import React, { useEffect, useState } from 'react';
import { StyleSheet } from 'react-native';
import {
  LiveKitRoom as WebLiveKitRoom,
  RoomAudioRenderer,
  VideoTrack as WebVideoTrack,
  useLocalParticipant,
  useRoomContext,
  useTracks,
} from '@livekit/components-react';
import { RoomEvent } from 'livekit-client';

export function registerGlobals() {
  // Browser WebRTC globals already exist on web.
}

export { useLocalParticipant, useTracks, useRoomContext };

export const AudioSession = {
  startAudioSession: async () => {},
  stopAudioSession: async () => {},
  selectAudioOutput: async (_deviceId: string) => {},
  setDefaultRemoteAudioTrackVolume: async (_volume: number) => {},
};

function WebAudioAutoUnlock() {
  const room = useRoomContext();
  const [canPlay, setCanPlay] = useState(room.canPlaybackAudio);

  useEffect(() => {
    setCanPlay(room.canPlaybackAudio);
    const onStatus = () => setCanPlay(room.canPlaybackAudio);
    room.on(RoomEvent.AudioPlaybackStatusChanged, onStatus);

    const unlock = () => {
      void room.startAudio().then(() => setCanPlay(room.canPlaybackAudio)).catch(() => {});
    };

    if (!room.canPlaybackAudio) {
      unlock();
    }

    if (typeof window !== 'undefined') {
      window.addEventListener('pointerdown', unlock, { passive: true });
      window.addEventListener('keydown', unlock, { passive: true });
    }

    return () => {
      room.off(RoomEvent.AudioPlaybackStatusChanged, onStatus);
      if (typeof window !== 'undefined') {
        window.removeEventListener('pointerdown', unlock);
        window.removeEventListener('keydown', unlock);
      }
    };
  }, [room]);

  if (canPlay) return null;

  return React.createElement(
    'button',
    {
      type: 'button',
      onClick: () => {
        void room.startAudio().then(() => setCanPlay(room.canPlaybackAudio)).catch(() => {});
      },
      style: {
        position: 'fixed',
        top: 14,
        left: '50%',
        transform: 'translateX(-50%)',
        zIndex: 9999,
        backgroundColor: '#F5D08A',
        color: '#05060A',
        border: 'none',
        borderRadius: 999,
        padding: '8px 16px',
        fontWeight: 800,
        fontSize: 12,
        cursor: 'pointer',
        boxShadow: '0 6px 20px rgba(0,0,0,0.45)',
      },
    },
    'Tap to Enable Room Audio',
  );
}

export function LiveKitRoom({
  children,
  audioVolume = 1,
  ...props
}: {
  children?: React.ReactNode;
  audioVolume?: number;
  [key: string]: unknown;
}) {
  return React.createElement(
    WebLiveKitRoom as unknown as React.ComponentType<Record<string, unknown>>,
    {
      ...props,
      style: { display: 'contents' },
    },
    React.createElement(RoomAudioRenderer, { volume: audioVolume }),
    React.createElement(WebAudioAutoUnlock),
    children,
  );
}

export function VideoTrack({
  trackRef,
  style,
  objectFit = 'cover',
  mirror,
}: {
  trackRef?: unknown;
  style?: unknown;
  objectFit?: 'cover' | 'contain';
  mirror?: boolean;
  zOrder?: number;
}) {
  const flatStyle = (StyleSheet.flatten(style as never) as Record<string, unknown>) || {};
  return React.createElement(
    WebVideoTrack as unknown as React.ComponentType<Record<string, unknown>>,
    {
      trackRef,
      style: {
        width: '100%',
        height: '100%',
        ...flatStyle,
        objectFit,
        ...(mirror ? { transform: 'scaleX(-1)' } : {}),
      },
    },
  );
}
