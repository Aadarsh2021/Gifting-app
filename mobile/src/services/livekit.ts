import React from 'react';
import { LiveKitRoom as NativeLiveKitRoom } from '@livekit/react-native';

export {
  registerGlobals,
  AudioSession,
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
