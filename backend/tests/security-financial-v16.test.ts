import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import express from 'express';

import { getBackendConfig, validateSecurityStartupConfig } from '../src/config/env';
import { resolveRateLimitKey } from '../src/middleware/rateLimit';
import { signCheckoutToken, verifyCheckoutToken } from '../src/routes/payments';
import { isValidVanityUidSelection, resolveWardrobeEquipCost } from '../src/routes/economy';
import { createSocialRouter } from '../src/routes/social';
import { createMomentsRouter } from '../src/routes/moments';
import { attachGiftHandlers } from '../src/sockets/gift';
import { attachCallHandlers, activeCalls, userActiveCall } from '../src/sockets/calls';
import { mutateRoomSeatLocked } from '../src/services/rooms';
import { pkSessions, roomHostIds, roomSeats } from '../src/lib/state';
import { redis, RedisBackend } from '../src/services/redis';

const HOST_ID = '11111111-1111-4111-8111-111111111111';
const USER_A = '22222222-2222-4222-8222-222222222222';
const USER_B = '33333333-3333-4333-8333-333333333333';
const MOMENT_ID = '44444444-4444-4444-8444-444444444444';
const ROOM_ID = 'room-sec-v16-1';

after(() => {
  redis.disconnect();
});

test('SEC-01: resolveRateLimitKey never collides shared JWT header prefixes and prefers authUserId', () => {
  const sharedHeader = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.';
  const reqA: any = { headers: { authorization: `Bearer ${sharedHeader}payload-user-A.sigA` }, ip: '1.1.1.1' };
  const reqB: any = { headers: { authorization: `Bearer ${sharedHeader}payload-user-B.sigB` }, ip: '1.1.1.1' };
  const keyA = resolveRateLimitKey(reqA);
  const keyB = resolveRateLimitKey(reqB);
  assert.notEqual(keyA, keyB);
  assert.match(keyA, /^tok:/);

  reqA.authUserId = USER_A;
  assert.equal(resolveRateLimitKey(reqA), `user:${USER_A}`);
});

test('SEC-06 & SEC-07: strict environments forbid wildcard CORS, dev KYC, and legacy auth bypasses', () => {
  const prodCfg = getBackendConfig({ APP_ENV: 'production' });
  assert.equal(prodCfg.corsOrigins, false);
  assert.equal(prodCfg.allowDevKyc, false);
  assert.equal(prodCfg.allowLegacyAuth, false);

  assert.throws(() => validateSecurityStartupConfig({ APP_ENV: 'staging', ALLOW_DEV_KYC: 'true' }));
  assert.throws(() => validateSecurityStartupConfig({ NODE_ENV: 'production', ALLOW_LEGACY_AUTH: 'true' }));
  assert.doesNotThrow(() => validateSecurityStartupConfig({ NODE_ENV: 'development', ALLOW_DEV_KYC: 'true' }));
});

test('WARDROBE-FREE & VANITY-UID: unowned paid items cannot be equipped free; curated vanity UIDs are allowed', () => {
  assert.deepEqual(resolveWardrobeEquipCost(false, 2499, false), {
    ok: false,
    error: 'Item must be unlocked before equipping',
  });
  assert.deepEqual(resolveWardrobeEquipCost(false, 2499, undefined), {
    ok: false,
    error: 'Item must be unlocked before equipping',
  });
  assert.deepEqual(resolveWardrobeEquipCost(false, 2499, true), { ok: true, cost: 2499 });
  assert.deepEqual(resolveWardrobeEquipCost(true, 2499, false), { ok: true, cost: 0 });

  assert.equal(isValidVanityUidSelection(7777), true);
  assert.equal(isValidVanityUidSelection(1001), true);
  assert.equal(isValidVanityUidSelection(107), true);
  assert.equal(isValidVanityUidSelection(12345), false);
  assert.equal(isValidVanityUidSelection(123456), true);
});

test('NEW-02: HMAC checkout tokens validate order/user ownership and expire cleanly', () => {
  const token = signCheckoutToken('order_123', USER_A, Date.now() + 60_000, 'test-secret');
  assert.deepEqual(verifyCheckoutToken(token, 'order_123', 'test-secret'), {
    orderId: 'order_123',
    userId: USER_A,
  });
  assert.equal(verifyCheckoutToken(token, 'order_other', 'test-secret'), null);
  assert.equal(verifyCheckoutToken(`${token}x`, 'order_123', 'test-secret'), null);

  const expired = signCheckoutToken('order_123', USER_A, Date.now() - 1000, 'test-secret');
  assert.equal(verifyCheckoutToken(expired, 'order_123', 'test-secret'), null);
});

