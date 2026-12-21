import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import express from 'express';
import { createEconomyRouter } from '../src/routes/economy';
import { attachGiftHandlers } from '../src/sockets/gift';
import { roomHostIds, roomListeners, roomSeats } from '../src/lib/state';

const SENDER_ID = '11111111-1111-4111-8111-111111111111';
const RECEIVER_ID = '22222222-2222-4222-8222-222222222222';
const ROOM_ID = 'room-gift-store-1';

async function withEconomyServer(
  db: any,
  userId: string,
  fn: (baseUrl: string) => Promise<void>,
) {
  const app = express();
  app.use(express.json());
  app.use(
    '/api/economy',
    createEconomyRouter({
      requireAuthFn: async () => ({ id: userId }),
      supabaseClient: db,
    }),
  );

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address() as { port: number };
  try {
    await fn(`http://127.0.0.1:${addr.port}`);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
}

test('Gift Store API: catalog and bag endpoints return server coins and owned quantities', async () => {
  const db: any = {
    from(table: string) {
      if (table === 'users') {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({ data: { coins: 1500 }, error: null }),
            }),
          }),
        };
      }
      if (table === 'gift_inventory') {
        return {
          select: () => ({
            eq: () => ({
              gt: async () => ({
                data: [
                  { gift_id: 1, quantity: 5, updated_at: '2026-12-21T08:00:00.000Z' },
                  { gift_id: 4, quantity: 2, updated_at: '2026-12-21T08:05:00.000Z' },
                ],
                error: null,
              }),
            }),
          }),
        };
      }
      throw new Error(`Unexpected table: ${table}`);
    },
  };

  await withEconomyServer(db, SENDER_ID, async (baseUrl) => {
    const catalogRes = await fetch(`${baseUrl}/api/economy/gifts`);
    assert.equal(catalogRes.status, 200);
    const catalog = (await catalogRes.json()) as any;
    assert.equal(catalog.coins, 1500);
    assert.equal(catalog.bagAvailable, true);
    assert.equal(catalog.backpack['1'], 5);
    assert.equal(catalog.backpack['4'], 2);
    const rose = catalog.gifts.find((g: any) => g.id === 1);
    assert.equal(rose.ownedQuantity, 5);
    assert.equal(rose.coinCost, 10);

    const bagRes = await fetch(`${baseUrl}/api/economy/gifts/bag`);
    assert.equal(bagRes.status, 200);
    const bag = (await bagRes.json()) as any;
    assert.equal(bag.coins, 1500);
    assert.equal(bag.items.length, 2);
    assert.equal(bag.items[0].giftId, 1);
    assert.equal(bag.items[0].quantity, 5);
  });
});

