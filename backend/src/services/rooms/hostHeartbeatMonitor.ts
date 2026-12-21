import { Server } from 'socket.io';
import { logger } from '../../lib/logger';
import { supabase } from '../../lib/supabase';
import { LiveKitRoomService } from '../livekit';
import { RedisBackend, defaultRedisBackend } from '../redis';
import { endRoomAuthoritative } from './roomCleanup';
import { RoomDbClient } from './types';

export const HOST_HEARTBEAT_INTERVAL_MS = 30_000;
export const STALE_HOST_HEARTBEAT_THRESHOLD_MS = 120_000;
export const STALE_HOST_SWEEP_INTERVAL_MS = 30_000;

export interface StaleHostSweepOptions {
  io?: Server;
  db?: RoomDbClient;
  redisBackend?: RedisBackend;
  livekitService?: LiveKitRoomService | null;
  nowMs?: number;
  thresholdMs?: number;
}

export interface StaleHostSweepResult {
  checked: number;
  endedRoomIds: string[];
  skippedActiveSocket: number;
  skippedWithinGrace: number;
  errors: Array<{ roomId: string; message: string }>;
}

interface LiveRoomRow {
  id?: string | null;
  host_id?: string | null;
  created_at?: string | null;
}

interface HostHeartbeatRow {
  id?: string | null;
  last_host_heartbeat_at?: string | null;
}

function parseTimestampMs(value?: string | null): number | null {
  if (!value) return null;
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : null;
}

/**
 * Checks live rooms and safely ends rooms whose host has no active socket
 * connection and whose last heartbeat (or room creation time if no heartbeat
 * has arrived yet) is older than thresholdMs.
 */
export async function sweepStaleHostRooms(
  options: StaleHostSweepOptions = {},
): Promise<StaleHostSweepResult> {
  const db = options.db !== undefined ? options.db : supabase;
  const io = options.io;
  const redisBackend = options.redisBackend ?? defaultRedisBackend;
  const livekitService = options.livekitService;
  const nowMs = options.nowMs ?? Date.now();
  const thresholdMs = Math.max(
    HOST_HEARTBEAT_INTERVAL_MS,
    options.thresholdMs ?? STALE_HOST_HEARTBEAT_THRESHOLD_MS,
  );

  const result: StaleHostSweepResult = {
    checked: 0,
    endedRoomIds: [],
    skippedActiveSocket: 0,
    skippedWithinGrace: 0,
    errors: [],
  };

  if (!db) return result;

  const { data: liveRooms, error: roomsError } = await db
    .from('rooms')
    .select('id, host_id, created_at')
    .eq('is_live', true);

  if (roomsError) {
    throw new Error(roomsError.message || 'Failed to query live rooms for stale host sweep');
  }

  const rooms = (liveRooms || []) as LiveRoomRow[];
  result.checked = rooms.length;
  if (rooms.length === 0) return result;

  const hostIds = Array.from(
    new Set(rooms.map((room) => (room.host_id ? String(room.host_id) : '')).filter(Boolean)),
  );
  const heartbeatsByHost = new Map<string, number>();

  if (hostIds.length > 0) {
    const { data: hostRows, error: hostsError } = await db
      .from('users')
      .select('id, last_host_heartbeat_at')
      .in('id', hostIds);

    if (hostsError) {
      throw new Error(hostsError.message || 'Failed to query host heartbeat timestamps');
    }

    for (const row of (hostRows || []) as HostHeartbeatRow[]) {
      const hostId = row.id ? String(row.id) : '';
      const ts = parseTimestampMs(row.last_host_heartbeat_at);
      if (hostId && ts !== null) {
        heartbeatsByHost.set(hostId, ts);
      }
    }
  }

  for (const room of rooms) {
    const roomId = room.id ? String(room.id) : '';
    const hostId = room.host_id ? String(room.host_id) : '';
    if (!roomId || !hostId) continue;

    // Never terminate a room while the host still holds an active socket session.
    const activeSocketCount = io?.sockets?.adapter?.rooms?.get(`user:${hostId}`)?.size ?? 0;
    if (activeSocketCount > 0) {
      result.skippedActiveSocket += 1;
      continue;
    }

    const createdAtMs = parseTimestampMs(room.created_at);
    const heartbeatMs = heartbeatsByHost.get(hostId) ?? null;

    // Allow newly created rooms a full grace period before requiring a heartbeat.
    const lastActivityMs =
      heartbeatMs !== null && createdAtMs !== null
        ? Math.max(heartbeatMs, createdAtMs)
        : heartbeatMs ?? createdAtMs;

    if (lastActivityMs === null || nowMs - lastActivityMs <= thresholdMs) {
      result.skippedWithinGrace += 1;
      continue;
    }

    try {
      await endRoomAuthoritative(roomId, io, db, redisBackend, livekitService);
      result.endedRoomIds.push(roomId);
      logger.info('room', 'stale_host_room_ended', {
        roomId,
        hostId,
        staleMs: nowMs - lastActivityMs,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      result.errors.push({ roomId, message });
      logger.error('room', 'stale_host_room_cleanup_failed', { roomId, hostId, error: err });
    }
  }

  return result;
}

export function startHostHeartbeatSweep(
  io: Server,
  intervalMs: number = STALE_HOST_SWEEP_INTERVAL_MS,
): NodeJS.Timeout {
  let running = false;
  const timer = setInterval(() => {
    if (running) return;
    running = true;
    void sweepStaleHostRooms({ io })
      .catch((err) => {
        logger.error('room', 'stale_host_sweep_failed', { error: err }, {
          throttleKey: 'stale_host_sweep_failed',
          throttleMs: 60_000,
        });
      })
      .finally(() => {
        running = false;
      });
  }, intervalMs);
  timer.unref?.();
  return timer;
}
