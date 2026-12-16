import { useCallback, useEffect, useRef, useState } from 'react';
import { TrackReference } from '@livekit/components-react';
import { fetchLiveKitTokenDetails } from '../../../services/api';

export type LiveKitConnectionStatus =
  | 'idle'
  | 'connecting'
  | 'connected'
  | 'reconnecting'
  | 'error';

export function useLiveKitRoom({
  roomId,
  roomJoined,
  roomError,
  isHost,
  mySeatNo,
}: {
  roomId: string;
  participantId: string;
  userName: string;
  roomJoined: boolean;
  roomError: string | null;
  isHost: boolean;
  mySeatNo: number | null;
}) {
  const [lkToken, setLkToken] = useState<string | null>(null);
  const [lkCanPublish, setLkCanPublish] = useState(false);
  const [lkStatus, setLkStatus] = useState<LiveKitConnectionStatus>('idle');
  const [lkError, setLkError] = useState<string | null>(null);
  const [retryTick, setRetryTick] = useState(0);
  const lastFetchedKeyRef = useRef<string | null>(null);

  const [speakerOn, setSpeakerOn] = useState(true);
  const [aiNoiseCancel, setAiNoiseCancel] = useState(true);
  const [camOn, setCamOn] = useState(true);
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('user');
  const [cameraTracks, setCameraTracks] = useState<TrackReference[]>([]);
  const [activeSpeakerIds, setActiveSpeakerIds] = useState<Set<string>>(() => new Set());

  const toggleCameraFacing = useCallback(() => {
    setFacingMode((prev) => (prev === 'user' ? 'environment' : 'user'));
  }, []);

  useEffect(() => {
    lastFetchedKeyRef.current = null;
    setLkToken(null);
    setLkCanPublish(false);
    setLkStatus('idle');
    setLkError(null);
  }, [roomId]);

  const desiredPublish = isHost || mySeatNo !== null;
  const fetchKey = `${roomId}:${desiredPublish}:${retryTick}`;

  useEffect(() => {
    if (!roomJoined || roomError) return;
    if (lastFetchedKeyRef.current === fetchKey) return;
    lastFetchedKeyRef.current = fetchKey;

    let active = true;
    setLkStatus('connecting');
    setLkError(null);

    fetchLiveKitTokenDetails(roomId)
      .then((res) => {
        if (!active) return;
        setLkToken(res.token);
        setLkCanPublish(res.canPublish);
      })
      .catch((err) => {
        if (!active) return;
        setLkStatus('error');
        setLkError(
          err instanceof Error ? err.message : 'Unable to connect to room audio',
        );
      });

    return () => {
      active = false;
    };
  }, [roomId, roomJoined, roomError, fetchKey]);

  const retryLiveKit = useCallback(() => {
    lastFetchedKeyRef.current = null;
    setRetryTick((t) => t + 1);
  }, []);

  const handleRoomStateChange = useCallback(
    (status: LiveKitConnectionStatus, errorMsg?: string) => {
      setLkStatus(status);
      if (status === 'error') {
        setLkError(errorMsg || 'LiveKit audio connection failed');
      } else if (status === 'connected') {
        setLkError(null);
      }
    },
    [],
  );

  return {
    lkToken,
    lkCanPublish,
    lkStatus,
    lkError,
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
  };
}
