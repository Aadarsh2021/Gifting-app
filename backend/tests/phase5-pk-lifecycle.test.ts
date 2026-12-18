import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import {
  pkRequests,
  pkRequestTimers,
  pkSessions,
  roomHostIds,
  roomListeners,
  roomSeats,
} from '../src/lib/state';
import {
  applyGiftPkScore,
  clearPkRequestTimer,
  computePkPoints,
  endPkSession,
  PK_BATTLE_DURATION_MS,
  PK_COUNTDOWN_MS,
  PK_REQUEST_TTL_MS,
} from '../src/services/pk';
import { attachGiftHandlers, deriveServerPkTarget } from '../src/sockets/gift';
import { attachPkHandlers } from '../src/sockets/pk';
import { redis } from '../src/services/redis';

const HOST_ID = '22222222-2222-4222-8222-222222222222';
const OPPONENT_ID = '33333333-3333-4333-8333-333333333333';
const OUTSIDER_ID = '44444444-4444-4444-8444-444444444444';
const ROOM_ID = 'room-pk-test-1';

type Handler = (payload: any) => Promise<void> | void;

function createHarness() {
  const ioEmits: Array<{ room: string; event: string; payload: any }> = [];
  const io: any = {
    to(room: string) {
      return {
        emit(event: string, payload: any) {
          ioEmits.push({ room, event, payload });
        },
      };
    },
  };

  function connectUser(userId: string, joinedRooms: string[] = [ROOM_ID, `user:${userId}`]) {
    const handlers: Record<string, Handler> = {};
    const socketEmits: Array<{ event: string; payload: any }> = [];
    const socket: any = {
      rooms: new Set(joinedRooms),
      on(event: string, fn: Handler) {
        handlers[event] = fn;
      },
      emit(event: string, payload: any) {
        socketEmits.push({ event, payload });
      },
    };
    const db: any = {
      from(table: string) {
        const chain: any = {
          select: () => chain,
          eq: () => chain,
          maybeSingle: async () =>
            table === 'rooms'
              ? { data: { id: ROOM_ID, host_id: HOST_ID, is_live: true }, error: null }
              : { data: null, error: null },
        };
        return chain;
      },
    };
    attachPkHandlers(socket, io, userId, { supabaseClient: db });
    return { socket, handlers, socketEmits };
  }

  return { io, ioEmits, connectUser };
}

function resetPkState() {
  for (const [reqId] of pkRequestTimers.entries()) {
    clearPkRequestTimer(reqId);
  }
  pkRequests.clear();
  pkSessions.clear();
  roomHostIds.set(ROOM_ID, HOST_ID);
  roomSeats.set(ROOM_ID, [
    {
      seatNo: 1,
      userId: HOST_ID,
      userName: 'HostOne',
      avatar: '',
      locked: false,
      muted: false,
      speaking: false,
      coinsEarned: 0,
    },
    {
      seatNo: 2,
      userId: OPPONENT_ID,
      userName: 'ChallengerTwo',
      avatar: '',
      locked: false,
      muted: false,
      speaking: false,
      coinsEarned: 0,
    },
  ]);
  roomListeners.set(ROOM_ID, []);
}

test('1. Direct pk:start is blocked; pk:request sends targeted request to challenger and opponent', async () => {
  resetPkState();
  const { ioEmits, connectUser } = createHarness();
  const host = connectUser(HOST_ID);

  await host.handlers['pk:start']({ roomId: ROOM_ID, mode: 'voice' });
  assert.equal(host.socketEmits.at(-1)?.event, 'pk:error');
  assert.equal(host.socketEmits.at(-1)?.payload?.code, 'REQUEST_REQUIRED');
  assert.equal(pkSessions.size, 0);

  await host.handlers['pk:request']({ roomId: ROOM_ID, targetUserId: OPPONENT_ID, mode: 'voice' });
  const req = pkRequests.get(ROOM_ID);
  assert.ok(req);
  assert.equal(req.status, 'requested');
  assert.equal(req.challengerId, HOST_ID);
  assert.equal(req.targetUserId, OPPONENT_ID);

  const userEmits = ioEmits.filter((e) => e.event === 'pk:request');
  assert.equal(userEmits.length, 2);
  assert.deepEqual(
    userEmits.map((e) => e.room).sort(),
    [`user:${HOST_ID}`, `user:${OPPONENT_ID}`].sort(),
  );
  clearPkRequestTimer(req.requestId);
});

