import { useCallback, useEffect, useRef, useState } from 'react';
import { TrackReference } from '@livekit/components-react';
import { fetchLiveKitTokenDetails } from '../../../services/api';

export type LiveKitConnectionStatus =
  | 'idle'
  | 'connecting'
  | 'connected'
  | 'reconnecting'
  | 'disconnected'
  | 'failed';

export const LIVEKIT_CONNECT_TIMEOUT_MS = 15_000;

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
        setLkStatus('failed');
        setLkError(
          err instanceof Error ? err.message : 'Unable to connect to room audio',
        );
      });

    return () => {
      active = false;
    };
  }, [roomId, roomJoined, roomError, fetchKey]);

  useEffect(() => {
    if (lkStatus !== 'connecting' && lkStatus !== 'reconnecting') return;
    const timer = setTimeout(() => {
      setLkStatus((prev) => (prev === 'connecting' || prev === 'reconnecting' ? 'failed' : prev));
      setLkError((prev) =>
        prev || 'Timed out connecting to room media. Check network and retry.',
      );
    }, LIVEKIT_CONNECT_TIMEOUT_MS);
    return () => clearTimeout(timer);
  }, [lkStatus, retryTick]);

  const retryLiveKit = useCallback(() => {
    lastFetchedKeyRef.current = null;
    setLkError(null);
    setLkStatus('connecting');
    setRetryTick((t) => t + 1);
  }, []);

  const handleRoomStateChange = useCallback(
    (status: LiveKitConnectionStatus, errorMsg?: string) => {
      setLkStatus((prev) => {
        if (status === 'disconnected' && prev === 'failed') {
          return prev;
        }
        return status;
      });
      if (status === 'failed') {
        setLkError(errorMsg || 'LiveKit media connection failed');
      } else if (status === 'disconnected') {
        setLkError((prev) => prev || errorMsg || 'Disconnected from room media');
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
    lkRetryTick: retryTick,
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