test('BUG-MOD-400 & duplicate-name fix: social /report accepts ReportModal reasons and flags ambiguous names', async () => {
  const insertedReports: any[] = [];
  const db: any = {
    from(table: string) {
      let limitVal = 10;
      const chain: any = {
        select() { return chain; },
        eq() { return chain; },
        ilike() { return chain; },
        limit(n: number) { limitVal = n; return chain; },
        insert(row: any) { insertedReports.push(row); return chain; },
        async single() { return { data: { id: 'rep-1' }, error: null }; },
        async maybeSingle() { return { data: null, error: null }; },
        then(resolve: any) {
          if (table === 'users') {
            return Promise.resolve({
              data: limitVal >= 2 ? [{ id: USER_A, name: 'Dup' }, { id: USER_B, name: 'Dup' }] : [],
              error: null,
            }).then(resolve);
          }
          return Promise.resolve({ data: [], error: null }).then(resolve);
        },
      };
      return chain;
    },
  };

  const app = express();
  app.use(express.json());
  app.use('/api/social', createSocialRouter({ requireAuthFn: async () => ({ id: HOST_ID }), supabaseClient: db }));

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address() as { port: number };
  try {
    const reasons = [
      'Harassment or bullying',
      'Spam or scam',
      'Inappropriate audio or media',
      'Hate speech',
      'Underage or safety concern',
    ];
    for (const reason of reasons) {
      const res = await fetch(`http://127.0.0.1:${addr.port}/api/social/report`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ targetUserId: USER_A, reason }),
      });
      assert.equal(res.status, 200, `Expected 200 for reason: ${reason}`);
    }
    assert.equal(insertedReports.length, 5);

    const dupRes = await fetch(`http://127.0.0.1:${addr.port}/api/social/follow`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ targetName: 'Dup' }),
    });
    assert.equal(dupRes.status, 409);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

test('BUG-01: Moments /gift passes integer gift_id 9 and exact 7-arg signature to send_gift_atomic', async () => {
  const rpcCalls: Array<{ fn: string; params: any }> = [];
  const db: any = {
    from(table: string) {
      const chain: any = {
        select() { return chain; },
        eq() { return chain; },
        update() { return chain; },
        async maybeSingle() {
          if (table === 'moments') return { data: { id: MOMENT_ID, user_id: USER_B, gifts_count: 2 }, error: null };
          return { data: null, error: null };
        },
        then(resolve: any) { return Promise.resolve({ data: null, error: null }).then(resolve); },
      };
      return chain;
    },
    async rpc(fn: string, params: any) {
      rpcCalls.push({ fn, params });
      if (fn === 'send_gift_atomic') return { data: { status: 'ok', sender_coins: 90 }, error: null };
      if (fn === 'increment_moment_counter_atomic') return { data: 3, error: null };
      return { data: null, error: null };
    },
  };

  const app = express();
  app.use(express.json());
  app.use('/api/moments', createMomentsRouter({ requireAuthFn: async () => ({ id: USER_A }), supabaseClient: db }));
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address() as { port: number };
  try {
    const res = await fetch(`http://127.0.0.1:${addr.port}/api/moments/${MOMENT_ID}/gift`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ idempotencyKey: 'm-gift-1' }),
    });
    assert.equal(res.status, 200);
    const giftRpc = rpcCalls.find((r) => r.fn === 'send_gift_atomic');
    assert.ok(giftRpc);
    assert.equal(giftRpc.params.p_gift_id, 9);
    assert.equal('p_reward_points' in giftRpc.params, false);
    assert.equal('p_gift_name' in giftRpc.params, false);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

test('BUG-05 & All-Seats: socket gift:send routes backpack sends and all-seats batch sends atomically', async () => {
  pkSessions.clear();
  roomHostIds.set(ROOM_ID, HOST_ID);
  roomSeats.set(ROOM_ID, [
    { seatNo: 1, userId: HOST_ID, userName: 'Host', avatar: '', locked: false, muted: false, speaking: true, coinsEarned: 0 },
    { seatNo: 2, userId: USER_B, userName: 'GuestB', avatar: '', locked: false, muted: false, speaking: true, coinsEarned: 0 },
  ]);

  const rpcCalls: Array<{ fn: string; params: any }> = [];
  const ioEmits: Array<{ event: string; payload: any }> = [];
  const socketEmits: Array<{ event: string; payload: any }> = [];
  const handlers: Record<string, any> = {};

  const db: any = {
    from(table: string) {
      const chain: any = {
        select() { return chain; },
        eq() { return chain; },
        not() { return chain; },
        async maybeSingle() {
          if (table === 'rooms') return { data: { id: ROOM_ID, host_id: HOST_ID, is_live: true }, error: null };
          if (table === 'users') return { data: { id: USER_B, name: 'GuestB' }, error: null };
          return { data: null, error: null };
        },
        async single() {
          return { data: { coins: 500, name: 'SenderA' }, error: null };
        },
      };
      return chain;
    },
    async rpc(fn: string, params: any) {
      rpcCalls.push({ fn, params });
      if (fn === 'send_gift_from_inventory_atomic') {
        return { data: { status: 'ok', host_points: 75, inventory_quantity: 4 }, error: null };
      }
      if (fn === 'send_all_seats_gift_atomic') {
        return { data: { status: 'ok', host_points_each: 15, total_coins: 40, inventory_quantity: 2 }, error: null };
      }
      return { data: null, error: null };
    },
  };

  const socket: any = {
    rooms: new Set([ROOM_ID]),
    on(ev: string, fn: any) { handlers[ev] = fn; },
    emit(ev: string, payload: any) { socketEmits.push({ event: ev, payload }); },
  };
  const io: any = {
    to() { return { emit(ev: string, payload: any) { ioEmits.push({ event: ev, payload }); } }; },
  };

  attachGiftHandlers(socket, io, USER_A, { supabaseClient: db, seedCatalog: async () => null });

  await handlers['gift:send']({
    idempotencyKey: 'bag-1',
    roomId: ROOM_ID,
    receiverId: HOST_ID,
    giftId: 1,
    combo: 1,
    useBackpack: true,
    senderName: 'Spoofed',
  });
  assert.equal(rpcCalls[0]?.fn, 'send_gift_from_inventory_atomic');
  assert.equal(ioEmits[0]?.payload.fromBackpack, true);
  assert.equal(ioEmits[0]?.payload.senderName, 'SenderA');

  await handlers['gift:send']({
    idempotencyKey: 'all-1',
    roomId: ROOM_ID,
    receiverId: 'all-seats',
    giftId: 1,
    combo: 2,
    allSeats: true,
    useBackpack: false,
  });
  assert.equal(rpcCalls[1]?.fn, 'send_all_seats_gift_atomic');
  assert.deepEqual(rpcCalls[1]?.params.p_receiver_ids.sort(), [HOST_ID, USER_B].sort());
  assert.equal(ioEmits[1]?.payload.allSeats, true);
});

