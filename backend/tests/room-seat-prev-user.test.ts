import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { redis, type RedisBackend } from '../src/services/redis';
import { mutateRoomSeatLocked } from '../src/services/rooms/roomSeats';
import { attachRoomHandlers } from '../src/sockets/room';
import { attachSeatHandlers } from '../src/sockets/room/seatHandlers';
import { roomHostIds, roomListeners, roomSeats } from '../src/lib/state';
import { reconciliationPending } from '../src/services/rooms/types';

const ROOM_ID = 'room-010-test';
const HOST_ID = '11111111-1111-4111-8111-111111111111';
const SPEAKER_B_ID = '22222222-2222-4222-8222-222222222222';
const SPEAKER_C_ID = '33333333-3333-4333-8333-333333333333';

function createDisconnectedRedisBackend(): RedisBackend {
  return {
    isConnected: () => false,
    get: async () => null,
    set: async () => 'OK',
    del: async () => 0,
    eval: async () => 0,
  };
}

function makeSeats(occupants: Record<number, { userId: string; userName: string; muted?: boolean }>) {
  return Array.from({ length: 4 }, (_, idx) => {
    const seatNo = idx + 1;
    const occ = occupants[seatNo];
    return {
      seatNo,
      userId: occ?.userId ?? '',
      userName: occ ? occ.userName : 'Open',
      avatar: '',
      locked: false,
      muted: occ ? Boolean(occ.muted) : true,
      speaking: occ ? !occ.muted : false,
      coinsEarned: 0,
    };
  });
}

function createFakeIo() {
  const adapterRooms = new Map<string, Set<string>>();
  const ioEmits: Array<{ room: string; event: string; payload: any }> = [];

  const io: any = {
    sockets: {
      adapter: { rooms: adapterRooms },
      sockets: new Map(),
    },
    to(room: string) {
      return {
        emit(event: string, payload: any) {
          ioEmits.push({ room, event, payload });
        },
      };
    },
  };

  function createSocket(userId: string, socketId: string, initialRooms: string[] = [ROOM_ID]) {
    const handlers: Record<string, (...args: any[]) => any> = {};
    const socketEmits: Array<{ event: string; payload: any }> = [];
    const rooms = new Set<string>([socketId, `user:${userId}`, ...initialRooms]);

    for (const r of rooms) {
      if (!adapterRooms.has(r)) adapterRooms.set(r, new Set());
      adapterRooms.get(r)!.add(socketId);
    }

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

    return { socket, handlers, socketEmits };
  }

  return { io, ioEmits, createSocket };
}

function resetState() {
  roomHostIds.clear();
  roomSeats.clear();
  roomListeners.clear();
  reconciliationPending.clear();
}

after(() => {
  redis.disconnect();
});

test('ROOM-010: mutateRoomSeatLocked extracts v16 prevUserId and handles legacy, null, blank, and missing keys', async () => {
  resetState();
  const redisBackend = createDisconnectedRedisBackend();

  const makeMockDb = (rpcResponse: Record<string, unknown>) =>
    ({
      from() {
        return {
          select() {
            return this;
          },
          eq() {
            return this;
          },
          maybeSingle: async () => ({ data: null, error: null }),
        };
      },
      rpc: async () => ({ data: rpcResponse, error: null }),
    }) as any;

  // v16 JSON key `prevUserId`
  const v16Res = await mutateRoomSeatLocked(ROOM_ID, 'leave', 2, undefined, {
    db: makeMockDb({
      ok: true,
      changed: true,
      prevUserId: SPEAKER_B_ID,
      seats: makeSeats({ 1: { userId: HOST_ID, userName: 'Host' } }),
    }),
    redisBackend,
  });
  assert.equal(v16Res.ok, true);
  if (v16Res.ok) {
    assert.equal(v16Res.previousUserId, SPEAKER_B_ID);
  }

  // Backward compatibility: v11/v15 `previous_user_id`
  const v15Res = await mutateRoomSeatLocked(ROOM_ID, 'leave', 2, undefined, {
    db: makeMockDb({
      ok: true,
      changed: true,
      previous_user_id: SPEAKER_C_ID,
      seats: makeSeats({ 1: { userId: HOST_ID, userName: 'Host' } }),
    }),
    redisBackend,
  });
  assert.equal(v15Res.ok, true);
  if (v15Res.ok) {
    assert.equal(v15Res.previousUserId, SPEAKER_C_ID);
  }

  // Null / blank / missing previous user keys resolve cleanly to undefined (and do not touch current seat occupant)
  for (const rpcPayload of [
    {
      ok: true,
      changed: true,
      prevUserId: null,
      seats: makeSeats({ 2: { userId: SPEAKER_B_ID, userName: 'Speaker B' } }),
    },
    {
      ok: true,
      changed: true,
      prevUserId: '   ',
      seats: makeSeats({ 2: { userId: SPEAKER_B_ID, userName: 'Speaker B' } }),
    },
    {
      ok: true,
      changed: false,
      seats: makeSeats({ 2: { userId: SPEAKER_B_ID, userName: 'Speaker B' } }),
    },
  ]) {
    const res = await mutateRoomSeatLocked(ROOM_ID, 'take', 2, { id: SPEAKER_B_ID, name: 'Speaker B' }, {
      db: makeMockDb(rpcPayload),
      redisBackend,
    });
    assert.equal(res.ok, true);
    if (res.ok) {
      assert.equal(res.previousUserId, undefined);
      assert.equal(res.seat.userId, SPEAKER_B_ID);
    }
  }
});

