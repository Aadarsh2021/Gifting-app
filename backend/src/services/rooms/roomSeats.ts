import { isUuid, supabase } from '../../lib/supabase';
import { RoomSeat, SeatInvite, roomSeats } from '../../lib/state';
import {
  RedisBackend,
  RedisUnavailableError,
  defaultRedisBackend,
  deleteSeatInviteRedis,
  getSeatInviteRedis,
  getSeatsRedis,
  setSeatInviteRedis,
  setSeatsRedis,
} from '../redis';
import { withRoomLock } from './roomLock';
import {
  RoomDbClient,
  RoomLockContext,
  RoomLockOptions,
  SeatMutationResult,
  assertDurableDbConfigured,
  reconciliationPending,
} from './types';

function isRpcMissingError(error: { code?: string; message?: string } | null | undefined): boolean {
  if (!error) return false;
  if (error.code === '42883' || error.code === 'PGRST202') return true;
  const msg = String(error.message || '');
  return /mutate_room_seat_atomic/i.test(msg) && /(does not exist|could not find|not found)/i.test(msg);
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
    allowInProcessOnly: Boolean(opts?.lockOpts?.allowInProcessOnly || dbHasAtomicRpc),
  };

  return withRoomLock(
    roomId,
    async (ctx) => {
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
          await persistSeatToSupabase(roomId, seat, db);
          ctx.markCommitted();
          const cacheSynced = await syncSeatCacheAfterDbCommit(roomId, nextSeats, ctx, redisBackend);
          return { ok: true, seats: nextSeats, seat, changed, previousUserId, cacheSynced };
        }

        await setSeatsRedis(roomId, nextSeats, redisBackend);
      }

      return { ok: true, seats: nextSeats, seat, changed, previousUserId, cacheSynced: true };
    },
    redisBackend,
    lockOptions,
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