test('SEC-04 & CALL-REGEX: Seat #1 blocks non-hosts and call:invite rejects non-call rooms', async () => {
  const kv = new Map<string, string>();
  const redisBackend: RedisBackend = {
    isConnected: () => true,
    async get(k) { return kv.get(k) ?? null; },
    async set(k, v) { kv.set(k, v); },
    async setNxPx(k, v) { if (kv.has(k)) return false; kv.set(k, v); return true; },
    async eval(script, keys, args) {
      if (script.includes('redis.call("get"') && kv.get(keys[0]) === args[0]) {
        kv.delete(keys[0]);
        return 1;
      }
      return 0;
    },
  };

  roomHostIds.set(ROOM_ID, HOST_ID);
  roomSeats.set(ROOM_ID, [
    { seatNo: 1, userId: '', userName: 'Open', avatar: '', locked: false, muted: true, speaking: false, coinsEarned: 0 },
    { seatNo: 2, userId: USER_A, userName: 'UserA', avatar: '', locked: false, muted: false, speaking: true, coinsEarned: 0 },
  ]);

  const takeRes = await mutateRoomSeatLocked(
    ROOM_ID,
    'take',
    1,
    { id: USER_A, name: 'UserA', avatar: '' },
    { db: null, redisBackend, isHost: false },
  );
  assert.equal(takeRes.ok, false);
  assert.equal(takeRes.code, 'HOST_SEAT_RESERVED');

  activeCalls.clear();
  userActiveCall.clear();
  const handlers: Record<string, any> = {};
  const sock: any = {
    rooms: new Set(['sock-a']),
    join() {},
    on(ev: string, fn: any) { handlers[ev] = fn; },
    emit() {},
  };
  const io: any = { to() { return { emit() {} }; } };
  attachCallHandlers(sock, io, USER_A, { supabaseClient: null });
  await handlers['call:invite']({
    callRoomId: ROOM_ID,
    targetUserId: USER_B,
    mode: 'voice',
  });
  assert.equal(activeCalls.size, 0);
});

test('v16 SQL: enforces ledger coverage, trigger column locks, Seat #1 guard, gift_inventory, and like RPC lockdown', () => {
  const sqlPath = path.resolve(__dirname, '../../infra/supabase/migrations/supabase_v16_security_and_ledger.sql');
  const sql = fs.readFileSync(sqlPath, 'utf8');

  assert.match(sql, /CREATE TABLE IF NOT EXISTS public\.gift_inventory/i);
  assert.match(sql, /CREATE TABLE IF NOT EXISTS public\.wardrobe_catalog/i);
  assert.match(sql, /CREATE TABLE IF NOT EXISTS public\.webhook_events/i);
  assert.match(sql, /NEW\.check_in_streak IS DISTINCT FROM OLD\.check_in_streak/i);
  assert.match(sql, /NEW\.daily_tasks_state IS DISTINCT FROM OLD\.daily_tasks_state/i);
  assert.match(sql, /NEW\.host_live_seconds IS DISTINCT FROM OLD\.host_live_seconds/i);
  assert.match(sql, /DROP FUNCTION IF EXISTS public\.increment_moment_like\(UUID, INT\);/i);
  assert.match(sql, /REVOKE ALL ON FUNCTION public\.toggle_moment_like\(UUID, UUID\) FROM PUBLIC, anon, authenticated;/i);
  assert.match(sql, /HOST_SEAT_RESERVED/);
  assert.match(sql, /Item must be unlocked before equipping/);
  assert.match(sql, /CREATE UNIQUE INDEX IF NOT EXISTS idx_follows_follower_target_user_unique/i);
  assert.match(sql, /CREATE UNIQUE INDEX IF NOT EXISTS idx_blocked_users_blocker_blocked_unique/i);
});
