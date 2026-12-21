import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import express from 'express';
import {
  micRequestsByRoom,
  pkSessions,
  roomHostIds,
  roomListeners,
  roomSeats,
  roomThemesByRoom,
  seatInvites,
} from '../src/lib/state';
import { RedisBackend, RedisUnavailableError, redis } from '../src/services/redis';
import {
  buildDefaultSeats,
  endRoomAuthoritative,
  hydrateSeatsFromSupabase,
  isRoomHost,
  mutateRoomSeatLocked,
  reconcileRoomSeatsFromDb,
  reconciliationPending,
  verifyLiveRoomAccess,
  verifyRoomHost,
  withRoomLock,
} from '../src/services/rooms';
import { createAccountRouter } from '../src/routes/account';
import { createLiveKitRouter } from '../src/routes/livekit';
import { createRoomsRouter } from '../src/routes/rooms';
import { attachRoomHandlers, leaveRoomAndCleanup } from '../src/sockets/room';
import { attachPkHandlers } from '../src/sockets/pk';

const HOST_ID = '11111111-1111-4111-8111-111111111111';
const USER_A = '22222222-2222-4222-8222-222222222222';
const USER_B = '33333333-3333-4333-8333-333333333333';
const BLOCKED_ID = '44444444-4444-4444-8444-444444444444';
const ROOM_ID = 'room-phase2-live';

type Handler = (payload?: any) => Promise<void> | void;

interface StoredEntry {
  value: string;
  expiresAt?: number;
}

function globToRegex(pattern: string): RegExp {
  const escaped = pattern.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*');
  return new RegExp(`^${escaped}$`);
}

function createInMemoryRedis(
  opts: {
    failOnSetKeyPrefix?: string;
    failRenewMode?: 'false' | 'throw' | 'disconnect';
  } = {},
) {
  const entries = new Map<string, StoredEntry>();
  let connected = true;
  let renewCalls = 0;

  const isExpired = (entry: StoredEntry | undefined) =>
    Boolean(entry?.expiresAt !== undefined && Date.now() > entry.expiresAt);

  const getRaw = (key: string): StoredEntry | undefined => {
    const entry = entries.get(key);
    if (!entry) return undefined;
    if (isExpired(entry)) {
      entries.delete(key);
      return undefined;
    }
    return entry;
  };

  const storeProxy = {
    get: (k: string) => getRaw(k)?.value,
    has: (k: string) => getRaw(k) !== undefined,
    set: (k: string, v: string) => entries.set(k, { value: v }),
    delete: (k: string) => entries.delete(k),
  };

  const backend: RedisBackend = {
    isConnected: () => connected,
    async get(key: string) {
      return getRaw(key)?.value ?? null;
    },
    async set(key: string, value: string, ttlSeconds: number) {
      if (opts.failOnSetKeyPrefix && key.startsWith(opts.failOnSetKeyPrefix)) {
        throw new Error('Redis write failure');
      }
      entries.set(key, {
        value,
        expiresAt: ttlSeconds > 0 ? Date.now() + ttlSeconds * 1000 : undefined,
      });
    },
    async setNxPx(key: string, value: string, ttlMs: number) {
      if (getRaw(key)) return false;
      entries.set(key, { value, expiresAt: Date.now() + ttlMs });
      return true;
    },
    async renewIfEquals(key: string, value: string, ttlMs: number) {
      renewCalls += 1;
      if (opts.failRenewMode === 'false') return false;
      if (opts.failRenewMode === 'throw') throw new Error('Redis renew failure');
      if (opts.failRenewMode === 'disconnect') {
        connected = false;
        throw new Error('Redis disconnected');
      }
      const existing = getRaw(key);
      if (!existing || existing.value !== value) return false;
      existing.expiresAt = Date.now() + ttlMs;
      return true;
    },
    async delIfEquals(key: string, value: string) {
      const existing = getRaw(key);
      if (existing && existing.value === value) {
        entries.delete(key);
      }
    },
    async del(...keys: string[]) {
      for (const k of keys) entries.delete(k);
    },
    async scanKeys(pattern: string) {
      const re = globToRegex(pattern);
      const matched: string[] = [];
      for (const key of Array.from(entries.keys())) {
        if (getRaw(key) !== undefined && re.test(key)) {
          matched.push(key);
        }
      }
      return matched;
    },
  };

  return {
    backend,
    store: storeProxy,
    setConnected(v: boolean) {
      connected = v;
    },
    getRenewCalls() {
      return renewCalls;
    },
  };
}

interface FakeRoomRow {
  id: string;
  host_id: string | null;
  host_name?: string;
  host_avatar?: string | null;
  title?: string;
  category?: string;
  language?: string;
  mode?: string;
  max_seats?: number;
  is_live: boolean;
  is_family_only?: boolean;
  listeners_count?: number;
  theme_id?: string | null;
}

function createFakeDb(
  opts: {
    rooms?: FakeRoomRow[];
    blocks?: Array<{ blocker_id: string; blocked_id: string }>;
    follows?: Array<{ follower_id: string; target_user_id: string }>;
    users?: Array<{ id: string; name: string; avatar_url?: string | null }>;
    seats?: Array<{
      room_id: string;
      seat_no: number;
      user_id: string | null;
      user_name?: string | null;
      avatar_url?: string | null;
      is_locked?: boolean;
      is_muted?: boolean;
    }>;
    failRoomSeatsWrite?: boolean;
    failRoomSeatsUpdate?: boolean;
    failRoomsEnd?: boolean;
    failAuthDeleteUser?: boolean;
    writeDelayMs?: number;
    enableAtomicRpc?: boolean;
  } = {},
) {
  const rooms: FakeRoomRow[] = opts.rooms ?? [
    {
      id: ROOM_ID,
      host_id: HOST_ID,
      host_name: 'Host',
      title: 'Live Room',
      max_seats: 8,
      is_live: true,
      is_family_only: false,
    },
  ];
  const blocks = opts.blocks ?? [];
  const follows = opts.follows ?? [];
  const users = opts.users ?? [
    { id: HOST_ID, name: 'Host', avatar_url: null },
    { id: USER_A, name: 'Alice', avatar_url: null },
    { id: USER_B, name: 'Bob', avatar_url: null },
    { id: BLOCKED_ID, name: 'BlockedUser', avatar_url: null },
  ];
  const dbSeats = opts.seats ?? [];
  const deletedAuthUsers: string[] = [];

  let rpcLockChain: Promise<void> = Promise.resolve();

  const db: any = {
    rooms,
    dbSeats,
    deletedAuthUsers,
    auth: {
      admin: {
        async deleteUser(userId: string) {
          if (opts.failAuthDeleteUser) {
            return { data: null, error: { message: 'Auth delete failed' } };
          }
          deletedAuthUsers.push(userId);
          return { data: { user: { id: userId } }, error: null };
        },
      },
    },
    from(table: string) {
      const filters: Record<string, any> = {};
      let pendingUpdate: Record<string, any> | null = null;
      let pendingDelete = false;
      const execSelect = () => {
        if (table === 'rooms') {
          return rooms.filter((r) =>
            Object.entries(filters).every(([k, v]) => (r as any)[k] === v),
          );
        }
        if (table === 'blocked_users') {
          return blocks.filter((b) =>
            Object.entries(filters).every(([k, v]) => (b as any)[k] === v),
          );
        }
        if (table === 'follows') {
          return follows.filter((f) =>
            Object.entries(filters).every(([k, v]) => (f as any)[k] === v),
          );
        }
        if (table === 'users') {
          return users.filter((u) =>
            Object.entries(filters).every(([k, v]) => (u as any)[k] === v),
          );
        }
        if (table === 'room_seats') {
          return dbSeats.filter((s) =>
            Object.entries(filters).every(([k, v]) => (s as any)[k] === v),
          );
        }
        return [];
      };

      const chain: any = {
        select() {
          return chain;
        },
        update(patch: Record<string, any>) {
          pendingUpdate = patch;
          return chain;
        },
        delete() {
          pendingDelete = true;
          return chain;
        },
        eq(col: string, val: any) {
          filters[col] = val;
          return chain;
        },
        async insert(row: any) {
          if (table === 'rooms') {
            rooms.push({ ...row });
          }
          return { data: row, error: null };
        },
        async upsert(row: any) {
          if (opts.writeDelayMs) {
            await new Promise((r) => setTimeout(r, opts.writeDelayMs));
          }
          if (table === 'room_seats') {
            if (opts.failRoomSeatsWrite) {
              return { data: null, error: { message: 'DB seat write failed' } };
            }
            const idx = dbSeats.findIndex(
              (s) => s.room_id === row.room_id && s.seat_no === row.seat_no,
            );
            if (idx >= 0) dbSeats[idx] = { ...dbSeats[idx], ...row };
            else dbSeats.push({ ...row });
          }
          return { data: row, error: null };
        },
        async maybeSingle() {
          const rows = execSelect();
          return { data: rows[0] ?? null, error: null };
        },
        then(resolve: any, reject: any) {
          if (pendingUpdate) {
            if (table === 'rooms') {
              if (opts.failRoomsEnd && pendingUpdate.is_live === false) {
                return Promise.resolve({
                  data: null,
                  error: { message: 'DB room end failed' },
                }).then(resolve, reject);
              }
              for (const r of rooms) {
                if (Object.entries(filters).every(([k, v]) => (r as any)[k] === v)) {
                  Object.assign(r, pendingUpdate);
                }
              }
              return Promise.resolve({ data: null, error: null }).then(resolve, reject);
            }
            if (table === 'room_seats') {
              if (opts.failRoomSeatsUpdate) {
                return Promise.resolve({
                  data: null,
                  error: { message: 'DB room_seats update failed' },
                }).then(resolve, reject);
              }
              for (const s of dbSeats) {
                if (Object.entries(filters).every(([k, v]) => (s as any)[k] === v)) {
                  Object.assign(s, pendingUpdate);
                }
              }
              return Promise.resolve({ data: null, error: null }).then(resolve, reject);
            }
          }
          if (pendingDelete) {
            return Promise.resolve({ data: null, error: null }).then(resolve, reject);
          }
          return Promise.resolve({ data: execSelect(), error: null }).then(resolve, reject);
        },
      };
      return chain;
    },
  };

  if (opts.enableAtomicRpc) {
    db.rpc = async (fnName: string, params: Record<string, any>) => {
      if (fnName !== 'mutate_room_seat_atomic') {
        return { data: null, error: { code: '42883', message: `Unknown RPC ${fnName}` } };
      }

      // Serialize like PostgreSQL FOR UPDATE row lock
      const prev = rpcLockChain;
      let release!: () => void;
      rpcLockChain = new Promise<void>((resolve) => {
        release = resolve;
      });
      await prev;

      try {
        if (opts.writeDelayMs) {
          await new Promise((r) => setTimeout(r, opts.writeDelayMs));
        }
        if (opts.failRoomSeatsWrite) {
          return { data: null, error: { message: 'DB atomic RPC write failed' } };
        }

        const room = rooms.find((r) => r.id === params.p_room_id);
        if (!room) {
          return {
            data: { ok: false, code: 'ROOM_NOT_FOUND', message: 'Room does not exist' },
            error: null,
          };
        }
        if (!room.is_live && params.p_action !== 'leave') {
          return {
            data: { ok: false, code: 'ROOM_ENDED', message: 'Room is no longer live' },
            error: null,
          };
        }

        const maxSeats = Math.min(30, Math.max(2, room.max_seats ?? 12));
        for (let i = 1; i <= maxSeats; i++) {
          if (!dbSeats.some((s) => s.room_id === room.id && s.seat_no === i)) {
            dbSeats.push({
              room_id: room.id,
              seat_no: i,
              user_id: null,
              user_name: null,
              avatar_url: null,
              is_locked: i === maxSeats,
              is_muted: true,
            });
          }
        }

        const seatNo = Number(params.p_seat_no);
        const seat = dbSeats.find((s) => s.room_id === room.id && s.seat_no === seatNo);
        if (!seat) {
          return {
            data: { ok: false, code: 'SEAT_NOT_FOUND', message: 'Seat does not exist' },
            error: null,
          };
        }

        let changed = false;
        let prevUserId: string | null = null;
        const action = params.p_action;
        const userId = params.p_user_id || null;

        if (action === 'take') {
          if (!userId) {
            return {
              data: { ok: false, code: 'UNAUTHORIZED', message: 'Authenticated user required' },
              error: null,
            };
          }
          if (seat.is_locked && !params.p_via_invite) {
            return {
              data: {
                ok: false,
                code: 'SEAT_LOCKED',
                message: 'Seat is locked; request mic from host',
              },
              error: null,
            };
          }
          if (seat.user_id && seat.user_id !== userId) {
            return {
              data: { ok: false, code: 'SEAT_TAKEN', message: 'Seat already taken' },
              error: null,
            };
          }
          if (seat.user_id !== userId) {
            const other = dbSeats.find(
              (s) => s.room_id === room.id && s.seat_no !== seatNo && s.user_id === userId,
            );
            if (other) {
              return {
                data: {
                  ok: false,
                  code: 'ALREADY_SEATED',
                  message: `Already seated on Seat #${other.seat_no}; leave it first`,
                },
                error: null,
              };
            }
            seat.user_id = userId;
            seat.user_name = params.p_user_name || 'Speaker';
            seat.avatar_url = params.p_avatar_url || null;
            seat.is_locked = false;
            seat.is_muted = false;
            changed = true;
          }
        } else if (action === 'leave') {
          if (seat.user_id) {
            prevUserId = seat.user_id;
            seat.user_id = null;
            seat.user_name = null;
            seat.avatar_url = null;
            seat.is_muted = true;
            changed = true;
          }
        }

        const roomRows = dbSeats
          .filter((s) => s.room_id === room.id)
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

        return {
          data: {
            ok: true,
            changed,
            previous_user_id: prevUserId,
            seats: roomRows,
          },
          error: null,
        };
      } finally {
        release();
      }
    };
  }

  return db;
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
    const handlers: Record<string, Handler> = {};
    const socketEmits: Array<{ event: string; payload: any }> = [];
    const joinedRooms = new Set<string>([socketId, `user:${userId}`]);

    const addAdapterRoom = (room: string) => {
      if (!adapterRooms.has(room)) adapterRooms.set(room, new Set());
      adapterRooms.get(room)!.add(socketId);
    };
    const removeAdapterRoom = (room: string) => {
      adapterRooms.get(room)?.delete(socketId);
    };
    addAdapterRoom(`user:${userId}`);

    const socket: any = {
      id: socketId,
      data: { userId },
      rooms: joinedRooms,
      join(room: string) {
        joinedRooms.add(room);
        addAdapterRoom(room);
      },
      leave(room: string) {
        joinedRooms.delete(room);
        removeAdapterRoom(room);
      },
      on(event: string, fn: Handler) {
        handlers[event] = fn;
      },
      emit(event: string, payload: any) {
        socketEmits.push({ event, payload });
      },
    };
    socketsMap.set(socketId, socket);
    return { socket, handlers, socketEmits };
  }

  return { io, ioEmits, createSocket, adapterRooms, socketsMap };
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

