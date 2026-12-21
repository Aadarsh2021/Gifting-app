import React from 'react';
import { LiveKitRoom as NativeLiveKitRoom } from '@livekit/react-native';
import { LogLevel, setLogLevel } from 'livekit-client';

/**
 * Suppresses high-volume LiveKit INFO and rn-webrtc DEBUG logs in Metro/device consoles
 * while preserving warnings and errors so real issues stay visible.
 */
export function configureLiveKitLogging(): void {
  try {
    setLogLevel(LogLevel.warn);
  } catch {
    // Ignore if LiveKit logger is unavailable
  }
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const debugLib = require('debug') as { disable?: () => void };
    if (typeof debugLib?.disable === 'function') {
      debugLib.disable();
    }
  } catch {
    // Ignore if debug module is unavailable
  }
}

export {
  registerGlobals,
  AudioSession,
  AndroidAudioTypePresets,
  useLocalParticipant,
  VideoTrack,
  useTracks,
  useRoomContext,
} from '@livekit/react-native';

export function LiveKitRoom({
  audioVolume: _audioVolume,
  ...props
}: React.ComponentProps<typeof NativeLiveKitRoom> & { audioVolume?: number }) {
  return React.createElement(NativeLiveKitRoom, props);
}
