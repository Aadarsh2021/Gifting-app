import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { EventEmitter } from 'node:events';
import express from 'express';
import { createSocialRouter } from '../src/routes/social';
import { createKycRouter } from '../src/routes/kyc';
import { createEconomyRouter } from '../src/routes/economy';
import { createRewardsRouter } from '../src/routes/rewards';
import { createHostRouter } from '../src/routes/host';
import { createMomentsRouter } from '../src/routes/moments';
import { createPaymentsRouter } from '../src/routes/payments';
import { createProfileRouter } from '../src/routes/profile';
import { attachGiftHandlers } from '../src/sockets/gift';
import { redis } from '../src/services/redis';

const USER_A = '11111111-1111-4111-8111-111111111111';
const USER_B = '22222222-2222-4222-8222-222222222222';
const USER_C = '33333333-3333-4333-8333-333333333333';
const MOMENT_ID = '44444444-4444-4444-8444-444444444444';
const ROOM_ID = '55555555-5555-4555-8555-555555555555';

after(() => {
  redis.disconnect();
});

async function withServer(
  router: express.Router,
  run: (baseUrl: string) => Promise<void>,
): Promise<void> {
  const app = express();
  app.use(express.json());
  app.use(router);
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address() as { port: number };
  try {
    await run(`http://127.0.0.1:${address.port}`);
  } finally {
    await new Promise<void>((resolve, reject) =>
      server.close((err) => (err ? reject(err) : resolve())),
    );
  }
}

const makeAuth = (userId = USER_A) => async () => ({ id: userId, email: 'user@example.com' });

test('social routes handle v12 42P10 missing onConflict index fallback without duplicate rows or race errors', async () => {
  const followsRows: Array<Record<string, any>> = [];
  const blockedRows: Array<Record<string, any>> = [];
  let simulateRace23505 = false;

  const db: any = {
    from(table: string) {
      const filters: Array<[string, any]> = [];
      let op: 'select' | 'insert' | 'upsert' = 'select';
      let payload: any = null;

      const exec = async () => {
        if (table === 'users') {
          const id = filters.find(([k]) => k === 'id')?.[1];
          if (id === USER_B) return { data: { id: USER_B, name: 'HostB' }, error: null };
          if (id === USER_C) return { data: { id: USER_C, name: 'BlockedC' }, error: null };
          return { data: null, error: null };
        }
        if (table === 'blocked_users') {
          if (op === 'upsert') {
            return {
              data: null,
              error: { code: '42P10', message: 'there is no unique or exclusion constraint matching the ON CONFLICT specification' },
            };
          }
          if (op === 'insert') {
            blockedRows.push(payload);
            return { data: payload, error: null };
          }
          const matched = blockedRows.filter((row) =>
            filters.every(([k, v]) => row[k] === v),
          );
          return { data: matched, error: null };
        }
        if (table === 'follows') {
          if (op === 'upsert') {
            return {
              data: null,
              error: { code: '42P10', message: 'there is no unique or exclusion constraint matching the ON CONFLICT specification' },
            };
          }
          if (op === 'insert') {
            if (simulateRace23505) {
              followsRows.push(payload);
              return { data: null, error: { code: '23505', message: 'duplicate key value violates unique constraint' } };
            }
            followsRows.push(payload);
            return { data: payload, error: null };
          }
          const matched = followsRows.filter((row) =>
            filters.every(([k, v]) => row[k] === v),
          );
          return { data: matched, error: null };
        }
        return { data: [], error: null };
      };

      const chain: any = {
        select() {
          return chain;
        },
        eq(col: string, val: any) {
          filters.push([col, val]);
          return chain;
        },
        or(expr: string) {
          // Minimal pair block filter match for isPairBlocked
          if (expr.includes(USER_C)) {
            const match = blockedRows.filter(
              (r) =>
                (r.blocker_id === USER_A && r.blocked_id === USER_C) ||
                (r.blocker_id === USER_C && r.blocked_id === USER_A),
            );
            return Promise.resolve({ data: match, error: null });
          }
          return Promise.resolve({ data: [], error: null });
        },
        limit() {
          return chain;
        },
        upsert(row: any) {
          op = 'upsert';
          payload = row;
          return chain;
        },
        insert(row: any) {
          op = 'insert';
          payload = row;
          return chain;
        },
        delete() {
          return chain;
        },
        maybeSingle: async () => {
          const res = await exec();
          const row = Array.isArray(res.data) ? (res.data[0] ?? null) : res.data;
          return { data: row, error: res.error };
        },
        then(resolve: any, reject: any) {
          return exec().then(resolve, reject);
        },
      };
      return chain;
    },
  };

  await withServer(createSocialRouter({ requireAuthFn: makeAuth(USER_A), supabaseClient: db }), async (baseUrl) => {
    const r1 = await fetch(`${baseUrl}/follow`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ targetUserId: USER_B }),
    });
    assert.equal(r1.status, 200);
    assert.equal(followsRows.length, 1);

    // Repeating follow does not duplicate existing row
    const r2 = await fetch(`${baseUrl}/follow`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ targetUserId: USER_B }),
    });
    assert.equal(r2.status, 200);
    assert.equal(followsRows.length, 1);

    // Concurrent race returning 23505 still resolves cleanly
    followsRows.length = 0;
    simulateRace23505 = true;
    const rRace = await fetch(`${baseUrl}/follow`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ targetUserId: USER_B }),
    });
    assert.equal(rRace.status, 200);
    simulateRace23505 = false;

    // Block via 42P10 fallback succeeds, then follow blocked user returns 403
    const rBlk = await fetch(`${baseUrl}/block`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ targetUserId: USER_C }),
    });
    assert.equal(rBlk.status, 200);
    assert.equal(blockedRows.length, 1);

    const rBlockedFollow = await fetch(`${baseUrl}/follow`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ targetUserId: USER_C }),
    });
    assert.equal(rBlockedFollow.status, 403);
  });
});

