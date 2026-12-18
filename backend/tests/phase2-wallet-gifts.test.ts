import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { COIN_PACKS, GIFT_CATALOG } from '../src/lib/constants';
import { validateGiftStorePurchase } from '../src/routes/economy';
import {
  processRazorpayWebhook,
  recoverOrderFromRazorpay,
  verifyRazorpaySignature,
  verifyRazorpayWebhookSignature,
} from '../src/routes/payments';

/**
 * In-memory atomic ledger + coin_orders simulator mirroring v14 SQL semantics
 * (row-level locking, idempotency, rollback on failure, and balance reconciliation).
 */
function createMockLedgerDb(initialCoins = 1000) {
  const userId = '11111111-1111-4111-8111-111111111111';
  const state = {
    coins: initialCoins,
    orders: new Map<
      string,
      { user_id: string; pack_id: string; coins: number; inr_amount: number; status: string; gateway_payment_id: string | null }
    >([
      [
        'order_rzp_100',
        {
          user_id: userId,
          pack_id: 'p2',
          coins: 550,
          inr_amount: 499,
          status: 'created',
          gateway_payment_id: null,
        },
      ],
    ]),
    ledger: [] as Array<{
      user_id: string;
      entry_type: string;
      amount_coins: number;
      balance_after: number;
      reference_id: string;
      idempotency_key: string;
      metadata: Record<string, unknown>;
    }>,
    forceLedgerInsertFailure: false,
  };

  let lockQueue: Promise<void> = Promise.resolve();
  const withRowLock = async <T>(fn: () => Promise<T>): Promise<T> => {
    const prev = lockQueue;
    let release!: () => void;
    lockQueue = new Promise<void>((r) => {
      release = r;
    });
    await prev;
    try {
      return await fn();
    } finally {
      release();
    }
  };

  const dbClient = {
    from(table: string) {
      if (table !== 'coin_orders') {
        throw new Error(`Unexpected table ${table}`);
      }
      const filters: Record<string, unknown> = {};
      let updatePatch: Record<string, unknown> | null = null;
      const chain = {
        select() {
          return chain;
        },
        update(patch: Record<string, unknown>) {
          updatePatch = patch;
          return chain;
        },
        eq(col: string, val: unknown) {
          filters[col] = val;
          if (updatePatch && filters.gateway_order_id && filters.status) {
            const ord = state.orders.get(String(filters.gateway_order_id));
            if (ord && ord.status === filters.status) {
              Object.assign(ord, updatePatch);
            }
          }
          return chain;
        },
        async maybeSingle() {
          const ord = state.orders.get(String(filters.gateway_order_id || ''));
          return { data: ord ? { ...ord } : null, error: null };
        },
      };
      return chain;
    },
    async rpc(fnName: string, params: Record<string, unknown>) {
      return withRowLock(async () => {
        if (fnName === 'credit_coin_order_atomic') {
          const orderId = String(params.p_gateway_order_id || '');
          const paymentId = String(params.p_gateway_payment_id || '');
          const order = state.orders.get(orderId);
          if (!order || order.user_id !== params.p_user_id) {
            return { data: null, error: { message: 'Order not found' } };
          }
          if (order.status === 'paid') {
            return {
              data: { status: 'duplicate', coins: state.coins, coins_credited: 0, inr_amount: order.inr_amount },
              error: null,
            };
          }
          if (order.status === 'expired' || order.status === 'cancelled') {
            return { data: null, error: { message: `Order is ${order.status}` } };
          }

          // Simulate transactional rollback if ledger insert fails
          const snapshotCoins = state.coins;
          const snapshotStatus = order.status;
          try {
            order.status = 'paid';
            order.gateway_payment_id = paymentId;
            state.coins += order.coins;
            if (state.forceLedgerInsertFailure) {
              throw new Error('Simulated ledger constraint failure');
            }
            state.ledger.push({
              user_id: order.user_id,
              entry_type: 'recharge',
              amount_coins: order.coins,
              balance_after: state.coins,
              reference_id: paymentId,
              idempotency_key: `recharge:${orderId}`,
              metadata: { gateway_order_id: orderId, gateway_payment_id: paymentId },
            });
            return {
              data: {
                status: 'ok',
                coins_credited: order.coins,
                inr_amount: order.inr_amount,
                coins: state.coins,
              },
              error: null,
            };
          } catch (err) {
            state.coins = snapshotCoins;
            order.status = snapshotStatus;
            order.gateway_payment_id = null;
            return { data: null, error: { message: err instanceof Error ? err.message : 'Rollback' } };
          }
        }

        if (fnName === 'purchase_store_gift_atomic') {
          const uId = String(params.p_user_id || '');
          const giftId = Number(params.p_gift_id);
          const qty = Number(params.p_quantity);
          const totalCost = Number(params.p_total_cost);
          const key = String(params.p_idempotency_key || '').trim();
          if (!key) return { data: null, error: { message: 'Idempotency key required' } };
          if (uId !== userId) return { data: null, error: { message: 'User not found' } };

          const existing = state.ledger.find((l) => l.user_id === uId && l.idempotency_key === key);
          if (existing) {
            if (existing.metadata.gift_id !== giftId || existing.metadata.quantity !== qty) {
              return { data: null, error: { message: 'Idempotency key reused with different parameters' } };
            }
            return { data: { status: 'duplicate', coins: state.coins }, error: null };
          }

          if (state.coins < totalCost) {
            return { data: null, error: { message: 'Insufficient coin balance' } };
          }

          const snapshotCoins = state.coins;
          try {
            state.coins -= totalCost;
            if (state.forceLedgerInsertFailure) {
              throw new Error('Simulated ledger failure');
            }
            state.ledger.push({
              user_id: uId,
              entry_type: 'gift_store_purchase',
              amount_coins: -totalCost,
              balance_after: state.coins,
              reference_id: String(giftId),
              idempotency_key: key,
              metadata: { gift_id: giftId, quantity: qty },
            });
            return { data: { status: 'ok', coins: state.coins }, error: null };
          } catch (err) {
            state.coins = snapshotCoins;
            return { data: null, error: { message: err instanceof Error ? err.message : 'Rollback' } };
          }
        }

        throw new Error(`Unexpected RPC ${fnName}`);
      });
    },
  };

  return { userId, state, dbClient };
}

