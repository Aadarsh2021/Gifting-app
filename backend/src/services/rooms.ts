import crypto from 'node:crypto';
import { Server } from 'socket.io';
import { isUuid, supabase } from '../lib/supabase';
import {
  RoomListener,
  RoomSeat,
  SeatInvite,
  deletingUserIds,
  micRequestsByRoom,
  pendingHostDisconnectTimers,
  pkSessions,
  roomHostIds,
  roomListeners,
  roomSeats,
  seatInvites,
} from '../lib/state';
import {
  LiveKitRoomService,
  deleteLiveKitRoom,
  removeLiveKitParticipant,
} from './livekit';
import {
  RedisBackend,
  RedisUnavailableError,
  defaultRedisBackend,
  deleteRoomRedis,
  deleteSeatInviteRedis,
  getHostIdRedis,
  getListenersRedis,
  getMicQRedis,
  getSeatInviteRedis,
  getSeatsRedis,
  setHostIdRedis,
  setListenersRedis,
  setMicQRedis,
  setSeatInviteRedis,
  setSeatsRedis,
} from './redis';

/**
 * Authoritative State Architecture:
 * - PostgreSQL (`public.rooms`, `public.room_seats`, `public.pk_sessions`) is the single
 *   authoritative durable source of truth whenever `db` is configured.
 * - Redis provides lease-renewed distributed coordination (`lock:room:<roomId>`) and
 *   read-through caching (`seats:<roomId>`, `host:<roomId>`, `listeners:<roomId>`, etc.).
 * - All durable seat mutations commit to PostgreSQL BEFORE updating Redis/memory caches.
 *   Cache write failures evict stale keys and mark rooms in `reconciliationPending` so
 *   subsequent reads reconcile directly from PostgreSQL.
 */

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
      cacheSynced?: boolean;
    }
  | {
      ok: false;
      code: string;
      message: string;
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

const inProcessRoomLocks = new Map<string, Promise<void>>();
export const reconciliationPending = new Set<string>();

function isRpcMissingError(error: { code?: string; message?: string } | null | undefined): boolean {
  if (!error) return false;
  if (error.code === '42883' || error.code === 'PGRST202') return true;
  const msg = String(error.message || '');
  return /mutate_room_seat_atomic/i.test(msg) && /(does not exist|could not find|not found)/i.test(msg);
}

function assertDurableDbConfigured(db: RoomDbClient): void {
  if (process.env.NODE_ENV === 'production' && !db) {
    throw new Error('Authoritative database client is required in production');
  }
}

export async function withRoomLock<T>(
  roomId: string,
  fn: (ctx: RoomLockContext) => Promise<T>,
  redisBackend: RedisBackend = defaultRedisBackend,
  lockOpts: RoomLockOptions = {},
): Promise<T> {
  const prev = inProcessRoomLocks.get(roomId) ?? Promise.resolve();
  let releaseInProcess!: () => void;
  const gate = new Promise<void>((resolve) => {
    releaseInProcess = resolve;
  });
  const chained = prev.then(() => gate);
  inProcessRoomLocks.set(roomId, chained);

  await prev;

  let lockToken: string | null = null;
  let acquired = false;
  let released = false;
  let committed = false;
  let lostError: Error | null = null;
  let renewTimer: ReturnType<typeof setInterval> | null = null;
  let inFlightRenew: Promise<void> | null = null;
  const abortController = new AbortController();
  const lockKey = `lock:room:${roomId}`;

  try {
    if (!redisBackend.isConnected()) {
      if (!lockOpts.allowInProcessOnly) {
        throw new RedisUnavailableError('Distributed room lock unavailable: Redis is disconnected');
      }
      const inProcCtx: RoomLockContext = {
        lockToken: null,
        signal: abortController.signal,
        isHeld: () => !released && !lostError,
        assertHeld: () => {
          if (lostError) throw lostError;
        },
        markCommitted: () => {
          committed = true;
        },
      };
      return await fn(inProcCtx);
    }

    const leaseMs = Math.max(100, lockOpts.leaseMs ?? 3000);
    const renewIntervalMs = Math.max(
      20,
      Math.min(Math.floor(leaseMs / 2), lockOpts.renewIntervalMs ?? Math.floor(leaseMs / 3)),
    );
    const acquireTimeoutMs = Math.max(50, lockOpts.acquireTimeoutMs ?? 2000);
    const retryDelayMs = Math.max(5, lockOpts.retryDelayMs ?? 25);

    const activeToken = crypto.randomUUID();
    lockToken = activeToken;
    const deadline = Date.now() + acquireTimeoutMs;

    while (true) {
      if (!redisBackend.isConnected()) {
        throw new RedisUnavailableError('Redis disconnected during room lock acquisition');
      }
      try {
        acquired = await redisBackend.setNxPx(lockKey, activeToken, leaseMs);
      } catch (err) {
        throw err instanceof RedisUnavailableError
          ? err
          : new RedisUnavailableError(err instanceof Error ? err.message : 'Room lock acquisition failed');
      }
      if (acquired) break;
      const remaining = deadline - Date.now();
      if (remaining <= 0) break;
      await new Promise((r) => setTimeout(r, Math.min(retryDelayMs, remaining)));
    }

    if (!acquired) {
      throw new RedisUnavailableError('Room is busy; lock acquisition timeout');
    }

    const triggerLockLoss = (err: Error) => {
      if (!lostError) {
        lostError = err;
        abortController.abort(err);
      }
      if (renewTimer) {
        clearInterval(renewTimer);
        renewTimer = null;
      }
    };

    renewTimer = setInterval(() => {
      if (released || lostError || inFlightRenew) return;
      inFlightRenew = (async () => {
        try {
          if (!redisBackend.isConnected()) {
            triggerLockLoss(new RedisUnavailableError('Redis disconnected during lock lease renewal'));
            return;
          }
          const renewed = await redisBackend.renewIfEquals(lockKey, activeToken, leaseMs);
          if (!renewed) {
            triggerLockLoss(new RedisUnavailableError('Room lock ownership lost before completion'));
          }
        } catch (err) {
          triggerLockLoss(
            err instanceof RedisUnavailableError
              ? err
              : new RedisUnavailableError(err instanceof Error ? err.message : 'Room lock lease renewal failed'),
          );
        } finally {
          inFlightRenew = null;
        }
      })();
    }, renewIntervalMs);
    renewTimer.unref?.();

    const ctx: RoomLockContext = {
      lockToken: activeToken,
      signal: abortController.signal,
      isHeld: () => !released && !lostError,
      assertHeld: () => {
        if (lostError) throw lostError;
      },
      markCommitted: () => {
        committed = true;
      },
    };

    const result = await fn(ctx);
    if (inFlightRenew) {
      await Promise.resolve(inFlightRenew).catch(() => undefined);
    }
    if (lostError && !committed) {
      throw lostError;
    }
    return result;
  } finally {
    released = true;
    if (renewTimer) {
      clearInterval(renewTimer);
      renewTimer = null;
    }
    if (inFlightRenew) {
      await Promise.resolve(inFlightRenew).catch(() => undefined);
    }
    if (acquired && lockToken && redisBackend.isConnected()) {
      try {
        await redisBackend.delIfEquals(lockKey, lockToken);
      } catch {
        // Lock lease expires at leaseMs if cleanup fails during disconnect
      }
    }
    releaseInProcess();
    if (inProcessRoomLocks.get(roomId) === chained) {
      inProcessRoomLocks.delete(roomId);
    }
  }
}

export function buildDefaultSeats(seatCount = 12): RoomSeat[] {
  const safeCount = Math.min(30, Math.max(2, Math.floor(seatCount)));
  return Array.from({ length: safeCount }, (_, i) => ({
    seatNo: i + 1,
    userId: '',
    userName: 'Open',
    avatar: '',
    locked: i === safeCount - 1,
    muted: true,
    speaking: false,
    coinsEarned: 0,
  }));
}

export function getOrCreateRoomSeats(roomId: string, seatCount = 12): RoomSeat[] {
  if (!roomSeats.has(roomId)) {
    roomSeats.set(roomId, buildDefaultSeats(seatCount));
  }
  return roomSeats.get(roomId)!;
}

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

  // Offline/unit-test mode without Supabase: require an existing registered live room host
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

function buildSeatsFromDbRows(
  rows: Array<Record<string, any>> | null | undefined,
  seatCount: number,
): RoomSeat[] {
  const seats = buildDefaultSeats(seatCount);
  if (rows && rows.length > 0) {
    for (const row of rows) {
      const seat = seats.find((s) => s.seatNo === Number(row.seat_no));
      if (!seat) continue;
      seat.userId = row.user_id ? String(row.user_id) : '';
      seat.userName = row.user_name ? String(row.user_name) : seat.userId ? 'Speaker' : 'Open';
      seat.avatar = row.avatar_url ? String(row.avatar_url) : '';
      seat.locked = Boolean(row.is_locked);
      seat.muted = Boolean(row.is_muted);
      seat.speaking = Boolean(seat.userId && !seat.muted);
    }
  }
  return seats;
}

export async function reconcileRoomSeatsFromDb(
  roomId: string,
  seatCount = 12,
  db: RoomDbClient = supabase,
  redisBackend: RedisBackend = defaultRedisBackend,
): Promise<RoomSeat[]> {
  assertDurableDbConfigured(db);
  if (!db) {
    return roomSeats.get(roomId) ?? buildDefaultSeats(seatCount);
  }

  const { data, error } = await db
    .from('room_seats')
    .select('seat_no, user_id, user_name, avatar_url, is_locked, is_muted')
    .eq('room_id', roomId);

  if (error) {
    throw new Error(error.message || 'Failed to read room seats from database');
  }

  const seats = buildSeatsFromDbRows(data, seatCount);
  roomSeats.set(roomId, seats);

  if (redisBackend.isConnected()) {
    try {
      await setSeatsRedis(roomId, seats, redisBackend);
      reconciliationPending.delete(roomId);
    } catch {
      reconciliationPending.add(roomId);
      await redisBackend.del(`seats:${roomId}`).catch(() => undefined);
    }
  } else {
    reconciliationPending.add(roomId);
  }

  return seats;
}

export async function hydrateSeatsFromSupabase(
  roomId: string,
  seatCount = 12,
  db: RoomDbClient = supabase,
  redisBackend: RedisBackend = defaultRedisBackend,
): Promise<RoomSeat[]> {
  if (!reconciliationPending.has(roomId) && redisBackend.isConnected()) {
    try {
      const cached = await getSeatsRedis(roomId, redisBackend);
      if (cached && cached.length > 0) {
        return cached;
      }
    } catch {
      // Fall through to authoritative DB read when Redis cache read fails
    }
  }

  if (db) {
    return reconcileRoomSeatsFromDb(roomId, seatCount, db, redisBackend);
  }

  const cachedMem = await getSeatsRedis(roomId, redisBackend);
  if (cachedMem && cachedMem.length > 0) {
    return cachedMem;
  }

  const seats = buildDefaultSeats(seatCount);
  await setSeatsRedis(roomId, seats, redisBackend);
  return seats;
}

export async function persistSeatToSupabase(
  roomId: string,
  seat: RoomSeat,
  db: RoomDbClient = supabase,
): Promise<void> {
  if (!db) return;
  const { error } = await db.from('room_seats').upsert({
    room_id: roomId,
    seat_no: seat.seatNo,
    user_id: isUuid(seat.userId) ? seat.userId : null,
    user_name: seat.userId ? seat.userName : null,
    avatar_url: seat.avatar || null,
    is_locked: seat.locked,
    is_muted: seat.muted,
    updated_at: new Date().toISOString(),
  });
  if (error) {
    throw new Error(error.message || 'Failed to persist room seat to database');
  }
}

async function syncSeatCacheAfterDbCommit(
  roomId: string,
  nextSeats: RoomSeat[],
  ctx: RoomLockContext,
  redisBackend: RedisBackend,
): Promise<boolean> {
  roomSeats.set(roomId, nextSeats);
  if (!redisBackend.isConnected() || !ctx.isHeld()) {
    reconciliationPending.add(roomId);
    if (redisBackend.isConnected()) {
      await redisBackend.del(`seats:${roomId}`).catch(() => undefined);
    }
    return false;
  }

  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      await setSeatsRedis(roomId, nextSeats, redisBackend);
      reconciliationPending.delete(roomId);
      return true;
    } catch {
      // Retry once, then evict stale Redis cache & flag reconciliation
    }
  }

  reconciliationPending.add(roomId);
  await redisBackend.del(`seats:${roomId}`).catch(() => undefined);
  return false;
}