test('kyc routes gracefully handle missing v16 KYC columns on GET /status and fail closed with 503 on POST /verify', async () => {
  const db: any = {
    from() {
      let selectedCols = '';
      let isUpdate = false;
      const chain: any = {
        select(cols: string) {
          selectedCols = cols;
          return chain;
        },
        update() {
          isUpdate = true;
          return chain;
        },
        eq() {
          return chain;
        },
        maybeSingle: async () => {
          if (selectedCols.includes('kyc_submitted_at')) {
            return { data: null, error: { code: '42703', message: 'column users.kyc_submitted_at does not exist' } };
          }
          return { data: { kyc_status: 'unverified' }, error: null };
        },
        then(resolve: any, reject: any) {
          if (isUpdate) {
            return Promise.resolve({
              data: null,
              error: { code: '42703', message: 'column "kyc_selfie_url" of relation "users" does not exist' },
            }).then(resolve, reject);
          }
          return Promise.resolve({ data: null, error: null }).then(resolve, reject);
        },
      };
      return chain;
    },
  };

  await withServer(createKycRouter({ requireAuthFn: makeAuth(USER_A), supabaseClient: db }), async (baseUrl) => {
    const statusRes = await fetch(`${baseUrl}/status`);
    assert.equal(statusRes.status, 200);
    const statusJson = await statusRes.json();
    assert.equal(statusJson.kycStatus, 'unverified');
    assert.equal(statusJson.kycSchemaReady, false);

    const verifyRes = await fetch(`${baseUrl}/verify`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        selfieUrl: 'https://cdn.example.com/selfie.jpg',
        idUrl: 'https://cdn.example.com/id.jpg',
      }),
    });
    assert.equal(verifyRes.status, 503);
    const verifyJson = await verifyRes.json();
    assert.equal(verifyJson.code, 'MIGRATION_REQUIRED');
  });
});