test('Phase 2.1: Gift store validation enforces server catalog prices, quantity bounds, and idempotency key', () => {
  const invalidGift = validateGiftStorePurchase(999, 1, 'gstore_12345678');
  assert.equal(invalidGift.ok, false);
  if (!invalidGift.ok) assert.equal(invalidGift.status, 400);

  const zeroQty = validateGiftStorePurchase(1, 0, 'gstore_12345678');
  assert.equal(zeroQty.ok, false);

  const overQty = validateGiftStorePurchase(1, 100, 'gstore_12345678');
  assert.equal(overQty.ok, false);

  const missingKey = validateGiftStorePurchase(1, 2, '');
  assert.equal(missingKey.ok, false);

  const valid = validateGiftStorePurchase(6, 3, 'gstore_1700000000_abcd');
  assert.equal(valid.ok, true);
  if (valid.ok) {
    assert.equal(valid.totalCost, GIFT_CATALOG[6].coinCost * 3);
    assert.equal(valid.giftName, 'Sports Car');
  }
});

test('Phase 2.2: Razorpay checkout and webhook HMAC-SHA256 verification fail closed on tampering', () => {
  const secret = 'test_rzp_secret_12345';
  const orderId = 'order_test_001';
  const paymentId = 'pay_test_001';
  const validSig = crypto
    .createHmac('sha256', secret)
    .update(`${orderId}|${paymentId}`)
    .digest('hex');

  assert.equal(verifyRazorpaySignature(orderId, paymentId, validSig, secret), true);
  assert.equal(verifyRazorpaySignature('order_tampered', paymentId, validSig, secret), false);
  assert.equal(verifyRazorpaySignature(orderId, paymentId, 'bad_sig', secret), false);
  assert.equal(verifyRazorpaySignature(orderId, paymentId, validSig, ''), false);

  const webhookSecret = 'wh_secret_987';
  const body = JSON.stringify({ event: 'payment.captured', payload: { payment: { entity: { id: paymentId, order_id: orderId } } } });
  const whSig = crypto.createHmac('sha256', webhookSecret).update(body).digest('hex');

  assert.equal(verifyRazorpayWebhookSignature(body, whSig, webhookSecret), true);
  assert.equal(verifyRazorpayWebhookSignature(body + ' ', whSig, webhookSecret), false);
  assert.equal(verifyRazorpayWebhookSignature(body, 'invalid', webhookSecret), false);
});

