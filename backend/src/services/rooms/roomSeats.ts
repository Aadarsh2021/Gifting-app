import { isUuid, supabase } from '../../lib/supabase';
import { RoomSeat, SeatInvite, roomHostIds, roomSeats } from '../../lib/state';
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
  action: 'take' | 'switch' | 'leave' | 'lock' | 'unlock' | 'mute' | 'unmute',
  seatNo: number,
  user?: { id?: string; name?: string; avatar?: string },
  opts?: {
    fromSeatNo?: number;
    actorUserId?: string;
    isHost?: boolean;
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
        if (
          (action === 'leave' || action === 'mute' || action === 'unmute') &&
          opts?.actorUserId &&
          !opts?.isHost
        ) {
          const { data: row } = await db
            .from('room_seats')
            .select('user_id')
            .eq('room_id', roomId)
            .eq('seat_no', seatNo)
            .maybeSingle();
          const currentOccupant = row?.user_id ? String(row.user_id) : '';
          if (currentOccupant && currentOccupant !== opts.actorUserId) {
            return {
              ok: false,
              code: 'FORBIDDEN',
              message:
                action === 'leave'
                  ? 'Not authorized to remove another user from this seat'
                  : 'Not authorized to mute or unmute this seat',
            };
          }
        }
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
            // Backward compatibility: if DB has pre-v15 mutate_room_seat_atomic without 'switch',
            // fall through to the Redis-locked seat switch path when Redis is available.
            if (action === 'switch' && data.code === 'INVALID_ACTION' && redisBackend.isConnected()) {
              // fall through
            } else {
              return {
                ok: false,
                code: String(data.code || 'SEAT_MUTATION_FAILED'),
                message: String(data.message || 'Seat mutation rejected'),
              };
            }
          } else {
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
      let switchedFromSeat: { seat: RoomSeat; rollbackSnapshot: RoomSeat } | null = null;

      if (action === 'take') {
        if (!user?.id) {
          return { ok: false, code: 'UNAUTHORIZED', message: 'Authenticated user required' };
        }
        if (seatNo === 1 && !opts?.isHost) {
          let hostId = roomHostIds.get(roomId);
          if (!hostId && db) {
            const { data: rRow } = await db
              .from('rooms')
              .select('host_id')
              .eq('id', roomId)
              .maybeSingle();
            hostId = rRow?.host_id ? String(rRow.host_id) : '';
          }
          if (!hostId || !opts?.actorUserId && !user?.id || (user?.id ?? opts?.actorUserId) !== hostId) {
            return {
              ok: false,
              code: 'HOST_SEAT_RESERVED',
              message: 'Seat #1 is reserved for the room host',
              seats: nextSeats,
            };
          }
        }
        if (seat.locked && !opts?.viaInvite) {
          return {
            ok: false,
            code: 'SEAT_LOCKED',
            message: 'Seat is locked; request mic from host',
            seats: nextSeats,
          };
        }
        if (seat.userId && seat.userId !== user.id) {
          return { ok: false, code: 'SEAT_TAKEN', message: 'Seat already taken', seats: nextSeats };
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
            seats: nextSeats,
          };
        }

        seat.userId = user.id;
        seat.userName = user.name || 'Speaker';
        seat.avatar = user.avatar || '';
        seat.locked = false;
        seat.muted = false;
        seat.speaking = true;
        changed = true;
      } else if (action === 'switch') {
        if (!user?.id) {
          return { ok: false, code: 'UNAUTHORIZED', message: 'Authenticated user required' };
        }
        if (seatNo === 1 && !opts?.isHost) {
          let hostId = roomHostIds.get(roomId);
          if (!hostId && db) {
            const { data: rRow } = await db
              .from('rooms')
              .select('host_id')
              .eq('id', roomId)
              .maybeSingle();
            hostId = rRow?.host_id ? String(rRow.host_id) : '';
          }
          if (!hostId || !opts?.actorUserId && !user?.id || (user?.id ?? opts?.actorUserId) !== hostId) {
            return {
              ok: false,
              code: 'HOST_SEAT_RESERVED',
              message: 'Seat #1 is reserved for the room host',
              seats: nextSeats,
            };
          }
        }
        if (seat.locked && !opts?.viaInvite) {
          return {
            ok: false,
            code: 'SEAT_LOCKED',
            message: 'Destination seat is locked',
            seats: nextSeats,
          };
        }
        if (seat.userId && seat.userId !== user.id) {
          return {
            ok: false,
            code: 'SEAT_OCCUPIED',
            message: 'Destination seat is already occupied',
            seats: nextSeats,
          };
        }
        if (seat.userId === user.id) {
          return {
            ok: true,
            seats: nextSeats,
            seat,
            changed: false,
            fromSeatNo: seatNo,
            cacheSynced: true,
          };
        }
        const fromSeat = nextSeats.find((other) => other.userId === user.id);
        if (!fromSeat) {
          return {
            ok: false,
            code: 'NOT_SEATED',
            message: 'You must occupy a seat before switching',
            seats: nextSeats,
          };
        }
        if (opts?.fromSeatNo !== undefined && fromSeat.seatNo !== opts.fromSeatNo) {
          return {
            ok: false,
            code: 'SEAT_MISMATCH',
            message: 'Your current seat changed; please try again',
            seats: nextSeats,
          };
        }

        const rollbackSnapshot: RoomSeat = { ...fromSeat };
        const preservedMuted = fromSeat.muted;

        fromSeat.userId = '';
        fromSeat.userName = 'Open';
        fromSeat.avatar = '';
        fromSeat.muted = true;
        fromSeat.speaking = false;

        seat.userId = user.id;
        seat.userName = user.name || 'Speaker';
        seat.avatar = user.avatar || '';
        seat.locked = false;
        seat.muted = preservedMuted;
        seat.speaking = !preservedMuted;

        switchedFromSeat = { seat: fromSeat, rollbackSnapshot };
        changed = true;
      } else if (action === 'leave') {
        if (!seat.userId) {
          return { ok: true, seats: nextSeats, seat, changed: false, cacheSynced: true };
        }
        if (opts?.actorUserId && seat.userId !== opts.actorUserId && !opts.isHost) {
          return {
            ok: false,
            code: 'FORBIDDEN',
            message: 'Not authorized to remove another user from this seat',
            seats: nextSeats,
          };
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
        if (opts?.actorUserId && seat.userId !== opts.actorUserId && !opts.isHost) {
          return {
            ok: false,
            code: 'FORBIDDEN',
            message: 'Not authorized to mute or unmute this seat',
            seats: nextSeats,
          };
        }
        if (!seat.muted || seat.speaking) {
          seat.muted = true;
          seat.speaking = false;
          changed = true;
        }
      } else if (action === 'unmute') {
        if (opts?.actorUserId && seat.userId !== opts.actorUserId && !opts.isHost) {
          return {
            ok: false,
            code: 'FORBIDDEN',
            message: 'Not authorized to mute or unmute this seat',
            seats: nextSeats,
          };
        }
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
          if (switchedFromSeat) {
            await persistSeatToSupabase(roomId, switchedFromSeat.seat, db);
            try {
              await persistSeatToSupabase(roomId, seat, db);
            } catch (err) {
              await persistSeatToSupabase(roomId, switchedFromSeat.rollbackSnapshot, db).catch(
                () => undefined,
              );
              throw err;
            }
          } else {
            await persistSeatToSupabase(roomId, seat, db);
          }
          ctx.markCommitted();
          const cacheSynced = await syncSeatCacheAfterDbCommit(roomId, nextSeats, ctx, redisBackend);
          return {
            ok: true,
            seats: nextSeats,
            seat,
            changed,
            previousUserId,
            fromSeatNo: switchedFromSeat?.rollbackSnapshot.seatNo,
            cacheSynced,
          };
        }

        await setSeatsRedis(roomId, nextSeats, redisBackend);
      }

      return {
        ok: true,
        seats: nextSeats,
        seat,
        changed,
        previousUserId,
        fromSeatNo: switchedFromSeat?.rollbackSnapshot.seatNo,
        cacheSynced: true,
      };
    },
    redisBackend,
    lockOptions,
  );
}