test('economy routes return 503 MIGRATION_REQUIRED on missing v16 RPCs/tables and keep catalog/vanity guards intact', async () => {
  const db: any = {
    from(table: string) {
      const chain: any = {
        select() {
          return chain;
        },
        eq() {
          return chain;
        },
        gt() {
          return chain;
        },
        maybeSingle: async () => {
          if (table === 'users') return { data: { coins: 1200 }, error: null };
          return { data: null, error: null };
        },
        then(resolve: any, reject: any) {
          if (table === 'gift_inventory') {
            return Promise.resolve({
              data: null,
              error: { code: '42P01', message: 'relation "public.gift_inventory" does not exist' },
            }).then(resolve, reject);
          }
          return Promise.resolve({ data: [], error: null }).then(resolve, reject);
        },
      };
      return chain;
    },
    async rpc(fnName: string) {
      return {
        data: null,
        error: { code: 'PGRST202', message: `Could not find the function public.${fnName} in the schema cache` },
      };
    },
  };

  await withServer(createEconomyRouter({ requireAuthFn: makeAuth(USER_A), supabaseClient: db }), async (baseUrl) => {
    const vipRes = await fetch(`${baseUrl}/vip/purchase`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ tier: 1, days: 30, idempotencyKey: 'vip_key_1234' }),
    });
    assert.equal(vipRes.status, 503);
    assert.equal((await vipRes.json()).code, 'MIGRATION_REQUIRED');

    // Invalid uncurated vanity UID still rejected with 400 before RPC
    const badVanity = await fetch(`${baseUrl}/vanity/claim`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ vanityUid: 12, idempotencyKey: 'vanity_key_1234' }),
    });
    assert.equal(badVanity.status, 400);

    const vanityRes = await fetch(`${baseUrl}/vanity/claim`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ vanityUid: 7777, idempotencyKey: 'vanity_key_1234' }),
    });
    assert.equal(vanityRes.status, 503);
    assert.equal((await vanityRes.json()).code, 'MIGRATION_REQUIRED');

    const cpRes = await fetch(`${baseUrl}/cp/create`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ partnerId: USER_B, ringName: 'Silver Promise', idempotencyKey: 'cp_key_1234' }),
    });
    assert.equal(cpRes.status, 503);
    assert.equal((await cpRes.json()).code, 'MIGRATION_REQUIRED');

    const referralRes = await fetch(`${baseUrl}/referral/redeem`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ code: 'FRIEND101' }),
    });
    assert.equal(referralRes.status, 503);
    assert.equal((await referralRes.json()).code, 'MIGRATION_REQUIRED');

    const catalogRes = await fetch(`${baseUrl}/gifts`);
    assert.equal(catalogRes.status, 200);
    const catalogJson = await catalogRes.json();
    assert.equal(catalogJson.coins, 1200);
    assert.equal(catalogJson.bagAvailable, false);
    assert.equal(catalogJson.migrationRequired, true);
    assert.ok(Array.isArray(catalogJson.gifts) && catalogJson.gifts.length > 0);

    const bagRes = await fetch(`${baseUrl}/gifts/bag`);
    assert.equal(bagRes.status, 503);
    assert.equal((await bagRes.json()).code, 'MIGRATION_REQUIRED');

    const storeBuyRes = await fetch(`${baseUrl}/gifts/purchase`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ giftId: 1, quantity: 2, idempotencyKey: 'gstore_key_123456' }),
    });
    assert.equal(storeBuyRes.status, 503);
    assert.equal((await storeBuyRes.json()).code, 'MIGRATION_REQUIRED');
  });
});

test('rewards and host heartbeat routes return 503 MIGRATION_REQUIRED when v16 RPCs are missing', async () => {
  const db: any = {
    async rpc(fnName: string) {
      return {
        data: null,
        error: { code: '42883', message: `function public.${fnName} does not exist` },
      };
    },
  };

  await withServer(createRewardsRouter({ requireAuthFn: makeAuth(USER_A), supabaseClient: db }), async (baseUrl) => {
    const checkinRes = await fetch(`${baseUrl}/checkin`, { method: 'POST' });
    assert.equal(checkinRes.status, 503);
    assert.equal((await checkinRes.json()).code, 'MIGRATION_REQUIRED');

    const taskRes = await fetch(`${baseUrl}/task`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ taskId: 'join_room' }),
    });
    assert.equal(taskRes.status, 503);
    assert.equal((await taskRes.json()).code, 'MIGRATION_REQUIRED');
  });

  await withServer(createHostRouter({ requireAuthFn: makeAuth(USER_A), supabaseClient: db }), async (baseUrl) => {
    const hbRes = await fetch(`${baseUrl}/heartbeat`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ roomId: ROOM_ID }),
    });
    assert.equal(hbRes.status, 503);
    assert.equal((await hbRes.json()).code, 'MIGRATION_REQUIRED');
  });
});

