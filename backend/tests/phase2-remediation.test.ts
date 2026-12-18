import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import express from 'express';
import {
  checkoutOrders,
  deletingUserIds,
  micRequestsByRoom,
  pendingHostDisconnectTimers,
  pkSessions,
  roomHostIds,
  roomListeners,
  roomSeats,
  roomThemesByRoom,
  seatInvites,
} from '../src/lib/state';
import { validateSingleInstanceDeployment } from '../src/lib/env';
import {
  BASE_REDIS_RETRY_DELAY_MS,
  MAX_REDIS_RETRY_DELAY_MS,
  RedisBackend,
  RedisUnavailableError,
  attachRedisLifecycleListeners,
  computeRedisRetryDelay,
  defaultRedisBackend,
  getCheckoutOrderRedis,
  getMicQRedis,
  getThemeRedis,
  redis,
  sanitizeRedisTarget,
  setCheckoutOrderRedis,
  setMicQRedis,
  setThemeRedis,
} from '../src/services/redis';
import {
  DEFAULT_LIVEKIT_TOKEN_TTL_SECONDS,
  LiveKitRoomService,
  deleteLiveKitRoom,
  getLiveKitConfig,
  mintLiveKitToken,
  removeLiveKitParticipant,
  revokeLiveKitParticipantPublish,
  validateLiveKitStartupConfig,
} from '../src/services/livekit';
import {
  buildDefaultSeats,
  cleanupUserRoomsAndSeatsOnDelete,
  endRoomAuthoritative,
  reconciliationPending,
} from '../src/services/rooms';
import { createAccountRouter } from '../src/routes/account';
import { createLiveKitRouter } from '../src/routes/livekit';
import { attachRoomHandlers } from '../src/sockets/room';
import { resolveAndValidateMobileEnv } from '../../mobile/src/config/envValidation';

const HOST_ID = '11111111-1111-4111-8111-111111111111';
const USER_A = '22222222-2222-4222-8222-222222222222';
const ROOM_ID = 'room-phase2-remed';

type Handler = (payload?: any) => Promise<void> | void;

function resetAllState() {
  pkSessions.clear();
  roomHostIds.clear();
  roomSeats.clear();
  roomListeners.clear();
  roomThemesByRoom.clear();
  micRequestsByRoom.clear();
  seatInvites.clear();
  checkoutOrders.clear();
  deletingUserIds.clear();
  reconciliationPending.clear();
  for (const timer of pendingHostDisconnectTimers.values()) {
    clearTimeout(timer);
  }
  pendingHostDisconnectTimers.clear();
}

function createInMemoryRedis(opts: { connected?: boolean; failAllOps?: boolean } = {}) {
  const entries = new Map<string, string>();
  let connected = opts.connected ?? true;
  const backend: RedisBackend = {
    isConnected: () => connected,
    async get(key: string) {
      if (opts.failAllOps) throw new Error('Redis read failed');
      return entries.get(key) ?? null;
    },
    async set(key: string, value: string) {
      if (opts.failAllOps) throw new Error('Redis write failed');
      entries.set(key, value);
    },
    async setNxPx(key: string, value: string) {
      if (opts.failAllOps) throw new Error('Redis lock failed');
      if (entries.has(key)) return false;
      entries.set(key, value);
      return true;
    },
    async renewIfEquals(key: string, value: string) {
      if (opts.failAllOps) throw new Error('Redis renew failed');
      return entries.get(key) === value;
    },
    async delIfEquals(key: string, value: string) {
      if (entries.get(key) === value) entries.delete(key);
    },
    async del(...keys: string[]) {
      if (opts.failAllOps) throw new Error('Redis del failed');
      for (const k of keys) entries.delete(k);
    },
    async scanKeys(pattern: string) {
      if (opts.failAllOps) throw new Error('Redis scan failed');
      const regex = new RegExp(`^${pattern.replace(/\*/g, '.*')}$`);
      return Array.from(entries.keys()).filter((k) => regex.test(k));
    },
  };
  return {
    backend,
    entries,
    setConnected: (v: boolean) => {
      connected = v;
    },
  };
}

