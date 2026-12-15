import { create } from 'zustand';
import { FourWaySquad, PKBattleState, PKMode } from '../types';

const DEFAULT_FOUR_WAY: FourWaySquad[] = [
  { id: 'sq-0', name: 'Seat 1', avatar: '', score: 0 },
  { id: 'sq-1', name: 'Seat 2', avatar: '', score: 0 },
  { id: 'sq-2', name: 'Seat 3', avatar: '', score: 0 },
  { id: 'sq-3', name: 'Seat 4', avatar: '', score: 0 },
];

interface PKStore extends PKBattleState {
  startLocalPK: (mode?: PKMode, opponentName?: string, hostName?: string) => void;
  setFourWayTarget: (idx: number) => void;
  syncPK: (next: Partial<PKBattleState>) => void;
  resetPK: () => void;
}

export const usePKStore = create<PKStore>((set) => ({
  status: 'idle',
  mode: 'video',
  opponentName: 'Opponent',
  redScore: 0,
  blueScore: 0,
  fourWaySquads: DEFAULT_FOUR_WAY,
  fourWayTargetIdx: 0,
  secondsLeft: 180,
  is2xBuff: false,
  winner: null,
  startLocalPK: (mode = 'video', opponentName, hostName) =>
    set({
      status: 'running',
      mode,
      opponentName: opponentName || 'Opponent',
      redScore: 0,
      blueScore: 0,
      fourWaySquads: DEFAULT_FOUR_WAY.map((sq, idx) =>
        idx === 0 && hostName ? { ...sq, name: hostName, score: 0 } : { ...sq, score: 0 },
      ),
      fourWayTargetIdx: 0,
      secondsLeft: 180,
      is2xBuff: false,
      winner: null,
    }),
  setFourWayTarget: (idx) => {
    const safeIdx = Number.isFinite(idx) ? Math.max(0, Math.min(3, Math.floor(idx))) : 0;
    set({ fourWayTargetIdx: safeIdx });
  },
  syncPK: (next) => set((s) => ({ ...s, ...next })),
  resetPK: () =>
    set({
      status: 'idle',
      mode: 'video',
      opponentName: 'Opponent',
      redScore: 0,
      blueScore: 0,
      fourWaySquads: DEFAULT_FOUR_WAY.map((sq) => ({ ...sq, score: 0 })),
      fourWayTargetIdx: 0,
      secondsLeft: 180,
      is2xBuff: false,
      winner: null,
    }),
}));