/**
 * Atomically vacates any seats occupied by `userId` in `roomId` under the room lock.
 * Prevents ghost seats when disconnect/leave races with an in-flight seat:join or seat:switch.
 */
export async function leaveAllSeatsForUserLocked(
  roomId: string,
  userId: string,
  opts?: {
    db?: RoomDbClient;
    redisBackend?: RedisBackend;
    lockOpts?: RoomLockOptions;
  },
): Promise<{ ok: boolean; changed: boolean; vacatedSeatNos: number[]; seats: RoomSeat[] }> {
  const db = opts?.db !== undefined ? opts.db : supabase;
  const redisBackend = opts?.redisBackend ?? defaultRedisBackend;
  assertDurableDbConfigured(db);
  if (!roomId || !userId) {
    return { ok: false, changed: false, vacatedSeatNos: [], seats: [] };
  }

  const dbHasAtomicRpc = Boolean(db && typeof (db as any).rpc === 'function');
  const lockOptions: RoomLockOptions = {
    ...(opts?.lockOpts || {}),
    allowInProcessOnly: Boolean(opts?.lockOpts?.allowInProcessOnly || dbHasAtomicRpc),
  };

  return withRoomLock(
    roomId,
    async (ctx) => {
      let seats =
        !reconciliationPending.has(roomId) && redisBackend.isConnected()
          ? await getSeatsRedis(roomId, redisBackend)
          : null;
      if (!seats) {
        seats = await hydrateSeatsFromSupabase(roomId, 12, db, redisBackend);
      }

      const nextSeats = seats.map((s) => ({ ...s }));
      const vacatedSeatNos: number[] = [];

      for (const seat of nextSeats) {
        if (seat.userId !== userId) continue;
        vacatedSeatNos.push(seat.seatNo);
        seat.userId = '';
        seat.userName = 'Open';
        seat.avatar = '';
        seat.muted = true;
        seat.speaking = false;
      }

      if (vacatedSeatNos.length === 0) {
        return { ok: true, changed: false, vacatedSeatNos: [], seats: nextSeats };
      }

      ctx.assertHeld();
      if (db) {
        if (dbHasAtomicRpc) {
          for (const seatNo of vacatedSeatNos) {
            const { data, error } = await (db as any).rpc('mutate_room_seat_atomic', {
              p_room_id: roomId,
              p_action: 'leave',
              p_seat_no: seatNo,
              p_user_id: null,
              p_user_name: null,
              p_avatar_url: null,
              p_via_invite: false,
            });
            if (error && !isRpcMissingError(error)) {
              throw new Error(error.message || 'Database seat vacate failed');
            }
            if (data && !data.ok) {
              throw new Error(data.message || 'Database seat vacate rejected');
            }
            if (!error && data && Array.isArray(data.seats)) {
              const latest = data.seats.map((s: any) => ({
                seatNo: Number(s.seatNo),
                userId: String(s.userId || ''),
                userName: String(s.userName || (s.userId ? 'Speaker' : 'Open')),
                avatar: String(s.avatar || ''),
                locked: Boolean(s.locked),
                muted: Boolean(s.muted),
                speaking: Boolean(s.speaking),
                coinsEarned: Number(s.coinsEarned || 0),
              }));
              nextSeats.splice(0, nextSeats.length, ...latest);
            } else if (error && isRpcMissingError(error)) {
              const target = nextSeats.find((s) => s.seatNo === seatNo);
              if (target) await persistSeatToSupabase(roomId, target, db);
            }
          }
        } else {
          for (const seatNo of vacatedSeatNos) {
            const target = nextSeats.find((s) => s.seatNo === seatNo);
            if (target) await persistSeatToSupabase(roomId, target, db);
          }
        }
        ctx.markCommitted();
        await syncSeatCacheAfterDbCommit(roomId, nextSeats, ctx, redisBackend);
      } else {
        await setSeatsRedis(roomId, nextSeats, redisBackend);
      }

      return { ok: true, changed: true, vacatedSeatNos, seats: nextSeats };
    },
    redisBackend,
    lockOptions,
  );
}

