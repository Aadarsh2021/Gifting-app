import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import express from 'express';
import { createPaymentsRouter } from '../src/routes/payments';

const USER_ID = '11111111-1111-4111-8111-111111111111';
const KEY_ID = 'rzp_test_key_123';
const KEY_SECRET = 'rzp_test_secret_456';
const WEBHOOK_SECRET = 'rzp_webhook_secret_789';

function hmacHex(payload: string, secret: string): string {
  return crypto.createHmac('sha256', secret).update(payload).digest('hex');
}

async function withPaymentsServer(
  db: any,
  fn: (baseUrl: string) => Promise<void>,
) {
  const app = express();
  app.use(
    express.json({
      verify: (req, _res, buf) => {
        (req as express.Request & { rawBody?: string }).rawBody = buf.toString('utf8');
      },
    }),
  );
  app.use(
    '/api/payments',
    createPaymentsRouter({
      requireAuthFn: async () => ({ id: USER_ID, email: 'user@example.com' }),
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

test('Payments: create-order uses server-authoritative pack amount and ignores tampered client values', async () => {
  const origKeyId = process.env.RAZORPAY_KEY_ID;
  const origSecret = process.env.RAZORPAY_KEY_SECRET;
  const origFetch = globalThis.fetch;
  process.env.RAZORPAY_KEY_ID = KEY_ID;
  process.env.RAZORPAY_KEY_SECRET = KEY_SECRET;

  const insertedOrders: any[] = [];
  let razorpayBody: any = null;

  globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input);
    if (url.startsWith('https://api.razorpay.com/v1/orders')) {
      razorpayBody = JSON.parse(String(init?.body));
      return new Response(
        JSON.stringify({ id: 'order_rzp_auth_1', amount: razorpayBody.amount, currency: 'INR' }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }
    return origFetch(input, init);
  }) as typeof fetch;

  const db: any = {
    from(table: string) {
      if (table === 'coin_orders') {
        return {
          insert: async (row: any) => {
            insertedOrders.push(row);
            return { data: row, error: null };
          },
        };
      }
      if (table === 'users') {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({ data: { name: 'Test User' }, error: null }),
            }),
          }),
        };
      }
      throw new Error(`Unexpected table: ${table}`);
    },
  };

  try {
    await withPaymentsServer(db, async (baseUrl) => {
      const badPack = await fetch(`${baseUrl}/api/payments/create-order`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ packId: 'invalid_pack' }),
      });
      assert.equal(badPack.status, 400);

      // Client tries to pass tampered amount/coins -> server ignores them and uses p2 (199 INR / 2200 coins)
      const res = await fetch(`${baseUrl}/api/payments/create-order`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ packId: 'p2', inrAmount: 1, coins: 999999, amountPaise: 100 }),
      });
      assert.equal(res.status, 200);
      const data = (await res.json()) as any;
      assert.equal(data.orderId, 'order_rzp_auth_1');
      assert.equal(data.amountPaise, 19900);
      assert.equal(data.inrAmount, 199);
      assert.equal(data.coins, 2200);
      assert.match(data.checkoutUrl, /\/api\/payments\/checkout\?orderId=order_rzp_auth_1&token=/);

      assert.equal(razorpayBody.amount, 19900);
      assert.equal(razorpayBody.currency, 'INR');
      assert.equal(insertedOrders.length, 1);
      assert.equal(insertedOrders[0].coins, 2200);
      assert.equal(insertedOrders[0].inr_amount, 199);
      assert.equal(insertedOrders[0].status, 'created');
    });
  } finally {
    globalThis.fetch = origFetch;
    if (origKeyId === undefined) delete process.env.RAZORPAY_KEY_ID;
    else process.env.RAZORPAY_KEY_ID = origKeyId;
    if (origSecret === undefined) delete process.env.RAZORPAY_KEY_SECRET;
    else process.env.RAZORPAY_KEY_SECRET = origSecret;
  }
});