function decodeJwtPayload(token: string): any {
  const [, payload] = token.split('.');
  return JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
}

async function withTestServer(
  setup: (app: express.Express) => void,
  fn: (baseUrl: string) => Promise<void>,
) {
  const app = express();
  app.use(express.json());
  setup(app);
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const address = server.address();
  if (!address || typeof address === 'string') {
    server.close();
    throw new Error('Failed to bind ephemeral test server');
  }
  const baseUrl = `http://127.0.0.1:${address.port}`;
  try {
    await fn(baseUrl);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
}

after(() => {
  redis.disconnect();
});

test('1. Joining a valid live room returns authoritative seats, hostId, and listenersList', async () => {
  resetState();
  const memRedis = createInMemoryRedis();
  const db = createFakeDb({
    rooms: [{ id: ROOM_ID, host_id: HOST_ID, is_live: true, max_seats: 6 }],
  });
  const { io, createSocket } = createFakeIo();
  const { socket, handlers, socketEmits } = createSocket(USER_A, 'sock-1');
  attachRoomHandlers(socket, io, USER_A, { supabaseClient: db, redisBackend: memRedis.backend });

  await handlers['room:join']({ roomId: ROOM_ID });
  assert.equal(socket.rooms.has(ROOM_ID), true);
  const joined = socketEmits.find((e) => e.event === 'room:joined');
  assert.ok(joined);
  assert.equal(joined.payload.hostId, HOST_ID);
  assert.equal(joined.payload.seats.length, 6);
  assert.equal(joined.payload.listenersList.length, 1);
});

test('2. Joining a nonexistent room fails with ROOM_NOT_FOUND', async () => {
  resetState();
  const memRedis = createInMemoryRedis();
  const db = createFakeDb();
  const { io, createSocket } = createFakeIo();
  const { socket, handlers, socketEmits } = createSocket(USER_A, 'sock-2');
  attachRoomHandlers(socket, io, USER_A, { supabaseClient: db, redisBackend: memRedis.backend });

  await handlers['room:join']({ roomId: 'room-does-not-exist' });
  assert.equal(socket.rooms.has('room-does-not-exist'), false);
  assert.equal(
    socketEmits.some((e) => e.event === 'room:error' && e.payload.code === 'ROOM_NOT_FOUND'),
    true,
  );
});

test('3. Joining an ended room fails with ROOM_ENDED', async () => {
  resetState();
  const memRedis = createInMemoryRedis();
  const db = createFakeDb({
    rooms: [{ id: 'room-ended', host_id: HOST_ID, is_live: false, max_seats: 6 }],
  });
  const { io, createSocket } = createFakeIo();
  const { socket, handlers, socketEmits } = createSocket(USER_A, 'sock-3');
  attachRoomHandlers(socket, io, USER_A, { supabaseClient: db, redisBackend: memRedis.backend });

  await handlers['room:join']({ roomId: 'room-ended' });
  assert.equal(socket.rooms.has('room-ended'), false);
  assert.equal(
    socketEmits.some((e) => e.event === 'room:error' && e.payload.code === 'ROOM_ENDED'),
    true,
  );
});

test('4. Blocked users, non-family members, and non-room sockets are rejected', async () => {
  resetState();
  const memRedis = createInMemoryRedis();
  const db = createFakeDb({
    rooms: [
      { id: ROOM_ID, host_id: HOST_ID, is_live: true, is_family_only: true, max_seats: 6 },
    ],
    blocks: [{ blocker_id: HOST_ID, blocked_id: BLOCKED_ID }],
    follows: [
      { follower_id: HOST_ID, target_user_id: USER_A },
      { follower_id: USER_A, target_user_id: HOST_ID },
    ],
  });
  const { io, createSocket } = createFakeIo();

  const blocked = createSocket(BLOCKED_ID, 'sock-blocked');
  attachRoomHandlers(blocked.socket, io, BLOCKED_ID, { supabaseClient: db, redisBackend: memRedis.backend });
  await blocked.handlers['room:join']({ roomId: ROOM_ID });
  assert.equal(blocked.socket.rooms.has(ROOM_ID), false);
  assert.equal(blocked.socketEmits.at(-1)?.payload.code, 'BLOCKED');

  const outsider = createSocket(USER_B, 'sock-outsider');
  attachRoomHandlers(outsider.socket, io, USER_B, { supabaseClient: db, redisBackend: memRedis.backend });
  await outsider.handlers['room:join']({ roomId: ROOM_ID });
  assert.equal(outsider.socket.rooms.has(ROOM_ID), false);
  assert.equal(outsider.socketEmits.at(-1)?.payload.code, 'FAMILY_ONLY');

  await outsider.handlers['seat:join']({ roomId: ROOM_ID, seatNo: 2 });
  assert.equal(outsider.socketEmits.at(-1)?.event, 'seat:error');
  assert.equal(outsider.socketEmits.at(-1)?.payload.code, 'NOT_IN_ROOM');

  await outsider.handlers['chat:message']({ roomId: ROOM_ID, text: 'hello' });
  assert.equal(outsider.socketEmits.at(-1)?.event, 'chat:error');
  assert.equal(outsider.socketEmits.at(-1)?.payload.code, 'NOT_IN_ROOM');

  const familyMember = createSocket(USER_A, 'sock-member');
  attachRoomHandlers(familyMember.socket, io, USER_A, { supabaseClient: db, redisBackend: memRedis.backend });
  await familyMember.handlers['room:join']({ roomId: ROOM_ID });
  assert.equal(familyMember.socket.rooms.has(ROOM_ID), true);
});

test('5. Unowned rooms and forged host/user identities fail closed', async () => {
  resetState();
  const memRedis = createInMemoryRedis();
  const db = createFakeDb({
    rooms: [{ id: 'room-unowned', host_id: null, is_live: true, max_seats: 6 }],
  });

  assert.equal(isRoomHost('room-unowned', USER_A), false);
  assert.equal(await verifyRoomHost('room-unowned', USER_A, db, memRedis.backend), false);

  const access = await verifyLiveRoomAccess('room-unowned', USER_A, db, memRedis.backend);
  assert.equal(access.ok, false);
  if (!access.ok) assert.equal(access.code, 'ROOM_UNOWNED');

  const db2 = createFakeDb();
  const { io, createSocket } = createFakeIo();
  const listener = createSocket(USER_A, 'sock-a');
  attachRoomHandlers(listener.socket, io, USER_A, { supabaseClient: db2, redisBackend: memRedis.backend });
  await listener.handlers['room:join']({ roomId: ROOM_ID });
  await listener.handlers['seat:join']({
    roomId: ROOM_ID,
    seatNo: 2,
    user: { id: HOST_ID, name: 'SpoofedHost' },
  });
  const seats = roomSeats.get(ROOM_ID)!;
  assert.equal(seats[1].userId, USER_A);
  assert.equal(seats[1].userName, 'Alice');
});

test('6. Non-host attempts on host-only operations are rejected without state change', async () => {
  resetState();
  const memRedis = createInMemoryRedis();
  const db = createFakeDb();
  const { io, ioEmits, createSocket } = createFakeIo();

  const host = createSocket(HOST_ID, 'sock-host');
  const guest = createSocket(USER_A, 'sock-guest');
  attachRoomHandlers(host.socket, io, HOST_ID, { supabaseClient: db, redisBackend: memRedis.backend });
  attachRoomHandlers(guest.socket, io, USER_A, { supabaseClient: db, redisBackend: memRedis.backend });
  attachPkHandlers(guest.socket, io, USER_A, { supabaseClient: db, redisBackend: memRedis.backend });

  await host.handlers['room:join']({ roomId: ROOM_ID });
  await guest.handlers['room:join']({ roomId: ROOM_ID });
  await guest.handlers['seat:join']({ roomId: ROOM_ID, seatNo: 2 });

  const initialEmitsCount = ioEmits.length;
  await guest.handlers['seat:lock']({ roomId: ROOM_ID, seatNo: 3, locked: true });
  assert.equal(guest.socketEmits.at(-1)?.payload.code, 'FORBIDDEN');
  assert.equal(roomSeats.get(ROOM_ID)![2].locked, false);

  await guest.handlers['seat:invite']({ roomId: ROOM_ID, targetUserId: USER_B });
  assert.equal(guest.socketEmits.at(-1)?.payload.code, 'FORBIDDEN');

  await guest.handlers['seat:remove']({ roomId: ROOM_ID, seatNo: 2 });
  assert.equal(guest.socketEmits.at(-1)?.payload.code, 'FORBIDDEN');

  await guest.handlers['mic:resolve']({ roomId: ROOM_ID, targetUserId: USER_B, approve: true });
  assert.equal(guest.socketEmits.at(-1)?.payload.code, 'FORBIDDEN');

  await guest.handlers['room:theme']({ roomId: ROOM_ID, themeId: 'neon' });
  assert.equal(guest.socketEmits.at(-1)?.event, 'room:error');
  assert.equal(guest.socketEmits.at(-1)?.payload.code, 'FORBIDDEN');

  await guest.handlers['room:end']({ roomId: ROOM_ID });
  assert.equal(guest.socketEmits.at(-1)?.payload.code, 'FORBIDDEN');
  assert.equal(db.rooms[0].is_live, true);

  await guest.handlers['pk:start']({ roomId: ROOM_ID, mode: 'voice' });
  assert.equal(guest.socketEmits.at(-1)?.event, 'pk:error');
  assert.equal(pkSessions.has(ROOM_ID), false);
  assert.equal(ioEmits.length, initialEmitsCount);
});

test('7. LiveKit /api/livekit/token ignores forged canPublish/userId and denies publish to unseated listeners', async () => {
  resetState();
  const memRedis = createInMemoryRedis();
  const db = createFakeDb();
  await memRedis.backend.set(
    `seats:${ROOM_ID}`,
    JSON.stringify(
      buildDefaultSeats(4).map((s) =>
        s.seatNo === 2 ? { ...s, userId: USER_A, userName: 'Alice', muted: false } : s,
      ),
    ),
    3600,
  );

  let currentAuthUser = USER_B;
  await withTestServer(
    (app) => {
      app.use(
        '/api/livekit',
        createLiveKitRouter({
          requireAuthFn: async () => ({ id: currentAuthUser }),
          supabaseClient: db,
          redisBackend: memRedis.backend,
          getLiveKitConfigFn: () => ({ apiKey: 'lk-key', apiSecret: 'lk-secret-12345678901234567890' }),
        }),
      );
    },
    async (baseUrl) => {
      const resListener = await fetch(`${baseUrl}/api/livekit/token`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ roomId: ROOM_ID, userId: HOST_ID, canPublish: true }),
      });
      assert.equal(resListener.status, 200);
      const bodyListener = (await resListener.json()) as any;
      assert.equal(bodyListener.canPublish, false);
      const claimsListener = decodeJwtPayload(bodyListener.token);
      assert.equal(claimsListener.sub, USER_B);
      assert.equal(claimsListener.video.canPublish, false);
      assert.equal(claimsListener.video.canPublishData, false);
      assert.equal(claimsListener.video.canSubscribe, true);

      currentAuthUser = USER_A;
      const resSeated = await fetch(`${baseUrl}/api/livekit/token`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ roomId: ROOM_ID }),
      });
      assert.equal(resSeated.status, 200);
      assert.equal(((await resSeated.json()) as any).canPublish, true);

      currentAuthUser = HOST_ID;
      const resHost = await fetch(`${baseUrl}/api/livekit/token`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ roomId: ROOM_ID }),
      });
      assert.equal(resHost.status, 200);
      assert.equal(((await resHost.json()) as any).canPublish, true);
    },
  );
});