test('moments routes return 503 MIGRATION_REQUIRED instead of false 404 when v13/v16 objects or Gift 9 are missing', async () => {
  const db: any = {
    from(table: string) {
      let selectedCols = '';
      const chain: any = {
        select(cols: string) {
          selectedCols = cols;
          return chain;
        },
        eq() {
          return chain;
        },
        order() {
          return chain;
        },
        limit() {
          return chain;
        },
        maybeSingle: async () => {
          if (table === 'moments' && selectedCols.includes('comments_count')) {
            return { data: null, error: { code: '42703', message: 'column moments.comments_count does not exist' } };
          }
          if (table === 'moments' && selectedCols.includes('gifts_count')) {
            return { data: null, error: { code: '42703', message: 'column moments.gifts_count does not exist' } };
          }
          return { data: null, error: null };
        },
        then(resolve: any, reject: any) {
          if (table === 'moment_comments') {
            return Promise.resolve({
              data: null,
              error: { code: '42P01', message: 'relation "public.moment_comments" does not exist' },
            }).then(resolve, reject);
          }
          return Promise.resolve({ data: [], error: null }).then(resolve, reject);
        },
      };
      return chain;
    },
    async rpc(fnName: string) {
      return {
        data: null,
        error: { code: 'PGRST202', message: `Could not find the function public.${fnName} in the schema cache` },
      };
    },
  };

  await withServer(createMomentsRouter({ requireAuthFn: makeAuth(USER_A), supabaseClient: db }), async (baseUrl) => {
    const likeRes = await fetch(`${baseUrl}/${MOMENT_ID}/like`, { method: 'POST' });
    assert.equal(likeRes.status, 503);
    assert.equal((await likeRes.json()).code, 'MIGRATION_REQUIRED');

    const commentsGet = await fetch(`${baseUrl}/${MOMENT_ID}/comments`);
    assert.equal(commentsGet.status, 503);
    assert.equal((await commentsGet.json()).code, 'MIGRATION_REQUIRED');

    const commentPost = await fetch(`${baseUrl}/${MOMENT_ID}/comment`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ text: 'Nice!' }),
    });
    assert.equal(commentPost.status, 503);
    assert.equal((await commentPost.json()).code, 'MIGRATION_REQUIRED');

    const giftPost = await fetch(`${baseUrl}/${MOMENT_ID}/gift`, { method: 'POST' });
    assert.equal(giftPost.status, 503);
    assert.equal((await giftPost.json()).code, 'MIGRATION_REQUIRED');
  });
});

test('payments GET /transactions uses payout_requests.points_amount, isolates missing wallet_ledger, and paginates', async () => {
  let payoutSelectCols = '';
  const db: any = {
    from(table: string) {
      let selectCols = '';
      const chain: any = {
        select(cols: string) {
          selectCols = cols;
          if (table === 'payout_requests') payoutSelectCols = cols;
          return chain;
        },
        eq() {
          return chain;
        },
        or() {
          return chain;
        },
        order() {
          return chain;
        },
        limit() {
          return chain;
        },
        maybeSingle: async () => {
          if (table === 'users') return { data: { coins: 750, points: 200 }, error: null };
          return { data: null, error: null };
        },
        then(resolve: any, reject: any) {
          if (table === 'coin_orders') {
            return Promise.resolve({
              data: [
                { id: 'o1', pack_id: 'p1', coins: 500, inr_amount: 100, gateway_order_id: 'order_1', status: 'paid', created_at: '2026-12-18T10:00:00.000Z' },
              ],
              error: null,
            }).then(resolve, reject);
          }
          if (table === 'payout_requests') {
            assert.equal(selectCols.includes('points_debited'), false);
            assert.equal(selectCols.includes('points_amount'), true);
            return Promise.resolve({
              data: [
                { id: 'p1', upi_id: 'host@upi', inr_amount: 150, points_amount: 1500, status: 'paid', created_at: '2026-12-18T09:00:00.000Z' },
              ],
              error: null,
            }).then(resolve, reject);
          }
          if (table === 'gift_transactions') {
            return Promise.resolve({
              data: [
                { id: 'g1', sender_id: USER_A, receiver_id: USER_B, coins_spent: 50, points_credited: 37, created_at: '2026-12-18T08:00:00.000Z' },
              ],
              error: null,
            }).then(resolve, reject);
          }
          if (table === 'wallet_ledger') {
            return Promise.resolve({
              data: null,
              error: { code: '42P01', message: 'relation "public.wallet_ledger" does not exist' },
            }).then(resolve, reject);
          }
          return Promise.resolve({ data: [], error: null }).then(resolve, reject);
        },
      };
      return chain;
    },
  };

  await withServer(createPaymentsRouter({ requireAuthFn: makeAuth(USER_A), supabaseClient: db }), async (baseUrl) => {
    const res = await fetch(`${baseUrl}/transactions?limit=2&offset=0`);
    assert.equal(res.status, 200);
    const json = await res.json();
    assert.equal(payoutSelectCols.includes('points_amount'), true);
    assert.equal(json.coins, 750);
    assert.equal(json.partial, true);
    assert.deepEqual(json.unavailableSources, ['wallet_ledger']);
    assert.equal(json.transactions.length, 2);
    assert.equal(json.total, 3);
    assert.equal(json.transactions[0].id, 'ord-o1');
    assert.equal(json.transactions[1].id, 'pay-p1');
  });
});