test('2. Duplicate outgoing pk:request and unauthorized accept/reject are rejected', async () => {
  resetPkState();
  const { connectUser } = createHarness();
  const host = connectUser(HOST_ID);
  const outsider = connectUser(OUTSIDER_ID);

  await host.handlers['pk:request']({ roomId: ROOM_ID, targetUserId: OPPONENT_ID, mode: 'voice' });
  const req = pkRequests.get(ROOM_ID)!;

  // Duplicate request
  await host.handlers['pk:request']({ roomId: ROOM_ID, targetUserId: OPPONENT_ID, mode: 'voice' });
  assert.equal(host.socketEmits.at(-1)?.payload?.code, 'PENDING_REQUEST_EXISTS');

  // Outsider cannot accept or reject
  await outsider.handlers['pk:accept']({ roomId: ROOM_ID, requestId: req.requestId });
  assert.equal(outsider.socketEmits.at(-1)?.payload?.code, 'UNAUTHORIZED');
  await outsider.handlers['pk:reject']({ roomId: ROOM_ID, requestId: req.requestId });
  assert.equal(outsider.socketEmits.at(-1)?.payload?.code, 'UNAUTHORIZED');
  assert.equal(pkRequests.get(ROOM_ID)?.status, 'requested');

  clearPkRequestTimer(req.requestId);
});

test('3. pk:reject and pk:cancel resolve pending request without starting battle', async () => {
  resetPkState();
  const { ioEmits, connectUser } = createHarness();
  const host = connectUser(HOST_ID);
  const opponent = connectUser(OPPONENT_ID);

  await host.handlers['pk:request']({ roomId: ROOM_ID, targetUserId: OPPONENT_ID, mode: 'voice' });
  const req1 = pkRequests.get(ROOM_ID)!;
  await opponent.handlers['pk:reject']({ roomId: ROOM_ID, requestId: req1.requestId });
  assert.equal(pkRequests.has(ROOM_ID), false);
  assert.equal(pkSessions.has(ROOM_ID), false);
  assert.ok(ioEmits.some((e) => e.event === 'pk:request_resolved' && e.payload.status === 'rejected'));

  // Re-challenge and cancel by host
  await host.handlers['pk:request']({ roomId: ROOM_ID, targetUserId: OPPONENT_ID, mode: 'voice' });
  const req2 = pkRequests.get(ROOM_ID)!;
  await host.handlers['pk:cancel']({ roomId: ROOM_ID, requestId: req2.requestId });
  assert.equal(pkRequests.has(ROOM_ID), false);
  assert.ok(ioEmits.some((e) => e.event === 'pk:request_resolved' && e.payload.status === 'cancelled'));
});