/**
 * Atomically locks or unlocks all empty non-host seats in `roomId` under a single room lock.
 */
export async function lockAllSeatsLocked(
  roomId: string,
  locked: boolean,
  opts?: {
    db?: RoomDbClient;
    redisBackend?: RedisBackend;
    lockOpts?: RoomLockOptions;
  },
): Promise<{ ok: boolean; changed: boolean; seats: RoomSeat[] }> {
  const db = opts?.db !== undefined ? opts.db : supabase;
  const redisBackend = opts?.redisBackend ?? defaultRedisBackend;
  assertDurableDbConfigured(db);

  const dbHasAtomicRpc = Boolean(db && typeof (db as any).rpc === 'function');
  const lockOptions: RoomLockOptions = {
    ...(opts?.lockOpts || {}),
    allowInProcessOnly: Boolean(opts?.lockOpts?.allowInProcessOnly || dbHasAtomicRpc),
  };

  return withRoomLock(
    roomId,
    async (ctx) => {
      let seats =
        !reconciliationPending.has(roomId) && redisBackend.isConnected()
          ? await getSeatsRedis(roomId, redisBackend)
          : null;
      if (!seats) {
        seats = await hydrateSeatsFromSupabase(roomId, 12, db, redisBackend);
      }

      const nextSeats = seats.map((s) => ({ ...s }));
      const changedSeats: RoomSeat[] = [];

      for (const seat of nextSeats) {
        if (seat.seatNo <= 1 || seat.userId || seat.locked === locked) continue;
        seat.locked = locked;
        changedSeats.push(seat);
      }

      if (changedSeats.length === 0) {
        return { ok: true, changed: false, seats: nextSeats };
      }

      ctx.assertHeld();
      if (db) {
        for (const seat of changedSeats) {
          if (dbHasAtomicRpc) {
            const { error } = await (db as any).rpc('mutate_room_seat_atomic', {
              p_room_id: roomId,
              p_action: locked ? 'lock' : 'unlock',
              p_seat_no: seat.seatNo,
              p_user_id: null,
              p_user_name: null,
              p_avatar_url: null,
              p_via_invite: false,
            });
            if (error && isRpcMissingError(error)) {
              await persistSeatToSupabase(roomId, seat, db);
            } else if (error) {
              throw new Error(error.message || 'Database seat lock update failed');
            }
          } else {
            await persistSeatToSupabase(roomId, seat, db);
          }
        }
        ctx.markCommitted();
        await syncSeatCacheAfterDbCommit(roomId, nextSeats, ctx, redisBackend);
      } else {
        await setSeatsRedis(roomId, nextSeats, redisBackend);
      }

      return { ok: true, changed: true, seats: nextSeats };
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
