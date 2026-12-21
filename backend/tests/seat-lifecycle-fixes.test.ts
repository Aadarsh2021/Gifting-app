import test from 'node:test';
import assert from 'node:assert/strict';
import { type RedisBackend } from '../src/services/redis';
import { attachRoomHandlers } from '../src/sockets/room';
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

const ROOM_ID = 'room-seat-fixes';
const HOST_ID = '11111111-1111-4111-8111-111111111111';
const USER_B_ID = '22222222-2222-4222-8222-222222222222';

function createMemoryRedis() {
  const store = new Map<string, string>();
  const backend: RedisBackend = {
    isConnected: () => true,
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
      if (store.get(key) === value) store.delete(key);
    },
    async del(...keys: string[]) {
      for (const k of keys) store.delete(k);
    },
  };
  return { backend, store };
}

function createFakeDb() {
  const seats = [
    { room_id: ROOM_ID, seat_no: 1, user_id: null as string | null, user_name: null as string | null, avatar_url: null as string | null, is_locked: false, is_muted: true },
    { room_id: ROOM_ID, seat_no: 2, user_id: USER_B_ID as string | null, user_name: 'Speaker B' as string | null, avatar_url: '' as string | null, is_locked: false, is_muted: false },
    { room_id: ROOM_ID, seat_no: 3, user_id: null as string | null, user_name: null as string | null, avatar_url: null as string | null, is_locked: false, is_muted: true },
    { room_id: ROOM_ID, seat_no: 4, user_id: null as string | null, user_name: null as string | null, avatar_url: null as string | null, is_locked: true, is_muted: true },
  ];
  const rooms = [{ id: ROOM_ID, host_id: HOST_ID, is_live: true, is_family_only: false, max_seats: 4, theme_id: 'midnight' }];

  const db: any = {
    seats,
    from(table: string) {
      const filters: Record<string, any> = {};
      const selectRows = () => {
        if (table === 'rooms') return rooms.filter((r) => Object.entries(filters).every(([k, v]) => (r as any)[k] === v));
        if (table === 'room_seats') return seats.filter((s) => Object.entries(filters).every(([k, v]) => (s as any)[k] === v));
        if (table === 'users') return filters.id ? [{ id: filters.id, name: filters.id === HOST_ID ? 'Host' : 'Speaker B', avatar_url: '' }] : [];
        return [];
      };
      const chain: any = {
        select() { return chain; },
        eq(col: string, val: any) { filters[col] = val; return chain; },
        update() { return chain; },
        upsert(row: any) {
          if (table === 'room_seats') {
            const existing = seats.find((s) => s.room_id === row.room_id && s.seat_no === row.seat_no);
            if (existing) Object.assign(existing, row);
            else seats.push(row);
          }
          return Promise.resolve({ data: row, error: null });
        },
        async maybeSingle() {
          return { data: selectRows()[0] ?? null, error: null };
        },
        then(resolve: any, reject?: any) {
          return Promise.resolve({ data: selectRows(), error: null }).then(resolve, reject);
        },
      };
      return chain;
    },
    async rpc(fnName: string, params: Record<string, any>) {
      if (fnName !== 'mutate_room_seat_atomic') {
        return { data: null, error: { code: '42883', message: 'missing' } };
      }
      const seatNo = Number(params.p_seat_no);
      const seat = seats.find((s) => s.seat_no === seatNo);
      if (!seat) return { data: { ok: false, code: 'SEAT_NOT_FOUND', message: 'Seat missing' }, error: null };
      let changed = false;
      if (params.p_action === 'mute') {
        changed = !seat.is_muted;
        seat.is_muted = true;
      } else if (params.p_action === 'unmute') {
        if (!seat.user_id) return { data: { ok: false, code: 'SEAT_EMPTY', message: 'Cannot unmute an empty seat' }, error: null };
        changed = seat.is_muted;
        seat.is_muted = false;
      } else if (params.p_action === 'take') {
        seat.user_id = params.p_user_id;
        seat.user_name = params.p_user_name || 'Speaker';
        seat.is_locked = false;
        seat.is_muted = false;
        changed = true;
      } else if (params.p_action === 'switch') {
        if (seatNo === 1 && params.p_user_id !== HOST_ID) {
          return { data: { ok: false, code: 'HOST_SEAT_RESERVED', message: 'Seat #1 is reserved for the room host' }, error: null };
        }
        const from = seats.find((s) => s.user_id === params.p_user_id);
        if (!from) return { data: { ok: false, code: 'NOT_SEATED', message: 'Not seated' }, error: null };
        const prevMuted = from.is_muted;
        from.user_id = null;
        from.user_name = null;
        from.is_muted = true;
        seat.user_id = params.p_user_id;
        seat.user_name = params.p_user_name || 'Host';
        seat.is_muted = prevMuted;
        changed = true;
      }
      return {
        data: {
          ok: true,
          changed,
          seats: seats.map((s) => ({
            seatNo: s.seat_no,
            userId: s.user_id || '',
            userName: s.user_name || (s.user_id ? 'Speaker' : 'Open'),
            avatar: s.avatar_url || '',
            locked: s.is_locked,
            muted: s.is_muted,
            speaking: Boolean(s.user_id && !s.is_muted),
            coinsEarned: 0,
          })),
        },
        error: null,
      };
    },
  };
  return db;
}

