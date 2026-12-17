import React, { memo } from 'react';
import { StyleSheet } from 'react-native';
import CachedImage from '../../../components/CachedImage';
import { VideoTrack } from '../../../services/livekit';

export interface CameraTrackRef {
  participant: {
    identity: string;
    isLocal: boolean;
  };
  publication?: {
    trackSid?: string;
    isMuted?: boolean;
  };
}

interface LiveVideoTileProps {
  fallbackUri: string;
  camOn: boolean;
  style: any;
  cameraTracks: CameraTrackRef[];
  participantId?: string;
  isLocalSeat?: boolean;
  fallbackRemote?: boolean;
  mirror?: boolean;
}

export const LiveVideoTile = memo(function LiveVideoTile({
  fallbackUri,
  camOn,
  style,
  cameraTracks,
  participantId,
  isLocalSeat,
  fallbackRemote,
  mirror = false,
}: LiveVideoTileProps) {
  const matchedTrack =
    cameraTracks.find((t) =>
      isLocalSeat
        ? t.participant.isLocal
        : participantId
          ? t.participant.identity === participantId
          : false,
    ) ??
    (fallbackRemote ? cameraTracks.find((t) => !t.participant.isLocal) : undefined);

  const isTrackMuted = Boolean(matchedTrack?.publication?.isMuted);
  const canRenderTrack = Boolean(matchedTrack && !isTrackMuted && (!isLocalSeat || camOn));
  const trackKey =
    matchedTrack?.publication?.trackSid ??
    matchedTrack?.participant.identity ??
    participantId ??
    'empty';

  if (canRenderTrack && matchedTrack) {
    return (
      <VideoTrack
        key={trackKey}
        trackRef={matchedTrack as any}
        style={StyleSheet.flatten([style, mirror ? { transform: [{ scaleX: -1 }] } : undefined])}
        objectFit="cover"
        zOrder={0}
      />
    );
  }

  return <CachedImage source={fallbackUri} style={style} contentFit="cover" />;
});

export default LiveVideoTile;