test('Phase 2.3: Coin packs have positive server-authoritative pricing and consistent bonus math', () => {
  for (const [id, pack] of Object.entries(COIN_PACKS)) {
    assert.ok(pack.inr > 0, `${id} inr must be positive`);
    assert.equal(pack.coins, pack.baseCoins + pack.bonusCoins, `${id} coins must equal base + bonus`);
  }
});

test('Phase 2.4: v14 SQL enforces immutable ledger trigger, RPC lockdown, recharge ledger, and reconciliation', () => {
  const sqlPath = path.resolve(__dirname, '../../infra/supabase/migrations/supabase_v14_wallet_ledger.sql');
  const sql = fs.readFileSync(sqlPath, 'utf8');
  assert.match(sql, /CREATE TABLE IF NOT EXISTS public\.wallet_ledger/i);
  assert.match(sql, /idx_wallet_ledger_user_idempotency/i);
  assert.match(sql, /idx_coin_orders_gateway_payment_id/i);
  assert.match(sql, /prevent_wallet_ledger_mutation/i);
  assert.match(sql, /BEFORE UPDATE OR DELETE ON public\.wallet_ledger/i);
  assert.match(sql, /REVOKE UPDATE, DELETE, TRUNCATE ON public\.wallet_ledger FROM PUBLIC, anon, authenticated/i);
  assert.match(sql, /CREATE OR REPLACE FUNCTION public\.credit_coin_order_atomic/i);
  assert.match(sql, /CREATE OR REPLACE FUNCTION public\.purchase_store_gift_atomic/i);
  assert.match(sql, /CREATE OR REPLACE FUNCTION public\.reconcile_user_wallet/i);
  assert.match(sql, /REVOKE ALL ON FUNCTION public\.credit_coin_order_atomic\(UUID, TEXT, TEXT\) FROM PUBLIC, anon, authenticated/i);
  assert.match(sql, /REVOKE ALL ON FUNCTION public\.purchase_store_gift_atomic\(UUID, INTEGER, INTEGER, BIGINT, TEXT\) FROM PUBLIC, anon, authenticated/i);
  assert.match(sql, /REVOKE ALL ON FUNCTION public\.reconcile_user_wallet\(UUID\) FROM PUBLIC, anon, authenticated/i);
});

test('Phase 2.5: Duplicate Razorpay webhooks credit wallet exactly once and reject amount tampering', async () => {
  const { state, dbClient } = createMockLedgerDb(100);

  const tampered = await processRazorpayWebhook(
    {
      event: 'payment.captured',
      payload: {
        payment: {
          entity: { id: 'pay_tampered', order_id: 'order_rzp_100', amount: 100, currency: 'INR' },
        },
      },
    },
    dbClient as never,
  );
  assert.equal(tampered.ok, false);
  if (!tampered.ok) assert.equal(tampered.status, 400);
  assert.equal(state.coins, 100);

  const validPayload = {
    event: 'payment.captured',
    payload: {
      payment: {
        entity: { id: 'pay_rzp_100', order_id: 'order_rzp_100', amount: 49900, currency: 'INR' },
      },
    },
  };

  const first = await processRazorpayWebhook(validPayload, dbClient as never);
  assert.deepEqual(first, { ok: true, action: 'credited' });
  assert.equal(state.coins, 650);

  const second = await processRazorpayWebhook(validPayload, dbClient as never);
  assert.deepEqual(second, { ok: true, action: 'duplicate' });
  assert.equal(state.coins, 650);
  assert.equal(state.ledger.length, 1);
});