test('4. pk:accept transitions to countdown, running gift scoring updates red/blue, and endPkSession computes winner', async () => {
  resetPkState();
  const { io, ioEmits, connectUser } = createHarness();
  const host = connectUser(HOST_ID);
  const opponent = connectUser(OPPONENT_ID);

  await host.handlers['pk:request']({ roomId: ROOM_ID, targetUserId: OPPONENT_ID, mode: 'voice' });
  const req = pkRequests.get(ROOM_ID)!;

  await opponent.handlers['pk:accept']({ roomId: ROOM_ID, requestId: req.requestId });
  assert.equal(pkRequests.has(ROOM_ID), false);

  const session = pkSessions.get(ROOM_ID);
  assert.ok(session);
  assert.equal(session.status, 'countdown');
  assert.equal(session.opponentId, OPPONENT_ID);

  // Transition to running (simulating 3s countdown completion)
  session.status = 'running';
  session.endsAt = Date.now() + 120_000;

  // Concurrent pk:request while active is rejected
  await host.handlers['pk:request']({ roomId: ROOM_ID, targetUserId: OPPONENT_ID, mode: 'voice' });
  assert.equal(host.socketEmits.at(-1)?.payload?.code, 'PK_ALREADY_ACTIVE');

  // Gift scoring for Red (Host) and Blue (Opponent)
  const redTarget = deriveServerPkTarget(ROOM_ID, HOST_ID);
  const blueTarget = deriveServerPkTarget(ROOM_ID, OPPONENT_ID);
  assert.equal(redTarget.pkSide, 'red');
  assert.equal(blueTarget.pkSide, 'blue');

  applyGiftPkScore(ROOM_ID, 250, redTarget.pkSide, redTarget.pkSquadIdx, io);
  applyGiftPkScore(ROOM_ID, 100, blueTarget.pkSide, blueTarget.pkSquadIdx, io);
  assert.equal(session.redScore, 250);
  assert.equal(session.blueScore, 100);

  endPkSession(ROOM_ID, io);
  assert.equal(pkSessions.has(ROOM_ID), false);
  const ended = ioEmits.find((e) => e.event === 'pk:ended');
  assert.ok(ended);
  assert.equal(ended.payload.winner, 'red');
  assert.equal(ended.payload.redScore, 250);
  assert.equal(ended.payload.blueScore, 100);
});

test('5. PK battle duration is 5 minutes (300,000 ms) while request TTL (20s) and countdown (3s) remain unchanged', async () => {
  resetPkState();
  assert.equal(PK_BATTLE_DURATION_MS, 300_000);
  assert.equal(PK_REQUEST_TTL_MS, 20_000);
  assert.equal(PK_COUNTDOWN_MS, 3_000);

  const { ioEmits, connectUser } = createHarness();
  const host = connectUser(HOST_ID);
  const opponent = connectUser(OPPONENT_ID);

  await host.handlers['pk:request']({ roomId: ROOM_ID, targetUserId: OPPONENT_ID, mode: 'voice' });
  const req = pkRequests.get(ROOM_ID)!;
  await opponent.handlers['pk:accept']({ roomId: ROOM_ID, requestId: req.requestId });

  const session = pkSessions.get(ROOM_ID)!;
  assert.equal(session.endsAt - session.countdownEndsAt!, 300_000);
  const countdownUpdate = ioEmits.find((e) => e.event === 'pk:update');
  assert.ok(countdownUpdate);
  assert.equal(countdownUpdate.payload.secondsLeft, 300);
  assert.equal(countdownUpdate.payload.countdownSeconds, 3);
});

test('6. computePkPoints multiplier boundary (31s=1x, 30s=2x) and top-3 supporters tracking', async () => {
  resetPkState();
  assert.deepEqual(computePkPoints(100, 31), { pkPoints: 100, multiplier: 1, is2xBuff: false });
  assert.deepEqual(computePkPoints(100, 30), { pkPoints: 200, multiplier: 2, is2xBuff: true });

  const { io, ioEmits, connectUser } = createHarness();
  const host = connectUser(HOST_ID);
  const opponent = connectUser(OPPONENT_ID);

  await host.handlers['pk:request']({ roomId: ROOM_ID, targetUserId: OPPONENT_ID, mode: 'voice' });
  const req = pkRequests.get(ROOM_ID)!;
  await opponent.handlers['pk:accept']({ roomId: ROOM_ID, requestId: req.requestId });

  const session = pkSessions.get(ROOM_ID)!;
  session.status = 'running';
  session.endsAt = Date.now() + 120_000; // >30s -> 1x

  applyGiftPkScore(ROOM_ID, 50, 'red', undefined, io, { userId: 'u1', userName: 'Aarav' });
  applyGiftPkScore(ROOM_ID, 200, 'red', undefined, io, { userId: 'u2', userName: 'Neha' });
  applyGiftPkScore(ROOM_ID, 120, 'red', undefined, io, { userId: 'u3', userName: 'Rohan' });
  applyGiftPkScore(ROOM_ID, 20, 'red', undefined, io, { userId: 'u4', userName: 'Zoya' });

  // Inside final 30s -> 2x multiplier
  session.endsAt = Date.now() + 25_000;
  applyGiftPkScore(ROOM_ID, 150, 'blue', undefined, io, { userId: 'u5', userName: 'Kabir' });

  assert.equal(session.redScore, 390);
  assert.equal(session.blueScore, 300);
  assert.equal(session.supporters?.red.length, 3);
  assert.deepEqual(
    session.supporters?.red.map((s) => s.userId),
    ['u2', 'u3', 'u1'],
  );
  assert.equal(session.lastScoreEvent?.team, 'blue');
  assert.equal(session.lastScoreEvent?.points, 300);
  assert.equal(session.lastScoreEvent?.multiplier, 2);

  endPkSession(ROOM_ID, io);
  const ended = ioEmits.find((e) => e.event === 'pk:ended');
  assert.ok(ended);
  assert.equal(ended.payload.winner, 'red');
  assert.equal(ended.payload.supporters.red.length, 3);
  assert.equal(ended.payload.supporters.blue[0].points, 300);
});

