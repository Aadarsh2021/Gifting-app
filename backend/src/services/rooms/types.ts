import { config } from '../../config/env';
import { supabase } from '../../lib/supabase';
import type { RoomSeat } from '../../lib/state';

export type RoomDbClient = typeof supabase;

export interface VerifiedRoomRecord {
  id: string;
  host_id: string;
  is_live: boolean;
  is_family_only?: boolean;
  max_seats?: number;
  theme_id?: string | null;
}

export type RoomAccessResult =
  | { ok: true; room: VerifiedRoomRecord }
  | { ok: false; code: string; message: string; status: number };

export type SeatMutationResult =
  | {
      ok: true;
      seats: RoomSeat[];
      seat: RoomSeat;
      changed: boolean;
      previousUserId?: string;
      fromSeatNo?: number;
      cacheSynced?: boolean;
      effectiveAction?: 'lock' | 'unlock';
    }
  | {
      ok: false;
      code: string;
      message: string;
      seats?: RoomSeat[];
    };

export interface RoomLockOptions {
  leaseMs?: number;
  renewIntervalMs?: number;
  acquireTimeoutMs?: number;
  retryDelayMs?: number;
  allowInProcessOnly?: boolean;
}

export interface RoomLockContext {
  lockToken: string | null;
  signal: AbortSignal;
  isHeld(): boolean;
  assertHeld(): void;
  markCommitted(): void;
}

export const reconciliationPending = new Set<string>();

export function assertDurableDbConfigured(db: RoomDbClient): void {
  if ((process.env.NODE_ENV || config.nodeEnv) === 'production' && !db) {
    throw new Error('Authoritative database client is required in production');
  }
}
