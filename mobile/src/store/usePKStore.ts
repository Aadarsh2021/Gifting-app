import { create } from 'zustand';
import { FourWaySquad, PKBattleState, PKMode } from '../types';

const OPPONENTS = ['Kabir [VIP 5]', 'Simran [Queen]', 'Vikram [Pro]', 'Meera [Star]'];

const DEFAULT_FOUR_WAY: FourWaySquad[] = [
  { id: 'sq-0', name: 'DJ Sir', avatar: 'https://i.pravatar.cc/150?u=indigo-you', score: 220 },
  { id: 'sq-1', name: 'Kabir', avatar: 'https://i.pravatar.cc/150?u=indigo-kabir', score: 185 },
  { id: 'sq-2', name: 'Simran', avatar: 'https://i.pravatar.cc/150?u=indigo-simran', score: 160 },
  { id: 'sq-3', name: 'Riya', avatar: 'https://i.pravatar.cc/150?u=indigo-riya', score: 140 },
];

interface PKStore extends PKBattleState {
  startLocalPK: (mode?: PKMode, opponentName?: string, hostName?: string) => void;
  setFourWayTarget: (idx: number) => void;
  boostFourWaySquad: (idx: number, delta: number) => void;
  syncPK: (next: Partial<PKBattleState>) => void;
  resetPK: () => void;
}

export const usePKStore = create<PKStore>((set) => ({
  status: 'idle',
  mode: 'video',
  opponentName: 'Kabir [VIP 5]',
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
      opponentName: opponentName || OPPONENTS[Math.floor(Math.random() * OPPONENTS.length)],
      redScore: 150,
      blueScore: 120,
      fourWaySquads: DEFAULT_FOUR_WAY.map((sq, idx) =>
        idx === 0 ? { ...sq, name: hostName || sq.name } : { ...sq },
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
  boostFourWaySquad: (idx, delta) => {
    if (!Number.isFinite(delta) || delta <= 0 || idx < 0 || idx > 3) return;
    set((s) => ({
      fourWaySquads: s.fourWaySquads.map((sq, i) =>
        i === idx ? { ...sq, score: sq.score + delta } : sq,
      ),
    }));
  },
  syncPK: (next) => set((s) => ({ ...s, ...next })),
  resetPK: () =>
    set({
      status: 'idle',
      mode: 'video',
      opponentName: 'Kabir [VIP 5]',
      redScore: 0,
      blueScore: 0,
      fourWaySquads: DEFAULT_FOUR_WAY.map((sq) => ({ ...sq })),
      fourWayTargetIdx: 0,
      secondsLeft: 180,
      is2xBuff: false,
      winner: null,
    }),
}));