test('Gift Store API: purchase ignores client price tampering, handles idempotency, concurrency, and 402/400 errors', async () => {
  let coins = 120;
  let invRose = 0;
  const ledger = new Map<string, { giftId: number; qty: number; balanceAfter: number }>();
  const rpcCalls: Array<{ fn: string; params: Record<string, unknown> }> = [];
  let lock: Promise<void> = Promise.resolve();

  const db: any = {
    async rpc(fn: string, params: Record<string, unknown>) {
      rpcCalls.push({ fn, params });
      assert.equal(fn, 'purchase_store_gift_atomic');
      // Serialize like SELECT ... FOR UPDATE
      const prev = lock;
      let release!: () => void;
      lock = new Promise<void>((resolve) => {
        release = resolve;
      });
      await prev;
      try {
        const key = String(params.p_idempotency_key);
        const giftId = Number(params.p_gift_id);
        const qty = Number(params.p_quantity);
        const totalCost = Number(params.p_total_cost);

        if (ledger.has(key)) {
          const existing = ledger.get(key)!;
          if (existing.giftId !== giftId || existing.qty !== qty) {
            return { data: null, error: { message: 'Idempotency key reused with different parameters' } };
          }
          return {
            data: { status: 'duplicate', coins, inventory_quantity: invRose },
            error: null,
          };
        }
        if (coins < totalCost) {
          return { data: null, error: { message: 'Insufficient coin balance' } };
        }
        coins -= totalCost;
        invRose += qty;
        ledger.set(key, { giftId, qty, balanceAfter: coins });
        return {
          data: { status: 'ok', coins, inventory_quantity: invRose },
          error: null,
        };
      } finally {
        release();
      }
    },
  };

  await withEconomyServer(db, SENDER_ID, async (baseUrl) => {
    // 1. Invalid gift ID -> 400
    const badGift = await fetch(`${baseUrl}/api/economy/gifts/purchase`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ giftId: 999, quantity: 1, idempotencyKey: 'gstore_bad_gift_1' }),
    });
    assert.equal(badGift.status, 400);

    // 2. Client tries to tamper totalCost/coinCost -> server ignores it and charges 10 * 5 = 50
    const purchase1 = await fetch(`${baseUrl}/api/economy/gifts/purchase`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        giftId: 1,
        quantity: 5,
        totalCost: 1,
        coinCost: 0,
        idempotencyKey: 'gstore_valid_001',
      }),
    });
    assert.equal(purchase1.status, 200);
    const p1 = (await purchase1.json()) as any;
    assert.equal(p1.status, 'ok');
    assert.equal(p1.totalCost, 50);
    assert.equal(p1.coins, 70);
    assert.equal(p1.inventoryQuantity, 5);

    // 3. Duplicate retry with same idempotencyKey -> no double charge
    const dup = await fetch(`${baseUrl}/api/economy/gifts/purchase`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ giftId: 1, quantity: 5, idempotencyKey: 'gstore_valid_001' }),
    });
    assert.equal(dup.status, 200);
    const d1 = (await dup.json()) as any;
    assert.equal(d1.status, 'duplicate');
    assert.equal(d1.coins, 70);
    assert.equal(d1.inventoryQuantity, 5);

    // 4. Two concurrent purchases of 50 coins each when only 70 coins remain -> exactly 1 succeeds, 1 returns 402
    const [c1, c2] = await Promise.all([
      fetch(`${baseUrl}/api/economy/gifts/purchase`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ giftId: 1, quantity: 5, idempotencyKey: 'gstore_conc_a' }),
      }),
      fetch(`${baseUrl}/api/economy/gifts/purchase`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ giftId: 1, quantity: 5, idempotencyKey: 'gstore_conc_b' }),
      }),
    ]);
    const statuses = [c1.status, c2.status].sort();
    assert.deepEqual(statuses, [200, 402]);
    assert.equal(coins, 20);
    assert.equal(invRose, 10);
  });
});