test('7. 1v1 PK excludes unrelated Seat 3+ targets and fighter-sent gifts from PK score/supporters', async () => {
  resetPkState();
  const seats = roomSeats.get(ROOM_ID)!;
  seats.push({
    seatNo: 3,
    userId: OUTSIDER_ID,
    userName: 'Guest3',
    avatar: '',
    locked: false,
    muted: true,
    speaking: false,
    coinsEarned: 0,
  });

  const { io, connectUser } = createHarness();
  const host = connectUser(HOST_ID);
  const opponent = connectUser(OPPONENT_ID);

  await host.handlers['pk:request']({ roomId: ROOM_ID, targetUserId: OPPONENT_ID, mode: 'voice' });
  const req = pkRequests.get(ROOM_ID)!;
  await opponent.handlers['pk:accept']({ roomId: ROOM_ID, requestId: req.requestId });

  const session = pkSessions.get(ROOM_ID)!;
  session.status = 'running';
  session.endsAt = Date.now() + 120_000;

  // Unrelated Seat 3 target does not map to red or blue in 1v1 PK
  const outsiderTarget = deriveServerPkTarget(ROOM_ID, OUTSIDER_ID);
  assert.deepEqual(outsiderTarget, {});

  // Fighter-sent gifts do not add PK points or supporters
  applyGiftPkScore(ROOM_ID, 500, 'blue', undefined, io, { userId: HOST_ID, userName: 'Host' });
  applyGiftPkScore(ROOM_ID, 500, 'red', undefined, io, { userId: OPPONENT_ID, userName: 'Opponent' });
  assert.equal(session.redScore, 0);
  assert.equal(session.blueScore, 0);
  assert.equal(session.supporters?.red.length ?? 0, 0);
  assert.equal(session.supporters?.blue.length ?? 0, 0);

  // Audience/viewer gift to Red and Blue scores normally
  applyGiftPkScore(ROOM_ID, 100, 'red', undefined, io, { userId: OUTSIDER_ID, userName: 'Guest3' });
  applyGiftPkScore(ROOM_ID, 250, 'blue', undefined, io, { userId: '55555555-5555-4555-8555-555555555555', userName: 'Viewer' });
  assert.equal(session.redScore, 100);
  assert.equal(session.blueScore, 250);
  assert.equal(session.supporters?.red[0]?.userId, OUTSIDER_ID);
  assert.equal(session.supporters?.blue[0]?.points, 250);
});

