import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { GIFT_CATALOG } from '../src/lib/constants';
import { pkSessions, roomHostIds, roomSeats } from '../src/lib/state';
import { redis } from '../src/services/redis';
import { attachGiftHandlers, computeLuckyOutcome, deriveServerPkTarget } from '../src/sockets/gift';
import { attachPkHandlers } from '../src/sockets/pk';

const SENDER_ID = '11111111-1111-4111-8111-111111111111';
const HOST_ID = '22222222-2222-4222-8222-222222222222';
const GUEST_ID = '33333333-3333-4333-8333-333333333333';
const OUTSIDER_ID = '44444444-4444-4444-8444-444444444444';
const ROOM_ID = 'room-test-1';

type Handler = (payload: any) => Promise<void> | void;

function createMockSocketAndIo(authedUserId: string, joinedRooms: string[] = [ROOM_ID]) {
  const handlers: Record<string, Handler> = {};
  const socketEmits: Array<{ event: string; payload: any }> = [];
  const ioEmits: Array<{ room: string; event: string; payload: any }> = [];

  const socket: any = {
    rooms: new Set(joinedRooms),
    on(event: string, fn: Handler) {
      handlers[event] = fn;
    },
    emit(event: string, payload: any) {
      socketEmits.push({ event, payload });
    },
  };

  const io: any = {
    to(room: string) {
      return {
        emit(event: string, payload: any) {
          ioEmits.push({ room, event, payload });
        },
      };
    },
  };

  return { socket, io, handlers, socketEmits, ioEmits };
}

function createFakeDb(options: {
  room?: { id: string; host_id: string; is_live: boolean } | null;
  initialCoins?: Record<string, number>;
  users?: string[];
  seats?: string[];
} = {}) {
  const balances: Record<string, number> = {
    [SENDER_ID]: 10000,
    [HOST_ID]: 5000,
    [GUEST_ID]: 500,
    ...(options.initialCoins || {}),
  };
  const points: Record<string, number> = { [SENDER_ID]: 0, [HOST_ID]: 0, [GUEST_ID]: 0 };
  const usedKeys = new Set<string>();
  const validUsers = new Set(options.users || [SENDER_ID, HOST_ID, GUEST_ID]);
  const room = options.room === undefined ? { id: ROOM_ID, host_id: HOST_ID, is_live: true } : options.room;
  const dbSeats = options.seats || [];

  const db: any = {
    from(table: string) {
      const filters: Record<string, any> = {};
      const chain: any = {
        select() {
          return chain;
        },
        eq(col: string, val: any) {
          filters[col] = val;
          return chain;
        },
        async maybeSingle() {
          if (table === 'rooms') {
            return { data: room && room.id === filters.id ? room : null, error: null };
          }
          if (table === 'room_seats') {
            const hit = dbSeats.includes(filters.user_id) ? { user_id: filters.user_id } : null;
            return { data: hit, error: null };
          }
          if (table === 'users') {
            const id = filters.id;
            return { data: validUsers.has(id) ? { id, coins: balances[id] ?? 0 } : null, error: null };
          }
          return { data: null, error: null };
        },
        async single() {
          const id = filters.id;
          return { data: { id, coins: balances[id] ?? 0 }, error: null };
        },
      };
      return chain;
    },
    async rpc(fn: string, params: any) {
      assert.equal(fn, 'send_gift_atomic');
      if (usedKeys.has(params.p_idempotency_key)) {
        return { data: { status: 'duplicate' }, error: null };
      }
      if (params.p_sender_id === params.p_receiver_id) {
        return { data: null, error: { message: 'Cannot send gift to yourself' } };
      }
      if ((balances[params.p_sender_id] ?? 0) < params.p_coins) {
        return { data: null, error: { message: 'Insufficient coins' } };
      }
      usedKeys.add(params.p_idempotency_key);
      const hostPoints = Math.floor((params.p_coins * 75) / 100);
      balances[params.p_sender_id] = (balances[params.p_sender_id] ?? 0) - params.p_coins + (params.p_lucky_bonus || 0);
      points[params.p_receiver_id] = (points[params.p_receiver_id] ?? 0) + hostPoints;
      return { data: { status: 'ok', host_points: hostPoints, lucky_bonus: params.p_lucky_bonus || 0 }, error: null };
    },
  };

  return { db, balances, points, usedKeys };
}

function resetState() {
  pkSessions.clear();
  roomHostIds.clear();
  roomSeats.clear();
  roomHostIds.set(ROOM_ID, HOST_ID);
  roomSeats.set(ROOM_ID, [
    { seatNo: 1, userId: HOST_ID, userName: 'SameName', avatar: '', locked: false, muted: false, speaking: false, coinsEarned: 0 },
    { seatNo: 2, userId: GUEST_ID, userName: 'SameName', avatar: '', locked: false, muted: false, speaking: false, coinsEarned: 0 },
  ]);
}

