import { useEffect, useCallback, useState } from 'react';
import * as Haptics from 'expo-haptics';
import { getSocket } from '../../../services/socket';
import { usePKStore } from '../../../store/usePKStore';
import { notifyPkInviteApi } from '../../../services/api';
import { PKMode } from '../../../types';
import { PKWinner } from '../../../components/PenaltyWheelModal';

export function useRoomPK({
  roomId,
  roomTitle,
  isVideoRoom,
}: {
  roomId: string;
  roomTitle: string;
  hostName: string;
  isVideoRoom: boolean;
  setPenaltyWinner?: (winner: PKWinner | null) => void;
}) {
  const [pkPickerVisible, setPkPickerVisible] = useState(false);

  const {
    status: pkStatus,
    mode: pkMode,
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
    setFourWayTarget,
    setResultDismissed,
    resetPK,
  } = usePKStore();

  useEffect(() => {
    return () => {
      resetPK();
    };
  }, [roomId, resetPK]);

  const togglePK = useCallback(() => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    if (pkStatus === 'running' || pkStatus === 'countdown') {
      getSocket().emit('pk:end', { roomId });
      return;
    }
    if (pendingRequest?.status === 'requested') {
      return;
    }
    setPkPickerVisible(true);
  }, [pkStatus, pendingRequest, roomId]);

  const sendPKRequest = useCallback(
    (targetUserId: string, targetName: string, modeOverride?: PKMode) => {
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      const mode = modeOverride ?? (isVideoRoom ? 'video' : 'voice');
      getSocket().emit('pk:request', {
        roomId,
        targetUserId,
        mode,
      });
      void notifyPkInviteApi({
        roomId,
        roomTitle,
        targetName,
      });
      setPkPickerVisible(false);
    },
    [roomId, roomTitle, isVideoRoom],
  );

  const cancelPKRequest = useCallback(() => {
    if (!pendingRequest) return;
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    getSocket().emit('pk:cancel', {
      roomId,
      requestId: pendingRequest.requestId,
    });
  }, [roomId, pendingRequest]);

  const acceptPKRequest = useCallback(() => {
    if (!pendingRequest) return;
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    getSocket().emit('pk:accept', {
      roomId,
      requestId: pendingRequest.requestId,
    });
  }, [roomId, pendingRequest]);

  const rejectPKRequest = useCallback(() => {
    if (!pendingRequest) return;
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    getSocket().emit('pk:reject', {
      roomId,
      requestId: pendingRequest.requestId,
    });
  }, [roomId, pendingRequest]);

  const rematchPK = useCallback(() => {
    if (!lastOpponent) return;
    setResultDismissed(true);
    sendPKRequest(lastOpponent.id, lastOpponent.name, lastOpponent.mode);
  }, [lastOpponent, sendPKRequest, setResultDismissed]);

  const closeResultModal = useCallback(() => {
    setResultDismissed(true);
  }, [setResultDismissed]);

  return {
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
  };
}
