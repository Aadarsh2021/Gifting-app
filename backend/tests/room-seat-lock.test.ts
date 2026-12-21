import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import express from 'express';
import { redis, RedisUnavailableError, type RedisBackend } from '../src/services/redis';
import { type LiveKitRoomService } from '../src/services/livekit';
import { createLiveKitRouter } from '../src/routes/livekit';
import { attachRoomHandlers } from '../src/sockets/room';
import {
  leaveAllSeatsForUserLocked,
  lockAllSeatsLocked,
  mutateRoomSeatLocked,
  resolveAuthoritativeRoomSeatCount,
} from '../src/services/rooms/roomSeats';
import { setSeatsRedis } from '../src/services/redis';
import {
  micRequestsByRoom,
  pkSessions,
  roomHostIds,
  roomListeners,
  roomSeats,
  roomThemesByRoom,
  seatInvites,
} from '../src/lib/state';
import { reconciliationPending } from '../src/services/rooms/types';

const ROOM_ID = 'room-011-test';
const HOST_ID = '11111111-1111-4111-8111-111111111111';
const USER_B_ID = '22222222-2222-4222-8222-222222222222';
const USER_C_ID = '33333333-3333-4333-8333-333333333333';

function createInMemoryRedis(opts: { connected?: boolean } = {}) {
  const store = new Map<string, string>();
  const connected = opts.connected ?? true;
  const backend: RedisBackend = {
    isConnected: () => connected,
    async get(key: string) {
      return store.get(key) ?? null;
    },
    async set(key: string, value: string) {
      store.set(key, value);
    },
    async setNxPx(key: string, value: string) {
      if (store.has(key)) return false;
      store.set(key, value);
      return true;
    },
    async renewIfEquals(key: string, value: string) {
      return store.get(key) === value;
    },
    async delIfEquals(key: string, value: string) {
      if (store.get(key) === value) {
        store.delete(key);
      }
    },
    async del(...keys: string[]) {
      for (const k of keys) store.delete(k);
    },
  };
  return backend;
}

interface SeatRow {
  room_id: string;
  seat_no: number;
  user_id: string | null;
  user_name: string | null;
  avatar_url: string | null;
  is_locked: boolean;
  is_muted: boolean;
}

function createV16FakeDb(
  opts: {
    useAtomicRpc?: boolean;
    supportsV17ToggleLock?: boolean;
    preV16KeepOccupantOnLock?: boolean;
    useV15SnakeCaseKey?: boolean;
    omitPrevUserIdOnLock?: boolean;
    maxSeats?: number;
    rawMaxSeats?: any;
    omitMaxSeatsField?: boolean;
    omitRoom?: boolean;
    failRoomsRead?: boolean;
    failRoomSeatsRead?: boolean;
    hostId?: string | null;
  } = {},
) {
  const maxSeats = opts.maxSeats ?? 6;
  const roomObj: Record<string, any> = {
    id: ROOM_ID,
    host_id: opts.hostId === undefined ? HOST_ID : opts.hostId,
    is_live: true,
    is_family_only: false,
    theme_id: 'midnight',
  };
  if (!opts.omitMaxSeatsField) {
    roomObj.max_seats = opts.rawMaxSeats !== undefined ? opts.rawMaxSeats : maxSeats;
  }
  const rooms: Array<Record<string, any>> = opts.omitRoom ? [] : [roomObj];
  const rpcCalls: Array<{ fn: string; params: Record<string, any> }> = [];
  const seats: SeatRow[] = Array.from({ length: maxSeats }, (_, idx) => {
    const seatNo = idx + 1;
    if (seatNo === 1) {
      return {
        room_id: ROOM_ID,
        seat_no: 1,
        user_id: HOST_ID,
        user_name: 'Host',
        avatar_url: '',
        is_locked: false,
        is_muted: false,
      };
    }
    if (seatNo === 2) {
      return {
        room_id: ROOM_ID,
        seat_no: 2,
        user_id: USER_B_ID,
        user_name: 'Speaker B',
        avatar_url: '',
        is_locked: false,
        is_muted: false,
      };
    }
    if (seatNo === 3) {
      return {
        room_id: ROOM_ID,
        seat_no: 3,
        user_id: USER_C_ID,
        user_name: 'Speaker C',
        avatar_url: '',
        is_locked: false,
        is_muted: false,
      };
    }
    return {
      room_id: ROOM_ID,
      seat_no: seatNo,
      user_id: null,
      user_name: null,
      avatar_url: null,
      is_locked: false,
      is_muted: true,
    };
  });

  const db: any = {
    from(table: string) {
      const filters: Record<string, any> = {};
      let pendingUpdate: Record<string, any> | null = null;
      let pendingUpsert: Record<string, any> | null = null;

      const selectRows = () => {
        if (table === 'rooms') {
          return rooms.filter((r) => Object.entries(filters).every(([k, v]) => (r as any)[k] === v));
        }
        if (table === 'room_seats') {
          return seats.filter((s) => Object.entries(filters).every(([k, v]) => (s as any)[k] === v));
        }
        if (table === 'users') {
          const id = filters.id;
          return id ? [{ id, name: id === HOST_ID ? 'Host' : 'User', avatar_url: '' }] : [];
        }
        return [];
      };

      const chain: any = {
        select() {
          return chain;
        },
        eq(col: string, val: any) {
          filters[col] = val;
          return chain;
        },
        update(patch: Record<string, any>) {
          pendingUpdate = patch;
          return chain;
        },
        upsert(row: Record<string, any>) {
          pendingUpsert = row;
          return chain;
        },
        async maybeSingle() {
          if (table === 'rooms' && opts.failRoomsRead) {
            return { data: null, error: { message: 'Simulated rooms DB read error' } };
          }
          if (table === 'room_seats' && opts.failRoomSeatsRead) {
            return { data: null, error: { message: 'Simulated room_seats DB read error' } };
          }
          return { data: selectRows()[0] ?? null, error: null };
        },
        then(resolve: (val: any) => any, reject?: (err: any) => any) {
          if (table === 'rooms' && opts.failRoomsRead) {
            return Promise.resolve({ data: null, error: { message: 'Simulated rooms DB read error' } }).then(resolve, reject);
          }
          if (table === 'room_seats' && opts.failRoomSeatsRead && !pendingUpdate && !pendingUpsert) {
            return Promise.resolve({ data: null, error: { message: 'Simulated room_seats DB read error' } }).then(resolve, reject);
          }
          if (pendingUpsert && table === 'room_seats') {
            const existing = seats.find(
              (s) => s.room_id === pendingUpsert!.room_id && s.seat_no === pendingUpsert!.seat_no,
            );
            if (existing) {
              Object.assign(existing, pendingUpsert);
            } else {
              seats.push(pendingUpsert as SeatRow);
            }
            return Promise.resolve({ data: null, error: null }).then(resolve, reject);
          }
          if (pendingUpdate) {
            const target = table === 'rooms' ? rooms : table === 'room_seats' ? seats : [];
            for (const row of target) {
              if (Object.entries(filters).every(([k, v]) => (row as any)[k] === v)) {
                Object.assign(row, pendingUpdate);
              }
            }
            return Promise.resolve({ data: null, error: null }).then(resolve, reject);
          }
          return Promise.resolve({ data: selectRows(), error: null }).then(resolve, reject);
        },
      };
      return chain;
    },
  };

  if (opts.useAtomicRpc) {
    db.rpc = async (fnName: string, params: Record<string, any>) => {
      rpcCalls.push({ fn: fnName, params: { ...params } });
      if (fnName !== 'mutate_room_seat_atomic') {
        return { data: null, error: { code: '42883', message: `Unknown RPC ${fnName}` } };
      }

      const rawAction = String(params.p_action || '');
      const allowedActions = opts.supportsV17ToggleLock
        ? ['take', 'switch', 'leave', 'lock', 'unlock', 'toggle_lock', 'mute', 'unmute', 'kick']
        : ['take', 'switch', 'leave', 'lock', 'unlock', 'mute', 'unmute', 'kick'];
      if (!allowedActions.includes(rawAction)) {
        return { data: { ok: false, code: 'INVALID_ACTION', message: 'Invalid seat action' }, error: null };
      }

      const seatNo = Number(params.p_seat_no);
      const seat = seats.find((s) => s.room_id === params.p_room_id && s.seat_no === seatNo);
      if (!seat) {
        return { data: { ok: false, code: 'SEAT_NOT_FOUND', message: 'Seat does not exist' }, error: null };
      }

      let changed = false;
      let prevUserId: string | null = null;
      const action =
        rawAction === 'toggle_lock' ? (seat.is_locked ? 'unlock' : 'lock') : rawAction;
      const userId = params.p_user_id || null;
      const roomHostId = rooms.find((r) => r.id === params.p_room_id)?.host_id ?? null;

      if (opts.supportsV17ToggleLock && action === 'lock') {
        if (seatNo === 1) {
          return { data: { ok: false, code: 'FORBIDDEN', message: 'Host seat #1 cannot be locked' }, error: null };
        }
        if (seat.user_id && roomHostId && seat.user_id === roomHostId) {
          return { data: { ok: false, code: 'FORBIDDEN', message: 'Host seat cannot be locked' }, error: null };
        }
      }

      if (action === 'take') {
        if (!userId) {
          return { data: { ok: false, code: 'UNAUTHORIZED', message: 'Authenticated user required' }, error: null };
        }
        if (seat.is_locked && !params.p_via_invite) {
          return { data: { ok: false, code: 'SEAT_LOCKED', message: 'Seat is locked; request mic from host' }, error: null };
        }
        if (seat.user_id && seat.user_id !== userId) {
          return { data: { ok: false, code: 'SEAT_TAKEN', message: 'Seat already taken' }, error: null };
        }
        if (seat.user_id !== userId) {
          const other = seats.find((s) => s.room_id === params.p_room_id && s.seat_no !== seatNo && s.user_id === userId);
          if (other) {
            return { data: { ok: false, code: 'ALREADY_SEATED', message: `Already seated on Seat #${other.seat_no}` }, error: null };
          }
          seat.user_id = userId;
          seat.user_name = params.p_user_name || 'Speaker';
          seat.avatar_url = params.p_avatar_url || null;
          seat.is_locked = false;
          seat.is_muted = false;
          changed = true;
        }
      } else if (action === 'switch') {
        if (!userId) {
          return { data: { ok: false, code: 'UNAUTHORIZED', message: 'Authenticated user required' }, error: null };
        }
        if (seat.is_locked && !params.p_via_invite) {
          return { data: { ok: false, code: 'SEAT_LOCKED', message: 'Destination seat is locked' }, error: null };
        }
        const fromSeat = seats.find((s) => s.room_id === params.p_room_id && s.user_id === userId);
        if (!fromSeat) {
          return { data: { ok: false, code: 'NOT_SEATED', message: 'You must occupy a seat before switching' }, error: null };
        }
        fromSeat.user_id = null;
        fromSeat.user_name = null;
        fromSeat.avatar_url = null;
        fromSeat.is_muted = true;
        seat.user_id = userId;
        seat.user_name = params.p_user_name || 'Speaker';
        seat.avatar_url = params.p_avatar_url || null;
        seat.is_locked = false;
        seat.is_muted = false;
        changed = true;
      } else if (action === 'leave') {
        if (seat.user_id) {
          prevUserId = seat.user_id;
          seat.user_id = null;
          seat.user_name = null;
          seat.avatar_url = null;
          seat.is_muted = true;
          changed = true;
        }
      } else if (action === 'lock') {
        if (opts.preV16KeepOccupantOnLock) {
          if (!seat.is_locked) {
            seat.is_locked = true;
            changed = true;
          }
        } else {
          prevUserId = opts.omitPrevUserIdOnLock ? null : seat.user_id;
          changed = !seat.is_locked || seat.user_id !== null;
          seat.is_locked = true;
          seat.user_id = null;
          seat.user_name = null;
          seat.avatar_url = null;
          seat.is_muted = true;
        }
      } else if (action === 'unlock') {
        changed = seat.is_locked;
        seat.is_locked = false;
      }

      const mapped = seats
        .filter((s) => s.room_id === params.p_room_id)
        .sort((a, b) => a.seat_no - b.seat_no)
        .map((s) => ({
          seatNo: s.seat_no,
          userId: s.user_id || '',
          userName: s.user_name || (s.user_id ? 'Speaker' : 'Open'),
          avatar: s.avatar_url || '',
          locked: Boolean(s.is_locked),
          muted: Boolean(s.is_muted),
          speaking: Boolean(s.user_id && !s.is_muted),
          coinsEarned: 0,
        }));

      const dataPayload: Record<string, any> = {
        ok: true,
        changed,
        seats: mapped,
      };
      if (opts.supportsV17ToggleLock && (action === 'lock' || action === 'unlock')) {
        dataPayload.effectiveAction = action;
      }
      if (opts.useV15SnakeCaseKey) {
        dataPayload.previous_user_id = prevUserId;
      } else {
        dataPayload.prevUserId = prevUserId;
      }
      return {
        data: dataPayload,
        error: null,
      };
    };
  }

  return { db, seats, rpcCalls };
}