test('8. gift:send delivers to Blue fighter when active as listener or seated outside seats[1], and routes Red/Blue independently', async () => {
  resetPkState();
  const VIEWER_ID = '55555555-5555-4555-8555-555555555555';

  // Host in seat 1; Blue NOT in seats[1] (only in roomListeners / active PK)
  roomSeats.set(ROOM_ID, [
    { seatNo: 1, userId: HOST_ID, userName: 'Host', avatar: '', locked: false, muted: false, speaking: false, coinsEarned: 0 },
  ]);
  roomListeners.set(ROOM_ID, [
    { userId: HOST_ID, userName: 'Host', avatar: '' },
    { userId: OPPONENT_ID, userName: 'Opponent', avatar: '' },
    { userId: VIEWER_ID, userName: 'Viewer', avatar: '' },
  ]);

  const { io, connectUser } = createHarness();
  const host = connectUser(HOST_ID);
  const opponent = connectUser(OPPONENT_ID);

  await host.handlers['pk:request']({ roomId: ROOM_ID, targetUserId: OPPONENT_ID, mode: 'voice' });
  const req = pkRequests.get(ROOM_ID)!;
  await opponent.handlers['pk:accept']({ roomId: ROOM_ID, requestId: req.requestId });

  const session = pkSessions.get(ROOM_ID)!;
  session.status = 'running';
  session.endsAt = Date.now() + 120_000;

  const viewerHandlers: Record<string, (payload?: any) => Promise<void> | void> = {};
  const viewerEmits: Array<{ event: string; payload: any }> = [];
  const viewerSocket = {
    id: `sock-${VIEWER_ID}`,
    rooms: new Set([ROOM_ID, `user:${VIEWER_ID}`]),
    on: (ev: string, fn: (payload?: any) => Promise<void> | void) => {
      viewerHandlers[ev] = fn;
    },
    emit: (event: string, payload: any) => {
      viewerEmits.push({ event, payload });
    },
  } as any;

  const mockDb = {
    from: (table: string) => ({
      select: () => ({
        eq: () => ({
          eq: () => ({
            maybeSingle: async () => ({ data: null, error: null }),
          }),
          maybeSingle: async () => {
            if (table === 'rooms') return { data: { id: ROOM_ID, host_id: HOST_ID, is_live: true }, error: null };
            if (table === 'users') return { data: { id: OPPONENT_ID }, error: null };
            return { data: null, error: null };
          },
          single: async () => ({ data: { coins: 900 }, error: null }),
        }),
      }),
    }),
    rpc: async () => ({ data: [{ status: 'ok', host_points: 75, lucky_bonus: 0 }], error: null }),
  } as any;

  attachGiftHandlers(viewerSocket, io, VIEWER_ID, {
    supabaseClient: mockDb,
    seedCatalog: async () => null,
  });

  // Send gift to Blue (not in seats[1]) -> must succeed and increment blueScore
  await viewerHandlers['gift:send']({
    idempotencyKey: 'k-blue-listener-1',
    roomId: ROOM_ID,
    receiverId: OPPONENT_ID,
    giftId: 1,
    combo: 1,
    senderName: 'Viewer',
  });
  assert.equal(viewerEmits.at(-1)?.event, 'gift:ack');
  assert.equal(viewerEmits.at(-1)?.payload?.status, 'ok');
  assert.equal(session.blueScore, 10);
  assert.equal(session.redScore, 0);

  // Move Blue to seat 4 (outside seats[1]) and send to Red and Blue independently
  roomSeats.set(ROOM_ID, [
    { seatNo: 1, userId: HOST_ID, userName: 'Host', avatar: '', locked: false, muted: false, speaking: false, coinsEarned: 0 },
    { seatNo: 4, userId: OPPONENT_ID, userName: 'Opponent', avatar: '', locked: false, muted: false, speaking: false, coinsEarned: 0 },
  ]);

  await viewerHandlers['gift:send']({
    idempotencyKey: 'k-red-1',
    roomId: ROOM_ID,
    receiverId: HOST_ID,
    giftId: 2,
    combo: 1,
    senderName: 'Viewer',
  });
  assert.equal(viewerEmits.at(-1)?.event, 'gift:ack');
  assert.equal(session.redScore, 25);
  assert.equal(session.blueScore, 10);

  await viewerHandlers['gift:send']({
    idempotencyKey: 'k-blue-seat4-1',
    roomId: ROOM_ID,
    receiverId: OPPONENT_ID,
    giftId: 2,
    combo: 1,
    senderName: 'Viewer',
  });
  assert.equal(viewerEmits.at(-1)?.event, 'gift:ack');
  assert.equal(session.redScore, 25);
  assert.equal(session.blueScore, 35);
});