test('ROOM-010: seat:remove and host seat:leave clean up displaced user returned in v16 prevUserId without touching host or other occupants', async () => {
  resetState();
  const redisBackend = createDisconnectedRedisBackend();
  const seatState = makeSeats({
    1: { userId: HOST_ID, userName: 'Host', muted: false },
    2: { userId: SPEAKER_B_ID, userName: 'Speaker B', muted: false },
    3: { userId: SPEAKER_C_ID, userName: 'Speaker C', muted: false },
  });

  const revokedIds: string[] = [];
  const removedIds: string[] = [];
  const fakeLiveKit: any = {
    async updateParticipant(_room: string, identity: string, opts: any) {
      if (opts?.permission?.canPublish === false) {
        revokedIds.push(identity);
      }
    },
    async removeParticipant(_room: string, identity: string) {
      removedIds.push(identity);
    },
  };

  const db: any = {
    from(table: string) {
      return {
        select() {
          return this;
        },
        eq() {
          return this;
        },
        maybeSingle: async () => {
          if (table === 'rooms') {
            return { data: { id: ROOM_ID, host_id: HOST_ID, is_live: true }, error: null };
          }
          return { data: null, error: null };
        },
      };
    },
    async rpc(fnName: string, params: Record<string, any>) {
      assert.equal(fnName, 'mutate_room_seat_atomic');
      const seat = seatState.find((s) => s.seatNo === Number(params.p_seat_no));
      let prevUserId: string | null = null;
      let changed = false;
      if (params.p_action === 'leave' && seat && seat.userId) {
        prevUserId = seat.userId;
        seat.userId = '';
        seat.userName = 'Open';
        seat.muted = true;
        seat.speaking = false;
        changed = true;
      }
      return {
        data: {
          ok: true,
          changed,
          prevUserId,
          seats: seatState.map((s) => ({ ...s })),
        },
        error: null,
      };
    },
  };

  const { io, ioEmits, createSocket } = createFakeIo();
  const { socket, handlers } = createSocket(HOST_ID, 'host-sock');
  attachSeatHandlers({
    socket,
    io,
    authedUserId: HOST_ID,
    db,
    redisBackend,
    livekitService: fakeLiveKit,
    resolveUserProfile: async (uid) => ({ name: uid, avatar: '' }),
    requireRoomMembership: (r) => Boolean(r && socket.rooms.has(r)),
  });

  // 1. Host removes Speaker B via seat:remove
  await handlers['seat:remove']({ roomId: ROOM_ID, seatNo: 2 });
  assert.deepEqual(revokedIds, [SPEAKER_B_ID]);
  assert.deepEqual(removedIds, [SPEAKER_B_ID]);
  assert.ok(
    ioEmits.some(
      (e) =>
        e.room === `user:${SPEAKER_B_ID}` &&
        e.event === 'seat:removed' &&
        e.payload.seatNo === 2,
    ),
  );
  assert.equal(seatState.find((s) => s.seatNo === 1)?.userId, HOST_ID);
  assert.equal(seatState.find((s) => s.seatNo === 3)?.userId, SPEAKER_C_ID);

  // 2. Host removes Speaker C via seat:leave (host must NOT have own publish revoked)
  await handlers['seat:leave']({ roomId: ROOM_ID, seatNo: 3 });
  assert.deepEqual(revokedIds, [SPEAKER_B_ID, SPEAKER_C_ID]);
  assert.deepEqual(removedIds, [SPEAKER_B_ID, SPEAKER_C_ID]);
  assert.equal(revokedIds.includes(HOST_ID), false);
  assert.equal(removedIds.includes(HOST_ID), false);
  assert.ok(
    ioEmits.some(
      (e) =>
        e.room === `user:${SPEAKER_C_ID}` &&
        e.event === 'seat:removed' &&
        e.payload.seatNo === 3,
    ),
  );
  // 3. Host leaves their own seat #1: revokes host publish only, emits no seat:removed kick, preserves others
  await handlers['seat:leave']({ roomId: ROOM_ID, seatNo: 1 });
  assert.deepEqual(revokedIds, [SPEAKER_B_ID, SPEAKER_C_ID, HOST_ID]);
  assert.deepEqual(removedIds, [SPEAKER_B_ID, SPEAKER_C_ID]);
  assert.equal(
    ioEmits.some((e) => e.room === `user:${HOST_ID}` && e.event === 'seat:removed'),
    false,
  );
  assert.equal(seatState.find((s) => s.seatNo === 1)?.userId, '');
});