test('1 & 8. Duplicate gift replay and ack-loss retry execute exactly one debit/credit/PK increment', async () => {
  resetState();
  const { db, balances, points } = createFakeDb();
  const { socket, io, handlers, socketEmits, ioEmits } = createMockSocketAndIo(SENDER_ID);
  let pkCalls = 0;
  attachGiftHandlers(socket, io, SENDER_ID, {
    supabaseClient: db,
    seedCatalog: async () => null,
    applyPkScore: () => { pkCalls++; },
  });

  const payload = { idempotencyKey: 'idem-1', roomId: ROOM_ID, receiverId: HOST_ID, giftId: 1, combo: 1 };
  await handlers['gift:send'](payload);
  await handlers['gift:send'](payload);

  assert.equal(balances[SENDER_ID], 10000 - GIFT_CATALOG[1].coinCost);
  assert.equal(points[HOST_ID], Math.floor((GIFT_CATALOG[1].coinCost * 75) / 100));
  assert.equal(pkCalls, 1);
  assert.equal(ioEmits.filter((e) => e.event === 'gift:received').length, 1);
  const acks = socketEmits.filter((e) => e.event === 'gift:ack');
  assert.equal(acks.length, 2);
  assert.equal(acks[0].payload.status, 'ok');
  assert.equal(acks[1].payload.status, 'duplicate');
  assert.equal(acks[1].payload.senderNewBalance, balances[SENDER_ID]);
});

test('2. Concurrent duplicate gift submissions commit at most once', async () => {
  resetState();
  const { db, balances } = createFakeDb();
  const { socket, io, handlers, ioEmits } = createMockSocketAndIo(SENDER_ID);
  let pkCalls = 0;
  attachGiftHandlers(socket, io, SENDER_ID, {
    supabaseClient: db,
    seedCatalog: async () => null,
    applyPkScore: () => { pkCalls++; },
  });

  const payload = { idempotencyKey: 'idem-concurrent', roomId: ROOM_ID, receiverId: HOST_ID, giftId: 1, combo: 1 };
  await Promise.all([handlers['gift:send'](payload), handlers['gift:send'](payload)]);

  assert.equal(balances[SENDER_ID], 10000 - GIFT_CATALOG[1].coinCost);
  assert.equal(pkCalls, 1);
  assert.equal(ioEmits.filter((e) => e.event === 'gift:received').length, 1);
});

test('3. Self-gift is rejected with no wallet or PK mutation', async () => {
  resetState();
  const { db, balances } = createFakeDb();
  const { socket, io, handlers, socketEmits, ioEmits } = createMockSocketAndIo(HOST_ID);
  let pkCalls = 0;
  attachGiftHandlers(socket, io, HOST_ID, {
    supabaseClient: db,
    seedCatalog: async () => null,
    applyPkScore: () => { pkCalls++; },
  });

  await handlers['gift:send']({ idempotencyKey: 'idem-self', roomId: ROOM_ID, receiverId: HOST_ID, giftId: 1, combo: 1 });
  assert.equal(balances[HOST_ID], 5000);
  assert.equal(pkCalls, 0);
  assert.equal(ioEmits.length, 0);
  assert.equal(socketEmits[0].event, 'gift:error');
});

test('4 & 5. Host can gift another seated participant and UUID selects exact user despite identical display names', async () => {
  resetState();
  const { db, balances, points } = createFakeDb();
  const { socket, io, handlers, ioEmits } = createMockSocketAndIo(HOST_ID);
  attachGiftHandlers(socket, io, HOST_ID, {
    supabaseClient: db,
    seedCatalog: async () => null,
    applyPkScore: () => {},
  });

  await handlers['gift:send']({ idempotencyKey: 'idem-host-to-guest', roomId: ROOM_ID, receiverId: GUEST_ID, giftId: 1, combo: 1 });
  assert.equal(balances[HOST_ID], 5000 - GIFT_CATALOG[1].coinCost);
  assert.equal(points[GUEST_ID], Math.floor((GIFT_CATALOG[1].coinCost * 75) / 100));
  assert.equal(points[HOST_ID], 0);
  assert.equal(ioEmits[0].payload.receiverId, GUEST_ID);
});

