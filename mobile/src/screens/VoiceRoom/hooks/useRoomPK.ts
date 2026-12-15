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
  setPenaltyWinner,
}: {
  roomId: string;
  roomTitle: string;
  hostName: string;
  isVideoRoom: boolean;
  setPenaltyWinner: (winner: PKWinner | null) => void;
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
    startLocalPK,
    setFourWayTarget,
    boostFourWaySquad,
    syncPK,
    resetPK,
  } = usePKStore();

  useEffect(() => {
    if (pkStatus !== 'running') return;
    const t = setInterval(() => {
      const state = usePKStore.getState();
      if (state.status !== 'running') return;
      const nextSec = Math.max(0, state.secondsLeft - 1);
      if (nextSec === 0) {
        let w: PKWinner =
          state.redScore > state.blueScore
            ? 'red'
            : state.blueScore > state.redScore
              ? 'blue'
              : 'draw';
        if (state.mode === 'fourway') {
          const sorted = [...state.fourWaySquads].sort((a, b) => b.score - a.score);
          w = sorted[0]?.id === 'sq-0' ? 'red' : 'blue';
        }
        state.syncPK({ status: 'finished', secondsLeft: 0, winner: w });
        setPenaltyWinner(w);
      } else {
        const opponentBoost = nextSec % 6 === 0 ? (nextSec <= 30 ? 80 : 40) : 0;
        const nextFourWay =
          nextSec % 5 === 0
            ? state.fourWaySquads.map((sq, idx) =>
                idx === 0
                  ? sq
                  : {
                      ...sq,
                      score: sq.score + (idx === 1 ? 35 : 25) * (nextSec <= 30 ? 2 : 1),
                    },
              )
            : state.fourWaySquads;
        state.syncPK({
          secondsLeft: nextSec,
          is2xBuff: nextSec <= 30,
          blueScore: state.blueScore + opponentBoost,
          fourWaySquads: nextFourWay,
        });
      }
    }, 1000);
    return () => clearInterval(t);
  }, [pkStatus, setPenaltyWinner]);

  const togglePK = useCallback(() => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    if (pkStatus === 'running') {
      getSocket().emit('pk:end', { roomId });
      resetPK();
      return;
    }
    const mode = isVideoRoom ? 'video' : 'voice';
    startLocalPK(mode, undefined, hostName);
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
  }, [pkStatus, roomId, roomTitle, hostName, isVideoRoom, resetPK, startLocalPK]);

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
    boostFourWaySquad,
    togglePK,
  };
}