test('8. LiveKit /api/livekit/token allows 1v1 call participants and rejects outsiders or blocked pairs', async () => {
  resetState();
  const memRedis = createInMemoryRedis();
  const db = createFakeDb({
    blocks: [{ blocker_id: HOST_ID, blocked_id: BLOCKED_ID }],
  });

  let currentAuthUser = USER_A;
  await withTestServer(
    (app) => {
      app.use(
        '/api/livekit',
        createLiveKitRouter({
          requireAuthFn: async () => ({ id: currentAuthUser }),
          supabaseClient: db,
          redisBackend: memRedis.backend,
          getLiveKitConfigFn: () => ({ apiKey: 'lk-key', apiSecret: 'lk-secret-12345678901234567890' }),
        }),
      );
    },
    async (baseUrl) => {
      const callRoom = `call-${USER_A}-${USER_B}-1700000000`;
      const resCallOk = await fetch(`${baseUrl}/api/livekit/token`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ roomId: callRoom }),
      });
      assert.equal(resCallOk.status, 200);
      assert.equal(((await resCallOk.json()) as any).canPublish, true);

      currentAuthUser = HOST_ID;
      const resCallOutsider = await fetch(`${baseUrl}/api/livekit/token`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ roomId: callRoom }),
      });
      assert.equal(resCallOutsider.status, 403);

      currentAuthUser = BLOCKED_ID;
      const resCallBlocked = await fetch(`${baseUrl}/api/livekit/token`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ roomId: `call-${BLOCKED_ID}-${HOST_ID}-1700000001` }),
      });
      assert.equal(resCallBlocked.status, 403);
    },
  );
});

test('9. Concurrent same-seat race grants exactly one user under lock', async () => {
  resetState();
  const memRedis = createInMemoryRedis();
  const db = createFakeDb();
  const { io, createSocket } = createFakeIo();
  const userA = createSocket(USER_A, 'sock-a');
  const userB = createSocket(USER_B, 'sock-b');
  attachRoomHandlers(userA.socket, io, USER_A, { supabaseClient: db, redisBackend: memRedis.backend });
  attachRoomHandlers(userB.socket, io, USER_B, { supabaseClient: db, redisBackend: memRedis.backend });

  await userA.handlers['room:join']({ roomId: ROOM_ID });
  await userB.handlers['room:join']({ roomId: ROOM_ID });

  await Promise.all([
    userA.handlers['seat:join']({ roomId: ROOM_ID, seatNo: 2 }),
    userB.handlers['seat:join']({ roomId: ROOM_ID, seatNo: 2 }),
  ]);

  const seats = roomSeats.get(ROOM_ID)!;
  const seat2Owner = seats[1].userId;
  assert.ok(seat2Owner === USER_A || seat2Owner === USER_B);
  const loser = seat2Owner === USER_A ? userB : userA;
  assert.equal(
    loser.socketEmits.some((e) => e.event === 'seat:error' && e.payload.code === 'SEAT_TAKEN'),
    true,
  );
});

