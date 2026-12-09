import { create } from 'zustand';
import { PKBattleState } from '../types';

const OPPONENTS = ['Kabir [VIP 5]', 'Simran [Queen]', 'Vikram [Pro]', 'Meera [Star]'];

interface PKStore extends PKBattleState {
  startLocalPK: (mode?: 'voice' | 'video', opponentName?: string) => void;
  syncPK: (next: Partial<PKBattleState>) => void;
  resetPK: () => void;
}

export const usePKStore = create<PKStore>((set) => ({
  status: 'idle',
  mode: 'video',
  opponentName: 'Kabir [VIP 5]',
  redScore: 0,
  blueScore: 0,
  secondsLeft: 180,
  is2xBuff: false,
  winner: null,
  startLocalPK: (mode = 'video', opponentName) =>
    set({
      status: 'running',
      mode,
      opponentName: opponentName || OPPONENTS[Math.floor(Math.random() * OPPONENTS.length)],
      redScore: 150,
      blueScore: 120,
      secondsLeft: 180,
      is2xBuff: false,
      winner: null,
    }),
  syncPK: (next) => set((s) => ({ ...s, ...next })),
  resetPK: () =>
    set({
      status: 'idle',
      mode: 'video',
      opponentName: 'Kabir [VIP 5]',
      redScore: 0,
      blueScore: 0,
      secondsLeft: 180,
      is2xBuff: false,
      winner: null,
    }),
}));