function createFakeIo() {
  const adapterRooms = new Map<string, Set<string>>();
  const socketsMap = new Map<string, any>();
  const ioEmits: Array<{ room: string; event: string; payload: any }> = [];

  const io: any = {
    sockets: { adapter: { rooms: adapterRooms }, sockets: socketsMap },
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
    if (!adapterRooms.has(`user:${userId}`)) adapterRooms.set(`user:${userId}`, new Set());
    adapterRooms.get(`user:${userId}`)!.add(socketId);

    const socket: any = {
      id: socketId,
      data: { userId },
      rooms,
      join(room: string) {
        rooms.add(room);
        if (!adapterRooms.has(room)) adapterRooms.set(room, new Set());
        adapterRooms.get(room)!.add(socketId);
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

test('seat:invite rejects explicit invitation to Host Seat #1 even when empty', async () => {
  resetState();
  const { backend } = createMemoryRedis();
  const db = createFakeDb();
  const { io, createSocket } = createFakeIo();
  const host = createSocket(HOST_ID, 'sock-h');
  const guest = createSocket(USER_B_ID, 'sock-g');

  attachRoomHandlers(host.socket, io, HOST_ID, { supabaseClient: db, redisBackend: backend });
  attachRoomHandlers(guest.socket, io, USER_B_ID, { supabaseClient: db, redisBackend: backend });

  await host.handlers['room:join']({ roomId: ROOM_ID });
  // Make guest a listener (not seated) for invite check
  db.seats[1].user_id = null;
  await backend.del(`seats:${ROOM_ID}`);
  roomSeats.delete(ROOM_ID);
  await guest.handlers['room:join']({ roomId: ROOM_ID });

  await host.handlers['seat:invite']({ roomId: ROOM_ID, targetUserId: USER_B_ID, seatNo: 1 });
  const err = host.socketEmits.find((e) => e.event === 'seat:error');
  assert.ok(err);
  assert.equal(err.payload.code, 'NO_OPEN_SEAT');
});

test('seat:mute toggle falls back to DB is_muted when Redis and memory caches are empty', async () => {
  resetState();
  const { backend, store } = createMemoryRedis();
  const db = createFakeDb();
  const { io, ioEmits, createSocket } = createFakeIo();
  const speaker = createSocket(USER_B_ID, 'sock-s');

  attachRoomHandlers(speaker.socket, io, USER_B_ID, { supabaseClient: db, redisBackend: backend });
  await speaker.handlers['room:join']({ roomId: ROOM_ID });

  // Wipe caches to simulate cold worker / evicted Redis key
  store.delete(`seats:${ROOM_ID}`);
  roomSeats.delete(ROOM_ID);
  ioEmits.length = 0;

  // Omit `muted` boolean — should read DB (is_muted=false) and mute the seat
  await speaker.handlers['seat:mute']({ roomId: ROOM_ID, seatNo: 2 });
  assert.equal(db.seats[1].is_muted, true);
  assert.equal(ioEmits.filter((e) => e.event === 'seat:update').length, 1);
});

test('mic:resolve hydrates seats from DB when Redis cache is empty', async () => {
  resetState();
  const { backend, store } = createMemoryRedis();
  const db = createFakeDb();
  db.seats[1].user_id = null;
  const { io, ioEmits, createSocket } = createFakeIo();
  const host = createSocket(HOST_ID, 'sock-h');
  const guest = createSocket(USER_B_ID, 'sock-g');

  attachRoomHandlers(host.socket, io, HOST_ID, { supabaseClient: db, redisBackend: backend });
  attachRoomHandlers(guest.socket, io, USER_B_ID, { supabaseClient: db, redisBackend: backend });

  await host.handlers['room:join']({ roomId: ROOM_ID });
  await guest.handlers['room:join']({ roomId: ROOM_ID });
  await guest.handlers['mic:request']({ roomId: ROOM_ID });

  // Evict seat cache so mic:resolve must hydrate from DB
  store.delete(`seats:${ROOM_ID}`);
  roomSeats.delete(ROOM_ID);
  ioEmits.length = 0;

  await host.handlers['mic:resolve']({ roomId: ROOM_ID, targetUserId: USER_B_ID, approve: true });
  assert.equal(db.seats[1].user_id, USER_B_ID);
  assert.ok(ioEmits.some((e) => e.room === `user:${USER_B_ID}` && e.event === 'mic:resolved' && e.payload.approved === true));
});