test('10. Multi-seat claim is rejected and locked seat requires host invite acceptance', async () => {
  resetState();
  const memRedis = createInMemoryRedis();
  const db = createFakeDb();
  const { io, createSocket } = createFakeIo();
  const host = createSocket(HOST_ID, 'sock-host');
  const userA = createSocket(USER_A, 'sock-a');
  const userB = createSocket(USER_B, 'sock-b');
  attachRoomHandlers(host.socket, io, HOST_ID, { supabaseClient: db, redisBackend: memRedis.backend, livekitService: null });
  attachRoomHandlers(userA.socket, io, USER_A, { supabaseClient: db, redisBackend: memRedis.backend, livekitService: null });
  attachRoomHandlers(userB.socket, io, USER_B, { supabaseClient: db, redisBackend: memRedis.backend, livekitService: null });

  await host.handlers['room:join']({ roomId: ROOM_ID });
  await userA.handlers['room:join']({ roomId: ROOM_ID });
  await userB.handlers['room:join']({ roomId: ROOM_ID });
  await userA.handlers['seat:join']({ roomId: ROOM_ID, seatNo: 2 });

  await userA.handlers['seat:join']({ roomId: ROOM_ID, seatNo: 3 });
  assert.equal(userA.socketEmits.at(-1)?.payload.code, 'ALREADY_SEATED');
  assert.equal(roomSeats.get(ROOM_ID)![2].userId, '');

  await host.handlers['seat:lock']({ roomId: ROOM_ID, seatNo: 4, locked: true });
  await userB.handlers['seat:join']({ roomId: ROOM_ID, seatNo: 4 });
  assert.equal(userB.socketEmits.at(-1)?.payload.code, 'SEAT_LOCKED');

  await host.handlers['seat:invite']({ roomId: ROOM_ID, targetUserId: USER_B, seatNo: 4 });
  await userB.handlers['seat:accept']({ roomId: ROOM_ID, seatNo: 4 });
  assert.equal(roomSeats.get(ROOM_ID)![3].userId, USER_B);
});

test('11. Non-host cannot remove/leave another user seat, and host cannot remove seat #1', async () => {
  resetState();
  const memRedis = createInMemoryRedis();
  const db = createFakeDb();
  const { io, createSocket } = createFakeIo();
  const host = createSocket(HOST_ID, 'sock-host');
  const userA = createSocket(USER_A, 'sock-a');
  const userB = createSocket(USER_B, 'sock-b');

  attachRoomHandlers(host.socket, io, HOST_ID, { supabaseClient: db, redisBackend: memRedis.backend, livekitService: null });
  attachRoomHandlers(userA.socket, io, USER_A, { supabaseClient: db, redisBackend: memRedis.backend, livekitService: null });
  attachRoomHandlers(userB.socket, io, USER_B, { supabaseClient: db, redisBackend: memRedis.backend, livekitService: null });

  await host.handlers['room:join']({ roomId: ROOM_ID });
  await userA.handlers['room:join']({ roomId: ROOM_ID });
  await userB.handlers['room:join']({ roomId: ROOM_ID });
  await host.handlers['seat:join']({ roomId: ROOM_ID, seatNo: 1 });
  await userA.handlers['seat:join']({ roomId: ROOM_ID, seatNo: 2 });

  await userB.handlers['seat:leave']({ roomId: ROOM_ID, seatNo: 2 });
  assert.equal(userB.socketEmits.at(-1)?.payload.code, 'FORBIDDEN');
  assert.equal(roomSeats.get(ROOM_ID)![1].userId, USER_A);

  await host.handlers['seat:remove']({ roomId: ROOM_ID, seatNo: 1 });
  assert.equal(host.socketEmits.at(-1)?.payload.code, 'FORBIDDEN');
  assert.equal(roomSeats.get(ROOM_ID)![0].userId, HOST_ID);

  await host.handlers['seat:remove']({ roomId: ROOM_ID, seatNo: 2 });
  assert.equal(roomSeats.get(ROOM_ID)![1].userId, '');
});

test('12. Multi-socket disconnect keeps seat while another socket is connected and vacates on last disconnect', async () => {
  resetState();
  const memRedis = createInMemoryRedis();
  const db = createFakeDb();
  const { io, ioEmits, createSocket } = createFakeIo();

  const sock1 = createSocket(USER_A, 'sock-a1');
  const sock2 = createSocket(USER_A, 'sock-a2');
  attachRoomHandlers(sock1.socket, io, USER_A, { supabaseClient: db, redisBackend: memRedis.backend });
  attachRoomHandlers(sock2.socket, io, USER_A, { supabaseClient: db, redisBackend: memRedis.backend });

  await sock1.handlers['room:join']({ roomId: ROOM_ID });
  await sock2.handlers['room:join']({ roomId: ROOM_ID });
  await sock1.handlers['seat:join']({ roomId: ROOM_ID, seatNo: 2 });

  await leaveRoomAndCleanup(sock1.socket, io, USER_A, ROOM_ID, {
    supabaseClient: db,
    redisBackend: memRedis.backend,
  });
  assert.equal(roomSeats.get(ROOM_ID)![1].userId, USER_A);

  const beforeSeatUpdates = ioEmits.filter((e) => e.event === 'seat:update').length;
  await leaveRoomAndCleanup(sock2.socket, io, USER_A, ROOM_ID, {
    supabaseClient: db,
    redisBackend: memRedis.backend,
  });
  assert.equal(roomSeats.get(ROOM_ID)![1].userId, '');
  assert.equal(ioEmits.filter((e) => e.event === 'seat:update').length, beforeSeatUpdates + 1);
});

test('13. Duplicate room:join and seat:join deliveries remain idempotent', async () => {
  resetState();
  const memRedis = createInMemoryRedis();
  const db = createFakeDb();
  const { io, createSocket } = createFakeIo();

  const sock = createSocket(USER_A, 'sock-dup');
  attachRoomHandlers(sock.socket, io, USER_A, { supabaseClient: db, redisBackend: memRedis.backend });

  await sock.handlers['room:join']({ roomId: ROOM_ID });
  await sock.handlers['room:join']({ roomId: ROOM_ID });
  assert.equal((roomListeners.get(ROOM_ID) || []).length, 1);

  await sock.handlers['seat:join']({ roomId: ROOM_ID, seatNo: 2 });
  await sock.handlers['seat:join']({ roomId: ROOM_ID, seatNo: 2 });
  assert.equal(roomSeats.get(ROOM_ID)!.filter((s) => s.userId === USER_A).length, 1);
});

test('14. Duplicate seat:leave delivery is an idempotent no-op', async () => {
  resetState();
  const memRedis = createInMemoryRedis();
  const db = createFakeDb();
  const { io, createSocket } = createFakeIo();

  const sock = createSocket(USER_A, 'sock-leave-dup');
  attachRoomHandlers(sock.socket, io, USER_A, { supabaseClient: db, redisBackend: memRedis.backend });

  await sock.handlers['room:join']({ roomId: ROOM_ID });
  await sock.handlers['seat:join']({ roomId: ROOM_ID, seatNo: 2 });
  await sock.handlers['seat:leave']({ roomId: ROOM_ID, seatNo: 2 });
  await sock.handlers['seat:leave']({ roomId: ROOM_ID, seatNo: 2 });
  assert.equal(roomSeats.get(ROOM_ID)![1].userId, '');
});

test('15. Server-minted room creation and authoritative room ending emit room:ended', async () => {
  resetState();
  const memRedis = createInMemoryRedis();
  const db = createFakeDb({ rooms: [] });
  const { io, ioEmits } = createFakeIo();

  let createdRoomId = '';
  await withTestServer(
    (app) => {
      app.set('io', io);
      app.use(
        '/api/rooms',
        createRoomsRouter({
          requireAuthFn: async () => ({ id: HOST_ID }),
          supabaseClient: db,
          redisBackend: memRedis.backend,
        }),
      );
    },
    async (baseUrl) => {
      const createRes = await fetch(`${baseUrl}/api/rooms/create`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: 'forged-client-room-id',
          title: 'Evening Vibe',
          category: 'PK',
          language: 'Hindi',
          maxSeats: 8,
        }),
      });
      assert.equal(createRes.status, 201);
      const createdBody = (await createRes.json()) as any;
      createdRoomId = createdBody.room.id;
      assert.notEqual(createdRoomId, 'forged-client-room-id');
      assert.match(createdRoomId, /^room-[a-f0-9]{12}$/);
      assert.equal(createdBody.room.hostId, HOST_ID);
      assert.equal(createdBody.room.category, 'PK');

      const endRes = await fetch(`${baseUrl}/api/rooms/${createdRoomId}/end`, {
        method: 'POST',
      });
      assert.equal(endRes.status, 200);
      assert.equal(db.rooms[0].is_live, false);
      assert.equal(
        ioEmits.some((e) => e.room === createdRoomId && e.event === 'room:ended'),
        true,
      );

      await endRoomAuthoritative(createdRoomId, io, db, memRedis.backend);
    },
  );
});

test('16. Missing LiveKit credentials fail closed (503)', async () => {
  resetState();
  const db = createFakeDb();
  const memRedis = createInMemoryRedis();

  await withTestServer(
    (app) => {
      app.use(
        '/api/livekit',
        createLiveKitRouter({
          requireAuthFn: async () => ({ id: HOST_ID }),
          supabaseClient: db,
          redisBackend: memRedis.backend,
          getLiveKitConfigFn: () => null,
        }),
      );
    },
    async (baseUrl) => {
      const res = await fetch(`${baseUrl}/api/livekit/token`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ roomId: ROOM_ID }),
      });
      assert.equal(res.status, 503);
    },
  );
});