function createMockLiveKitService(opts: { throwError?: Error } = {}) {
  const calls: Array<{ method: string; args: any[] }> = [];
  const service: LiveKitRoomService = {
    async updateParticipant(room, identity, options) {
      calls.push({ method: 'updateParticipant', args: [room, identity, options] });
      if (opts.throwError) throw opts.throwError;
      return {};
    },
    async removeParticipant(room, identity, options) {
      calls.push({ method: 'removeParticipant', args: [room, identity, options] });
      if (opts.throwError) throw opts.throwError;
    },
    async deleteRoom(room) {
      calls.push({ method: 'deleteRoom', args: [room] });
      if (opts.throwError) throw opts.throwError;
    },
  };
  return { service, calls };
}

function createMockDb(opts: {
  rooms?: any[];
  seats?: any[];
  failSeatsWrite?: boolean;
  failAuthDelete?: boolean;
  useAtomicRpc?: boolean;
} = {}) {
  const rooms = opts.rooms ?? [
    { id: ROOM_ID, host_id: HOST_ID, is_live: true, max_seats: 6, listeners_count: 1 },
  ];
  const seats = opts.seats ?? [];
  const deletedUsers: string[] = [];

  const db: any = {
    rooms,
    seats,
    deletedUsers,
    auth: {
      admin: {
        async deleteUser(userId: string) {
          if (opts.failAuthDelete) {
            return { data: null, error: { message: 'Auth delete failed' } };
          }
          deletedUsers.push(userId);
          return { data: { user: { id: userId } }, error: null };
        },
      },
    },
    from(table: string) {
      const filters: Record<string, any> = {};
      let pendingUpdate: Record<string, any> | null = null;
      let pendingDelete = false;
      const selectRows = () => {
        const source =
          table === 'rooms' ? rooms : table === 'room_seats' ? seats : [];
        return source.filter((r) =>
          Object.entries(filters).every(([k, v]) => r[k] === v),
        );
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
        async upsert(row: any) {
          if (table === 'room_seats' && opts.failSeatsWrite) {
            return { data: null, error: { message: 'DB seat write failed' } };
          }
          if (table === 'room_seats') {
            const idx = seats.findIndex(
              (s) => s.room_id === row.room_id && s.seat_no === row.seat_no,
            );
            if (idx >= 0) seats[idx] = { ...seats[idx], ...row };
            else seats.push({ ...row });
          }
          return { data: row, error: null };
        },
        async maybeSingle() {
          return { data: selectRows()[0] ?? null, error: null };
        },
        then(resolve: any, reject: any) {
          if (pendingUpdate) {
            const target = table === 'rooms' ? rooms : table === 'room_seats' ? seats : [];
            for (const row of target) {
              if (Object.entries(filters).every(([k, v]) => row[k] === v)) {
                Object.assign(row, pendingUpdate);
              }
            }
            return Promise.resolve({ data: null, error: null }).then(resolve, reject);
          }
          if (pendingDelete) {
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
      if (fnName !== 'mutate_room_seat_atomic') {
        return { data: null, error: { code: '42883', message: 'Unknown RPC' } };
      }
      if (opts.failSeatsWrite) {
        return { data: null, error: { message: 'DB atomic write failed' } };
      }
      const seatNo = Number(params.p_seat_no);
      const seat = seats.find((s) => s.room_id === params.p_room_id && s.seat_no === seatNo);
      let changed = false;
      let prevUserId: string | null = null;
      if (params.p_action === 'leave' && seat?.user_id) {
        prevUserId = seat.user_id;
        seat.user_id = null;
        seat.user_name = null;
        seat.avatar_url = null;
        seat.is_muted = true;
        changed = true;
      }
      const mapped = seats
        .filter((s) => s.room_id === params.p_room_id)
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
        data: { ok: true, changed, previous_user_id: prevUserId, seats: mapped },
        error: null,
      };
    };
  }

  return db;
}

function createFakeIo() {
  const adapterRooms = new Map<string, Set<string>>();
  const socketsMap = new Map<string, any>();
  const ioEmits: Array<{ room: string; event: string; payload: any }> = [];
  const disconnectedSocketIds: string[] = [];

  const io: any = {
    sockets: {
      adapter: { rooms: adapterRooms },
      sockets: socketsMap,
    },
    in(room: string) {
      return {
        disconnectSockets() {
          const sids = Array.from(adapterRooms.get(room) || []);
          for (const sid of sids) {
            socketsMap.get(sid)?.disconnect(true);
          }
        },
      };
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
    if (!adapterRooms.has(`user:${userId}`)) adapterRooms.set(`user:${userId}`, new Set());
    adapterRooms.get(`user:${userId}`)!.add(socketId);

    const socket: any = {
      id: socketId,
      data: { userId },
      rooms: joinedRooms,
      connected: true,
      join(room: string) {
        joinedRooms.add(room);
        if (!adapterRooms.has(room)) adapterRooms.set(room, new Set());
        adapterRooms.get(room)!.add(socketId);
      },
      leave(room: string) {
        joinedRooms.delete(room);
        adapterRooms.get(room)?.delete(socketId);
      },
      disconnect() {
        socket.connected = false;
        disconnectedSocketIds.push(socketId);
        for (const r of Array.from(joinedRooms)) {
          adapterRooms.get(r)?.delete(socketId);
        }
        joinedRooms.clear();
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

  return { io, ioEmits, disconnectedSocketIds, createSocket };
}

after(() => {
  redis.disconnect();
});

test('Step 1a: Redis retryStrategy uses bounded exponential backoff and sanitizes target logs', () => {
  assert.equal(computeRedisRetryDelay(1), BASE_REDIS_RETRY_DELAY_MS);
  assert.equal(computeRedisRetryDelay(2), BASE_REDIS_RETRY_DELAY_MS * 2);
  assert.equal(computeRedisRetryDelay(3), BASE_REDIS_RETRY_DELAY_MS * 4);
  assert.equal(computeRedisRetryDelay(20), MAX_REDIS_RETRY_DELAY_MS);
  assert.equal(redis.options.retryStrategy?.(1), BASE_REDIS_RETRY_DELAY_MS);
  assert.equal(redis.options.enableOfflineQueue, false);

  const sanitized = sanitizeRedisTarget('rediss://default:super-secret-password@redis.example.com:6380/0');
  assert.equal(sanitized, 'redis.example.com:6380');
  assert.equal(sanitized.includes('super-secret-password'), false);
});

test('Step 1b: Redis lifecycle tracks ready, error, close, end, reconnecting, and recovery accurately', () => {
  const emitter = new EventEmitter();
  let latest = attachRedisLifecycleListeners(emitter, 'redis.stage:6379', (next) => {
    latest = next;
  });

  // Initial connection failure
  emitter.emit('error', new Error('ECONNREFUSED'));
  assert.equal(latest.connected, false);
  assert.equal(latest.state, 'error');

  emitter.emit('close');
  assert.equal(latest.connected, false);
  assert.equal(latest.state, 'closed');

  // Reconnecting -> connect (NOT yet ready!) -> ready (recovery)
  emitter.emit('reconnecting', 1000);
  assert.equal(latest.connected, false);
  assert.equal(latest.reconnecting, true);
  assert.equal(latest.state, 'reconnecting');

  emitter.emit('connect');
  assert.equal(latest.connected, false);
  assert.equal(latest.state, 'connecting');

  emitter.emit('ready');
  assert.equal(latest.connected, true);
  assert.equal(latest.reconnecting, false);
  assert.equal(latest.state, 'ready');

  // Transient error or end clears connected status immediately
  emitter.emit('error', new Error('Socket timeout'));
  assert.equal(latest.connected, false);

  emitter.emit('ready');
  assert.equal(latest.connected, true);
  emitter.emit('end');
  assert.equal(latest.connected, false);
  assert.equal(latest.reconnecting, false);
  assert.equal(latest.state, 'ended');
});

test('Step 1c: defaultRedisBackend and secondary Redis helpers fail closed in staging/prod without split state', async () => {
  resetAllState();
  await assert.rejects(defaultRedisBackend.get('seats:any'), RedisUnavailableError);

  const down = createInMemoryRedis({ connected: false });
  const failing = createInMemoryRedis({ connected: true, failAllOps: true });

  // Populate process-local Maps to prove staging/prod never silently reads stale local state
  roomThemesByRoom.set(ROOM_ID, 'local-only-theme');
  micRequestsByRoom.set(ROOM_ID, [{ userId: USER_A, userName: 'Alice', avatar: '', requestedAt: 1 }]);
  checkoutOrders.set('ord-1', {
    orderId: 'ord-1',
    userId: USER_A,
    amountPaise: 10000,
    inrAmount: 100,
    coins: 1000,
    keyId: 'rzp_test_1',
    userName: 'Alice',
  });

  // Strict staging/production mode rejects disconnected or failing Redis
  await assert.rejects(getThemeRedis(ROOM_ID, down.backend, true), RedisUnavailableError);
  await assert.rejects(setThemeRedis(ROOM_ID, 'neon', down.backend, true), RedisUnavailableError);
  await assert.rejects(getMicQRedis(ROOM_ID, failing.backend, true), RedisUnavailableError);
  await assert.rejects(setMicQRedis(ROOM_ID, [], failing.backend, true), RedisUnavailableError);
  await assert.rejects(getCheckoutOrderRedis('ord-1', down.backend, true), RedisUnavailableError);
  await assert.rejects(
    setCheckoutOrderRedis('ord-1', checkoutOrders.get('ord-1')!, failing.backend, true),
    RedisUnavailableError,
  );

  // Local development preserves safe in-memory fallback
  assert.equal(await getThemeRedis(ROOM_ID, down.backend, false), 'local-only-theme');
  assert.equal((await getMicQRedis(ROOM_ID, failing.backend, false)).length, 1);
  assert.equal((await getCheckoutOrderRedis('ord-1', down.backend, false))?.orderId, 'ord-1');
});

test('Step 2: LiveKit credentials fail closed in staging/production and reject devkey/secret defaults', () => {
  // Missing in staging -> null & startup throws without exposing secrets
  assert.equal(getLiveKitConfig({ NODE_ENV: 'staging' }), null);
  assert.throws(
    () => validateLiveKitStartupConfig({ NODE_ENV: 'staging', LIVEKIT_URL: 'wss://rtc.stage.indigo.app' }),
    /Missing or insecure configuration in staging/,
  );

  // Default devkey/secret rejected in staging & production even if LIVEKIT_ALLOW_DEV_DEFAULTS=true
  assert.equal(
    getLiveKitConfig({
      NODE_ENV: 'staging',
      LIVEKIT_API_KEY: 'devkey',
      LIVEKIT_API_SECRET: 'secret',
      LIVEKIT_ALLOW_DEV_DEFAULTS: 'true',
    }),
    null,
  );
  assert.equal(
    getLiveKitConfig({
      NODE_ENV: 'production',
      LIVEKIT_API_KEY: 'devkey',
      LIVEKIT_API_SECRET: 'secret',
    }),
    null,
  );

  // Valid staging/production configuration succeeds
  const prodCfg = getLiveKitConfig({
    NODE_ENV: 'production',
    LIVEKIT_API_KEY: 'APIprodkey123',
    LIVEKIT_API_SECRET: 'SuperStrongProdSecret1234567890',
  });
  assert.deepEqual(prodCfg, {
    apiKey: 'APIprodkey123',
    apiSecret: 'SuperStrongProdSecret1234567890',
  });
  const startup = validateLiveKitStartupConfig({
    NODE_ENV: 'staging',
    LIVEKIT_URL: 'wss://rtc.stage.indigo.app',
    LIVEKIT_API_KEY: 'APIstagekey123',
    LIVEKIT_API_SECRET: 'SuperStrongStageSecret1234567890',
  });
  assert.equal(startup.ok, true);
  assert.equal(startup.httpUrl, 'https://rtc.stage.indigo.app');

  // Development requires explicit credentials OR LIVEKIT_ALLOW_DEV_DEFAULTS=true
  assert.equal(getLiveKitConfig({ NODE_ENV: 'development' }), null);
  assert.deepEqual(
    getLiveKitConfig({ NODE_ENV: 'development', LIVEKIT_ALLOW_DEV_DEFAULTS: 'true' }),
    { apiKey: 'devkey', apiSecret: 'secret' },
  );
});

test('Step 3a: seat:leave, seat:remove, and room:end invoke LiveKit SFU revocation & room deletion', async () => {
  resetAllState();
  const memRedis = createInMemoryRedis();
  const db = createMockDb();
  const mockLk = createMockLiveKitService();
  const { io, createSocket } = createFakeIo();

  const host = createSocket(HOST_ID, 'sock-lk-host');
  const guest = createSocket(USER_A, 'sock-lk-guest');
  attachRoomHandlers(host.socket, io, HOST_ID, {
    supabaseClient: db,
    redisBackend: memRedis.backend,
    livekitService: mockLk.service,
  });
  attachRoomHandlers(guest.socket, io, USER_A, {
    supabaseClient: db,
    redisBackend: memRedis.backend,
    livekitService: mockLk.service,
  });

  await host.handlers['room:join']({ roomId: ROOM_ID });
  await guest.handlers['room:join']({ roomId: ROOM_ID });

  // Guest claims Seat #2 then leaves voluntarily -> updateParticipant strips publish permission
  await guest.handlers['seat:join']({ roomId: ROOM_ID, seatNo: 2 });
  await guest.handlers['seat:leave']({ roomId: ROOM_ID, seatNo: 2 });
  const leaveRevoke = mockLk.calls.find(
    (c) => c.method === 'updateParticipant' && c.args[1] === USER_A,
  );
  assert.ok(leaveRevoke);
  assert.deepEqual(leaveRevoke.args[2].permission, {
    canPublish: false,
    canPublishData: false,
    canSubscribe: true,
  });

  // Guest re-claims Seat #2 and host kicks via seat:remove -> strips publish + removes participant with revokeTokenTs
  mockLk.calls.length = 0;
  await guest.handlers['seat:join']({ roomId: ROOM_ID, seatNo: 2 });
  await host.handlers['seat:remove']({ roomId: ROOM_ID, seatNo: 2 });
  assert.equal(
    mockLk.calls.some((c) => c.method === 'updateParticipant' && c.args[1] === USER_A),
    true,
  );
  const removeCall = mockLk.calls.find(
    (c) => c.method === 'removeParticipant' && c.args[1] === USER_A,
  );
  assert.ok(removeCall);
  assert.equal(typeof removeCall.args[2]?.revokeTokenTs, 'bigint');

  // Host ends room -> deleteRoom called on LiveKit SFU
  mockLk.calls.length = 0;
  await host.handlers['room:end']({ roomId: ROOM_ID });
  assert.equal(
    mockLk.calls.some((c) => c.method === 'deleteRoom' && c.args[0] === ROOM_ID),
    true,
  );
});

test('Step 3b: LiveKit API errors are logged safely without crashing and token TTL defaults to 300s', async () => {
  const failingLk = createMockLiveKitService({ throwError: new Error('LiveKit SFU timeout') });
  assert.equal(await revokeLiveKitParticipantPublish(ROOM_ID, USER_A, failingLk.service), false);
  assert.equal(await removeLiveKitParticipant(ROOM_ID, USER_A, { service: failingLk.service }), false);
  assert.equal(await deleteLiveKitRoom(ROOM_ID, failingLk.service), false);

  const notFoundErr = Object.assign(new Error('participant not found'), { status: 404 });
  const notFoundLk = createMockLiveKitService({ throwError: notFoundErr });
  assert.equal(await revokeLiveKitParticipantPublish(ROOM_ID, USER_A, notFoundLk.service), true);

  resetAllState();
  const db = createMockDb();
  const memRedis = createInMemoryRedis();
  const app = express();
  app.use(express.json());
  app.use(
    '/api/livekit',
    createLiveKitRouter({
      requireAuthFn: async () => ({ id: HOST_ID }),
      supabaseClient: db,
      redisBackend: memRedis.backend,
      getLiveKitConfigFn: () => ({ apiKey: 'lk-key', apiSecret: 'lk-secret-12345678901234567890' }),
    }),
  );
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const addr = server.address() as any;
  try {
    const res = await fetch(`http://127.0.0.1:${addr.port}/api/livekit/token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ roomId: ROOM_ID }),
    });
    assert.equal(res.status, 200);
    const body = (await res.json()) as any;
    assert.equal(body.expiresIn, DEFAULT_LIVEKIT_TOKEN_TTL_SECONDS);
    assert.equal(body.expiresIn, 300);
    const token = await mintLiveKitToken({
      identity: HOST_ID,
      room: ROOM_ID,
      canPublish: true,
      config: { apiKey: 'lk-key', apiSecret: 'lk-secret-12345678901234567890' },
    });
    const claims = JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString('utf8'));
    assert.equal(claims.exp - claims.nbf, 300);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

test('Step 4a: Account deletion disconnects active sockets, blocks events during delete, cleans in-memory invites when Redis is down, and cleans LiveKit', async () => {
  resetAllState();
  const downRedis = createInMemoryRedis({ connected: false });
  const mockLk = createMockLiveKitService();
  const HOSTED_ROOM = 'room-hosted-delete';
  const OTHER_ROOM = 'room-other-delete';
  const INVITE_ONLY_ROOM = 'room-invite-only';

  const db = createMockDb({
    rooms: [
      { id: HOSTED_ROOM, host_id: USER_A, is_live: true, max_seats: 6 },
      { id: OTHER_ROOM, host_id: HOST_ID, is_live: true, max_seats: 6, listeners_count: 1 },
    ],
    seats: [
      {
        room_id: OTHER_ROOM,
        seat_no: 2,
        user_id: USER_A,
        user_name: 'Alice',
        is_locked: false,
        is_muted: false,
      },
    ],
    useAtomicRpc: true,
  });

  roomHostIds.set(HOSTED_ROOM, USER_A);
  roomSeats.set(OTHER_ROOM, buildDefaultSeats(6).map((s) => (s.seatNo === 2 ? { ...s, userId: USER_A } : s)));
  seatInvites.set(`${INVITE_ONLY_ROOM}:${USER_A}`, {
    roomId: INVITE_ONLY_ROOM,
    seatNo: 3,
    hostId: HOST_ID,
    hostName: 'Host',
    targetUserId: USER_A,
    expiresAt: Date.now() + 30_000,
  });

  const { io, disconnectedSocketIds, createSocket } = createFakeIo();
  const sock = createSocket(USER_A, 'sock-deleting-user');
  attachRoomHandlers(sock.socket, io, USER_A, {
    supabaseClient: db,
    redisBackend: downRedis.backend,
    livekitService: mockLk.service,
  });
  sock.socket.join(OTHER_ROOM);

  // Simulate in-flight socket event arriving while deletion flag is active
  deletingUserIds.add(USER_A);
  await sock.handlers['seat:join']({ roomId: OTHER_ROOM, seatNo: 3 });
  assert.equal(sock.socketEmits.at(-1)?.payload.code, 'ACCOUNT_DELETING');
  deletingUserIds.delete(USER_A);

  await cleanupUserRoomsAndSeatsOnDelete(USER_A, io, db, downRedis.backend, mockLk.service);

  assert.equal(disconnectedSocketIds.includes('sock-deleting-user'), true);
  assert.equal(deletingUserIds.has(USER_A), false);
  assert.equal(db.rooms.find((r: any) => r.id === HOSTED_ROOM)?.is_live, false);
  assert.equal(db.seats.find((s: any) => s.room_id === OTHER_ROOM && s.seat_no === 2)?.user_id, null);
  assert.equal(seatInvites.has(`${INVITE_ONLY_ROOM}:${USER_A}`), false);
  assert.equal(
    mockLk.calls.some((c) => c.method === 'deleteRoom' && c.args[0] === HOSTED_ROOM),
    true,
  );
  const lkRemoved = mockLk.calls.find(
    (c) => c.method === 'removeParticipant' && c.args[0] === OTHER_ROOM && c.args[1] === USER_A,
  );
  assert.ok(lkRemoved);
});

test('Step 4b: Cleanup failure prevents auth.admin.deleteUser and clears deletingUserIds lock', async () => {
  resetAllState();
  const memRedis = createInMemoryRedis();
  const db = createMockDb({
    rooms: [{ id: ROOM_ID, host_id: HOST_ID, is_live: true, max_seats: 6 }],
    seats: [{ room_id: ROOM_ID, seat_no: 2, user_id: USER_A, user_name: 'Alice' }],
    failSeatsWrite: true,
    useAtomicRpc: true,
  });

  const app = express();
  app.use(express.json());
  app.use(
    '/api/account',
    createAccountRouter({
      requireAuthFn: async () => ({ id: USER_A }),
      supabaseClient: db,
      redisBackend: memRedis.backend,
    }),
  );
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const addr = server.address() as any;
  try {
    const res = await fetch(`http://127.0.0.1:${addr.port}/api/account`, { method: 'DELETE' });
    assert.equal(res.status, 500);
    assert.equal(db.deletedUsers.length, 0);
    assert.equal(deletingUserIds.has(USER_A), false);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

test('Step 4c: deletingUserIds stays locked during deleteUser(), rejects concurrent delete/events, and releases on success or Supabase failure', async () => {
  resetAllState();
  const memRedis = createInMemoryRedis();
  const mockLk = createMockLiveKitService();
  const db = createMockDb({
    rooms: [{ id: ROOM_ID, host_id: HOST_ID, is_live: true, max_seats: 6 }],
    seats: [{ room_id: ROOM_ID, seat_no: 2, user_id: USER_A, user_name: 'Alice' }],
    useAtomicRpc: true,
  });

  let releaseDeleteUser!: () => void;
  let deleteUserStartedResolve!: () => void;
  const deleteUserStarted = new Promise<void>((resolve) => {
    deleteUserStartedResolve = resolve;
  });
  let observedGuardDuringDeleteUser = false;

  db.auth.admin.deleteUser = async (userId: string) => {
    observedGuardDuringDeleteUser = deletingUserIds.has(userId);
    deleteUserStartedResolve();
    await new Promise<void>((resolve) => {
      releaseDeleteUser = resolve;
    });
    db.deletedUsers.push(userId);
    return { data: { user: { id: userId } }, error: null };
  };

  const { io, createSocket } = createFakeIo();
  const lateSock = createSocket(USER_A, 'sock-late-rejoin');
  attachRoomHandlers(lateSock.socket, io, USER_A, {
    supabaseClient: db,
    redisBackend: memRedis.backend,
    livekitService: mockLk.service,
  });

  const app = express();
  app.use(express.json());
  app.set('io', io);
  app.use(
    '/api/account',
    createAccountRouter({
      requireAuthFn: async () => ({ id: USER_A }),
      supabaseClient: db,
      redisBackend: memRedis.backend,
      livekitService: mockLk.service,
    }),
  );
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const addr = server.address() as any;

  try {
    const deletePromise = fetch(`http://127.0.0.1:${addr.port}/api/account`, { method: 'DELETE' });
    await deleteUserStarted;

    // 1 & 2. Guard remains set while deleteUser() is pending; concurrent delete & room/seat events are rejected
    assert.equal(observedGuardDuringDeleteUser, true);
    assert.equal(deletingUserIds.has(USER_A), true);

    const concurrentRes = await fetch(`http://127.0.0.1:${addr.port}/api/account`, {
      method: 'DELETE',
    });
    assert.equal(concurrentRes.status, 409);

    await lateSock.handlers['room:join']({ roomId: ROOM_ID });
    assert.equal(lateSock.socketEmits.at(-1)?.payload.code, 'ACCOUNT_DELETING');

    // 3. Complete deleteUser() -> guard is released after successful deletion
    releaseDeleteUser();
    const res = await deletePromise;
    assert.equal(res.status, 200);
    assert.equal(db.deletedUsers.includes(USER_A), true);
    assert.equal(deletingUserIds.has(USER_A), false);

    // 5. Supabase deletion failure -> 500 and guard is released
    const failDb = createMockDb({ failAuthDelete: true, useAtomicRpc: true });
    const failApp = express();
    failApp.use(express.json());
    failApp.use(
      '/api/account',
      createAccountRouter({
        requireAuthFn: async () => ({ id: USER_A }),
        supabaseClient: failDb,
        redisBackend: memRedis.backend,
        livekitService: mockLk.service,
      }),
    );
    const failServer = http.createServer(failApp);
    await new Promise<void>((resolve) => failServer.listen(0, '127.0.0.1', () => resolve()));
    const failAddr = failServer.address() as any;
    try {
      const failRes = await fetch(`http://127.0.0.1:${failAddr.port}/api/account`, {
        method: 'DELETE',
      });
      assert.equal(failRes.status, 500);
      assert.equal(deletingUserIds.has(USER_A), false);
    } finally {
      await new Promise<void>((resolve) => failServer.close(() => resolve()));
    }

    // 6. Independently invoked cleanup service acquires and releases its own guard (on success & failure)
    assert.equal(deletingUserIds.has(USER_A), false);
    await cleanupUserRoomsAndSeatsOnDelete(USER_A, undefined, db, memRedis.backend, mockLk.service);
    assert.equal(deletingUserIds.has(USER_A), false);

    const failingCleanupDb = createMockDb({
      rooms: [{ id: ROOM_ID, host_id: HOST_ID, is_live: true, max_seats: 6 }],
      seats: [{ room_id: ROOM_ID, seat_no: 2, user_id: USER_A, user_name: 'Alice' }],
      failSeatsWrite: true,
      useAtomicRpc: true,
    });
    await assert.rejects(
      cleanupUserRoomsAndSeatsOnDelete(USER_A, undefined, failingCleanupDb, memRedis.backend, mockLk.service),
    );
    assert.equal(deletingUserIds.has(USER_A), false);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

test('Step 5: Single-instance Socket.IO deployment guard rejects multi-replica staging/prod config', () => {
  assert.equal(
    validateSingleInstanceDeployment({ NODE_ENV: 'staging', BACKEND_REPLICAS: '1' }).ok,
    true,
  );
  assert.throws(
    () => validateSingleInstanceDeployment({ NODE_ENV: 'staging', BACKEND_REPLICAS: '2' }),
    /exactly 1 backend replica/,
  );
  assert.throws(
    () => validateSingleInstanceDeployment({ NODE_ENV: 'production', WEB_CONCURRENCY: '4' }),
    /exactly 1 backend replica/,
  );
  const devResult = validateSingleInstanceDeployment({ NODE_ENV: 'development', BACKEND_REPLICAS: '2' });
  assert.equal(devResult.ok, false);
  assert.equal(devResult.multiInstanceDetected, true);
});

test('Step 6: Mobile staging/production env validation enforces HTTPS/WSS and CI/app.json security rules', () => {
  // Development preserves emulator & local Metro host
  const devEnv = resolveAndValidateMobileEnv({ isDev: true, developmentHost: '192.168.1.50' });
  assert.equal(devEnv.API_URL, 'http://192.168.1.50:4000');
  assert.equal(devEnv.LIVEKIT_URL, 'ws://192.168.1.50:7880');

  const emulatorEnv = resolveAndValidateMobileEnv({ isDev: true });
  assert.equal(emulatorEnv.API_URL, 'http://10.0.2.2:4000');
  assert.equal(emulatorEnv.LIVEKIT_URL, 'ws://10.0.2.2:7880');

  // Staging rejects missing, http://, ws://, and localhost/10.0.2.2
  assert.throws(
    () => resolveAndValidateMobileEnv({ appEnv: 'staging', isDev: false }),
    /EXPO_PUBLIC_API_URL is required/,
  );
  assert.throws(
    () =>
      resolveAndValidateMobileEnv({
        appEnv: 'staging',
        isDev: false,
        apiUrl: 'http://api.stage.indigo.app',
        livekitUrl: 'wss://rtc.stage.indigo.app',
        supabaseUrl: 'https://abc.supabase.co',
        supabaseAnonKey: 'anon-key-123',
      }),
    /must use https:\/\//,
  );
  assert.throws(
    () =>
      resolveAndValidateMobileEnv({
        appEnv: 'production',
        isDev: false,
        apiUrl: 'https://api.indigo.app',
        livekitUrl: 'ws://rtc.indigo.app',
        supabaseUrl: 'https://abc.supabase.co',
        supabaseAnonKey: 'anon-key-123',
      }),
    /must use wss:\/\//,
  );

  // Valid staging config succeeds
  const stageEnv = resolveAndValidateMobileEnv({
    appEnv: 'staging',
    isDev: false,
    developmentHost: '192.168.1.50', // must be ignored in staging
    apiUrl: 'https://api.stage.indigo.app/',
    livekitUrl: 'wss://rtc.stage.indigo.app',
    supabaseUrl: 'https://abc.supabase.co',
    supabaseAnonKey: 'anon-key-stage',
  });
  assert.equal(stageEnv.API_URL, 'https://api.stage.indigo.app');
  assert.equal(stageEnv.LIVEKIT_URL, 'wss://rtc.stage.indigo.app');

  // Static config verification: app.json disables cleartext, eas.json has staging, CI runs npm test
  const appJson = JSON.parse(
    fs.readFileSync(path.resolve(__dirname, '../../mobile/app.json'), 'utf8'),
  );
  assert.equal(appJson.expo.android.usesCleartextTraffic, false);

  const easJson = JSON.parse(
    fs.readFileSync(path.resolve(__dirname, '../../mobile/eas.json'), 'utf8'),
  );
  assert.equal(easJson.build.staging.env.EXPO_PUBLIC_APP_ENV, 'staging');
  assert.equal(easJson.build.production.env.EXPO_PUBLIC_APP_ENV, 'production');

  const ciYml = fs.readFileSync(
    path.resolve(__dirname, '../../.github/workflows/ci.yml'),
    'utf8',
  );
  assert.match(ciYml, /npm run build/);
  assert.match(ciYml, /npm test/);
  assert.match(ciYml, /npm run typecheck/);
});