export async function mutateRoomSeatLocked(
  roomId: string,
  action: 'take' | 'leave' | 'lock' | 'unlock' | 'mute' | 'unmute',
  seatNo: number,
  user?: { id?: string; name?: string; avatar?: string },
  opts?: {
    viaInvite?: boolean;
    db?: RoomDbClient;
    redisBackend?: RedisBackend;
    lockOpts?: RoomLockOptions;
  },
): Promise<SeatMutationResult> {
  const db = opts?.db !== undefined ? opts.db : supabase;
  const redisBackend = opts?.redisBackend ?? defaultRedisBackend;
  assertDurableDbConfigured(db);

  if (!Number.isInteger(seatNo) || seatNo < 1 || seatNo > 30) {
    return { ok: false, code: 'INVALID_SEAT', message: 'Invalid seat number' };
  }

  const dbHasAtomicRpc = Boolean(db && typeof (db as any).rpc === 'function');
  const lockOptions: RoomLockOptions = {
    ...(opts?.lockOpts || {}),
    // Allow Redis-down execution ONLY when DB atomic FOR UPDATE RPC can coordinate across workers
    allowInProcessOnly: Boolean(opts?.lockOpts?.allowInProcessOnly || dbHasAtomicRpc),
  };

  return withRoomLock(
    roomId,
    async (ctx) => {
      // Path 1: Authoritative PostgreSQL atomic RPC (FOR UPDATE row lock + durable write first)
      if (dbHasAtomicRpc && db) {
        ctx.assertHeld();
        const { data, error } = await (db as any).rpc('mutate_room_seat_atomic', {
          p_room_id: roomId,
          p_action: action,
          p_seat_no: seatNo,
          p_user_id: user?.id && isUuid(user.id) ? user.id : null,
          p_user_name: user?.name ?? null,
          p_avatar_url: user?.avatar ?? null,
          p_via_invite: Boolean(opts?.viaInvite),
        });

        if (error) {
          if (isRpcMissingError(error)) {
            if (!redisBackend.isConnected()) {
              throw new RedisUnavailableError(
                'Distributed lock unavailable: Redis is down and mutate_room_seat_atomic RPC is not installed',
              );
            }
            // Fall through to Redis-locked strict DB read-modify-write below
          } else {
            throw new Error(error.message || 'Database seat mutation failed');
          }
        } else if (data) {
          if (!data.ok) {
            return {
              ok: false,
              code: String(data.code || 'SEAT_MUTATION_FAILED'),
              message: String(data.message || 'Seat mutation rejected'),
            };
          }
          const nextSeats: RoomSeat[] = Array.isArray(data.seats)
            ? data.seats.map((s: any) => ({
                seatNo: Number(s.seatNo),
                userId: String(s.userId || ''),
                userName: String(s.userName || (s.userId ? 'Speaker' : 'Open')),
                avatar: String(s.avatar || ''),
                locked: Boolean(s.locked),
                muted: Boolean(s.muted),
                speaking: Boolean(s.speaking),
                coinsEarned: Number(s.coinsEarned || 0),
              }))
            : [];
          const seat = nextSeats.find((s) => s.seatNo === seatNo);
          if (!seat) {
            return { ok: false, code: 'SEAT_NOT_FOUND', message: 'Seat does not exist' };
          }
          const changed = Boolean(data.changed);
          const previousUserId = data.previous_user_id ? String(data.previous_user_id) : undefined;

          if (changed) {
            ctx.markCommitted();
            const cacheSynced = await syncSeatCacheAfterDbCommit(roomId, nextSeats, ctx, redisBackend);
            return { ok: true, seats: nextSeats, seat, changed, previousUserId, cacheSynced };
          }

          roomSeats.set(roomId, nextSeats);
          return { ok: true, seats: nextSeats, seat, changed: false, previousUserId, cacheSynced: true };
        }
      }

      // Path 2: Redis distributed lock + strict DB-first write (when db.rpc is absent/mocked)
      if (db && !redisBackend.isConnected()) {
        throw new RedisUnavailableError('Distributed room lock unavailable: Redis is disconnected');
      }

      let seats =
        !reconciliationPending.has(roomId) && redisBackend.isConnected()
          ? await getSeatsRedis(roomId, redisBackend)
          : null;
      if (!seats) {
        seats = await hydrateSeatsFromSupabase(roomId, 12, db, redisBackend);
      }

      const nextSeats = seats.map((s) => ({ ...s }));
      const seat = nextSeats.find((s) => s.seatNo === seatNo);
      if (!seat) {
        return { ok: false, code: 'SEAT_NOT_FOUND', message: 'Seat does not exist' };
      }

      let changed = false;
      let previousUserId: string | undefined;

      if (action === 'take') {
        if (!user?.id) {
          return { ok: false, code: 'UNAUTHORIZED', message: 'Authenticated user required' };
        }
        if (seat.locked && !opts?.viaInvite) {
          return { ok: false, code: 'SEAT_LOCKED', message: 'Seat is locked; request mic from host' };
        }
        if (seat.userId && seat.userId !== user.id) {
          return { ok: false, code: 'SEAT_TAKEN', message: 'Seat already taken' };
        }
        if (seat.userId === user.id) {
          return { ok: true, seats: nextSeats, seat, changed: false, cacheSynced: true };
        }
        const existingSeat = nextSeats.find(
          (other) => other.seatNo !== seatNo && other.userId === user.id,
        );
        if (existingSeat) {
          return {
            ok: false,
            code: 'ALREADY_SEATED',
            message: `Already seated on Seat #${existingSeat.seatNo}; leave it first`,
          };
        }

        seat.userId = user.id;
        seat.userName = user.name || 'Speaker';
        seat.avatar = user.avatar || '';
        seat.locked = false;
        seat.muted = false;
        seat.speaking = true;
        changed = true;
      } else if (action === 'leave') {
        if (!seat.userId) {
          return { ok: true, seats: nextSeats, seat, changed: false, cacheSynced: true };
        }
        previousUserId = seat.userId;
        seat.userId = '';
        seat.userName = 'Open';
        seat.avatar = '';
        seat.muted = true;
        seat.speaking = false;
        changed = true;
      } else if (action === 'lock') {
        if (!seat.locked) {
          seat.locked = true;
          changed = true;
        }
      } else if (action === 'unlock') {
        if (seat.locked) {
          seat.locked = false;
          changed = true;
        }
      } else if (action === 'mute') {
        if (!seat.muted || seat.speaking) {
          seat.muted = true;
          seat.speaking = false;
          changed = true;
        }
      } else if (action === 'unmute') {
        const nextSpeaking = Boolean(seat.userId);
        if (seat.muted || seat.speaking !== nextSpeaking) {
          seat.muted = false;
          seat.speaking = nextSpeaking;
          changed = true;
        }
      }

      if (changed) {
        ctx.assertHeld();
        if (db) {
          // Commit durable DB write BEFORE updating Redis or local memory caches
          await persistSeatToSupabase(roomId, seat, db);
          ctx.markCommitted();
          const cacheSynced = await syncSeatCacheAfterDbCommit(roomId, nextSeats, ctx, redisBackend);
          return { ok: true, seats: nextSeats, seat, changed, previousUserId, cacheSynced };
        }

        // Dev/unit-test mode without Supabase: Redis is the sole shared store
        await setSeatsRedis(roomId, nextSeats, redisBackend);
      }

      return { ok: true, seats: nextSeats, seat, changed, previousUserId, cacheSynced: true };
    },
    redisBackend,
    lockOptions,
  );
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

export async function createSeatInvite(
  invite: SeatInvite,
  ttlSeconds = 45,
  redisBackend: RedisBackend = defaultRedisBackend,
): Promise<void> {
  await setSeatInviteRedis(invite, ttlSeconds, redisBackend);
}

export async function consumeSeatInvite(
  roomId: string,
  targetUserId: string,
  seatNo: number,
  redisBackend: RedisBackend = defaultRedisBackend,
): Promise<{ ok: true; invite: SeatInvite } | { ok: false; message: string }> {
  const invite = await getSeatInviteRedis(roomId, targetUserId, redisBackend);
  if (!invite || invite.seatNo !== seatNo) {
    return { ok: false, message: 'No active seat invitation found' };
  }
  await deleteSeatInviteRedis(roomId, targetUserId, redisBackend);
  if (invite.expiresAt <= Date.now()) {
    return { ok: false, message: 'Seat invitation has expired' };
  }
  return { ok: true, invite };
}

export async function rejectSeatInvite(
  roomId: string,
  targetUserId: string,
  seatNo?: number,
  redisBackend: RedisBackend = defaultRedisBackend,
): Promise<SeatInvite | null> {
  const invite = await getSeatInviteRedis(roomId, targetUserId, redisBackend);
  if (!invite) return null;
  if (seatNo !== undefined && invite.seatNo !== seatNo) return null;
  await deleteSeatInviteRedis(roomId, targetUserId, redisBackend);
  return invite;
}

export async function isUserSeatedInRoom(
  roomId: string,
  userId: string,
  db: RoomDbClient = supabase,
  redisBackend: RedisBackend = defaultRedisBackend,
): Promise<boolean> {
  if (!roomId || !userId) return false;
  if (!reconciliationPending.has(roomId) && redisBackend.isConnected()) {
    try {
      const cachedSeats = await getSeatsRedis(roomId, redisBackend);
      if (cachedSeats && cachedSeats.length > 0) {
        return cachedSeats.some((s) => s.userId === userId);
      }
    } catch {
      // Fall back to DB check if Redis read fails
    }
  }

  if (db && isUuid(userId)) {
    const { data, error } = await db
      .from('room_seats')
      .select('seat_no')
      .eq('room_id', roomId)
      .eq('user_id', userId)
      .maybeSingle();
    if (error) return false;
    return Boolean(data);
  }

  const memSeats = roomSeats.get(roomId);
  return Boolean(memSeats?.some((s) => s.userId === userId));
}

export async function endRoomAuthoritative(
  roomId: string,
  io?: Server,
  db: RoomDbClient = supabase,
  redisBackend: RedisBackend = defaultRedisBackend,
  livekitService?: LiveKitRoomService | null,
): Promise<void> {
  if (!roomId) return;

  if (db) {
    const { error: roomError } = await db.from('rooms').update({ is_live: false }).eq('id', roomId);
    if (roomError) {
      throw new Error(roomError.message || `Failed to end room ${roomId} in database`);
    }

    const { error: seatError } = await db
      .from('room_seats')
      .update({ user_id: null, user_name: null, avatar_url: null, is_muted: true })
      .eq('room_id', roomId);
    if (seatError) {
      throw new Error(seatError.message || `Failed to clear seats for room ${roomId}`);
    }

    const { error: pkError } = await db.from('pk_sessions').delete().eq('room_id', roomId);
    if (pkError) {
      throw new Error(pkError.message || `Failed to clear PK session for room ${roomId}`);
    }
  }

  pkSessions.delete(roomId);
  reconciliationPending.delete(roomId);
  await deleteRoomRedis(roomId, redisBackend);
  await deleteLiveKitRoom(roomId, livekitService);

  if (io) {
    io.to(roomId).emit('room:ended', { roomId });
  }
}

export async function endHostLiveRooms(
  hostUserId: string,
  io?: Server,
  db: RoomDbClient = supabase,
  redisBackend: RedisBackend = defaultRedisBackend,
  livekitService?: LiveKitRoomService | null,
): Promise<string[]> {
  if (!hostUserId) return [];
  const endedRoomIds = new Set<string>();

  for (const [roomId, hId] of roomHostIds.entries()) {
    if (hId === hostUserId) {
      endedRoomIds.add(roomId);
    }
  }

  if (redisBackend.isConnected() && redisBackend.scanKeys) {
    const hostKeys = await redisBackend.scanKeys('host:*');
    for (const key of hostKeys) {
      const val = await redisBackend.get(key);
      if (val === hostUserId) {
        endedRoomIds.add(key.slice('host:'.length));
      }
    }
  }

  if (db) {
    const { data: liveRooms, error } = await db
      .from('rooms')
      .select('id')
      .eq('host_id', hostUserId)
      .eq('is_live', true);
    if (error) {
      throw new Error(error.message || 'Failed to query host live rooms');
    }
    for (const row of liveRooms || []) {
      if (row?.id) endedRoomIds.add(String(row.id));
    }
  }

  for (const roomId of endedRoomIds) {
    await endRoomAuthoritative(roomId, io, db, redisBackend, livekitService);
  }
  return Array.from(endedRoomIds);
}

export function disconnectUserSockets(io: Server | undefined, userId: string): Set<string> {
  const activeRooms = new Set<string>();
  if (!io || !userId) return activeRooms;

  const matchedSockets = new Set<any>();
  const userRoomSocketIds = io.sockets?.adapter?.rooms?.get(`user:${userId}`);
  const socketsMap = io.sockets?.sockets;

  if (userRoomSocketIds && socketsMap) {
    for (const sid of userRoomSocketIds) {
      const sock = socketsMap.get(sid);
      if (sock) matchedSockets.add(sock);
    }
  }

  if (socketsMap) {
    for (const sock of socketsMap.values()) {
      if (String(sock?.data?.userId || '') === userId) {
        matchedSockets.add(sock);
      }
    }
  }

  for (const sock of matchedSockets) {
    if (sock?.rooms) {
      for (const roomId of sock.rooms) {
        if (roomId && roomId !== sock.id && !String(roomId).startsWith('user:')) {
          activeRooms.add(String(roomId));
        }
      }
    }
    if (typeof sock?.disconnect === 'function') {
      sock.disconnect(true);
    }
  }

  if (typeof (io as any).in === 'function') {
    try {
      (io as any).in(`user:${userId}`)?.disconnectSockets?.(true);
    } catch {
      // Best-effort adapter-wide disconnect
    }
  }

  return activeRooms;
}

export async function cleanupUserRoomsAndSeatsOnDelete(
  userId: string,
  io?: Server,
  db: RoomDbClient = supabase,
  redisBackend: RedisBackend = defaultRedisBackend,
  livekitService?: LiveKitRoomService | null,
): Promise<void> {
  if (!userId) return;
  assertDurableDbConfigured(db);

  const ownsDeletionGuard = !deletingUserIds.has(userId);
  if (ownsDeletionGuard) {
    deletingUserIds.add(userId);
  }
  const hostTimer = pendingHostDisconnectTimers.get(userId);
  if (hostTimer) {
    clearTimeout(hostTimer);
    pendingHostDisconnectTimers.delete(userId);
  }

  // Disconnect active sockets immediately so the deleting user cannot emit further room/seat events
  const activeSocketRooms = disconnectUserSockets(io, userId);

  try {
    // 1. End any live rooms hosted by this user across DB, Redis, memory, and LiveKit SFU
    const endedIds = new Set(await endHostLiveRooms(userId, io, db, redisBackend, livekitService));

  // 2. Discover all rooms where this user holds a seat (DB + Redis + memory)
  const seatedRooms = new Map<string, Set<number>>();
  const addSeatTarget = (roomId: string, seatNo: number) => {
    if (!roomId || endedIds.has(roomId)) return;
    if (!seatedRooms.has(roomId)) seatedRooms.set(roomId, new Set());
    seatedRooms.get(roomId)!.add(seatNo);
  };

  if (db && isUuid(userId)) {
    const { data: dbUserSeats, error } = await db
      .from('room_seats')
      .select('room_id, seat_no')
      .eq('user_id', userId);
    if (error) {
      throw new Error(error.message || 'Failed to query user room seats during account deletion');
    }
    for (const row of dbUserSeats || []) {
      if (row?.room_id && row?.seat_no) {
        addSeatTarget(String(row.room_id), Number(row.seat_no));
      }
    }
  }

  if (redisBackend.isConnected() && redisBackend.scanKeys) {
    const seatKeys = await redisBackend.scanKeys('seats:*');
    for (const key of seatKeys) {
      const roomId = key.slice('seats:'.length);
      if (endedIds.has(roomId)) continue;
      const raw = await redisBackend.get(key);
      if (!raw) continue;
      try {
        const parsed = JSON.parse(raw) as RoomSeat[];
        for (const s of parsed) {
          if (s.userId === userId) addSeatTarget(roomId, s.seatNo);
        }
      } catch {
        // Ignore malformed cache entry
      }
    }
  }

  for (const [roomId, seats] of roomSeats.entries()) {
    if (endedIds.has(roomId)) continue;
    for (const seat of seats) {
      if (seat.userId === userId) addSeatTarget(roomId, seat.seatNo);
    }
  }

  // 3. Vacate every occupied seat atomically under lock & broadcast seat:update
  for (const [roomId, seatNos] of seatedRooms.entries()) {
    for (const seatNo of seatNos) {
      const res = await mutateRoomSeatLocked(roomId, 'leave', seatNo, undefined, {
        db,
        redisBackend,
      });
      if (!res.ok) {
        throw new Error(res.message || `Failed to vacate seat ${seatNo} in room ${roomId}`);
      }
      if (res.changed && io) {
        io.to(roomId).emit('seat:update', res.seats);
      }
    }
  }

  // 4. Clear listener entries, mic-queue entries, and seat invites across Redis + memory
  const listenerRoomIds = new Set<string>();
  for (const [roomId, list] of roomListeners.entries()) {
    if (!endedIds.has(roomId) && list.some((l) => l.userId === userId)) {
      listenerRoomIds.add(roomId);
    }
  }
  if (redisBackend.isConnected() && redisBackend.scanKeys) {
    const listenerKeys = await redisBackend.scanKeys('listeners:*');
    for (const key of listenerKeys) {
      const roomId = key.slice('listeners:'.length);
      if (endedIds.has(roomId)) continue;
      const raw = await redisBackend.get(key);
      if (!raw) continue;
      try {
        const list = JSON.parse(raw) as RoomListener[];
        if (list.some((l) => l.userId === userId)) listenerRoomIds.add(roomId);
      } catch {
        // Ignore malformed cache entry
      }
    }
  }
  for (const roomId of listenerRoomIds) {
    const nextListeners = await removeRoomListener(roomId, userId, redisBackend);
    const socketCount = io?.sockets?.adapter?.rooms?.get(roomId)?.size ?? 0;
    const count = Math.max(nextListeners.length, socketCount);
    if (io) {
      io.to(roomId).emit('room:listeners', { roomId, count, listenersList: nextListeners });
    }
    if (db) {
      const { error } = await db
        .from('rooms')
        .update({ listeners_count: count })
        .eq('id', roomId);
      if (error) {
        throw new Error(error.message || `Failed to update listener count for room ${roomId}`);
      }
    }
  }

  const micRoomIds = new Set<string>();
  for (const [roomId, queue] of micRequestsByRoom.entries()) {
    if (!endedIds.has(roomId) && queue.some((item) => item.userId === userId)) {
      micRoomIds.add(roomId);
    }
  }
  if (redisBackend.isConnected() && redisBackend.scanKeys) {
    const micKeys = await redisBackend.scanKeys('micq:*');
    for (const key of micKeys) {
      const roomId = key.slice('micq:'.length);
      if (endedIds.has(roomId)) continue;
      const raw = await redisBackend.get(key);
      if (!raw) continue;
      try {
        const queue = JSON.parse(raw) as Array<{ userId: string }>;
        if (queue.some((item) => item.userId === userId)) micRoomIds.add(roomId);
      } catch {
        // Ignore malformed cache entry
      }
    }
  }
    for (const roomId of micRoomIds) {
      const current = await getMicQRedis(roomId, redisBackend).catch(
        () => micRequestsByRoom.get(roomId) || [],
      );
      const nextMicQ = current.filter((item) => item.userId !== userId);
      try {
        await setMicQRedis(roomId, nextMicQ, redisBackend);
      } catch {
        micRequestsByRoom.set(roomId, nextMicQ);
      }
      if (io) {
        io.to(roomId).emit('mic:queue', nextMicQ);
      }
    }

    const inviteRooms = new Set<string>(seatedRooms.keys());
    for (const roomId of listenerRoomIds) inviteRooms.add(roomId);
    for (const key of Array.from(seatInvites.keys())) {
      if (key.endsWith(`:${userId}`)) {
        const roomId = key.slice(0, key.length - `:${userId}`.length);
        if (roomId) inviteRooms.add(roomId);
        seatInvites.delete(key);
      }
    }
    if (redisBackend.isConnected() && redisBackend.scanKeys) {
      const inviteKeys = await redisBackend.scanKeys(`seat_invite:*:${userId}`);
      for (const key of inviteKeys) {
        const suffix = key.slice('seat_invite:'.length);
        const roomId = suffix.slice(0, suffix.length - `:${userId}`.length);
        if (roomId) inviteRooms.add(roomId);
      }
    }
    for (const roomId of inviteRooms) {
      await deleteSeatInviteRedis(roomId, userId, redisBackend);
    }

    // 5. Remove LiveKit participant across any non-ended rooms where the user had active presence
    const livekitCleanupRooms = new Set<string>();
    for (const roomId of seatedRooms.keys()) livekitCleanupRooms.add(roomId);
    for (const roomId of listenerRoomIds) livekitCleanupRooms.add(roomId);
    for (const roomId of micRoomIds) livekitCleanupRooms.add(roomId);
    for (const roomId of activeSocketRooms) {
      if (!endedIds.has(roomId)) livekitCleanupRooms.add(roomId);
    }
    for (const roomId of livekitCleanupRooms) {
      await removeLiveKitParticipant(roomId, userId, {
        service: livekitService,
        strictlyBeforeNextSecond: true,
      });
    }
  } finally {
    if (ownsDeletionGuard) {
      deletingUserIds.delete(userId);
    }
  }
}
