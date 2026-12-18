import { isUuid, supabase } from '../../lib/supabase';
import { RoomListener, roomHostIds, roomSeats } from '../../lib/state';
import {
  RedisBackend,
  defaultRedisBackend,
  getHostIdRedis,
  getListenersRedis,
  setHostIdRedis,
  setListenersRedis,
} from '../redis';
import { withRoomLock } from './roomLock';
import type { RoomAccessResult, RoomDbClient } from './types';

export async function isPairBlocked(
  userA: string,
  userB: string,
  db: RoomDbClient = supabase,
): Promise<boolean> {
  if (!db || !isUuid(userA) || !isUuid(userB) || userA === userB) return false;
  try {
    const [{ data: b1 }, { data: b2 }] = await Promise.all([
      db
        .from('blocked_users')
        .select('blocker_id')
        .eq('blocker_id', userA)
        .eq('blocked_id', userB)
        .maybeSingle(),
      db
        .from('blocked_users')
        .select('blocker_id')
        .eq('blocker_id', userB)
        .eq('blocked_id', userA)
        .maybeSingle(),
    ]);
    return Boolean(b1 || b2);
  } catch {
    return false;
  }
}

async function hasMutualFollow(
  userA: string,
  userB: string,
  db: RoomDbClient,
): Promise<boolean> {
  if (!db || !isUuid(userA) || !isUuid(userB)) return false;
  try {
    const [{ data: f1 }, { data: f2 }] = await Promise.all([
      db
        .from('follows')
        .select('follower_id')
        .eq('follower_id', userA)
        .eq('target_user_id', userB)
        .maybeSingle(),
      db
        .from('follows')
        .select('follower_id')
        .eq('follower_id', userB)
        .eq('target_user_id', userA)
        .maybeSingle(),
    ]);
    return Boolean(f1 && f2);
  } catch {
    return false;
  }
}

export function isValidRoomId(roomId: unknown): roomId is string {
  return (
    typeof roomId === 'string' &&
    roomId.length > 0 &&
    roomId.length <= 120 &&
    /^[a-zA-Z0-9_-]+$/.test(roomId)
  );
}

/**
 * Strict host check — fails closed if host ID is missing or mismatched.
 */
export function isRoomHost(roomId: string, userId: string): boolean {
  if (!roomId || !userId) return false;
  const hostId = roomHostIds.get(roomId);
  return Boolean(hostId && hostId === userId);
}

export async function verifyRoomHost(
  roomId: string,
  userId: string,
  db: RoomDbClient = supabase,
  redisBackend: RedisBackend = defaultRedisBackend,
): Promise<boolean> {
  if (!roomId || !userId) return false;

  const memHost = roomHostIds.get(roomId);
  if (memHost) {
    return memHost === userId;
  }

  try {
    const redisHost = await getHostIdRedis(roomId, redisBackend);
    if (redisHost) {
      return redisHost === userId;
    }
  } catch {
    // Fall through to DB lookup when available
  }

  if (!db) return false;
  try {
    const { data, error } = await db
      .from('rooms')
      .select('id, host_id, is_live')
      .eq('id', roomId)
      .maybeSingle();
    if (error || !data || !data.is_live || !data.host_id) {
      return false;
    }
    const hostId = String(data.host_id);
    await setHostIdRedis(roomId, hostId, redisBackend).catch(() => {
      roomHostIds.set(roomId, hostId);
    });
    return hostId === userId;
  } catch {
    return false;
  }
}

export async function verifyLiveRoomAccess(
  roomId: string,
  userId: string,
  db: RoomDbClient = supabase,
  redisBackend: RedisBackend = defaultRedisBackend,
): Promise<RoomAccessResult> {
  if (!isValidRoomId(roomId)) {
    return { ok: false, code: 'INVALID_ROOM_ID', message: 'Invalid room ID', status: 400 };
  }
  if (!userId) {
    return { ok: false, code: 'UNAUTHORIZED', message: 'Authentication required', status: 401 };
  }

  if (db) {
    const { data: roomRow, error } = await db
      .from('rooms')
      .select('id, host_id, is_live, is_family_only, max_seats, theme_id')
      .eq('id', roomId)
      .maybeSingle();

    if (error) {
      return { ok: false, code: 'ROOM_LOOKUP_FAILED', message: 'Failed to verify room', status: 503 };
    }
    if (!roomRow) {
      return { ok: false, code: 'ROOM_NOT_FOUND', message: 'Room does not exist', status: 404 };
    }
    if (!roomRow.is_live) {
      return { ok: false, code: 'ROOM_ENDED', message: 'Room is no longer live', status: 403 };
    }

    const hostId = roomRow.host_id ? String(roomRow.host_id) : '';
    if (!hostId) {
      return { ok: false, code: 'ROOM_UNOWNED', message: 'Room has no verified host', status: 403 };
    }

    if (await isPairBlocked(userId, hostId, db)) {
      return { ok: false, code: 'BLOCKED', message: 'You cannot join this room', status: 403 };
    }

    if (roomRow.is_family_only && hostId !== userId) {
      const allowed = await hasMutualFollow(userId, hostId, db);
      if (!allowed) {
        return {
          ok: false,
          code: 'FAMILY_ONLY',
          message: 'This room is restricted to family/circle members',
          status: 403,
        };
      }
    }

    await setHostIdRedis(roomId, hostId, redisBackend).catch(() => {
      roomHostIds.set(roomId, hostId);
    });
    return {
      ok: true,
      room: {
        id: String(roomRow.id),
        host_id: hostId,
        is_live: true,
        is_family_only: Boolean(roomRow.is_family_only),
        max_seats: typeof roomRow.max_seats === 'number' ? roomRow.max_seats : 12,
        theme_id: roomRow.theme_id ? String(roomRow.theme_id) : null,
      },
    };
  }

  const knownHost = await getHostIdRedis(roomId, redisBackend);
  if (!knownHost) {
    return { ok: false, code: 'ROOM_NOT_FOUND', message: 'Room does not exist', status: 404 };
  }
  return {
    ok: true,
    room: {
      id: roomId,
      host_id: knownHost,
      is_live: true,
      max_seats: roomSeats.get(roomId)?.length ?? 12,
    },
  };
}

export async function addRoomListener(
  roomId: string,
  listener: RoomListener,
  redisBackend: RedisBackend = defaultRedisBackend,
): Promise<RoomListener[]> {
  return withRoomLock(
    roomId,
    async () => {
      const current = (await getListenersRedis(roomId, redisBackend)) ?? [];
      const next = current.filter((l) => l.userId !== listener.userId);
      next.push(listener);
      await setListenersRedis(roomId, next, redisBackend);
      return next;
    },
    redisBackend,
    { allowInProcessOnly: true },
  );
}

export async function removeRoomListener(
  roomId: string,
  userId: string,
  redisBackend: RedisBackend = defaultRedisBackend,
): Promise<RoomListener[]> {
  return withRoomLock(
    roomId,
    async () => {
      const current = (await getListenersRedis(roomId, redisBackend)) ?? [];
      const next = current.filter((l) => l.userId !== userId);
      await setListenersRedis(roomId, next, redisBackend);
      return next;
    },
    redisBackend,
    { allowInProcessOnly: true },
  );
}
