export interface SeatInfo {
  seatNo: number;
  userId: string;
  userName: string;
  avatar: string;
  locked: boolean;
  muted: boolean;
  speaking: boolean;
  coinsEarned: number;
}

export interface FloatingParticle {
  id: string;
  emoji: string;
  offsetX: number;
}

export interface ProgramItem {
  id: string;
  label: string;
  votes: number;
}