test('9. Active 1v1 PK fighters cannot send gifts during battle, and regain gifting after PK ends', async () => {
  resetPkState();
  roomSeats.set(ROOM_ID, [
    { seatNo: 1, userId: HOST_ID, userName: 'Host', avatar: '', locked: false, muted: false, speaking: false, coinsEarned: 0 },
    { seatNo: 2, userId: OPPONENT_ID, userName: 'Opponent', avatar: '', locked: false, muted: false, speaking: false, coinsEarned: 0 },
  ]);

  const { io, connectUser } = createHarness();
  const host = connectUser(HOST_ID);
  const opponent = connectUser(OPPONENT_ID);

  await host.handlers['pk:request']({ roomId: ROOM_ID, targetUserId: OPPONENT_ID, mode: 'video' });
  const req = pkRequests.get(ROOM_ID)!;
  await opponent.handlers['pk:accept']({ roomId: ROOM_ID, requestId: req.requestId });

  const session = pkSessions.get(ROOM_ID)!;
  session.status = 'running';
  session.endsAt = Date.now() + 120_000;

  let rpcCalls = 0;
  const mockDb = {
    from: (table: string) => ({
      select: () => ({
        eq: () => ({
          eq: () => ({ maybeSingle: async () => ({ data: null, error: null }) }),
          maybeSingle: async () => {
            if (table === 'rooms') return { data: { id: ROOM_ID, host_id: HOST_ID, is_live: true }, error: null };
            if (table === 'users') return { data: { id: OPPONENT_ID }, error: null };
            return { data: null, error: null };
          },
          single: async () => ({ data: { coins: 900 }, error: null }),
        }),
      }),
    }),
    rpc: async () => {
      rpcCalls += 1;
      return { data: [{ status: 'ok', host_points: 75, lucky_bonus: 0 }], error: null };
    },
  } as any;

  attachGiftHandlers(host.socket, io, HOST_ID, { supabaseClient: mockDb, seedCatalog: async () => null });
  attachGiftHandlers(opponent.socket, io, OPPONENT_ID, { supabaseClient: mockDb, seedCatalog: async () => null });

  await host.handlers['gift:send']({
    idempotencyKey: 'k-host-pk-blocked',
    roomId: ROOM_ID,
    receiverId: OPPONENT_ID,
    giftId: 1,
    combo: 1,
  });
  assert.equal(host.socketEmits.at(-1)?.event, 'gift:error');
  assert.match(String(host.socketEmits.at(-1)?.payload?.message), /Active PK fighters cannot send gifts/);

  await opponent.handlers['gift:send']({
    idempotencyKey: 'k-opp-pk-blocked',
    roomId: ROOM_ID,
    receiverId: HOST_ID,
    giftId: 1,
    combo: 1,
  });
  assert.equal(opponent.socketEmits.at(-1)?.event, 'gift:error');
  assert.match(String(opponent.socketEmits.at(-1)?.payload?.message), /Active PK fighters cannot send gifts/);
  assert.equal(rpcCalls, 0);

  // End PK -> normal room gifting works again
  await host.handlers['pk:end']({ roomId: ROOM_ID });
  await host.handlers['gift:send']({
    idempotencyKey: 'k-host-after-pk',
    roomId: ROOM_ID,
    receiverId: OPPONENT_ID,
    giftId: 1,
    combo: 1,
  });
  assert.equal(host.socketEmits.at(-1)?.event, 'gift:ack');
  assert.equal(rpcCalls, 1);
});

after(() => {
  resetPkState();
  redis.disconnect();
});