test('Gift Bag socket: send_gift_from_inventory_atomic updates receiver, prevents duplicates, and rejects insufficient bag qty', async () => {
  roomHostIds.set(ROOM_ID, RECEIVER_ID);
  roomSeats.set(ROOM_ID, []);
  roomListeners.set(ROOM_ID, []);

  let senderCoins = 500;
  let receiverPoints = 0;
  let bagQty = 3;
  const processedKeys = new Set<string>();
  const socketEmits: Array<{ event: string; payload: any }> = [];
  const ioEmits: Array<{ event: string; payload: any }> = [];
  const handlers: Record<string, (payload: any) => Promise<void>> = {};

  const fakeSocket: any = {
    rooms: new Set([ROOM_ID]),
    on(event: string, cb: (payload: any) => Promise<void>) {
      handlers[event] = cb;
    },
    emit(event: string, payload: any) {
      socketEmits.push({ event, payload });
    },
  };
  const fakeIo: any = {
    to() {
      return {
        emit(event: string, payload: any) {
          ioEmits.push({ event, payload });
        },
      };
    },
  };

  const fakeDb: any = {
    from(table: string) {
      if (table === 'rooms') {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({
                data: { id: ROOM_ID, host_id: RECEIVER_ID, is_live: true },
                error: null,
              }),
            }),
          }),
        };
      }
      if (table === 'users') {
        return {
          select: () => ({
            eq: (_col: string, val: string) => ({
              maybeSingle: async () => ({ data: { id: val }, error: null }),
              single: async () => ({
                data: { id: val, coins: senderCoins, name: 'Sender' },
                error: null,
              }),
            }),
          }),
        };
      }
      throw new Error(`Unexpected table: ${table}`);
    },
    async rpc(fn: string, params: Record<string, unknown>) {
      assert.equal(fn, 'send_gift_from_inventory_atomic');
      assert.equal(params.p_unit_coins, 10); // Server ignores tampered client coins
      const key = String(params.p_idempotency_key);
      const combo = Number(params.p_combo);
      if (processedKeys.has(key)) {
        return {
          data: { status: 'duplicate', sender_coins: senderCoins, inventory_quantity: bagQty },
          error: null,
        };
      }
      if (bagQty < combo) {
        return { data: null, error: { message: 'Insufficient gift inventory in backpack' } };
      }
      processedKeys.add(key);
      bagQty -= combo;
      const hostPoints = Math.floor((10 * combo * 75) / 100);
      receiverPoints += hostPoints;
      return {
        data: { status: 'ok', host_points: hostPoints, lucky_bonus: 0, inventory_quantity: bagQty },
        error: null,
      };
    },
  };

  try {
    attachGiftHandlers(fakeSocket, fakeIo, SENDER_ID, {
      supabaseClient: fakeDb,
      seedCatalog: async () => null,
      applyPkScore: () => {},
    });

    // 1. Valid backpack send (combo 2 -> 20 coins value -> 15 receiver points, sender coins unchanged)
    await handlers['gift:send']({
      idempotencyKey: 'bag_send_1',
      receiverId: RECEIVER_ID,
      roomId: ROOM_ID,
      giftId: 1,
      combo: 2,
      coins: 999999,
      useBackpack: true,
    });
    assert.equal(senderCoins, 500);
    assert.equal(receiverPoints, 15);
    assert.equal(bagQty, 1);
    assert.equal(socketEmits.at(-1)?.event, 'gift:ack');
    assert.equal(socketEmits.at(-1)?.payload.inventoryQuantity, 1);
    assert.equal(socketEmits.at(-1)?.payload.fromBackpack, true);
    assert.equal(ioEmits.length, 1);
    assert.equal(ioEmits[0].event, 'gift:received');

    // 2. Duplicate retry -> ack duplicate, NO second broadcast or decrement
    await handlers['gift:send']({
      idempotencyKey: 'bag_send_1',
      receiverId: RECEIVER_ID,
      roomId: ROOM_ID,
      giftId: 1,
      combo: 2,
      useBackpack: true,
    });
    assert.equal(receiverPoints, 15);
    assert.equal(bagQty, 1);
    assert.equal(socketEmits.at(-1)?.payload.status, 'duplicate');
    assert.equal(ioEmits.length, 1);

    // 3. Insufficient bag qty -> gift:error
    await handlers['gift:send']({
      idempotencyKey: 'bag_send_2',
      receiverId: RECEIVER_ID,
      roomId: ROOM_ID,
      giftId: 1,
      combo: 5,
      useBackpack: true,
    });
    assert.equal(socketEmits.at(-1)?.event, 'gift:error');
    assert.match(socketEmits.at(-1)?.payload.message || '', /insufficient gift inventory/i);
    assert.equal(bagQty, 1);
  } finally {
    roomHostIds.delete(ROOM_ID);
    roomSeats.delete(ROOM_ID);
    roomListeners.delete(ROOM_ID);
  }
});

test('Gift Store v19 SQL migration enforces cost verification, lucky_bonus ledger entry, immutability, and service_role grants', () => {
  const sqlPath = path.resolve(
    __dirname,
    '../../infra/supabase/migrations/supabase_v19_gift_store_inventory.sql',
  );
  const sql = fs.readFileSync(sqlPath, 'utf8');
  assert.match(sql, /'lucky_bonus'/i);
  assert.match(sql, /trg_wallet_ledger_immutable/i);
  assert.match(sql, /CREATE TABLE IF NOT EXISTS public\.gift_inventory/i);
  assert.match(sql, /SELECT coin_cost INTO v_unit_cost\s+FROM public\.gifts/i);
  assert.match(sql, /CREATE OR REPLACE FUNCTION public\.purchase_store_gift_atomic/i);
  assert.match(sql, /CREATE OR REPLACE FUNCTION public\.send_gift_from_inventory_atomic/i);
  assert.match(sql, /CREATE OR REPLACE FUNCTION public\.send_all_seats_gift_atomic/i);
  assert.match(
    sql,
    /REVOKE ALL ON FUNCTION public\.purchase_store_gift_atomic\(UUID, INTEGER, INTEGER, BIGINT, TEXT\) FROM PUBLIC, anon, authenticated;/i,
  );
  assert.match(
    sql,
    /REVOKE ALL ON FUNCTION public\.send_gift_from_inventory_atomic\(TEXT, UUID, UUID, TEXT, INT, INT, INT, INT\) FROM PUBLIC, anon, authenticated;/i,
  );
});