test('6. Forged senderId, coins, luckyBonus, pkSide, pkSquadIdx, and pk:score are ignored/rejected', async () => {
  resetState();
  pkSessions.set(ROOM_ID, {
    roomId: ROOM_ID,
    mode: 'video',
    opponentName: 'Blue',
    redScore: 0,
    blueScore: 0,
    fourWayScores: [0, 0, 0, 0],
    endsAt: Date.now() + 120_000,
    status: 'running',
  });
  const { db, balances } = createFakeDb();
  const { socket, io, handlers, socketEmits, ioEmits } = createMockSocketAndIo(SENDER_ID);
  let observedPkSide: string | undefined;
  attachGiftHandlers(socket, io, SENDER_ID, {
    supabaseClient: db,
    seedCatalog: async () => null,
    applyPkScore: (_r, _c, side) => { observedPkSide = side; },
  });
  attachPkHandlers(socket, io, SENDER_ID);

  await handlers['gift:send']({
    idempotencyKey: 'idem-forged',
    senderId: HOST_ID,
    roomId: ROOM_ID,
    receiverId: HOST_ID,
    giftId: 1,
    combo: 1,
    coins: 1,
    luckyBonus: 999999,
    pkSide: 'blue',
  });

  assert.equal(ioEmits[0].payload.senderId, SENDER_ID);
  assert.equal(ioEmits[0].payload.coins, GIFT_CATALOG[1].coinCost);
  assert.equal(balances[SENDER_ID], 10000 - GIFT_CATALOG[1].coinCost);
  assert.equal(observedPkSide, 'red');
  assert.deepEqual(deriveServerPkTarget(ROOM_ID, GUEST_ID), { pkSide: 'blue' });

  handlers['pk:score']({ roomId: ROOM_ID, delta: 99999 });
  assert.equal(socketEmits.at(-1)?.event, 'pk:error');
});

test('7. Non-member, ineligible recipient, ended room, and insufficient balance are rejected', async () => {
  resetState();
  // Not joined to room
  {
    const { db } = createFakeDb();
    const { socket, io, handlers, socketEmits } = createMockSocketAndIo(SENDER_ID, []);
    attachGiftHandlers(socket, io, SENDER_ID, { supabaseClient: db, seedCatalog: async () => null });
    await handlers['gift:send']({ idempotencyKey: 'k1', roomId: ROOM_ID, receiverId: HOST_ID, giftId: 1 });
    assert.equal(socketEmits[0].event, 'gift:error');
  }
  // Recipient not in room
  {
    const { db } = createFakeDb({ users: [SENDER_ID, HOST_ID, OUTSIDER_ID] });
    const { socket, io, handlers, socketEmits } = createMockSocketAndIo(SENDER_ID);
    attachGiftHandlers(socket, io, SENDER_ID, { supabaseClient: db, seedCatalog: async () => null });
    await handlers['gift:send']({ idempotencyKey: 'k2', roomId: ROOM_ID, receiverId: OUTSIDER_ID, giftId: 1 });
    assert.equal(socketEmits[0].event, 'gift:error');
  }
  // Room ended
  {
    const { db } = createFakeDb({ room: { id: ROOM_ID, host_id: HOST_ID, is_live: false } });
    const { socket, io, handlers, socketEmits } = createMockSocketAndIo(SENDER_ID);
    attachGiftHandlers(socket, io, SENDER_ID, { supabaseClient: db, seedCatalog: async () => null });
    await handlers['gift:send']({ idempotencyKey: 'k3', roomId: ROOM_ID, receiverId: HOST_ID, giftId: 1 });
    assert.equal(socketEmits[0].event, 'gift:error');
  }
  // Insufficient balance
  {
    const { db } = createFakeDb({ initialCoins: { [SENDER_ID]: 0 } });
    const { socket, io, handlers, socketEmits } = createMockSocketAndIo(SENDER_ID);
    attachGiftHandlers(socket, io, SENDER_ID, { supabaseClient: db, seedCatalog: async () => null });
    await handlers['gift:send']({ idempotencyKey: 'k4', roomId: ROOM_ID, receiverId: HOST_ID, giftId: 1 });
    assert.equal(socketEmits[0].event, 'gift:error');
    assert.match(socketEmits[0].payload.message, /Insufficient coins/i);
  }
});

test('9. Lucky gift expected value stays below 25% sender return and respects maxMultiplier cap', () => {
  const luckyGifts = Object.values(GIFT_CATALOG).filter((g) => g.isLucky);
  assert.ok(luckyGifts.length > 0);
  for (const gift of luckyGifts) {
    const trials = 4000;
    let totalBonus = 0;
    for (let i = 0; i < trials; i++) {
      const res = computeLuckyOutcome(gift, gift.coinCost, 1);
      assert.ok(res.multiplier <= gift.maxMultiplier);
      totalBonus += res.luckyBonus;
    }
    const rtp = totalBonus / (trials * gift.coinCost);
    assert.ok(rtp < 0.24, `Expected sender lucky RTP < 0.24 for gift ${gift.id}, got ${rtp}`);
  }
});

after(() => {
  redis.disconnect();
});