test('profile /search and /:userId/public enforce block filtering and exclude sensitive fields', async () => {
  const db: any = {
    from(table: string) {
      const filters: Array<[string, any]> = [];
      let eqFilter: [string, any] | null = null;
      const chain: any = {
        select() {
          return chain;
        },
        eq(col: string, val: any) {
          eqFilter = [col, val];
          filters.push([col, val]);
          return chain;
        },
        ilike() {
          return chain;
        },
        not() {
          return chain;
        },
        order() {
          return chain;
        },
        limit() {
          return chain;
        },
        or(expr: string) {
          if (table === 'blocked_users' && expr.includes(USER_C)) {
            return Promise.resolve({ data: [{ id: 'blk-1' }], error: null });
          }
          return Promise.resolve({ data: [], error: null });
        },
        maybeSingle: async () => {
          if (table === 'blocked_users') {
            const blocker = filters.find(([k]) => k === 'blocker_id')?.[1];
            const blocked = filters.find(([k]) => k === 'blocked_id')?.[1];
            if (
              (blocker === USER_A && blocked === USER_C) ||
              (blocker === USER_C && blocked === USER_A)
            ) {
              return { data: { blocker_id: USER_A }, error: null };
            }
            return { data: null, error: null };
          }
          if (table === 'users' && eqFilter?.[1] === USER_B) {
            return {
              data: {
                id: USER_B,
                uid: 2048,
                name: 'Host B',
                avatar_url: 'https://cdn.example.com/b.jpg',
                city: 'Mumbai',
                language: 'Hindi',
                gender: 'Female',
                wealth_xp: 2500,
                charm_xp: 4000,
                vip_expires_at: null,
                vip_tier: 0,
                kyc_status: 'verified',
              },
              error: null,
            };
          }
          return { data: null, error: null };
        },
        then(resolve: any, reject: any) {
          if (table === 'users') {
            return Promise.resolve({
              data: [
                { id: USER_A, uid: 1001, name: 'Host Self', avatar_url: '', city: 'Delhi', vip_expires_at: null },
                { id: USER_B, uid: 2048, name: 'Host B', avatar_url: 'https://cdn.example.com/b.jpg', city: 'Mumbai', vip_expires_at: null },
                { id: USER_C, uid: 3099, name: 'Host Blocked', avatar_url: '', city: 'Pune', vip_expires_at: null },
              ],
              error: null,
            }).then(resolve, reject);
          }
          if (table === 'follows') {
            return Promise.resolve({ count: 7, data: [], error: null }).then(resolve, reject);
          }
          return Promise.resolve({ data: [], error: null }).then(resolve, reject);
        },
      };
      return chain;
    },
  };

  await withServer(createProfileRouter({ requireAuthFn: makeAuth(USER_A), supabaseClient: db }), async (baseUrl) => {
    const searchRes = await fetch(`${baseUrl}/search?q=Host`);
    assert.equal(searchRes.status, 200);
    const searchJson = await searchRes.json();
    assert.deepEqual(searchJson.users.map((u: any) => u.id), [USER_B]);

    const blockedRes = await fetch(`${baseUrl}/${USER_C}/public`);
    assert.equal(blockedRes.status, 403);

    const publicRes = await fetch(`${baseUrl}/${USER_B}/public`);
    assert.equal(publicRes.status, 200);
    const { profile } = await publicRes.json();
    assert.equal(profile.userId, USER_B);
    assert.equal(profile.isVerified, true);
    assert.equal(profile.followersCount, 7);
    assert.equal('coins' in profile, false);
    assert.equal('points' in profile, false);
    assert.equal('email' in profile, false);
    assert.equal('kyc_status' in profile, false);
  });
});