test('ROOM-010: host room:leave vacates host seat via v16 prevUserId RPC without displacing other seated speakers', async () => {
  resetState();
  const redisBackend = createDisconnectedRedisBackend();
  const seatState = makeSeats({
    1: { userId: HOST_ID, userName: 'Host', muted: false },
    2: { userId: SPEAKER_B_ID, userName: 'Speaker B', muted: false },
  });
  roomSeats.set(ROOM_ID, seatState.map((s) => ({ ...s })));

  const revokedIds: string[] = [];
  const fakeLiveKit: any = {
    async updateParticipant(_room: string, identity: string, opts: any) {
      if (opts?.permission?.canPublish === false) {
        revokedIds.push(identity);
      }
    },
  };

  const db: any = {
    from(table: string) {
      const chain: any = {
        select() {
          return chain;
        },
        update() {
          return chain;
        },
        eq() {
          return chain;
        },
        async maybeSingle() {
          if (table === 'rooms') {
            return {
              data: { id: ROOM_ID, host_id: HOST_ID, is_live: true, max_seats: 12 },
              error: null,
            };
          }
          return { data: null, error: null };
        },
        then(resolve: any) {
          if (table === 'room_seats') {
            return Promise.resolve({
              data: seatState.map((s) => ({
                seat_no: s.seatNo,
                user_id: s.userId || null,
                user_name: s.userId ? s.userName : null,
                avatar_url: s.avatar || null,
                is_locked: s.locked,
                is_muted: s.muted,
              })),
              error: null,
            }).then(resolve);
          }
          return Promise.resolve({ data: null, error: null }).then(resolve);
        },
      };
      return chain;
    },
    async rpc(fnName: string, params: Record<string, any>) {
      assert.equal(fnName, 'mutate_room_seat_atomic');
      const seat = seatState.find((s) => s.seatNo === Number(params.p_seat_no));
      let prevUserId: string | null = null;
      let changed = false;
      if (params.p_action === 'leave' && seat && seat.userId) {
        prevUserId = seat.userId;
        seat.userId = '';
        seat.userName = 'Open';
        seat.muted = true;
        seat.speaking = false;
        changed = true;
      }
      return {
        data: {
          ok: true,
          changed,
          prevUserId,
          seats: seatState.map((s) => ({ ...s })),
        },
        error: null,
      };
    },
  };

  const { io, ioEmits, createSocket } = createFakeIo();
  const { socket, handlers } = createSocket(HOST_ID, 'host-sock', [ROOM_ID]);
  attachRoomHandlers(socket, io, HOST_ID, {
    supabaseClient: db,
    redisBackend,
    livekitService: fakeLiveKit,
  });

  await handlers['room:leave']({ roomId: ROOM_ID });

  assert.deepEqual(revokedIds, [HOST_ID]);
  assert.equal(revokedIds.includes(SPEAKER_B_ID), false);
  const lastSeatUpdate = [...ioEmits].reverse().find((e) => e.event === 'seat:update');
  assert.ok(lastSeatUpdate);
  assert.equal(lastSeatUpdate.payload.find((s: any) => s.seatNo === 1)?.userId, '');
  assert.equal(lastSeatUpdate.payload.find((s: any) => s.seatNo === 2)?.userId, SPEAKER_B_ID);
});