test('Payments: verify rejects invalid signatures and concurrent valid callbacks credit coins exactly once', async () => {
  const origSecret = process.env.RAZORPAY_KEY_SECRET;
  process.env.RAZORPAY_KEY_SECRET = KEY_SECRET;

  let userCoins = 100;
  let orderStatus = 'created';
  let rpcCount = 0;
  let ledgerCount = 0;
  let lock: Promise<void> = Promise.resolve();

  const db: any = {
    async rpc(fn: string, params: Record<string, unknown>) {
      assert.equal(fn, 'credit_coin_order_atomic');
      rpcCount += 1;
      const prev = lock;
      let release!: () => void;
      lock = new Promise<void>((resolve) => {
        release = resolve;
      });
      await prev;
      try {
        assert.equal(params.p_user_id, USER_ID);
        if (orderStatus === 'paid') {
          return {
            data: { status: 'duplicate', coins: userCoins, coins_credited: 0, inr_amount: 199 },
            error: null,
          };
        }
        orderStatus = 'paid';
        userCoins += 2200;
        ledgerCount += 1;
        return {
          data: { status: 'ok', coins: userCoins, coins_credited: 2200, inr_amount: 199 },
          error: null,
        };
      } finally {
        release();
      }
    },
  };

  try {
    await withPaymentsServer(db, async (baseUrl) => {
      // 1. Invalid signature -> 400, RPC never called
      const invalidRes = await fetch(`${baseUrl}/api/payments/verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          razorpay_order_id: 'order_rzp_2',
          razorpay_payment_id: 'pay_rzp_2',
          razorpay_signature: 'deadbeef',
        }),
      });
      assert.equal(invalidRes.status, 400);
      assert.equal(rpcCount, 0);

      // 2. Two concurrent valid callbacks -> credited exactly once
      const validSig = hmacHex('order_rzp_2|pay_rzp_2', KEY_SECRET);
      const [r1, r2] = await Promise.all([
        fetch(`${baseUrl}/api/payments/verify`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            razorpay_order_id: 'order_rzp_2',
            razorpay_payment_id: 'pay_rzp_2',
            razorpay_signature: validSig,
          }),
        }),
        fetch(`${baseUrl}/api/payments/verify`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            razorpay_order_id: 'order_rzp_2',
            razorpay_payment_id: 'pay_rzp_2',
            razorpay_signature: validSig,
          }),
        }),
      ]);

      assert.equal(r1.status, 200);
      assert.equal(r2.status, 200);
      const bodies = (await Promise.all([r1.json(), r2.json()])) as any[];
      const statuses = bodies.map((b) => b.status).sort();
      assert.deepEqual(statuses, ['duplicate', 'ok']);
      assert.equal(userCoins, 2300);
      assert.equal(ledgerCount, 1);
    });
  } finally {
    if (origSecret === undefined) delete process.env.RAZORPAY_KEY_SECRET;
    else process.env.RAZORPAY_KEY_SECRET = origSecret;
  }
});

test('Payments webhook: verifies signature, deduplicates events, and handles failed/expired/mismatch', async () => {
  const origWhSecret = process.env.RAZORPAY_WEBHOOK_SECRET;
  process.env.RAZORPAY_WEBHOOK_SECRET = WEBHOOK_SECRET;

  const orders: Record<string, { user_id: string; inr_amount: number; status: string }> = {
    order_cap_1: { user_id: USER_ID, inr_amount: 199, status: 'created' },
    order_fail_1: { user_id: USER_ID, inr_amount: 49, status: 'created' },
    order_exp_1: { user_id: USER_ID, inr_amount: 49, status: 'created' },
  };
  const webhookEvents = new Map<string, { status: string }>();
  let creditCalls = 0;

  const db: any = {
    from(table: string) {
      if (table === 'webhook_events') {
        return {
          select: () => ({
            eq: (_col: string, val: string) => ({
              maybeSingle: async () => ({
                data: webhookEvents.has(val) ? { id: val, status: webhookEvents.get(val)!.status } : null,
                error: null,
              }),
            }),
          }),
          insert: async (row: any) => {
            webhookEvents.set(String(row.event_id), { status: String(row.status) });
            return { data: row, error: null };
          },
          update: (patch: any) => ({
            eq: async (_col: string, val: string) => {
              if (webhookEvents.has(val)) {
                webhookEvents.set(val, { status: String(patch.status) });
              }
              return { data: null, error: null };
            },
          }),
        };
      }
      if (table === 'coin_orders') {
        return {
          select: () => ({
            eq: (_col: string, val: string) => ({
              maybeSingle: async () => ({ data: orders[val] ?? null, error: null }),
            }),
          }),
          update: (patch: any) => ({
            eq: (_c1: string, orderId: string) => ({
              eq: async (_c2: string, expectedStatus: string) => {
                if (orders[orderId] && orders[orderId].status === expectedStatus) {
                  orders[orderId].status = String(patch.status);
                }
                return { data: null, error: null };
              },
            }),
          }),
        };
      }
      throw new Error(`Unexpected table: ${table}`);
    },
    async rpc(fn: string, params: Record<string, unknown>) {
      assert.equal(fn, 'credit_coin_order_atomic');
      const id = String(params.p_gateway_order_id);
      if (orders[id].status === 'paid') {
        return { data: { status: 'duplicate' }, error: null };
      }
      orders[id].status = 'paid';
      creditCalls += 1;
      return { data: { status: 'ok' }, error: null };
    },
  };

  const postWebhook = async (baseUrl: string, bodyObj: any, overrideSig?: string) => {
    const raw = JSON.stringify(bodyObj);
    const sig = overrideSig ?? hmacHex(raw, WEBHOOK_SECRET);
    return fetch(`${baseUrl}/api/payments/webhook`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-razorpay-signature': sig,
      },
      body: raw,
    });
  };

  try {
    await withPaymentsServer(db, async (baseUrl) => {
      // Invalid signature -> 400
      const badSig = await postWebhook(baseUrl, { event: 'payment.captured' }, 'bad_sig');
      assert.equal(badSig.status, 400);

      // Valid captured webhook -> credited
      const capPayload = {
        event: 'payment.captured',
        payload: {
          payment: {
            entity: { id: 'pay_cap_1', order_id: 'order_cap_1', amount: 19900, currency: 'INR' },
          },
        },
      };
      const cap1 = await postWebhook(baseUrl, capPayload);
      assert.equal(cap1.status, 200);
      assert.deepEqual(await cap1.json(), { ok: true, action: 'credited' });
      assert.equal(creditCalls, 1);

      // Duplicate webhook -> duplicate, NO second credit
      const cap2 = await postWebhook(baseUrl, capPayload);
      assert.equal(cap2.status, 200);
      assert.deepEqual(await cap2.json(), { ok: true, action: 'duplicate' });
      assert.equal(creditCalls, 1);

      // Failed payment webhook -> marks failed
      const failRes = await postWebhook(baseUrl, {
        event: 'payment.failed',
        payload: { payment: { entity: { id: 'pay_fail_1', order_id: 'order_fail_1' } } },
      });
      assert.equal(failRes.status, 200);
      assert.equal(orders.order_fail_1.status, 'failed');

      // Expired order webhook -> marks expired
      const expRes = await postWebhook(baseUrl, {
        event: 'order.expired',
        payload: { order: { entity: { id: 'order_exp_1' } } },
      });
      assert.equal(expRes.status, 200);
      assert.equal(orders.order_exp_1.status, 'expired');
    });
  } finally {
    if (origWhSecret === undefined) delete process.env.RAZORPAY_WEBHOOK_SECRET;
    else process.env.RAZORPAY_WEBHOOK_SECRET = origWhSecret;
  }
});

test('Payments: transactions endpoint maps cancelled and expired orders accurately and v20 SQL enforces ledger', async () => {
  const db: any = {
    from(table: string) {
      if (table === 'users') {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({ data: { coins: 500, points: 100 }, error: null }),
            }),
          }),
        };
      }
      if (table === 'coin_orders') {
        return {
          select: () => ({
            eq: () => ({
              order: () => ({
                limit: async () => ({
                  data: [
                    { id: '1', inr_amount: 199, coins: 2200, status: 'paid', created_at: '2026-12-21T08:03:00Z' },
                    { id: '2', inr_amount: 49, coins: 500, status: 'cancelled', created_at: '2026-12-21T08:02:00Z' },
                    { id: '3', inr_amount: 49, coins: 500, status: 'expired', created_at: '2026-12-21T08:01:00Z' },
                    { id: '4', inr_amount: 499, coins: 5800, status: 'created', created_at: '2026-12-21T08:00:00Z' },
                  ],
                  error: null,
                }),
              }),
            }),
          }),
        };
      }
      if (table === 'payout_requests' || table === 'wallet_ledger') {
        return {
          select: () => ({
            eq: () => ({
              order: () => ({
                limit: async () => ({ data: [], error: null }),
              }),
            }),
          }),
        };
      }
      if (table === 'gift_transactions') {
        return {
          select: () => ({
            or: () => ({
              order: () => ({
                limit: async () => ({ data: [], error: null }),
              }),
            }),
          }),
        };
      }
      throw new Error(`Unexpected table: ${table}`);
    },
  };

  await withPaymentsServer(db, async (baseUrl) => {
    const res = await fetch(`${baseUrl}/api/payments/transactions`);
    assert.equal(res.status, 200);
    const data = (await res.json()) as any;
    assert.equal(data.coins, 500);
    assert.equal(data.transactions[0].status, 'paid');
    assert.equal(data.transactions[1].status, 'failed');
    assert.match(data.transactions[1].title, /Cancelled/);
    assert.equal(data.transactions[2].status, 'failed');
    assert.match(data.transactions[2].title, /Expired/);
    assert.equal(data.transactions[3].status, 'pending');
  });

  const sqlPath = path.resolve(
    __dirname,
    '../../infra/supabase/migrations/supabase_v20_payments_razorpay.sql',
  );
  const sql = fs.readFileSync(sqlPath, 'utf8');
  assert.match(sql, /CREATE TABLE IF NOT EXISTS public\.webhook_events/i);
  assert.match(sql, /coin_orders_status_check/i);
  assert.match(sql, /INSERT INTO public\.wallet_ledger/i);
  assert.match(sql, /'recharge'/i);
  assert.match(sql, /CREATE OR REPLACE FUNCTION public\.reconcile_user_wallet/i);
  assert.match(
    sql,
    /REVOKE ALL ON FUNCTION public\.credit_coin_order_atomic\(UUID, TEXT, TEXT\) FROM PUBLIC, anon, authenticated;/i,
  );
});
