import { create } from 'zustand';
import { FourWaySquad, PKBattleState, PKOpponentSummary, PKRequestState } from '../types';

const DEFAULT_FOUR_WAY: FourWaySquad[] = [
  { id: 'sq-0', name: 'Seat 1', avatar: '', score: 0 },
  { id: 'sq-1', name: 'Seat 2', avatar: '', score: 0 },
  { id: 'sq-2', name: 'Seat 3', avatar: '', score: 0 },
  { id: 'sq-3', name: 'Seat 4', avatar: '', score: 0 },
];

interface PKStore extends PKBattleState {
  setFourWayTarget: (idx: number) => void;
  setPendingRequest: (req: PKRequestState | null) => void;
  setLastOpponent: (opponent: PKOpponentSummary | null) => void;
  setResultDismissed: (dismissed: boolean) => void;
  syncPK: (next: Partial<PKBattleState>) => void;
  resetPK: () => void;
}

export const usePKStore = create<PKStore>((set) => ({
  status: 'idle',
  mode: 'video',
  challengerId: undefined,
  challengerName: undefined,
  opponentId: undefined,
  opponentName: 'Opponent',
  opponentAvatar: undefined,
  redScore: 0,
  blueScore: 0,
  fourWaySquads: DEFAULT_FOUR_WAY,
  fourWayTargetIdx: 0,
  supporters: { red: [], blue: [] },
  lastScoreEvent: null,
  countdownSeconds: 0,
  secondsLeft: 300,
  is2xBuff: false,
  winner: null,
  pendingRequest: null,
  lastOpponent: null,
  resultDismissed: true,
  setFourWayTarget: (idx) => {
    const safeIdx = Number.isFinite(idx) ? Math.max(0, Math.min(3, Math.floor(idx))) : 0;
    set({ fourWayTargetIdx: safeIdx });
  },
  setPendingRequest: (pendingRequest) => set({ pendingRequest }),
  setLastOpponent: (lastOpponent) => set({ lastOpponent }),
  setResultDismissed: (resultDismissed) => set({ resultDismissed }),
  syncPK: (next) => set((s) => ({ ...s, ...next })),
  resetPK: () =>
    set({
      status: 'idle',
      mode: 'video',
      challengerId: undefined,
      challengerName: undefined,
      opponentId: undefined,
      opponentName: 'Opponent',
      opponentAvatar: undefined,
      redScore: 0,
      blueScore: 0,
      fourWaySquads: DEFAULT_FOUR_WAY.map((sq) => ({ ...sq, score: 0 })),
      fourWayTargetIdx: 0,
      supporters: { red: [], blue: [] },
      lastScoreEvent: null,
      countdownSeconds: 0,
      secondsLeft: 300,
      is2xBuff: false,
      winner: null,
      pendingRequest: null,
      lastOpponent: null,
      resultDismissed: true,
    }),
}));
