import { useEffect, useCallback } from 'react';
import * as Haptics from 'expo-haptics';
import { getSocket } from '../../../services/socket';
import { usePKStore } from '../../../store/usePKStore';
import { notifyPkInviteApi } from '../../../services/api';
import { PKWinner } from '../../../components/PenaltyWheelModal';

export function useRoomPK({
  roomId,
  roomTitle,
  hostName,
  isVideoRoom,
}: {
  roomId: string;
  roomTitle: string;
  hostName: string;
  isVideoRoom: boolean;
  setPenaltyWinner?: (winner: PKWinner | null) => void;
}) {
  const {
    status: pkStatus,
    mode: pkMode,
    opponentName,
    redScore,
    blueScore,
    fourWaySquads,
    fourWayTargetIdx,
    secondsLeft,
    is2xBuff,
    setFourWayTarget,
    resetPK,
  } = usePKStore();

  useEffect(() => {
    return () => {
      resetPK();
    };
  }, [roomId, resetPK]);

  useEffect(() => {
    if (pkStatus !== 'running') return;
    const t = setInterval(() => {
      const state = usePKStore.getState();
      if (state.status !== 'running') return;
      const nextSec = Math.max(0, state.secondsLeft - 1);
      state.syncPK({
        secondsLeft: nextSec,
        is2xBuff: nextSec <= 30,
      });
    }, 1000);
    return () => clearInterval(t);
  }, [pkStatus]);

  const togglePK = useCallback(() => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    if (pkStatus === 'running') {
      getSocket().emit('pk:end', { roomId });
      resetPK();
      return;
    }
    const mode = isVideoRoom ? 'video' : 'voice';
    getSocket().emit('pk:start', {
      roomId,
      mode,
      opponentName: hostName,
    });
    void notifyPkInviteApi({
      roomId,
      roomTitle,
      targetName: hostName,
    });
  }, [pkStatus, roomId, roomTitle, hostName, isVideoRoom, resetPK]);

  return {
    pkStatus,
    pkMode,
    opponentName,
    redScore,
    blueScore,
    fourWaySquads,
    fourWayTargetIdx,
    secondsLeft,
    is2xBuff,
    setFourWayTarget,
    togglePK,
  };
}