test('17. v11 room_seats SQL hardens RLS to host-only and scopes leave_room_seat & mutate_room_seat_atomic', async () => {
  const sqlPath = path.resolve(__dirname, '../../infra/supabase/migrations/supabase_v11_room_seat_hardening.sql');
  const sql = fs.readFileSync(sqlPath, 'utf8');

  // Non-host update policy must be dropped and replaced by host-only policy
  assert.match(sql, /DROP POLICY IF EXISTS room_seats_update_host_or_occupant ON public\.room_seats;/);
  assert.match(sql, /CREATE POLICY room_seats_update_host_only ON public\.room_seats/);
  assert.doesNotMatch(
    sql,
    /CREATE POLICY room_seats_update_host_only[\s\S]*?auth\.uid\(\)\s*=\s*user_id/i,
  );
  assert.doesNotMatch(
    sql,
    /CREATE POLICY room_seats_insert_auth[\s\S]*?auth\.uid\(\)\s*=\s*user_id/i,
  );

  // leave_room_seat is authenticated-callable ONLY for self-leave and never updates is_locked
  assert.match(sql, /CREATE OR REPLACE FUNCTION public\.leave_room_seat\(/);
  assert.match(sql, /REVOKE ALL ON FUNCTION public\.leave_room_seat\(TEXT, INT\) FROM PUBLIC, anon;/);
  assert.match(
    sql,
    /GRANT EXECUTE ON FUNCTION public\.leave_room_seat\(TEXT, INT\) TO authenticated, service_role;/,
  );
  const leaveFnMatch = sql.match(
    /CREATE OR REPLACE FUNCTION public\.leave_room_seat[\s\S]*?\$\$;/,
  );
  assert.ok(leaveFnMatch);
  assert.match(leaveFnMatch[0], /SET search_path = public, pg_temp/);
  assert.match(leaveFnMatch[0], /AND user_id = v_uid;/);
  assert.doesNotMatch(leaveFnMatch[0], /is_locked\s*=/i);

  // mutate_room_seat_atomic is service_role only and uses FOR UPDATE
  assert.match(sql, /CREATE OR REPLACE FUNCTION public\.mutate_room_seat_atomic\(/);
  assert.match(
    sql,
    /REVOKE ALL ON FUNCTION public\.mutate_room_seat_atomic\(TEXT, TEXT, INT, UUID, TEXT, TEXT, BOOLEAN\) FROM PUBLIC, anon, authenticated;/,
  );
  assert.match(
    sql,
    /GRANT EXECUTE ON FUNCTION public\.mutate_room_seat_atomic\(TEXT, TEXT, INT, UUID, TEXT, TEXT, BOOLEAN\) TO service_role;/,
  );
  assert.match(sql, /FOR UPDATE;/);
});

test('18. DB write failure aborts seat mutation before touching Redis or in-memory seats', async () => {
  resetState();
  const memRedis = createInMemoryRedis();
  const db = createFakeDb({ failRoomSeatsWrite: true });
  const initialSeats = buildDefaultSeats(4);
  roomSeats.set(ROOM_ID, initialSeats);
  await memRedis.backend.set(`seats:${ROOM_ID}`, JSON.stringify(initialSeats), 3600);

  await assert.rejects(
    mutateRoomSeatLocked(
      ROOM_ID,
      'take',
      2,
      { id: USER_A, name: 'Alice', avatar: '' },
      { db, redisBackend: memRedis.backend },
    ),
    /DB seat write failed/,
  );

  assert.equal(roomSeats.get(ROOM_ID)![1].userId, '');
  const cachedAfter = JSON.parse((await memRedis.backend.get(`seats:${ROOM_ID}`))!) as any[];
  assert.equal(cachedAfter[1].userId, '');
  assert.equal(db.dbSeats.length, 0);

  // Socket seat:join also emits seat:error and never seat:update on DB failure
  const { io, ioEmits, createSocket } = createFakeIo();
  const sock = createSocket(USER_A, 'sock-db-fail');
  attachRoomHandlers(sock.socket, io, USER_A, { supabaseClient: db, redisBackend: memRedis.backend });
  await sock.handlers['room:join']({ roomId: ROOM_ID });
  const beforeUpdates = ioEmits.filter((e) => e.event === 'seat:update').length;

  await sock.handlers['seat:join']({ roomId: ROOM_ID, seatNo: 2 });
  assert.equal(sock.socketEmits.at(-1)?.event, 'seat:error');
  assert.equal(sock.socketEmits.at(-1)?.payload.code, 'SEAT_UNAVAILABLE');
  assert.equal(ioEmits.filter((e) => e.event === 'seat:update').length, beforeUpdates);
});

test('19. Partial failure (DB commit succeeds, Redis set fails) evicts stale cache and reconciles from DB', async () => {
  resetState();
  const failingRedis = createInMemoryRedis({ failOnSetKeyPrefix: 'seats:' });
  const db = createFakeDb();
  const staleSeats = buildDefaultSeats(4);
  failingRedis.store.set(`seats:${ROOM_ID}`, JSON.stringify(staleSeats));

  const res = await mutateRoomSeatLocked(
    ROOM_ID,
    'take',
    2,
    { id: USER_A, name: 'Alice', avatar: '' },
    { db, redisBackend: failingRedis.backend },
  );

  assert.equal(res.ok, true);
  if (res.ok) {
    assert.equal(res.changed, true);
    assert.equal(res.cacheSynced, false);
  }
  // Authoritative DB persisted the seat, stale Redis key was evicted, and room flagged for reconciliation
  assert.equal(db.dbSeats.find((s: any) => s.seat_no === 2)?.user_id, USER_A);
  assert.equal(failingRedis.store.has(`seats:${ROOM_ID}`), false);
  assert.equal(reconciliationPending.has(ROOM_ID), true);

  // Once Redis is healthy, hydrateSeatsFromSupabase / reconcileRoomSeatsFromDb restores from DB
  const healthyRedis = createInMemoryRedis();
  healthyRedis.store.set(`seats:${ROOM_ID}`, JSON.stringify(staleSeats)); // simulate stale peer cache
  const reconciled = await hydrateSeatsFromSupabase(ROOM_ID, 4, db, healthyRedis.backend);
  assert.equal(reconciled[1].userId, USER_A);
  assert.equal(reconciliationPending.has(ROOM_ID), false);
  const cached = JSON.parse((await healthyRedis.backend.get(`seats:${ROOM_ID}`))!) as any[];
  assert.equal(cached[1].userId, USER_A);
});

test('20. No-DB mode with Redis write failure rejects without updating in-memory seats', async () => {
  resetState();
  const failingRedis = createInMemoryRedis({ failOnSetKeyPrefix: 'seats:' });
  roomSeats.set(ROOM_ID, buildDefaultSeats(4));
  failingRedis.store.set(`seats:${ROOM_ID}`, JSON.stringify(buildDefaultSeats(4)));

  await assert.rejects(
    mutateRoomSeatLocked(
      ROOM_ID,
      'take',
      2,
      { id: USER_A, name: 'Alice', avatar: '' },
      { db: null, redisBackend: failingRedis.backend },
    ),
    /Redis write failure/,
  );
  assert.equal(roomSeats.get(ROOM_ID)![1].userId, '');
});

test('21. Redis down without DB atomic RPC fails closed with RedisUnavailableError', async () => {
  resetState();
  const downRedis = createInMemoryRedis();
  downRedis.setConnected(false);
  const db = createFakeDb(); // no rpc()

  await assert.rejects(
    mutateRoomSeatLocked(
      ROOM_ID,
      'take',
      2,
      { id: USER_A, name: 'Alice', avatar: '' },
      { db, redisBackend: downRedis.backend },
    ),
    RedisUnavailableError,
  );
  assert.equal(db.dbSeats.length, 0);
});

test('22. Redis down WITH DB atomic FOR UPDATE RPC serializes concurrent seat claims safely', async () => {
  resetState();
  const downRedis = createInMemoryRedis();
  downRedis.setConnected(false);
  const db = createFakeDb({
    rooms: [{ id: ROOM_ID, host_id: HOST_ID, is_live: true, max_seats: 6 }],
    enableAtomicRpc: true,
    writeDelayMs: 15,
  });

  const [resA, resB] = await Promise.all([
    mutateRoomSeatLocked(
      ROOM_ID,
      'take',
      2,
      { id: USER_A, name: 'Alice', avatar: '' },
      { db, redisBackend: downRedis.backend },
    ),
    mutateRoomSeatLocked(
      ROOM_ID,
      'take',
      2,
      { id: USER_B, name: 'Bob', avatar: '' },
      { db, redisBackend: downRedis.backend },
    ),
  ]);

  assert.equal(resA.ok !== resB.ok, true);
  const winner = resA.ok ? USER_A : USER_B;
  const loserRes = resA.ok ? resB : resA;
  assert.equal(loserRes.ok, false);
  if (!loserRes.ok) assert.equal(loserRes.code, 'SEAT_TAKEN');
  assert.equal(db.dbSeats.find((s: any) => s.seat_no === 2)?.user_id, winner);
  assert.equal(reconciliationPending.has(ROOM_ID), true);

  // Reconcile once Redis reconnects
  downRedis.setConnected(true);
  const reconciled = await reconcileRoomSeatsFromDb(ROOM_ID, 6, db, downRedis.backend);
  assert.equal(reconciled[1].userId, winner);
  assert.equal(reconciliationPending.has(ROOM_ID), false);
});

test('23. Lock lease renewal watchdog extends TTL during slow work so a peer worker cannot steal lock', async () => {
  resetState();
  const memRedis = createInMemoryRedis();
  let peerStoleLockAt130ms = false;

  const first = withRoomLock(
    ROOM_ID,
    async (ctx) => {
      // Wait past initial 100ms lease; watchdog should renew every 25ms
      await new Promise((r) => setTimeout(r, 140));
      peerStoleLockAt130ms = await memRedis.backend.setNxPx(
        `lock:room:${ROOM_ID}`,
        'peer-worker-token',
        100,
      );
      await new Promise((r) => setTimeout(r, 60));
      ctx.assertHeld();
      return 'first-done';
    },
    memRedis.backend,
    { leaseMs: 100, renewIntervalMs: 25, acquireTimeoutMs: 1000, retryDelayMs: 15 },
  );

  const r1 = await first;
  assert.equal(r1, 'first-done');
  assert.equal(peerStoleLockAt130ms, false);
  assert.equal(memRedis.getRenewCalls() >= 2, true);

  // After first finishes and releases via delIfEquals, a peer worker can acquire cleanly
  const peerAcquiredAfter = await memRedis.backend.setNxPx(
    `lock:room:${ROOM_ID}`,
    'peer-worker-token',
    100,
  );
  assert.equal(peerAcquiredAfter, true);
});

test('24. Lock acquisition timeout, ownership loss mid-flight, Redis disconnect, and token-checked delIfEquals behave safely', async () => {
  resetState();
  // Acquisition timeout when another worker holds lock
  const busyRedis = createInMemoryRedis();
  await busyRedis.backend.setNxPx(`lock:room:${ROOM_ID}`, 'foreign-token', 5000);
  await assert.rejects(
    withRoomLock(ROOM_ID, async () => 'never', busyRedis.backend, {
      acquireTimeoutMs: 80,
      retryDelayMs: 15,
    }),
    /lock acquisition timeout/,
  );

  // Token-checked delIfEquals refuses to delete foreign token
  await busyRedis.backend.delIfEquals(`lock:room:${ROOM_ID}`, 'wrong-token');
  assert.equal(await busyRedis.backend.get(`lock:room:${ROOM_ID}`), 'foreign-token');
  await busyRedis.backend.delIfEquals(`lock:room:${ROOM_ID}`, 'foreign-token');
  assert.equal(await busyRedis.backend.get(`lock:room:${ROOM_ID}`), null);

  // Ownership loss mid-flight aborts before DB commit
  const lostRedis = createInMemoryRedis({ failRenewMode: 'false' });
  const db = createFakeDb({ writeDelayMs: 0 });
  await assert.rejects(
    withRoomLock(
      ROOM_ID,
      async (ctx) => {
        await new Promise((r) => setTimeout(r, 120));
        ctx.assertHeld();
        await db.from('room_seats').upsert({ room_id: ROOM_ID, seat_no: 2, user_id: USER_A });
      },
      lostRedis.backend,
      { leaseMs: 100, renewIntervalMs: 20, acquireTimeoutMs: 500 },
    ),
    /ownership lost/,
  );
  assert.equal(db.dbSeats.length, 0);

  // Redis disconnect during renewal aborts cleanly
  const discRedis = createInMemoryRedis({ failRenewMode: 'disconnect' });
  await assert.rejects(
    withRoomLock(
      ROOM_ID,
      async (ctx) => {
        await new Promise((r) => setTimeout(r, 120));
        ctx.assertHeld();
      },
      discRedis.backend,
      { leaseMs: 100, renewIntervalMs: 20, acquireTimeoutMs: 500 },
    ),
    RedisUnavailableError,
  );
});

test('25. Account deletion clears hosted rooms and user seats/listeners/mic-queue even when absent from local memory', async () => {
  resetState();
  const memRedis = createInMemoryRedis();
  const HOSTED_ROOM = 'room-hosted-by-user-a';
  const REMOTE_ROOM = 'room-remote-worker';
  const db = createFakeDb({
    rooms: [
      { id: HOSTED_ROOM, host_id: USER_A, is_live: true, max_seats: 6 },
      { id: REMOTE_ROOM, host_id: HOST_ID, is_live: true, max_seats: 6, listeners_count: 2 },
    ],
    seats: [
      {
        room_id: REMOTE_ROOM,
        seat_no: 2,
        user_id: USER_A,
        user_name: 'Alice',
        is_locked: false,
        is_muted: false,
      },
    ],
  });

  // Intentionally do NOT populate roomSeats / roomHostIds / roomListeners Maps for REMOTE_ROOM or HOSTED_ROOM
  const remoteSeats = buildDefaultSeats(6).map((s) =>
    s.seatNo === 2 ? { ...s, userId: USER_A, userName: 'Alice', muted: false, speaking: true } : s,
  );
  await memRedis.backend.set(`seats:${REMOTE_ROOM}`, JSON.stringify(remoteSeats), 3600);
  await memRedis.backend.set(
    `listeners:${REMOTE_ROOM}`,
    JSON.stringify([
      { userId: HOST_ID, userName: 'Host', avatar: '', joinedAt: 1 },
      { userId: USER_A, userName: 'Alice', avatar: '', joinedAt: 2 },
    ]),
    3600,
  );
  await memRedis.backend.set(
    `micq:${REMOTE_ROOM}`,
    JSON.stringify([{ userId: USER_A, userName: 'Alice', avatar: '', requestedAt: 2 }]),
    3600,
  );
  await memRedis.backend.set(
    `seat_invite:${REMOTE_ROOM}:${USER_A}`,
    JSON.stringify({
      roomId: REMOTE_ROOM,
      seatNo: 3,
      hostId: HOST_ID,
      hostName: 'Host',
      targetUserId: USER_A,
      expiresAt: Date.now() + 30_000,
    }),
    45,
  );

  const { io, ioEmits } = createFakeIo();
  await withTestServer(
    (app) => {
      app.set('io', io);
      app.use(
        '/api/account',
        createAccountRouter({
          requireAuthFn: async () => ({ id: USER_A }),
          supabaseClient: db,
          redisBackend: memRedis.backend,
        }),
      );
    },
    async (baseUrl) => {
      const res = await fetch(`${baseUrl}/api/account`, { method: 'DELETE' });
      assert.equal(res.status, 200);
      assert.deepEqual(await res.json(), { deleted: true });
    },
  );

  assert.equal(db.rooms.find((r: any) => r.id === HOSTED_ROOM)?.is_live, false);
  assert.equal(db.dbSeats.find((s: any) => s.room_id === REMOTE_ROOM && s.seat_no === 2)?.user_id, null);
  assert.equal(db.deletedAuthUsers.includes(USER_A), true);
  assert.equal(ioEmits.some((e) => e.room === HOSTED_ROOM && e.event === 'room:ended'), true);
  assert.equal(ioEmits.some((e) => e.room === REMOTE_ROOM && e.event === 'seat:update'), true);
  assert.equal(ioEmits.some((e) => e.room === REMOTE_ROOM && e.event === 'room:listeners'), true);
  assert.equal(ioEmits.some((e) => e.room === REMOTE_ROOM && e.event === 'mic:queue'), true);
  assert.equal(await memRedis.backend.get(`seat_invite:${REMOTE_ROOM}:${USER_A}`), null);
});

test('26. Account deletion fails loudly (500) on partial DB cleanup failure without deleting auth user', async () => {
  resetState();
  const memRedis = createInMemoryRedis();
  const db = createFakeDb({
    rooms: [{ id: ROOM_ID, host_id: HOST_ID, is_live: true, max_seats: 6 }],
    seats: [{ room_id: ROOM_ID, seat_no: 2, user_id: USER_A, user_name: 'Alice' }],
    failRoomSeatsWrite: true,
  });

  await withTestServer(
    (app) => {
      app.use(
        '/api/account',
        createAccountRouter({
          requireAuthFn: async () => ({ id: USER_A }),
          supabaseClient: db,
          redisBackend: memRedis.backend,
        }),
      );
    },
    async (baseUrl) => {
      const res = await fetch(`${baseUrl}/api/account`, { method: 'DELETE' });
      assert.equal(res.status, 500);
      const body = (await res.json()) as any;
      assert.equal(body.deleted, undefined);
      assert.match(body.error, /DB seat write failed/);
      assert.equal(db.deletedAuthUsers.length, 0);
    },
  );
});

test('27. Atomic seat switching transfers host (1->2) and guest (4->7), preserves mute state, and survives reconnect', async () => {
  resetState();
  const memRedis = createInMemoryRedis();
  const db = createFakeDb();
  const { io, ioEmits, createSocket } = createFakeIo();
  const host = createSocket(HOST_ID, 'sock-host');
  const guest = createSocket(USER_A, 'sock-guest');
  attachRoomHandlers(host.socket, io, HOST_ID, { supabaseClient: db, redisBackend: memRedis.backend });
  attachRoomHandlers(guest.socket, io, USER_A, { supabaseClient: db, redisBackend: memRedis.backend });

  await host.handlers['room:join']({ roomId: ROOM_ID });
  await guest.handlers['room:join']({ roomId: ROOM_ID });

  await host.handlers['seat:join']({ roomId: ROOM_ID, seatNo: 1 });
  await guest.handlers['seat:join']({ roomId: ROOM_ID, seatNo: 4 });
  await guest.handlers['seat:mute']({ roomId: ROOM_ID, seatNo: 4, muted: true });

  // Host switches Seat 1 -> Seat 2
  await host.handlers['seat:switch']({ roomId: ROOM_ID, fromSeatNo: 1, toSeatNo: 2 });
  const afterHostSwitch = roomSeats.get(ROOM_ID)!;
  assert.equal(afterHostSwitch[0].userId, '');
  assert.equal(afterHostSwitch[1].userId, HOST_ID);
  assert.equal(afterHostSwitch[1].muted, false);
  assert.equal(
    host.socketEmits.some((e) => e.event === 'seat:switched' && e.payload.toSeatNo === 2),
    true,
  );
  assert.equal(
    ioEmits.some(
      (e) =>
        e.room === ROOM_ID &&
        e.event === 'seat:update' &&
        Array.isArray(e.payload) &&
        e.payload[1]?.userId === HOST_ID &&
        e.payload[0]?.userId === '',
    ),
    true,
  );

  // Guest switches Seat 4 -> Seat 7 while muted
  await guest.handlers['seat:switch']({ roomId: ROOM_ID, fromSeatNo: 4, toSeatNo: 7 });
  const afterGuestSwitch = roomSeats.get(ROOM_ID)!;
  assert.equal(afterGuestSwitch[3].userId, '');
  assert.equal(afterGuestSwitch[6].userId, USER_A);
  assert.equal(afterGuestSwitch[6].muted, true);

  // Reconnect receives authoritative seat state
  const reconnectGuest = createSocket(USER_A, 'sock-guest-2');
  attachRoomHandlers(reconnectGuest.socket, io, USER_A, {
    supabaseClient: db,
    redisBackend: memRedis.backend,
  });
  await reconnectGuest.handlers['room:join']({ roomId: ROOM_ID });
  const joinedPayload = reconnectGuest.socketEmits.find((e) => e.event === 'room:joined')?.payload;
  assert.equal(joinedPayload.seats[0].userId, '');
  assert.equal(joinedPayload.seats[1].userId, HOST_ID);
  assert.equal(joinedPayload.seats[3].userId, '');
  assert.equal(joinedPayload.seats[6].userId, USER_A);
});

test('28. Seat switch rejects occupied, locked, unseated, and stale-source requests while preserving original seat', async () => {
  resetState();
  const memRedis = createInMemoryRedis();
  const db = createFakeDb();
  const { io, createSocket } = createFakeIo();
  const host = createSocket(HOST_ID, 'sock-host');
  const userA = createSocket(USER_A, 'sock-a');
  const userB = createSocket(USER_B, 'sock-b');
  attachRoomHandlers(host.socket, io, HOST_ID, { supabaseClient: db, redisBackend: memRedis.backend, livekitService: null });
  attachRoomHandlers(userA.socket, io, USER_A, { supabaseClient: db, redisBackend: memRedis.backend, livekitService: null });
  attachRoomHandlers(userB.socket, io, USER_B, { supabaseClient: db, redisBackend: memRedis.backend, livekitService: null });

  await host.handlers['room:join']({ roomId: ROOM_ID });
  await userA.handlers['room:join']({ roomId: ROOM_ID });
  await userB.handlers['room:join']({ roomId: ROOM_ID });

  // Unseated user cannot switch
  await userA.handlers['seat:switch']({ roomId: ROOM_ID, toSeatNo: 2 });
  assert.equal(userA.socketEmits.at(-1)?.event, 'seat:error');
  assert.equal(userA.socketEmits.at(-1)?.payload.code, 'NOT_SEATED');

  await userA.handlers['seat:join']({ roomId: ROOM_ID, seatNo: 2 });
  await userB.handlers['seat:join']({ roomId: ROOM_ID, seatNo: 3 });
  await host.handlers['seat:lock']({ roomId: ROOM_ID, seatNo: 4, locked: true });

  // Occupied target -> SEAT_OCCUPIED, original seat 2 kept
  await userA.handlers['seat:switch']({ roomId: ROOM_ID, fromSeatNo: 2, toSeatNo: 3 });
  assert.equal(userA.socketEmits.at(-1)?.payload.code, 'SEAT_OCCUPIED');
  assert.equal(roomSeats.get(ROOM_ID)![1].userId, USER_A);
  assert.equal(roomSeats.get(ROOM_ID)![2].userId, USER_B);

  // Locked target -> SEAT_LOCKED, original seat 2 kept
  await userA.handlers['seat:switch']({ roomId: ROOM_ID, fromSeatNo: 2, toSeatNo: 4 });
  assert.equal(userA.socketEmits.at(-1)?.payload.code, 'SEAT_LOCKED');
  assert.equal(roomSeats.get(ROOM_ID)![1].userId, USER_A);

  // Stale fromSeatNo -> SEAT_MISMATCH, original seat 2 kept
  await userA.handlers['seat:switch']({ roomId: ROOM_ID, fromSeatNo: 5, toSeatNo: 6 });
  assert.equal(userA.socketEmits.at(-1)?.payload.code, 'SEAT_MISMATCH');
  assert.equal(roomSeats.get(ROOM_ID)![1].userId, USER_A);
  assert.equal(roomSeats.get(ROOM_ID)![5].userId, '');

  // Idempotent duplicate switch to own current seat
  await userA.handlers['seat:switch']({ roomId: ROOM_ID, fromSeatNo: 2, toSeatNo: 2 });
  assert.equal(userA.socketEmits.at(-1)?.event, 'seat:switched');
  assert.equal(roomSeats.get(ROOM_ID)![1].userId, USER_A);
});

test('29. Ten simultaneous requests for one empty seat grant exactly one occupant', async () => {
  resetState();
  const memRedis = createInMemoryRedis();
  const db = createFakeDb();
  const { io, createSocket } = createFakeIo();

  const userIds = Array.from({ length: 10 }, (_, idx) => {
    const n = String(idx + 1).padStart(2, '0');
    return `10000000-0000-4000-8000-0000000000${n}`;
  });
  const sockets = userIds.map((uid, idx) => {
    const s = createSocket(uid, `sock-race-${idx}`);
    attachRoomHandlers(s.socket, io, uid, { supabaseClient: db, redisBackend: memRedis.backend });
    return { uid, ...s };
  });

  await Promise.all(sockets.map((s) => s.handlers['room:join']({ roomId: ROOM_ID })));
  await Promise.all(sockets.map((s) => s.handlers['seat:join']({ roomId: ROOM_ID, seatNo: 5 })));

  const seats = roomSeats.get(ROOM_ID)!;
  const seat5Owner = seats[4].userId;
  assert.equal(userIds.includes(seat5Owner), true);
  assert.equal(seats.filter((s) => s.userId === seat5Owner).length, 1);

  const errorSockets = sockets.filter((s) =>
    s.socketEmits.some((e) => e.event === 'seat:error' && e.payload.code === 'SEAT_TAKEN'),
  );
  assert.equal(errorSockets.length, 9);
});

test('30. Concurrent seat:switch to same empty seat grants exactly one transfer and preserves loser original seat', async () => {
  resetState();
  const memRedis = createInMemoryRedis();
  const db = createFakeDb();
  const { io, createSocket } = createFakeIo();
  const userA = createSocket(USER_A, 'sock-a');
  const userB = createSocket(USER_B, 'sock-b');
  attachRoomHandlers(userA.socket, io, USER_A, { supabaseClient: db, redisBackend: memRedis.backend });
  attachRoomHandlers(userB.socket, io, USER_B, { supabaseClient: db, redisBackend: memRedis.backend });

  await userA.handlers['room:join']({ roomId: ROOM_ID });
  await userB.handlers['room:join']({ roomId: ROOM_ID });
  await userA.handlers['seat:join']({ roomId: ROOM_ID, seatNo: 2 });
  await userB.handlers['seat:join']({ roomId: ROOM_ID, seatNo: 3 });

  await Promise.all([
    userA.handlers['seat:switch']({ roomId: ROOM_ID, fromSeatNo: 2, toSeatNo: 6 }),
    userB.handlers['seat:switch']({ roomId: ROOM_ID, fromSeatNo: 3, toSeatNo: 6 }),
  ]);

  const seats = roomSeats.get(ROOM_ID)!;
  const seat6Owner = seats[5].userId;
  assert.ok(seat6Owner === USER_A || seat6Owner === USER_B);

  const loser = seat6Owner === USER_A ? userB : userA;
  const loserId = seat6Owner === USER_A ? USER_B : USER_A;
  const loserOriginalIdx = loserId === USER_A ? 1 : 2;
  const winnerOriginalIdx = seat6Owner === USER_A ? 1 : 2;

  assert.equal(seats[winnerOriginalIdx].userId, '');
  assert.equal(seats[loserOriginalIdx].userId, loserId);
  assert.equal(seats.filter((s) => s.userId === USER_A).length, 1);
  assert.equal(seats.filter((s) => s.userId === USER_B).length, 1);
  assert.equal(
    loser.socketEmits.some((e) => e.event === 'seat:error' && e.payload.code === 'SEAT_OCCUPIED'),
    true,
  );
});

test('31. Seat switch rolls back original seat in DB if destination seat write fails', async () => {
  resetState();
  const memRedis = createInMemoryRedis();
  const db = createFakeDb({
    rooms: [{ id: ROOM_ID, host_id: HOST_ID, is_live: true, max_seats: 12 }],
    seats: [{ room_id: ROOM_ID, seat_no: 2, user_id: USER_A, user_name: 'Alice', is_muted: false }],
  });

  // Intercept room_seats upsert so clearing seat 2 succeeds, but writing seat 5 fails
  const origFrom = db.from.bind(db);
  db.from = (table: string) => {
    const query = origFrom(table);
    if (table === 'room_seats') {
      const origUpsert = query.upsert.bind(query);
      query.upsert = async (row: any) => {
        if (row?.seat_no === 5 && row?.user_id === USER_A) {
          return { error: { message: 'Simulated destination seat DB failure' } };
        }
        return origUpsert(row);
      };
    }
    return query;
  };

  await assert.rejects(
    mutateRoomSeatLocked(
      ROOM_ID,
      'switch',
      5,
      { id: USER_A, name: 'Alice', avatar: '' },
      { fromSeatNo: 2, db, redisBackend: memRedis.backend },
    ),
    /Simulated destination seat DB failure/,
  );

  // Original seat 2 must still belong to USER_A in DB
  const seat2Db = db.dbSeats.find((s: any) => s.room_id === ROOM_ID && s.seat_no === 2);
  const seat5Db = db.dbSeats.find((s: any) => s.room_id === ROOM_ID && s.seat_no === 5);
  assert.equal(seat2Db?.user_id, USER_A);
  assert.equal(seat5Db?.user_id ?? null, null);
});

function assertSeatInvariants(seats: Array<{ seatNo: number; userId: string }>) {
  const seenUsers = new Set<string>();
  const seenSeats = new Set<number>();
  for (const s of seats) {
    assert.equal(seenSeats.has(s.seatNo), false, `Duplicate seatNo ${s.seatNo}`);
    seenSeats.add(s.seatNo);
    if (s.userId) {
      assert.equal(seenUsers.has(s.userId), false, `User ${s.userId} occupies multiple seats`);
      seenUsers.add(s.userId);
    }
  }
}

test('32. Competing switch vs join, opposite-direction switches, and lock vs join preserve seat invariants', async () => {
  resetState();
  const memRedis = createInMemoryRedis();
  const db = createFakeDb({
    rooms: [{ id: ROOM_ID, host_id: HOST_ID, is_live: true, max_seats: 12 }],
    seats: [
      { room_id: ROOM_ID, seat_no: 2, user_id: USER_A, user_name: 'Alice', is_muted: false },
      { room_id: ROOM_ID, seat_no: 3, user_id: USER_B, user_name: 'Bob', is_muted: false },
    ],
  });
  const { io, createSocket } = createFakeIo();
  const userA = createSocket(USER_A, 'sock-a');
  const userB = createSocket(USER_B, 'sock-b');
  const host = createSocket(HOST_ID, 'sock-h');
  attachRoomHandlers(userA.socket, io, USER_A, { supabaseClient: db, redisBackend: memRedis.backend });
  attachRoomHandlers(userB.socket, io, USER_B, { supabaseClient: db, redisBackend: memRedis.backend });
  attachRoomHandlers(host.socket, io, HOST_ID, { supabaseClient: db, redisBackend: memRedis.backend });

  await userA.handlers['room:join']({ roomId: ROOM_ID });
  await userB.handlers['room:join']({ roomId: ROOM_ID });
  await host.handlers['room:join']({ roomId: ROOM_ID });

  // Opposite-direction switches to each other's occupied seats: both must fail safely
  await Promise.all([
    userA.handlers['seat:switch']({ roomId: ROOM_ID, fromSeatNo: 2, toSeatNo: 3 }),
    userB.handlers['seat:switch']({ roomId: ROOM_ID, fromSeatNo: 3, toSeatNo: 2 }),
  ]);

  let seats = roomSeats.get(ROOM_ID) || [];
  assertSeatInvariants(seats);
  assert.equal(seats[1].userId, USER_A);
  assert.equal(seats[2].userId, USER_B);

  // Switch (Alice 2->5) vs Join (Host ->5) simultaneously
  await Promise.all([
    userA.handlers['seat:switch']({ roomId: ROOM_ID, fromSeatNo: 2, toSeatNo: 5 }),
    host.handlers['seat:join']({ roomId: ROOM_ID, seatNo: 5 }),
  ]);
  seats = roomSeats.get(ROOM_ID) || [];
  assertSeatInvariants(seats);
  assert.equal(seats.filter((s) => s.seatNo === 5 && Boolean(s.userId)).length, 1);

  // Lock vs Join race on Seat 6
  await Promise.all([
    host.handlers['seat:lock']({ roomId: ROOM_ID, seatNo: 6, locked: true }),
    host.handlers['seat:join']({ roomId: ROOM_ID, seatNo: 6 }),
  ]);
  seats = roomSeats.get(ROOM_ID) || [];
  assertSeatInvariants(seats);
  if (seats[5].locked && !seats[5].userId) {
    assert.equal(
      host.socketEmits.some((e) => e.event === 'seat:error' && e.payload.code === 'SEAT_LOCKED'),
      true,
    );
  }
});

test('33. leaveRoomAndCleanup atomically clears switched seat without leaving ghost occupants', async () => {
  resetState();
  const memRedis = createInMemoryRedis();
  const db = createFakeDb({
    rooms: [{ id: ROOM_ID, host_id: HOST_ID, is_live: true, max_seats: 12 }],
    seats: [{ room_id: ROOM_ID, seat_no: 2, user_id: USER_A, user_name: 'Alice', is_muted: false }],
  });
  const { io, createSocket } = createFakeIo();
  const userA = createSocket(USER_A, 'sock-a');
  attachRoomHandlers(userA.socket, io, USER_A, { supabaseClient: db, redisBackend: memRedis.backend });
  await userA.handlers['room:join']({ roomId: ROOM_ID });

  await Promise.all([
    userA.handlers['seat:switch']({ roomId: ROOM_ID, fromSeatNo: 2, toSeatNo: 6 }),
    userA.handlers['room:leave']({ roomId: ROOM_ID }),
  ]);

  const seats = roomSeats.get(ROOM_ID) || [];
  assertSeatInvariants(seats);
  await leaveRoomAndCleanup(userA.socket as any, io as any, USER_A, ROOM_ID, {
    supabaseClient: db,
    redisBackend: memRedis.backend,
  });
  const finalSeats = roomSeats.get(ROOM_ID) || [];
  assertSeatInvariants(finalSeats);
  assert.equal(finalSeats.some((s) => s.userId === USER_A), false);
});

test('34. seat:leave/mute verify ownership under lock and seat:lock_all atomically locks empty seats only', async () => {
  resetState();
  const memRedis = createInMemoryRedis();
  const db = createFakeDb({
    rooms: [{ id: ROOM_ID, host_id: HOST_ID, is_live: true, max_seats: 12 }],
    seats: [{ room_id: ROOM_ID, seat_no: 2, user_id: USER_B, user_name: 'Bob', is_muted: false }],
  });
  const { io, createSocket } = createFakeIo();
  const host = createSocket(HOST_ID, 'sock-h');
  const userA = createSocket(USER_A, 'sock-a');
  attachRoomHandlers(host.socket, io, HOST_ID, { supabaseClient: db, redisBackend: memRedis.backend });
  attachRoomHandlers(userA.socket, io, USER_A, { supabaseClient: db, redisBackend: memRedis.backend });
  await host.handlers['room:join']({ roomId: ROOM_ID });
  await userA.handlers['room:join']({ roomId: ROOM_ID });

  await userA.handlers['seat:leave']({ roomId: ROOM_ID, seatNo: 2 });
  await userA.handlers['seat:mute']({ roomId: ROOM_ID, seatNo: 2, muted: true });

  let seats = roomSeats.get(ROOM_ID) || [];
  assert.equal(seats[1].userId, USER_B);
  assert.equal(seats[1].muted, false);
  assert.equal(
    userA.socketEmits.filter((e) => e.event === 'seat:error' && e.payload.code === 'FORBIDDEN').length,
    2,
  );

  await host.handlers['seat:lock_all']({ roomId: ROOM_ID, locked: true });
  seats = roomSeats.get(ROOM_ID) || [];
  assert.equal(seats[0].locked, false);
  assert.equal(seats[1].userId, USER_B);
  assert.equal(seats[1].locked, false);
  assert.equal(seats[2].locked, true);
  assert.equal(seats[10].locked, true);
});

test('35. Boundary seat switches (1<->11), invalid seat numbers, and seat:error reconciliation payload', async () => {
  resetState();
  const memRedis = createInMemoryRedis();
  const db = createFakeDb({
    rooms: [{ id: ROOM_ID, host_id: HOST_ID, is_live: true, max_seats: 12 }],
    seats: [{ room_id: ROOM_ID, seat_no: 3, user_id: USER_B, user_name: 'Bob', is_muted: false }],
  });
  const { io, createSocket } = createFakeIo();
  const host = createSocket(HOST_ID, 'sock-h');
  attachRoomHandlers(host.socket, io, HOST_ID, { supabaseClient: db, redisBackend: memRedis.backend });
  await host.handlers['room:join']({ roomId: ROOM_ID });
  await host.handlers['seat:join']({ roomId: ROOM_ID, seatNo: 1 });

  await host.handlers['seat:switch']({ roomId: ROOM_ID, fromSeatNo: 1, toSeatNo: 11 });
  let seats = roomSeats.get(ROOM_ID) || [];
  assert.equal(seats[10].userId, HOST_ID);
  assert.equal(seats[0].userId, '');

  await host.handlers['seat:switch']({ roomId: ROOM_ID, fromSeatNo: 11, toSeatNo: 1 });
  seats = roomSeats.get(ROOM_ID) || [];
  assert.equal(seats[0].userId, HOST_ID);
  assert.equal(seats[10].userId, '');

  await host.handlers['seat:switch']({ roomId: ROOM_ID, fromSeatNo: 1, toSeatNo: 0 });
  await host.handlers['seat:switch']({ roomId: ROOM_ID, fromSeatNo: 1, toSeatNo: 99 });
  assert.equal(
    host.socketEmits.some((e) => e.event === 'seat:error' && e.payload.code === 'INVALID_SEAT'),
    true,
  );

  await host.handlers['seat:switch']({ roomId: ROOM_ID, fromSeatNo: 1, toSeatNo: 3 });
  const occupiedErr = host.socketEmits.find(
    (e) => e.event === 'seat:error' && e.payload.code === 'SEAT_OCCUPIED',
  );
  assert.ok(occupiedErr);
  assert.equal(Array.isArray(occupiedErr.payload.seats), true);
  assert.equal(occupiedErr.payload.seats[2].userId, USER_B);
});

test('36. PK fighter identities remain user-ID based when fighters switch seats', async () => {
  resetState();
  const memRedis = createInMemoryRedis();
  const db = createFakeDb({
    rooms: [{ id: ROOM_ID, host_id: HOST_ID, is_live: true, max_seats: 12 }],
    seats: [
      { room_id: ROOM_ID, seat_no: 1, user_id: HOST_ID, user_name: 'Host', is_muted: false },
      { room_id: ROOM_ID, seat_no: 2, user_id: USER_A, user_name: 'Alice', is_muted: false },
    ],
  });
  const { io, createSocket } = createFakeIo();
  const host = createSocket(HOST_ID, 'sock-h');
  const userA = createSocket(USER_A, 'sock-a');
  attachRoomHandlers(host.socket, io, HOST_ID, { supabaseClient: db, redisBackend: memRedis.backend });
  attachRoomHandlers(userA.socket, io, USER_A, { supabaseClient: db, redisBackend: memRedis.backend });
  await host.handlers['room:join']({ roomId: ROOM_ID });
  await userA.handlers['room:join']({ roomId: ROOM_ID });

  pkSessions.set(ROOM_ID, {
    roomId: ROOM_ID,
    status: 'running',
    mode: 'voice',
    challengerId: HOST_ID,
    challengerName: 'Host',
    opponentId: USER_A,
    opponentName: 'Alice',
    opponentAvatar: '',
    redScore: 100,
    blueScore: 80,
    supporters: { red: [], blue: [] },
    countdownEndsAt: Date.now() - 1000,
    endsAt: Date.now() + 300_000,
  });

  await host.handlers['seat:switch']({ roomId: ROOM_ID, fromSeatNo: 1, toSeatNo: 4 });
  await userA.handlers['seat:switch']({ roomId: ROOM_ID, fromSeatNo: 2, toSeatNo: 7 });

  const seats = roomSeats.get(ROOM_ID) || [];
  assertSeatInvariants(seats);
  assert.equal(seats[3].userId, HOST_ID);
  assert.equal(seats[6].userId, USER_A);

  const pk = pkSessions.get(ROOM_ID);
  assert.equal(pk?.challengerId, HOST_ID);
  assert.equal(pk?.opponentId, USER_A);
});
