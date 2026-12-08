import { create } from 'zustand';
import { PKBattleState } from '../types';

interface PKStore extends PKBattleState {
  startLocalPK: () => void;
  syncPK: (next: Partial<PKBattleState>) => void;
  resetPK: () => void;
}

export const usePKStore = create<PKStore>((set) => ({
  status: 'idle',
  redScore: 0,
  blueScore: 0,
  secondsLeft: 180,
  is2xBuff: false,
  winner: null,
  startLocalPK: () =>
    set({
      status: 'running',
      redScore: 120,
      blueScore: 95,
      secondsLeft: 180,
      is2xBuff: false,
      winner: null,
    }),
  syncPK: (next) => set((s) => ({ ...s, ...next })),
  resetPK: () =>
    set({
      status: 'idle',
      redScore: 0,
      blueScore: 0,
      secondsLeft: 180,
      is2xBuff: false,
      winner: null,
    }),
}));
