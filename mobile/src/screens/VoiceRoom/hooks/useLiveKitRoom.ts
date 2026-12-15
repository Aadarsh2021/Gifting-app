import { useEffect, useState } from 'react';
import { TrackReference } from '@livekit/components-react';
import { fetchLiveKitToken } from '../../../services/api';

export function useLiveKitRoom({
  roomId,
  participantId,
  userName,
}: {
  roomId: string;
  participantId: string;
  userName: string;
}) {
  const [lkToken, setLkToken] = useState<string | null>(null);
  const [micMuted, setMicMuted] = useState(false);
  const [speakerOn, setSpeakerOn] = useState(true);
  const [aiNoiseCancel, setAiNoiseCancel] = useState(true);
  const [camOn, setCamOn] = useState(true);
  const [cameraTracks, setCameraTracks] = useState<TrackReference[]>([]);

  useEffect(() => {
    let active = true;
    if (!lkToken) {
      fetchLiveKitToken({
        roomId,
        userId: participantId,
        userName,
        canPublish: true,
      })
        .then((token) => {
          if (active) setLkToken(token);
        })
        .catch((err) => {
          console.warn('LiveKit token fetch failed (Ensure backend is running on port 4000):', err);
        });
    }
    return () => {
      active = false;
    };
  }, [roomId, participantId, userName, lkToken]);

  return {
    lkToken,
    micMuted,
    setMicMuted,
    speakerOn,
    setSpeakerOn,
    aiNoiseCancel,
    setAiNoiseCancel,
    camOn,
    setCamOn,
    cameraTracks,
    setCameraTracks,
  };
}