function createFakeIo() {
  const adapterRooms = new Map<string, Set<string>>();
  const socketsMap = new Map<string, any>();
  const ioEmits: Array<{ room: string; event: string; payload: any }> = [];

  const io: any = {
    sockets: {
      adapter: { rooms: adapterRooms },
      sockets: socketsMap,
    },
    to(room: string) {
      return {
        emit(event: string, payload: any) {
          ioEmits.push({ room, event, payload });
        },
      };
    },
  };

  function createSocket(userId: string, socketId: string) {
    const handlers: Record<string, (...args: any[]) => any> = {};
    const socketEmits: Array<{ event: string; payload: any }> = [];
    const rooms = new Set<string>([socketId, `user:${userId}`]);

    const addRoom = (r: string) => {
      if (!adapterRooms.has(r)) adapterRooms.set(r, new Set());
      adapterRooms.get(r)!.add(socketId);
    };
    addRoom(`user:${userId}`);

    const socket: any = {
      id: socketId,
      data: { userId },
      rooms,
      join(room: string) {
        rooms.add(room);
        addRoom(room);
      },
      leave(room: string) {
        rooms.delete(room);
        adapterRooms.get(room)?.delete(socketId);
      },
      on(event: string, fn: (...args: any[]) => any) {
        handlers[event] = fn;
      },
      emit(event: string, payload: any) {
        socketEmits.push({ event, payload });
      },
    };
    socketsMap.set(socketId, socket);
    return { socket, handlers, socketEmits };
  }

  return { io, ioEmits, createSocket };
}

function createMockLiveKit(opts: {
  onUpdateParticipant?: (callIndex: number, room: string, identity: string, options: any) => Promise<void> | void;
  onRemoveParticipant?: (callIndex: number, room: string, identity: string, options: any) => Promise<void> | void;
} = {}) {
  const calls: Array<{ method: 'updateParticipant' | 'removeParticipant' | 'deleteRoom'; args: any[] }> = [];
  let updateCount = 0;
  let removeCount = 0;
  const service: LiveKitRoomService = {
    async updateParticipant(room, identity, options) {
      updateCount += 1;
      calls.push({ method: 'updateParticipant', args: [room, identity, options] });
      if (opts.onUpdateParticipant) {
        await opts.onUpdateParticipant(updateCount, room, identity, options);
      }
      return {};
    },
    async removeParticipant(room, identity, options) {
      removeCount += 1;
      calls.push({ method: 'removeParticipant', args: [room, identity, options] });
      if (opts.onRemoveParticipant) {
        await opts.onRemoveParticipant(removeCount, room, identity, options);
      }
      return {};
    },
    async deleteRoom(room) {
      calls.push({ method: 'deleteRoom', args: [room] });
      return {};
    },
  };
  return { service, calls };
}