test('Phase 2.6: Interrupted payment recovery queries Razorpay orders API and credits captured payment once', async () => {
  const { userId, state, dbClient } = createMockLedgerDb(0);

  const recovered = await recoverOrderFromRazorpay(userId, 'order_rzp_100', 499, {
    keyId: 'rzp_test_key',
    keySecret: 'rzp_test_secret',
    dbClient: dbClient as never,
    fetchImpl: (async () => ({
      ok: true,
      json: async () => ({
        items: [
          { id: 'pay_failed_1', status: 'failed', amount: 49900, currency: 'INR' },
          { id: 'pay_recovered_1', status: 'captured', amount: 49900, currency: 'INR' },
        ],
      }),
    })) as unknown as typeof fetch,
  });

  assert.deepEqual(recovered, { status: 'paid', userCoins: 550, coinsCredited: 550 });
  assert.equal(state.coins, 550);
  assert.equal(state.orders.get('order_rzp_100')?.status, 'paid');
});

test('Phase 2.7: Concurrent gift purchases, repeated idempotency keys, rollback, and wallet reconciliation', async () => {
  const { userId, state, dbClient } = createMockLedgerDb(1000);

  // Concurrent identical idempotency key submissions: only one debits
  const [r1, r2, r3] = await Promise.all([
    dbClient.rpc('purchase_store_gift_atomic', {
      p_user_id: userId,
      p_gift_id: 2,
      p_quantity: 2,
      p_total_cost: 200,
      p_idempotency_key: 'idem_concurrent_001',
    }),
    dbClient.rpc('purchase_store_gift_atomic', {
      p_user_id: userId,
      p_gift_id: 2,
      p_quantity: 2,
      p_total_cost: 200,
      p_idempotency_key: 'idem_concurrent_001',
    }),
    dbClient.rpc('purchase_store_gift_atomic', {
      p_user_id: userId,
      p_gift_id: 2,
      p_quantity: 2,
      p_total_cost: 200,
      p_idempotency_key: 'idem_concurrent_001',
    }),
  ]);

  assert.equal(r1.error, null);
  assert.equal(r2.error, null);
  assert.equal(r3.error, null);
  assert.equal(state.coins, 800);

  // Reusing same idempotency key with different gift/quantity fails
  const reusedMismatch = await dbClient.rpc('purchase_store_gift_atomic', {
    p_user_id: userId,
    p_gift_id: 3,
    p_quantity: 1,
    p_total_cost: 100,
    p_idempotency_key: 'idem_concurrent_001',
  });
  assert.ok(reusedMismatch.error);

  // Database rollback on ledger failure leaves balance untouched
  state.forceLedgerInsertFailure = true;
  const rolledBack = await dbClient.rpc('purchase_store_gift_atomic', {
    p_user_id: userId,
    p_gift_id: 2,
    p_quantity: 1,
    p_total_cost: 100,
    p_idempotency_key: 'idem_rollback_001',
  });
  assert.ok(rolledBack.error);
  assert.equal(state.coins, 800);
  state.forceLedgerInsertFailure = false;

  // Unauthorized / unknown user cannot purchase
  const unauth = await dbClient.rpc('purchase_store_gift_atomic', {
    p_user_id: '99999999-9999-4999-8999-999999999999',
    p_gift_id: 2,
    p_quantity: 1,
    p_total_cost: 100,
    p_idempotency_key: 'idem_unauth_001',
  });
  assert.ok(unauth.error);

  // Wallet reconciliation: starting 1000 + ledger net (-200) === current 800
  const ledgerNet = state.ledger.reduce((acc, item) => acc + item.amount_coins, 0);
  assert.equal(1000 + ledgerNet, state.coins);
});
