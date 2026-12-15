import React, { memo } from 'react';
import CachedImage from '../../../components/CachedImage';
import { VideoTrack } from '../../../services/livekit';

export interface CameraTrackRef {
  participant: {
    identity: string;
    isLocal: boolean;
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
}

export const LiveVideoTile = memo(function LiveVideoTile({
  fallbackUri,
  camOn,
  style,
  cameraTracks,
  participantId,
  isLocalSeat,
  fallbackRemote,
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

  const canRenderTrack = Boolean(matchedTrack && (!isLocalSeat || camOn));

  if (canRenderTrack && matchedTrack) {
    return <VideoTrack trackRef={matchedTrack as any} style={style} objectFit="cover" />;
  }

  return <CachedImage source={fallbackUri} style={style} contentFit="cover" />;
});

export default LiveVideoTile;