test('socket gift:send emits MIGRATION_REQUIRED when v16 bag/all-seats RPCs are absent on v12', async () => {
  const socketEmits: Array<{ event: string; payload: any }> = [];
  const fakeSocket: any = Object.assign(new EventEmitter(), {
    rooms: new Set([ROOM_ID]),
    emit(event: string, payload: any) {
      socketEmits.push({ event, payload });
      return true;
    },
  });
  const fakeIo: any = {
    to() {
      return { emit: () => undefined };
    },
  };
  const db: any = {
    from(table: string) {
      const chain: any = {
        select() {
          return chain;
        },
        eq() {
          return chain;
        },
        not() {
          return chain;
        },
        maybeSingle: async () => {
          if (table === 'rooms') return { data: { id: ROOM_ID, host_id: USER_B, is_live: true }, error: null };
          if (table === 'users') return { data: { id: USER_B }, error: null };
          return { data: null, error: null };
        },
        then(resolve: any, reject: any) {
          return Promise.resolve({ data: [], error: null }).then(resolve, reject);
        },
      };
      return chain;
    },
    async rpc(fnName: string) {
      return {
        data: null,
        error: { code: 'PGRST202', message: `Could not find the function public.${fnName} in the schema cache` },
      };
    },
  };

  attachGiftHandlers(fakeSocket, fakeIo, USER_A, {
    supabaseClient: db,
    seedCatalog: async () => undefined,
    applyPkScore: async () => undefined,
  });

  const handler = fakeSocket.listeners('gift:send')[0];
  await handler({
    idempotencyKey: 'gift_bag_key_1234',
    receiverId: USER_B,
    roomId: ROOM_ID,
    giftId: 1,
    combo: 1,
    useBackpack: true,
  });
  assert.equal(socketEmits.length, 1);
  assert.equal(socketEmits[0].event, 'gift:error');
  assert.equal(socketEmits[0].payload.code, 'MIGRATION_REQUIRED');

  socketEmits.length = 0;
  await handler({
    idempotencyKey: 'gift_all_key_1234',
    receiverId: 'all-seats',
    roomId: ROOM_ID,
    giftId: 1,
    combo: 1,
    allSeats: true,
  });
  assert.equal(socketEmits.length, 1);
  assert.equal(socketEmits[0].event, 'gift:error');
  assert.equal(socketEmits[0].payload.code, 'MIGRATION_REQUIRED');
});

test('v16 SQL migration fixes DATE/TEXT check-in bug and preserves consolidated mutate_room_seat_atomic guards', () => {
  const repoRoot = path.resolve(__dirname, '../..');
  const v16Sql = fs.readFileSync(
    path.join(repoRoot, 'infra/supabase/migrations/supabase_v16_security_and_ledger.sql'),
    'utf8',
  );
  assert.equal(v16Sql.includes('last_check_in = v_today::text'), false);
  assert.equal(v16Sql.includes('last_check_in = v_today'), true);
  assert.equal(v16Sql.includes("'toggle_lock'"), true);
  assert.equal(v16Sql.includes('HOST_SEAT_RESERVED'), true);
  assert.equal(
    /SELECT\s+id,\s*host_id,\s*is_live,\s*max_seats[\s\S]*?INTO\s+v_room[\s\S]*?FROM\s+public\.rooms[\s\S]*?FOR\s+UPDATE/i.test(
      v16Sql,
    ),
    true,
  );
});