function resetState() {
  pkSessions.clear();
  roomHostIds.clear();
  roomSeats.clear();
  roomListeners.clear();
  roomThemesByRoom.clear();
  micRequestsByRoom.clear();
  seatInvites.clear();
  reconciliationPending.clear();
}

async function fetchLiveKitTokenForUser(db: any, redisBackend: RedisBackend, userId: string) {
  let authedId = userId;
  const app = express();
  app.use(express.json());
  app.use(
    '/api/livekit',
    createLiveKitRouter({
      requireAuthFn: async () => ({ id: authedId }),
      supabaseClient: db,
      redisBackend,
      getLiveKitConfigFn: () => ({ apiKey: 'lk-key', apiSecret: 'lk-secret-12345678901234567890' }),
    }),
  );

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const address = server.address();
  if (!address || typeof address === 'string') {
    server.close();
    throw new Error('Failed to bind ephemeral server');
  }

  try {
    const res = await fetch(`http://127.0.0.1:${address.port}/api/livekit/token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ roomId: ROOM_ID }),
    });
    return (await res.json()) as { token?: string; canPublish?: boolean; error?: string };
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
}

after(() => {
  redis.disconnect();
});

test('ROOM-011: locking an occupied seat via v16 RPC notifies and disconnects displaced occupant without affecting host or other speakers', async () => {
  resetState();
  const redisBackend = createInMemoryRedis();
  const { db } = createV16FakeDb({ useAtomicRpc: true });
  const lk = createMockLiveKit();
  const { io, ioEmits, createSocket } = createFakeIo();

  const host = createSocket(HOST_ID, 'sock-host');
  const speakerB = createSocket(USER_B_ID, 'sock-b');
  const speakerC = createSocket(USER_C_ID, 'sock-c');

  attachRoomHandlers(host.socket, io, HOST_ID, { supabaseClient: db, redisBackend, livekitService: lk.service });
  attachRoomHandlers(speakerB.socket, io, USER_B_ID, { supabaseClient: db, redisBackend, livekitService: lk.service });
  attachRoomHandlers(speakerC.socket, io, USER_C_ID, { supabaseClient: db, redisBackend, livekitService: lk.service });

  await host.handlers['room:join']({ roomId: ROOM_ID });
  await speakerB.handlers['room:join']({ roomId: ROOM_ID });
  await speakerC.handlers['room:join']({ roomId: ROOM_ID });

  ioEmits.length = 0;
  lk.calls.length = 0;

  await host.handlers['seat:lock']({ roomId: ROOM_ID, seatNo: 2, locked: true });

  // Authoritative seat update broadcasted: Seat #2 is cleared & locked; Seat #1 and #3 keep occupants
  const seatUpdates = ioEmits.filter((e) => e.room === ROOM_ID && e.event === 'seat:update');
  assert.equal(seatUpdates.length, 1);
  const updatedSeat2 = seatUpdates[0].payload.find((s: any) => s.seatNo === 2);
  assert.equal(updatedSeat2.userId, '');
  assert.equal(updatedSeat2.locked, true);
  assert.equal(updatedSeat2.muted, true);

  assert.equal(seatUpdates[0].payload.find((s: any) => s.seatNo === 1).userId, HOST_ID);
  assert.equal(seatUpdates[0].payload.find((s: any) => s.seatNo === 3).userId, USER_C_ID);

  // Displaced user notified via seat:removed, Host & Speaker C not notified
  assert.equal(
    ioEmits.filter((e) => e.room === `user:${USER_B_ID}` && e.event === 'seat:removed').length,
    1,
  );
  const removedEvent = ioEmits.find((e) => e.room === `user:${USER_B_ID}` && e.event === 'seat:removed');
  assert.deepEqual(removedEvent?.payload, { roomId: ROOM_ID, seatNo: 2 });
  assert.equal(
    ioEmits.some((e) => (e.room === `user:${HOST_ID}` || e.room === `user:${USER_C_ID}`) && e.event === 'seat:removed'),
    false,
  );

  // LiveKit publish revoked & participant removed ONLY for USER_B_ID
  const revokeCall = lk.calls.find((c) => c.method === 'updateParticipant' && c.args[1] === USER_B_ID);
  assert.ok(revokeCall);
  assert.deepEqual(revokeCall.args[2].permission, {
    canPublish: false,
    canPublishData: false,
    canSubscribe: true,
  });
  const removeCall = lk.calls.find((c) => c.method === 'removeParticipant' && c.args[1] === USER_B_ID);
  assert.ok(removeCall);
  assert.equal(typeof removeCall.args[2]?.revokeTokenTs, 'bigint');
  assert.equal(
    lk.calls.some((c) => c.args[1] === HOST_ID || c.args[1] === USER_C_ID),
    false,
  );

  // Repeated lock on already locked empty Seat #2 is idempotent
  ioEmits.length = 0;
  lk.calls.length = 0;
  await host.handlers['seat:lock']({ roomId: ROOM_ID, seatNo: 2, locked: true });
  assert.equal(ioEmits.length, 0);
  assert.equal(lk.calls.length, 0);

  // Stale client cannot reclaim locked Seat #2 via join or switch
  await speakerB.handlers['seat:join']({ roomId: ROOM_ID, seatNo: 2 });
  assert.equal(speakerB.socketEmits.at(-1)?.event, 'seat:error');
  assert.equal(speakerB.socketEmits.at(-1)?.payload.code, 'SEAT_LOCKED');

  await speakerB.handlers['seat:switch']({ roomId: ROOM_ID, fromSeatNo: 2, toSeatNo: 4 });
  assert.equal(speakerB.socketEmits.at(-1)?.event, 'seat:error');
  assert.equal(speakerB.socketEmits.at(-1)?.payload.code, 'NOT_SEATED');

  // Host retains LiveKit canPublish=true; displaced user gets canPublish=false
  const hostToken = await fetchLiveKitTokenForUser(db, redisBackend, HOST_ID);
  const displacedToken = await fetchLiveKitTokenForUser(db, redisBackend, USER_B_ID);
  assert.equal(hostToken.canPublish, true);
  assert.equal(displacedToken.canPublish, false);
});

test('ROOM-011: Redis fallback path also clears occupied seat and triggers full cleanup on seat:lock', async () => {
  resetState();
  const redisBackend = createInMemoryRedis();
  const { db } = createV16FakeDb({ useAtomicRpc: false });
  const lk = createMockLiveKit();
  const { io, ioEmits, createSocket } = createFakeIo();

  const host = createSocket(HOST_ID, 'sock-host');
  attachRoomHandlers(host.socket, io, HOST_ID, { supabaseClient: db, redisBackend, livekitService: lk.service });
  await host.handlers['room:join']({ roomId: ROOM_ID });

  ioEmits.length = 0;
  lk.calls.length = 0;

  await host.handlers['seat:lock']({ roomId: ROOM_ID, seatNo: 2, locked: true });

  const seats = roomSeats.get(ROOM_ID) || [];
  assert.equal(seats.find((s) => s.seatNo === 2)?.userId, '');
  assert.equal(seats.find((s) => s.seatNo === 2)?.locked, true);
  assert.equal(
    ioEmits.some((e) => e.room === `user:${USER_B_ID}` && e.event === 'seat:removed'),
    true,
  );
  assert.equal(lk.calls.some((c) => c.method === 'updateParticipant' && c.args[1] === USER_B_ID), true);
  assert.equal(lk.calls.some((c) => c.method === 'removeParticipant' && c.args[1] === USER_B_ID), true);
  assert.equal(lk.calls.some((c) => c.args[1] === HOST_ID || c.args[1] === USER_C_ID), false);
});

test('ROOM-011: locking an empty seat emits seat:update only, and non-host / Seat #1 lock attempts are rejected', async () => {
  resetState();
  const redisBackend = createInMemoryRedis();
  const { db } = createV16FakeDb({ useAtomicRpc: true });
  const lk = createMockLiveKit();
  const { io, ioEmits, createSocket } = createFakeIo();

  const host = createSocket(HOST_ID, 'sock-host');
  const speakerB = createSocket(USER_B_ID, 'sock-b');
  attachRoomHandlers(host.socket, io, HOST_ID, { supabaseClient: db, redisBackend, livekitService: lk.service });
  attachRoomHandlers(speakerB.socket, io, USER_B_ID, { supabaseClient: db, redisBackend, livekitService: lk.service });

  await host.handlers['room:join']({ roomId: ROOM_ID });
  await speakerB.handlers['room:join']({ roomId: ROOM_ID });

  ioEmits.length = 0;
  lk.calls.length = 0;

  // Non-host rejected
  await speakerB.handlers['seat:lock']({ roomId: ROOM_ID, seatNo: 4, locked: true });
  assert.equal(speakerB.socketEmits.at(-1)?.event, 'seat:error');
  assert.equal(speakerB.socketEmits.at(-1)?.payload.code, 'FORBIDDEN');
  assert.equal(ioEmits.length, 0);
  assert.equal(lk.calls.length, 0);

  // Locking empty seat #4 updates room seats without notifications or LiveKit calls
  await host.handlers['seat:lock']({ roomId: ROOM_ID, seatNo: 4, locked: true });
  assert.equal(ioEmits.filter((e) => e.event === 'seat:update').length, 1);
  assert.equal(ioEmits.some((e) => e.event === 'seat:removed'), false);
  assert.equal(lk.calls.length, 0);

  // Repeated lock on empty locked seat #4 is idempotent
  ioEmits.length = 0;
  await host.handlers['seat:lock']({ roomId: ROOM_ID, seatNo: 4, locked: true });
  assert.equal(ioEmits.length, 0);
  assert.equal(lk.calls.length, 0);

  // Locking host Seat #1 (both explicit and toggle) is rejected and host remains connected/seated
  await host.handlers['seat:lock']({ roomId: ROOM_ID, seatNo: 1, locked: true });
  assert.equal(host.socketEmits.at(-1)?.event, 'seat:error');
  assert.equal(host.socketEmits.at(-1)?.payload.code, 'FORBIDDEN');

  await host.handlers['seat:lock']({ roomId: ROOM_ID, seatNo: 1 });
  assert.equal(host.socketEmits.at(-1)?.event, 'seat:error');
  assert.equal(host.socketEmits.at(-1)?.payload.code, 'FORBIDDEN');

  assert.equal(roomSeats.get(ROOM_ID)?.find((s) => s.seatNo === 1)?.userId, HOST_ID);
  assert.equal(lk.calls.length, 0);
});

test('ROOM-011: missing/null prevUserId or pre-v16 non-clearing lock never crashes or removes unrelated users', async () => {
  // Case A: prevUserId is null even though seat was cleared
  resetState();
  const redisA = createInMemoryRedis();
  const dbMissingPrev = createV16FakeDb({ useAtomicRpc: true, omitPrevUserIdOnLock: true }).db;
  const lkA = createMockLiveKit();
  const ioA = createFakeIo();
  const hostA = ioA.createSocket(HOST_ID, 'sock-ha');
  attachRoomHandlers(hostA.socket, ioA.io, HOST_ID, {
    supabaseClient: dbMissingPrev,
    redisBackend: redisA,
    livekitService: lkA.service,
  });
  await hostA.handlers['room:join']({ roomId: ROOM_ID });
  ioA.ioEmits.length = 0;

  await hostA.handlers['seat:lock']({ roomId: ROOM_ID, seatNo: 2, locked: true });
  assert.equal(ioA.ioEmits.filter((e) => e.event === 'seat:update').length, 1);
  assert.equal(ioA.ioEmits.some((e) => e.event === 'seat:removed'), false);
  assert.equal(lkA.calls.length, 0);
  assert.equal(roomSeats.get(ROOM_ID)?.find((s) => s.seatNo === 3)?.userId, USER_C_ID);

  // Case B: pre-v16 RPC (v15 snake_case `previous_user_id`) keeps user_id on `lock`, so service immediately issues follow-up `leave` eviction
  resetState();
  const redisB = createInMemoryRedis();
  const dbPreV16 = createV16FakeDb({ useAtomicRpc: true, preV16KeepOccupantOnLock: true, useV15SnakeCaseKey: true }).db;
  const lkB = createMockLiveKit();
  const ioB = createFakeIo();
  const hostB = ioB.createSocket(HOST_ID, 'sock-hb');
  attachRoomHandlers(hostB.socket, ioB.io, HOST_ID, {
    supabaseClient: dbPreV16,
    redisBackend: redisB,
    livekitService: lkB.service,
  });
  await hostB.handlers['room:join']({ roomId: ROOM_ID });
  ioB.ioEmits.length = 0;

  await hostB.handlers['seat:lock']({ roomId: ROOM_ID, seatNo: 2, locked: true });
  const update = ioB.ioEmits.find((e) => e.event === 'seat:update');
  assert.ok(update);
  assert.equal(update.payload.find((s: any) => s.seatNo === 2)?.locked, true);
  assert.equal(update.payload.find((s: any) => s.seatNo === 2)?.userId, '');
  assert.equal(ioB.ioEmits.filter((e) => e.event === 'seat:removed').length, 1);
  assert.equal(lkB.calls.filter((c) => c.method === 'updateParticipant').length, 1);
  assert.equal(lkB.calls.filter((c) => c.method === 'removeParticipant').length, 1);

  // Unlocking after occupant eviction keeps seat empty and triggers no additional removal
  ioB.ioEmits.length = 0;
  lkB.calls.length = 0;
  await hostB.handlers['seat:lock']({ roomId: ROOM_ID, seatNo: 2, locked: false });
  const unlockUpdate = ioB.ioEmits.find((e) => e.event === 'seat:update');
  assert.ok(unlockUpdate);
  assert.equal(unlockUpdate.payload.find((s: any) => s.seatNo === 2)?.locked, false);
  assert.equal(unlockUpdate.payload.find((s: any) => s.seatNo === 2)?.userId, '');
  assert.equal(ioB.ioEmits.some((e) => e.event === 'seat:removed'), false);
  assert.equal(lkB.calls.length, 0);
});

test('ROOM-011: LiveKit transient failures retry within bounds without duplicate notifications', async () => {
  resetState();
  const redisBackend = createInMemoryRedis();
  const { db } = createV16FakeDb({ useAtomicRpc: true });
  const lk = createMockLiveKit({
    onUpdateParticipant(attempt) {
      if (attempt === 1) throw new Error('Transient LiveKit update timeout');
    },
    onRemoveParticipant(attempt) {
      if (attempt === 1) throw new Error('Transient LiveKit remove timeout');
    },
  });
  const { io, ioEmits, createSocket } = createFakeIo();
  const host = createSocket(HOST_ID, 'sock-host');
  attachRoomHandlers(host.socket, io, HOST_ID, {
    supabaseClient: db,
    redisBackend,
    livekitService: lk.service,
    livekitRetryDelaysMs: [0, 0],
  });

  await host.handlers['room:join']({ roomId: ROOM_ID });
  ioEmits.length = 0;
  lk.calls.length = 0;

  await host.handlers['seat:lock']({ roomId: ROOM_ID, seatNo: 2, locked: true });

  // seat:removed sent ONCE despite retry
  assert.equal(
    ioEmits.filter((e) => e.room === `user:${USER_B_ID}` && e.event === 'seat:removed').length,
    1,
  );
  // Attempt 1 failed updateParticipant + removeParticipant; Attempt 2 succeeded both (total 4 calls)
  assert.equal(lk.calls.filter((c) => c.method === 'updateParticipant').length, 2);
  assert.equal(lk.calls.filter((c) => c.method === 'removeParticipant').length, 2);
  assert.equal(host.socketEmits.some((e) => e.event === 'seat:cleanup_failed'), false);
});

test('ROOM-011: LiveKit partial and total failures log error/warn, enforce retry cap, and emit seat:cleanup_failed only when removal fails', async () => {
  // Case A: revoke succeeds, remove always fails -> remove retried up to cap (3), revoke NOT retried, error logged & seat:cleanup_failed emitted
  resetState();
  const redisA = createInMemoryRedis();
  const dbA = createV16FakeDb({ useAtomicRpc: true }).db;
  const lkA = createMockLiveKit({
    onRemoveParticipant() {
      throw new Error('LiveKit SFU remove down');
    },
  });
  const ioObjA = createFakeIo();
  const hostA = ioObjA.createSocket(HOST_ID, 'sock-host-a');
  attachRoomHandlers(hostA.socket, ioObjA.io, HOST_ID, {
    supabaseClient: dbA,
    redisBackend: redisA,
    livekitService: lkA.service,
    livekitRetryDelaysMs: [0, 0],
  });
  await hostA.handlers['room:join']({ roomId: ROOM_ID });
  ioObjA.ioEmits.length = 0;

  const origConsoleError = console.error;
  const errorLogs: string[] = [];
  console.error = (...args: any[]) => {
    errorLogs.push(args.map(String).join(' '));
  };
  try {
    await hostA.handlers['seat:lock']({ roomId: ROOM_ID, seatNo: 2, locked: true });
  } finally {
    console.error = origConsoleError;
  }

  assert.equal(lkA.calls.filter((c) => c.method === 'updateParticipant').length, 1);
  assert.equal(lkA.calls.filter((c) => c.method === 'removeParticipant').length, 3);
  assert.equal(ioObjA.ioEmits.filter((e) => e.event === 'seat:removed').length, 0);
  const cleanupFail = hostA.socketEmits.find((e) => e.event === 'seat:cleanup_failed');
  assert.ok(cleanupFail);
  assert.deepEqual(cleanupFail.payload, {
    roomId: ROOM_ID,
    seatNo: 2,
    targetUserId: USER_B_ID,
    operation: 'remove_participant',
    revoked: true,
    removed: false,
    partial: true,
    attempts: 3,
    errorCode: 'REMOVE_FAILED',
  });
  assert.equal(
    errorLogs.some((line) => line.includes('seat_cleanup_failed') && line.includes(ROOM_ID) && line.includes(USER_B_ID)),
    true,
  );

  // Case B: revoke always fails, remove succeeds -> partial cleanup succeeds on attempt 1 without false cleanup_failed
  resetState();
  const redisB = createInMemoryRedis();
  const dbB = createV16FakeDb({ useAtomicRpc: true }).db;
  const lkB = createMockLiveKit({
    onUpdateParticipant() {
      throw new Error('LiveKit updateParticipant unavailable');
    },
  });
  const ioObjB = createFakeIo();
  const hostB = ioObjB.createSocket(HOST_ID, 'sock-host-b');
  attachRoomHandlers(hostB.socket, ioObjB.io, HOST_ID, {
    supabaseClient: dbB,
    redisBackend: redisB,
    livekitService: lkB.service,
    livekitRetryDelaysMs: [0, 0],
  });
  await hostB.handlers['room:join']({ roomId: ROOM_ID });
  ioObjB.ioEmits.length = 0;

  await hostB.handlers['seat:lock']({ roomId: ROOM_ID, seatNo: 2, locked: true });
  assert.equal(lkB.calls.filter((c) => c.method === 'updateParticipant').length, 1);
  assert.equal(lkB.calls.filter((c) => c.method === 'removeParticipant').length, 1);
  assert.equal(hostB.socketEmits.some((e) => e.event === 'seat:cleanup_failed'), false);

  // Case C: both revoke and remove fail permanently -> 3 bounded attempts each, cleanup_failed emitted
  resetState();
  const redisC = createInMemoryRedis();
  const dbC = createV16FakeDb({ useAtomicRpc: true }).db;
  const lkC = createMockLiveKit({
    onUpdateParticipant() {
      throw new Error('SFU down');
    },
    onRemoveParticipant() {
      throw new Error('SFU down');
    },
  });
  const ioObjC = createFakeIo();
  const hostC = ioObjC.createSocket(HOST_ID, 'sock-host-c');
  attachRoomHandlers(hostC.socket, ioObjC.io, HOST_ID, {
    supabaseClient: dbC,
    redisBackend: redisC,
    livekitService: lkC.service,
    livekitRetryDelaysMs: [0, 0],
  });
  await hostC.handlers['room:join']({ roomId: ROOM_ID });
  ioObjC.ioEmits.length = 0;

  await hostC.handlers['seat:lock']({ roomId: ROOM_ID, seatNo: 2, locked: true });
  assert.equal(lkC.calls.filter((c) => c.method === 'updateParticipant').length, 3);
  assert.equal(lkC.calls.filter((c) => c.method === 'removeParticipant').length, 3);
  assert.equal(ioObjC.ioEmits.filter((e) => e.event === 'seat:removed').length, 0);
  const bothFailed = hostC.socketEmits.find((e) => e.event === 'seat:cleanup_failed');
  assert.ok(bothFailed);
  assert.equal(bothFailed.payload.revoked, false);
  assert.equal(bothFailed.payload.removed, false);
  assert.equal(bothFailed.payload.attempts, 3);
});

test('ROOM-011: toggle-mode fails closed under v16 when Redis is down, runs atomically under v17 when Redis is down, and reconciles under Redis lock when Redis is up', async () => {
  // 1a. Pre-v17 RPC (lacks native toggle_lock) + Redis disconnected -> FAILS CLOSED (never uses in-process lock fallback)
  resetState();
  const disconnectedRedis = createInMemoryRedis({ connected: false });
  const { db: dbV16, seats: v16Seats } = createV16FakeDb({ useAtomicRpc: true, maxSeats: 6 });
  const lkV16 = createMockLiveKit();
  const ioV16 = createFakeIo();

  const hostV16 = ioV16.createSocket(HOST_ID, 'sock-host-v16');
  hostV16.socket.join(ROOM_ID);
  attachRoomHandlers(hostV16.socket, ioV16.io, HOST_ID, {
    supabaseClient: dbV16,
    redisBackend: disconnectedRedis,
    livekitService: lkV16.service,
  });

  await hostV16.handlers['seat:lock']({ roomId: ROOM_ID, seatNo: 2 });
  assert.equal(hostV16.socketEmits.at(-1)?.event, 'seat:error');
  assert.equal(hostV16.socketEmits.at(-1)?.payload.code, 'SEAT_UNAVAILABLE');
  assert.equal(v16Seats.find((s) => s.seat_no === 2)?.user_id, USER_B_ID);
  assert.equal(v16Seats.find((s) => s.seat_no === 2)?.is_locked, false);
  assert.equal(lkV16.calls.length, 0);

  // Direct service-level check also throws RedisUnavailableError when v16 + Redis down
  await assert.rejects(
    mutateRoomSeatLocked(ROOM_ID, 'toggle_lock', 2, undefined, { db: dbV16, redisBackend: disconnectedRedis }),
    (err) => err instanceof RedisUnavailableError,
  );

  // No-RPC DB + Redis down also fails closed for toggle_lock
  const { db: dbNoRpc } = createV16FakeDb({ useAtomicRpc: false, maxSeats: 6 });
  await assert.rejects(
    mutateRoomSeatLocked(ROOM_ID, 'toggle_lock', 2, undefined, { db: dbNoRpc, redisBackend: disconnectedRedis }),
    (err) => err instanceof RedisUnavailableError,
  );

  // 1b. v17 atomic toggle_lock RPC + cold cache + 6-seat room + Redis disconnected -> SUCCEEDS atomically in Postgres
  resetState();
  const { db } = createV16FakeDb({ useAtomicRpc: true, supportsV17ToggleLock: true, maxSeats: 6 });
  const lk = createMockLiveKit();
  const { io, ioEmits, createSocket } = createFakeIo();

  const host = createSocket(HOST_ID, 'sock-host');
  host.socket.join(ROOM_ID);
  attachRoomHandlers(host.socket, io, HOST_ID, {
    supabaseClient: db,
    redisBackend: disconnectedRedis,
    livekitService: lk.service,
  });

  // Toggling seat #8 on a 6-seat room fails with SEAT_NOT_FOUND (no hardcoded 12 seats)
  await host.handlers['seat:lock']({ roomId: ROOM_ID, seatNo: 8 });
  assert.equal(host.socketEmits.at(-1)?.event, 'seat:error');
  assert.equal(host.socketEmits.at(-1)?.payload.code, 'SEAT_NOT_FOUND');

  // Toggle occupied Seat #2 without payload.locked on cold cache & disconnected Redis
  await host.handlers['seat:lock']({ roomId: ROOM_ID, seatNo: 2 });
  const update1 = ioEmits.find((e) => e.event === 'seat:update');
  assert.ok(update1);
  assert.equal(update1.payload.length, 6);
  assert.equal(update1.payload.find((s: any) => s.seatNo === 2)?.locked, true);
  assert.equal(update1.payload.find((s: any) => s.seatNo === 2)?.userId, '');
  assert.equal(lk.calls.some((c) => c.method === 'removeParticipant' && c.args[1] === USER_B_ID), true);

  // Concurrent toggles under v17 with Redis disconnected serialize atomically on Seat #4
  ioEmits.length = 0;
  await Promise.all([
    host.handlers['seat:lock']({ roomId: ROOM_ID, seatNo: 4 }),
    host.handlers['seat:lock']({ roomId: ROOM_ID, seatNo: 4 }),
  ]);
  const v17Updates = ioEmits.filter((e) => e.event === 'seat:update');
  assert.equal(v17Updates.length, 2);
  assert.equal(v17Updates[0].payload.find((s: any) => s.seatNo === 4)?.locked, true);
  assert.equal(v17Updates[1].payload.find((s: any) => s.seatNo === 4)?.locked, false);

  // 2. Poisoned stale Redis cache + v16 DB + Redis connected + reconciliationPending -> authoritative DB wins under Redis lock
  resetState();
  const connectedRedis = createInMemoryRedis({ connected: true });
  const { db: db2 } = createV16FakeDb({ useAtomicRpc: true, maxSeats: 6 });
  const lk2 = createMockLiveKit();
  const io2 = createFakeIo();
  const host2 = io2.createSocket(HOST_ID, 'sock-host-2');
  host2.socket.join(ROOM_ID);
  attachRoomHandlers(host2.socket, io2.io, HOST_ID, {
    supabaseClient: db2,
    redisBackend: connectedRedis,
    livekitService: lk2.service,
  });

  // Poison Redis saying Seat #2 is ALREADY locked & empty, while DB has Seat #2 UNLOCKED & occupied by USER_B_ID
  await setSeatsRedis(
    ROOM_ID,
    Array.from({ length: 6 }, (_, i) => ({
      seatNo: i + 1,
      userId: '',
      userName: 'Open',
      avatar: '',
      locked: i + 1 === 2,
      muted: true,
      speaking: false,
      coinsEarned: 0,
    })),
    connectedRedis,
  );
  reconciliationPending.add(ROOM_ID);

  await host2.handlers['seat:lock']({ roomId: ROOM_ID, seatNo: 2 });
  const update2 = io2.ioEmits.find((e) => e.event === 'seat:update');
  assert.ok(update2);
  assert.equal(update2.payload.find((s: any) => s.seatNo === 2)?.locked, true);
  assert.equal(lk2.calls.some((c) => c.method === 'removeParticipant' && c.args[1] === USER_B_ID), true);

  // 3. Concurrent toggles on Seat #4 serialize under distributed Redis lock: first locks, second unlocks -> final locked=false
  io2.ioEmits.length = 0;
  await Promise.all([
    host2.handlers['seat:lock']({ roomId: ROOM_ID, seatNo: 4 }),
    host2.handlers['seat:lock']({ roomId: ROOM_ID, seatNo: 4 }),
  ]);
  const seatUpdates = io2.ioEmits.filter((e) => e.event === 'seat:update');
  assert.equal(seatUpdates.length, 2);
  assert.equal(seatUpdates[0].payload.find((s: any) => s.seatNo === 4)?.locked, true);
  assert.equal(seatUpdates[1].payload.find((s: any) => s.seatNo === 4)?.locked, false);
});

test('ROOM-011: delayed LiveKit cleanup aborts, restores publish, and does NOT emit false seat:removed if displaced user joins another seat before removal', async () => {
  resetState();
  const redisBackend = createInMemoryRedis();
  const { db, seats } = createV16FakeDb({ useAtomicRpc: true });

  // Simulate USER_B_ID claiming Seat #4 via DB/seat service while updateParticipant is in-flight
  const lk = createMockLiveKit({
    async onUpdateParticipant(callNum, _room, identity) {
      if (callNum === 1 && identity === USER_B_ID) {
        const seat4 = seats.find((s) => s.seat_no === 4)!;
        seat4.user_id = USER_B_ID;
        seat4.user_name = 'Speaker B';
        seat4.is_muted = false;
      }
    },
  });

  const { io, ioEmits, createSocket } = createFakeIo();
  const host = createSocket(HOST_ID, 'sock-host');
  attachRoomHandlers(host.socket, io, HOST_ID, {
    supabaseClient: db,
    redisBackend,
    livekitService: lk.service,
  });

  await host.handlers['room:join']({ roomId: ROOM_ID });
  lk.calls.length = 0;
  ioEmits.length = 0;

  await host.handlers['seat:lock']({ roomId: ROOM_ID, seatNo: 2, locked: true });

  // Because USER_B_ID joined Seat #4 before removeParticipant, removeParticipant MUST NOT run,
  // updateParticipant restores canPublish=true on the second call, and NO false seat:removed is sent.
  assert.equal(lk.calls.some((c) => c.method === 'removeParticipant'), false);
  assert.equal(ioEmits.some((e) => e.event === 'seat:removed'), false);
  const updates = lk.calls.filter((c) => c.method === 'updateParticipant' && c.args[1] === USER_B_ID);
  assert.equal(updates.length, 2);
  assert.equal(updates[0].args[2].permission.canPublish, false);
  assert.equal(updates[1].args[2].permission.canPublish, true);
  assert.equal(host.socketEmits.some((e) => e.event === 'seat:cleanup_failed'), false);
});

test('ROOM-011: host-occupied seat protection prevents locking host after seat:switch at handler, RPC service, and fallback boundaries', async () => {
  // 1. Socket handler + RPC path after legitimate host seat:switch (1 -> 4)
  resetState();
  const redisA = createInMemoryRedis();
  const { db: dbRpc } = createV16FakeDb({ useAtomicRpc: true });
  const lkA = createMockLiveKit();
  const { io: ioA, createSocket: createSocketA } = createFakeIo();
  const hostA = createSocketA(HOST_ID, 'sock-host-a');
  attachRoomHandlers(hostA.socket, ioA, HOST_ID, {
    supabaseClient: dbRpc,
    redisBackend: redisA,
    livekitService: lkA.service,
  });
  await hostA.handlers['room:join']({ roomId: ROOM_ID });

  await hostA.handlers['seat:switch']({ roomId: ROOM_ID, fromSeatNo: 1, toSeatNo: 4 });
  assert.equal(roomSeats.get(ROOM_ID)?.find((s) => s.seatNo === 4)?.userId, HOST_ID);

  // Explicit lock & toggle lock on host's occupied Seat #4 rejected FORBIDDEN
  await hostA.handlers['seat:lock']({ roomId: ROOM_ID, seatNo: 4, locked: true });
  assert.equal(hostA.socketEmits.at(-1)?.event, 'seat:error');
  assert.equal(hostA.socketEmits.at(-1)?.payload.code, 'FORBIDDEN');

  await hostA.handlers['seat:lock']({ roomId: ROOM_ID, seatNo: 4 });
  assert.equal(hostA.socketEmits.at(-1)?.event, 'seat:error');
  assert.equal(hostA.socketEmits.at(-1)?.payload.code, 'FORBIDDEN');
  assert.equal(roomSeats.get(ROOM_ID)?.find((s) => s.seatNo === 4)?.userId, HOST_ID);
  assert.equal(lkA.calls.length, 0);

  // Direct service-level protection on RPC path (Seat #1 and host-occupied Seat #4)
  const rpcSeat1 = await mutateRoomSeatLocked(ROOM_ID, 'lock', 1, undefined, { db: dbRpc, redisBackend: redisA });
  assert.equal(rpcSeat1.ok, false);
  if (!rpcSeat1.ok) assert.equal(rpcSeat1.code, 'FORBIDDEN');

  const rpcSeat4 = await mutateRoomSeatLocked(ROOM_ID, 'lock', 4, undefined, { db: dbRpc, redisBackend: redisA });
  assert.equal(rpcSeat4.ok, false);
  if (!rpcSeat4.ok) assert.equal(rpcSeat4.code, 'FORBIDDEN');

  // 2. Direct service-level protection on Redis fallback path (without .rpc)
  resetState();
  const redisB = createInMemoryRedis();
  const { db: dbFallback } = createV16FakeDb({ useAtomicRpc: false });
  const ioB = createFakeIo();
  const hostB = ioB.createSocket(HOST_ID, 'sock-host-b');
  attachRoomHandlers(hostB.socket, ioB.io, HOST_ID, {
    supabaseClient: dbFallback,
    redisBackend: redisB,
    livekitService: lkA.service,
  });
  await hostB.handlers['room:join']({ roomId: ROOM_ID });
  await hostB.handlers['seat:switch']({ roomId: ROOM_ID, fromSeatNo: 1, toSeatNo: 4 });

  const fbSeat1 = await mutateRoomSeatLocked(ROOM_ID, 'lock', 1, undefined, { db: dbFallback, redisBackend: redisB });
  assert.equal(fbSeat1.ok, false);
  if (!fbSeat1.ok) assert.equal(fbSeat1.code, 'FORBIDDEN');

  const fbSeat4 = await mutateRoomSeatLocked(ROOM_ID, 'lock', 4, undefined, { db: dbFallback, redisBackend: redisB });
  assert.equal(fbSeat4.ok, false);
  if (!fbSeat4.ok) assert.equal(fbSeat4.code, 'FORBIDDEN');

  // Locking speaker-occupied Seat #2 still works normally
  const fbSeat2 = await mutateRoomSeatLocked(ROOM_ID, 'lock', 2, undefined, { db: dbFallback, redisBackend: redisB });
  assert.equal(fbSeat2.ok, true);
  if (fbSeat2.ok) assert.equal(fbSeat2.previousUserId, USER_B_ID);
});

test('ROOM-011: resolveAuthoritativeRoomSeatCount, leaveAllSeatsForUserLocked, and lockAllSeatsLocked fail closed on DB error, missing room, invalid max_seats, empty cache, and Redis down', async () => {
  // 1. DB error -> SEAT_UNAVAILABLE (never ignores { error } or assumes 12)
  resetState();
  const redisUp = createInMemoryRedis({ connected: true });
  const { db: dbErr } = createV16FakeDb({ failRoomsRead: true, maxSeats: 6 });
  const errRes = await resolveAuthoritativeRoomSeatCount(ROOM_ID, dbErr, redisUp);
  assert.equal(errRes.ok, false);
  if (!errRes.ok) assert.equal(errRes.code, 'SEAT_UNAVAILABLE');

  // 2. Missing room -> ROOM_NOT_FOUND
  resetState();
  const { db: dbMissing } = createV16FakeDb({ omitRoom: true });
  const missingRes = await resolveAuthoritativeRoomSeatCount(ROOM_ID, dbMissing, redisUp);
  assert.equal(missingRes.ok, false);
  if (!missingRes.ok) assert.equal(missingRes.code, 'ROOM_NOT_FOUND');

  // 3. Invalid max_seats values (0, 1, -1, 31, 'bad', null) -> SEAT_UNAVAILABLE
  for (const badVal of [0, 1, -1, 31, 'bad', null]) {
    resetState();
    const { db: dbBad } = createV16FakeDb({ rawMaxSeats: badVal });
    const badRes = await resolveAuthoritativeRoomSeatCount(ROOM_ID, dbBad, redisUp);
    assert.equal(badRes.ok, false, `Expected failure for max_seats=${String(badVal)}`);
    if (!badRes.ok) assert.equal(badRes.code, 'SEAT_UNAVAILABLE');
  }

  // 4. Empty cache with db=null -> SEAT_UNAVAILABLE (no silent 12)
  resetState();
  const emptyCacheRes = await resolveAuthoritativeRoomSeatCount(ROOM_ID, null, redisUp);
  assert.equal(emptyCacheRes.ok, false);
  if (!emptyCacheRes.ok) assert.equal(emptyCacheRes.code, 'SEAT_UNAVAILABLE');

  // 5. Redis unavailable with db=null -> SEAT_UNAVAILABLE (even if stale roomSeats exists in memory)
  resetState();
  const redisDown = createInMemoryRedis({ connected: false });
  roomSeats.set(ROOM_ID, [
    { seatNo: 1, userId: '', userName: 'Open', avatar: '', locked: false, muted: true, speaking: false, coinsEarned: 0 },
    { seatNo: 2, userId: '', userName: 'Open', avatar: '', locked: false, muted: true, speaking: false, coinsEarned: 0 },
  ]);
  const redisDownRes = await resolveAuthoritativeRoomSeatCount(ROOM_ID, null, redisDown);
  assert.equal(redisDownRes.ok, false);
  if (!redisDownRes.ok) assert.equal(redisDownRes.code, 'SEAT_UNAVAILABLE');

  // 6a. Valid persisted seat-count fallback in Redis with db=null -> returns persisted 8 seats
  resetState();
  await setSeatsRedis(
    ROOM_ID,
    Array.from({ length: 8 }, (_, idx) => ({
      seatNo: idx + 1,
      userId: '',
      userName: 'Open',
      avatar: '',
      locked: false,
      muted: true,
      speaking: false,
      coinsEarned: 0,
    })),
    redisUp,
  );
  const persistedRes = await resolveAuthoritativeRoomSeatCount(ROOM_ID, null, redisUp);
  assert.equal(persistedRes.ok, true);
  if (persistedRes.ok) assert.equal(persistedRes.seatCount, 8);

  // 6b. Existing room omitting max_seats column uses schema default 12 ONLY because room exists
  resetState();
  const { db: dbSchemaDefault } = createV16FakeDb({ omitMaxSeatsField: true });
  const schemaDefaultRes = await resolveAuthoritativeRoomSeatCount(ROOM_ID, dbSchemaDefault, redisUp);
  assert.equal(schemaDefaultRes.ok, true);
  if (schemaDefaultRes.ok) assert.equal(schemaDefaultRes.seatCount, 12);

  // 7. leaveAllSeatsForUserLocked & lockAllSeatsLocked respect authoritative room seat counts and fail closed
  resetState();
  const coldRedis16 = createInMemoryRedis({ connected: true });
  const { db: db16, seats: seats16 } = createV16FakeDb({ useAtomicRpc: true, maxSeats: 16 });
  // Move speaker to Seat #16 (> 12) so hardcoded 12 would have missed them on cold Redis
  const seat2Clear = seats16.find((s) => s.seat_no === 2)!;
  seat2Clear.user_id = null;
  seat2Clear.user_name = null;
  seat2Clear.is_muted = true;
  const seat16 = seats16.find((s) => s.seat_no === 16)!;
  seat16.user_id = USER_B_ID;
  seat16.user_name = 'Speaker B';
  seat16.is_muted = false;
  const leave16Res = await leaveAllSeatsForUserLocked(ROOM_ID, USER_B_ID, {
    db: db16,
    redisBackend: coldRedis16,
  });
  assert.equal(leave16Res.ok, true);
  assert.equal(leave16Res.changed, true);
  assert.deepEqual(leave16Res.vacatedSeatNos, [16]);
  assert.equal(leave16Res.seats.length, 16);
  assert.equal(leave16Res.seats.find((s) => s.seatNo === 16)?.userId, '');

  // Missing room fails closed on leaveAllSeatsForUserLocked & lockAllSeatsLocked
  resetState();
  const leaveMissing = await leaveAllSeatsForUserLocked(ROOM_ID, USER_B_ID, { db: dbMissing, redisBackend: createInMemoryRedis() });
  assert.equal(leaveMissing.ok, false);
  assert.equal(leaveMissing.code, 'ROOM_NOT_FOUND');

  resetState();
  const { db: db6 } = createV16FakeDb({ useAtomicRpc: true, maxSeats: 6 });
  const lockAll6 = await lockAllSeatsLocked(ROOM_ID, true, { db: db6, redisBackend: createInMemoryRedis() });
  assert.equal(lockAll6.ok, true);
  assert.equal(lockAll6.seats.length, 6);

  resetState();
  const lockAllErr = await lockAllSeatsLocked(ROOM_ID, true, { db: dbErr, redisBackend: createInMemoryRedis() });
  assert.equal(lockAllErr.ok, false);
  assert.equal(lockAllErr.code, 'SEAT_UNAVAILABLE');
});

test('ROOM-011: LiveKit restoreLiveKitParticipantPublish failure logs structured error and emits host cleanup_failed without false success', async () => {
  resetState();
  const redisBackend = createInMemoryRedis();
  const { db, seats } = createV16FakeDb({ useAtomicRpc: true });

  // Attempt 1 updateParticipant revokes and USER_B re-seats on Seat #4; Attempt 2 (restore) fails!
  const lk = createMockLiveKit({
    async onUpdateParticipant(callNum, _room, identity) {
      if (callNum === 1 && identity === USER_B_ID) {
        const seat4 = seats.find((s) => s.seat_no === 4)!;
        seat4.user_id = USER_B_ID;
        seat4.user_name = 'Speaker B';
        seat4.is_muted = false;
      } else if (callNum === 2 && identity === USER_B_ID) {
        throw new Error('LiveKit restore publish timeout');
      }
    },
  });

  const { io, ioEmits, createSocket } = createFakeIo();
  const host = createSocket(HOST_ID, 'sock-host');
  attachRoomHandlers(host.socket, io, HOST_ID, {
    supabaseClient: db,
    redisBackend,
    livekitService: lk.service,
  });

  await host.handlers['room:join']({ roomId: ROOM_ID });
  lk.calls.length = 0;
  ioEmits.length = 0;

  const errorLogs: string[] = [];
  const origConsoleError = console.error;
  console.error = (...args: any[]) => {
    errorLogs.push(args.map(String).join(' '));
  };
  try {
    await host.handlers['seat:lock']({ roomId: ROOM_ID, seatNo: 2, locked: true });
  } finally {
    console.error = origConsoleError;
  }

  assert.equal(lk.calls.some((c) => c.method === 'removeParticipant'), false);
  assert.equal(ioEmits.some((e) => e.event === 'seat:removed'), false);

  const restoreFailEvent = host.socketEmits.find((e) => e.event === 'seat:cleanup_failed');
  assert.ok(restoreFailEvent);
  assert.deepEqual(restoreFailEvent.payload, {
    roomId: ROOM_ID,
    seatNo: 2,
    targetUserId: USER_B_ID,
    operation: 'restore_publish',
    revoked: true,
    removed: false,
    restored: false,
    partial: true,
    attempts: 1,
    errorCode: 'RESTORE_PUBLISH_FAILED',
  });
  assert.equal(
    errorLogs.some(
      (line) =>
        line.includes('seat_publish_restore_failed') &&
        line.includes(ROOM_ID) &&
        line.includes(USER_B_ID) &&
        line.includes('"seatNo":2') &&
        line.includes('restoreLiveKitParticipantPublish'),
    ),
    true,
  );
});

test('ROOM-011: host-seat pre-check fails closed on DB read errors (rooms & room_seats) and never treats DB error as empty host ID', async () => {
  // 1. room_seats read error on explicit lock -> SEAT_UNAVAILABLE, RPC never invoked
  resetState();
  const redisA = createInMemoryRedis();
  const { db: dbSeatErr, rpcCalls: rpcCallsA } = createV16FakeDb({
    useAtomicRpc: true,
    failRoomSeatsRead: true,
  });
  const resSeatErr = await mutateRoomSeatLocked(ROOM_ID, 'lock', 2, undefined, {
    db: dbSeatErr,
    redisBackend: redisA,
  });
  assert.equal(resSeatErr.ok, false);
  if (!resSeatErr.ok) assert.equal(resSeatErr.code, 'SEAT_UNAVAILABLE');
  assert.equal(rpcCallsA.length, 0);

  // 2. rooms read error during lock (even if stale roomHostIds was warmed) -> SEAT_UNAVAILABLE, RPC never invoked
  resetState();
  const redisB = createInMemoryRedis();
  const { db: dbRoomsErr, rpcCalls: rpcCallsB } = createV16FakeDb({
    useAtomicRpc: true,
    failRoomsRead: true,
  });
  roomHostIds.set(ROOM_ID, HOST_ID);
  const resRoomsErr = await mutateRoomSeatLocked(ROOM_ID, 'lock', 2, undefined, {
    db: dbRoomsErr,
    redisBackend: redisB,
  });
  assert.equal(resRoomsErr.ok, false);
  if (!resRoomsErr.ok) assert.equal(resRoomsErr.code, 'SEAT_UNAVAILABLE');
  assert.equal(rpcCallsB.length, 0);

  // 3. rooms read error on Redis fallback path (no .rpc) also fails closed without locking Seat #2
  resetState();
  const redisC = createInMemoryRedis();
  const { db: dbFbErr, seats: fbSeats } = createV16FakeDb({
    useAtomicRpc: false,
    failRoomsRead: true,
  });
  await setSeatsRedis(
    ROOM_ID,
    [
      { seatNo: 1, userId: '', userName: 'Open', avatar: '', locked: false, muted: true, speaking: false, coinsEarned: 0 },
      { seatNo: 2, userId: HOST_ID, userName: 'Host', avatar: '', locked: false, muted: false, speaking: true, coinsEarned: 0 },
    ],
    redisC,
  );
  const resFbErr = await mutateRoomSeatLocked(ROOM_ID, 'lock', 2, undefined, {
    db: dbFbErr,
    redisBackend: redisC,
  });
  assert.equal(resFbErr.ok, false);
  if (!resFbErr.ok) assert.equal(resFbErr.code, 'SEAT_UNAVAILABLE');
  assert.equal(fbSeats.find((s) => s.seat_no === 2)?.user_id, USER_B_ID);
});

test('ROOM-011: proposed v17 SQL migration preserves signature and adds atomic toggle_lock and host-seat guards without execution', () => {
  const sqlPath = path.resolve(
    __dirname,
    '../../infra/supabase/migrations/supabase_v17_seat_toggle_and_host_lock.sql',
  );
  const sql = fs.readFileSync(sqlPath, 'utf8');

  assert.match(sql, /CREATE OR REPLACE FUNCTION public\.mutate_room_seat_atomic\(/i);
  assert.match(sql, /p_action NOT IN \('take', 'switch', 'leave', 'lock', 'unlock', 'toggle_lock', 'mute', 'unmute', 'kick'\)/i);
  assert.match(sql, /IF p_action = 'toggle_lock' THEN/i);
  assert.match(sql, /IF v_resolved_action = 'lock' THEN/i);
  assert.match(sql, /IF p_seat_no = 1 THEN[\s\S]*'Host seat #1 cannot be locked'/i);
  assert.match(sql, /v_seat\.user_id = v_room\.host_id[\s\S]*'Host seat cannot be locked'/i);
  assert.match(sql, /'effectiveAction'/i);
  assert.match(sql, /'prevUserId',\s*v_prev_user_id/i);
  assert.match(sql, /REVOKE ALL ON FUNCTION public\.mutate_room_seat_atomic\(TEXT, TEXT, INT, UUID, TEXT, TEXT, BOOLEAN\) FROM PUBLIC, anon, authenticated;/i);
  assert.match(sql, /GRANT EXECUTE ON FUNCTION public\.mutate_room_seat_atomic\(TEXT, TEXT, INT, UUID, TEXT, TEXT, BOOLEAN\) TO service_role;/i);
});
