import { Router } from 'express';
import crypto from 'node:crypto';
import { config } from '../config/env';
import { isStrictDeploymentEnv } from '../lib/env';
import { logger } from '../lib/logger';
import { requireAuth } from '../middleware/auth';
import { isMissingDbObjectError, supabase } from '../lib/supabase';
import { RoomDbClient } from '../services/rooms';
import { COIN_PACKS } from '../lib/constants';
import {
  deleteCheckoutOrderRedis,
  getCheckoutOrderRedis,
  setCheckoutOrderRedis,
} from '../services/redis';

const CHECKOUT_TOKEN_TTL_MS = 15 * 60 * 1000;

export function signCheckoutToken(
  orderId: string,
  userId: string,
  expiresAtMs = Date.now() + CHECKOUT_TOKEN_TTL_MS,
  secret = config.checkoutTokenSecret,
): string {
  const effectiveSecret = secret || 'dev-checkout-secret';
  const payload = Buffer.from(JSON.stringify({ o: orderId, u: userId, exp: expiresAtMs }), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', effectiveSecret).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

export function verifyCheckoutToken(
  token: string,
  expectedOrderId: string,
  secret = config.checkoutTokenSecret,
): { orderId: string; userId: string } | null {
  if (!token || !expectedOrderId) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payloadB64, sigB64] = parts;
  if (!payloadB64 || !sigB64) return null;

  const effectiveSecret = secret || (isStrictDeploymentEnv() ? '' : 'dev-checkout-secret');
  if (!effectiveSecret) return null;

  const expectedSig = crypto.createHmac('sha256', effectiveSecret).update(payloadB64).digest('base64url');
  const sigBuf = Buffer.from(sigB64);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as {
      o?: string;
      u?: string;
      exp?: number;
    };
    if (!parsed || parsed.o !== expectedOrderId || !parsed.u || !parsed.exp || Date.now() > parsed.exp) {
      return null;
    }
    return { orderId: parsed.o, userId: parsed.u };
  } catch {
    return null;
  }
}

function buildCanonicalCheckoutUrl(
  reqHost: string | undefined,
  reqProto: string | undefined,
  orderId: string,
  token: string,
): string {
  const query = `orderId=${encodeURIComponent(orderId)}&token=${encodeURIComponent(token)}`;
  if (config.publicBaseUrl) {
    return `${config.publicBaseUrl}/api/payments/checkout?${query}`;
  }
  const safeHost = reqHost && /^[a-zA-Z0-9.-]+(:\d+)?$/.test(reqHost) ? reqHost : `localhost:${config.port}`;
  const safeProto = reqProto === 'https' ? 'https' : 'http';
  return `${safeProto}://${safeHost}/api/payments/checkout?${query}`;
}

export function verifyRazorpaySignature(
  orderId: string,
  paymentId: string,
  signature: string,
  keySecret: string,
): boolean {
  if (!orderId || !paymentId || !signature || !keySecret) return false;
  const expectedSig = crypto
    .createHmac('sha256', keySecret)
    .update(`${orderId}|${paymentId}`)
    .digest('hex');
  const sigBuf = Buffer.from(signature);
  const expBuf = Buffer.from(expectedSig);
  return sigBuf.length === expBuf.length && crypto.timingSafeEqual(sigBuf, expBuf);
}

export function verifyRazorpayWebhookSignature(
  rawBody: string,
  signature: string,
  webhookSecret: string,
): boolean {
  if (!rawBody || !signature || !webhookSecret) return false;
  const expectedSig = crypto
    .createHmac('sha256', webhookSecret)
    .update(rawBody)
    .digest('hex');
  const sigBuf = Buffer.from(signature);
  const expBuf = Buffer.from(expectedSig);
  return sigBuf.length === expBuf.length && crypto.timingSafeEqual(sigBuf, expBuf);
}

export interface PaymentsRouterDeps {
  requireAuthFn?: typeof requireAuth;
  supabaseClient?: RoomDbClient;
}

export function createPaymentsRouter(deps: PaymentsRouterDeps = {}) {
  const router = Router();
  const authFn = deps.requireAuthFn ?? requireAuth;
  const db = deps.supabaseClient !== undefined ? deps.supabaseClient : supabase;

router.get('/packs', async (req, res) => {
  const authUser = await authFn(req, res);
  if (!authUser || !db) return;

  const [{ data: userRow }, { count: paidCount }] = await Promise.all([
    db.from('users').select('coins').eq('id', authUser.id).maybeSingle(),
    db
      .from('coin_orders')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', authUser.id)
      .eq('status', 'paid'),
  ]);

  const packs = Object.entries(COIN_PACKS).map(([id, pack]) => ({
    id,
    inr: pack.inr,
    coins: pack.coins,
    baseCoins: pack.baseCoins,
    bonusCoins: pack.bonusCoins,
    bonusLabel: pack.bonusLabel,
    popular: Boolean(pack.popular),
  }));

  res.json({
    packs,
    firstRechargeEligible: (paidCount ?? 0) === 0,
    currentCoins: Number(userRow?.coins ?? 0),
    gatewayConfigured: Boolean(process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET),
  });
});

router.get('/transactions', async (req, res) => {
  const authUser = await authFn(req, res);
  if (!authUser || !db) return;

  const rawLimit = Number(req.query.limit ?? 40);
  const limit = Number.isFinite(rawLimit) ? Math.min(100, Math.max(1, Math.floor(rawLimit))) : 40;
  const rawOffset = Number(req.query.offset ?? 0);
  const offset = Number.isFinite(rawOffset) && rawOffset > 0 ? Math.floor(rawOffset) : 0;

  const [userRes, ordersRes, payoutsRes, giftsRes, ledgerRes] = await Promise.all([
    db.from('users').select('coins, points').eq('id', authUser.id).maybeSingle(),
    db
      .from('coin_orders')
      .select('id, pack_id, coins, inr_amount, gateway_order_id, status, created_at')
      .eq('user_id', authUser.id)
      .order('created_at', { ascending: false })
      .limit(25),
    db
      .from('payout_requests')
      .select('id, upi_id, inr_amount, points_amount, status, created_at')
      .eq('user_id', authUser.id)
      .order('created_at', { ascending: false })
      .limit(20),
    db
      .from('gift_transactions')
      .select('id, sender_id, receiver_id, coins_spent, points_credited, created_at')
      .or(`sender_id.eq.${authUser.id},receiver_id.eq.${authUser.id}`)
      .order('created_at', { ascending: false })
      .limit(20),
    db
      .from('wallet_ledger')
      .select('id, entry_type, amount_coins, balance_after, reference_id, created_at')
      .eq('user_id', authUser.id)
      .order('created_at', { ascending: false })
      .limit(25),
  ]);

  if (userRes.error) {
    logger.warn('payments', 'transactions_user_read_failed', { error: userRes.error.message });
    res.status(500).json({ error: userRes.error.message || 'Failed to load wallet balance' });
    return;
  }

  const unavailableSources: string[] = [];
  if (ordersRes.error) {
    unavailableSources.push('coin_orders');
    logger.warn('payments', 'transactions_orders_read_failed', { error: ordersRes.error.message });
  }
  if (payoutsRes.error) {
    unavailableSources.push('payout_requests');
    logger.warn('payments', 'transactions_payouts_read_failed', { error: payoutsRes.error.message });
  }
  if (giftsRes.error) {
    unavailableSources.push('gift_transactions');
    logger.warn('payments', 'transactions_gifts_read_failed', { error: giftsRes.error.message });
  }
  if (ledgerRes.error) {
    unavailableSources.push('wallet_ledger');
    if (!isMissingDbObjectError(ledgerRes.error)) {
      logger.warn('payments', 'transactions_ledger_read_failed', { error: ledgerRes.error.message });
    }
  }

  const userRow = userRes.data;
  const orders = ordersRes.error ? [] : ordersRes.data;
  const payouts = payoutsRes.error ? [] : payoutsRes.data;
  const gifts = giftsRes.error ? [] : giftsRes.data;
  const ledger = ledgerRes.error ? [] : ledgerRes.data;

  type TxRow = {
    id: string;
    title: string;
    amount: string;
    kind: 'credit' | 'debit' | 'payout';
    status: 'paid' | 'pending' | 'failed';
    createdAt: string;
    orderId?: string;
  };

  const items: TxRow[] = [];

  for (const o of orders || []) {
    const rawStatus = String(o.status || 'created');
    const status: TxRow['status'] =
      rawStatus === 'paid'
        ? 'paid'
        : rawStatus === 'failed' || rawStatus === 'cancelled' || rawStatus === 'expired'
          ? 'failed'
          : 'pending';
    const titleSuffix =
      rawStatus === 'cancelled'
        ? ' • Cancelled'
        : rawStatus === 'expired'
          ? ' • Expired'
          : '';
    items.push({
      id: `ord-${o.id}`,
      title: `Coin Recharge (₹${Number(o.inr_amount)})${titleSuffix}`,
      amount: `+${Number(o.coins).toLocaleString()} Coins`,
      kind: 'credit',
      status,
      createdAt: String(o.created_at),
      orderId: o.gateway_order_id ? String(o.gateway_order_id) : undefined,
    });
  }

  for (const p of payouts || []) {
    const rawStatus = String(p.status || 'pending');
    const status: TxRow['status'] =
      rawStatus === 'paid' || rawStatus === 'completed'
        ? 'paid'
        : rawStatus === 'rejected' || rawStatus === 'failed'
          ? 'failed'
          : 'pending';
    items.push({
      id: `pay-${p.id}`,
      title: `Host Payout (${String(p.upi_id || 'UPI')})`,
      amount: `₹${Number(p.inr_amount).toFixed(2)}`,
      kind: 'payout',
      status,
      createdAt: String(p.created_at),
    });
  }

  for (const g of gifts || []) {
    const isSender = g.sender_id === authUser.id;
    items.push({
      id: `gift-${g.id}`,
      title: isSender ? 'Room Gift Sent' : 'Gift Earnings',
      amount: isSender
        ? `-${Number(g.coins_spent).toLocaleString()} Coins`
        : `+${Number(g.points_credited).toLocaleString()} Pts`,
      kind: isSender ? 'debit' : 'credit',
      status: 'paid',
      createdAt: String(g.created_at),
    });
  }

  for (const l of ledger || []) {
    if (l.entry_type === 'gift_store_purchase') {
      items.push({
        id: `led-${l.id}`,
        title: 'Gifts Store Purchase',
        amount: `${Number(l.amount_coins).toLocaleString()} Coins`,
        kind: 'debit',
        status: 'paid',
        createdAt: String(l.created_at),
      });
    }
  }

  items.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

  res.json({
    coins: Number(userRow?.coins ?? 0),
    points: Number(userRow?.points ?? 0),
    total: items.length,
    transactions: items.slice(offset, offset + limit),
    ...(unavailableSources.length > 0 ? { partial: true, unavailableSources } : {}),
  });
});

router.get('/order/:orderId/status', async (req, res) => {
  const authUser = await authFn(req, res);
  if (!authUser || !db) return;

  const orderId = String(req.params.orderId || '').trim();
  if (!orderId) {
    res.status(400).json({ error: 'Order ID required' });
    return;
  }

  const [{ data: orderRow, error }, { data: userRow }] = await Promise.all([
    db
      .from('coin_orders')
      .select('id, pack_id, coins, inr_amount, gateway_order_id, status, created_at')
      .eq('gateway_order_id', orderId)
      .eq('user_id', authUser.id)
      .maybeSingle(),
    db.from('users').select('coins').eq('id', authUser.id).maybeSingle(),
  ]);

  if (error || !orderRow) {
    res.status(404).json({ error: 'Order not found' });
    return;
  }

  let currentStatus = String(orderRow.status || 'created');
  let currentUserCoins = Number(userRow?.coins ?? 0);

  if (currentStatus === 'created') {
    const recovered = await recoverOrderFromRazorpay(
      authUser.id,
      orderId,
      Number(orderRow.inr_amount ?? 0),
      { dbClient: db as typeof supabase },
    );
    if (recovered) {
      currentStatus = recovered.status;
      currentUserCoins = recovered.userCoins;
    }
  }

  res.json({
    orderId: String(orderRow.gateway_order_id),
    status: currentStatus,
    coins: Number(orderRow.coins ?? 0),
    inrAmount: Number(orderRow.inr_amount ?? 0),
    userCoins: currentUserCoins,
  });
});

router.post('/create-order', async (req, res) => {
  const authUser = await authFn(req, res);
  if (!authUser || !db) return;

  const { packId } = req.body as { packId?: string };
  const pack = packId ? COIN_PACKS[packId] : undefined;
  if (!pack || !packId) {
    res.status(400).json({ error: 'Invalid coin pack selected' });
    return;
  }

  const keyId = process.env.RAZORPAY_KEY_ID || '';
  const keySecret = process.env.RAZORPAY_KEY_SECRET || '';
  if (!keyId || !keySecret) {
    res.status(503).json({ error: 'Razorpay is not configured on backend' });
    return;
  }

  const amountPaise = pack.inr * 100;
  const authBasic = Buffer.from(`${keyId}:${keySecret}`).toString('base64');

  try {
    const rzRes = await fetch('https://api.razorpay.com/v1/orders', {
      method: 'POST',
      headers: {
        Authorization: `Basic ${authBasic}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        amount: amountPaise,
        currency: 'INR',
        receipt: `ind_${authUser.id.slice(0, 8)}_${Date.now()}`,
        notes: {
          userId: authUser.id,
          packId,
          coins: String(pack.coins),
        },
      }),
    });

    if (!rzRes.ok) {
      const errText = await rzRes.text();
      res.status(502).json({ error: `Razorpay order creation failed: ${errText}` });
      return;
    }

    const orderData = (await rzRes.json()) as { id: string; amount: number; currency: string };

    const { error: insertError } = await db.from('coin_orders').insert({
      user_id: authUser.id,
      pack_id: packId,
      coins: pack.coins,
      inr_amount: pack.inr,
      gateway_order_id: orderData.id,
      status: 'created',
    });

    if (insertError) {
      res.status(500).json({ error: insertError.message });
      return;
    }

    const { data: userRow } = await db
      .from('users')
      .select('name')
      .eq('id', authUser.id)
      .maybeSingle();

    try {
      await setCheckoutOrderRedis(orderData.id, {
        orderId: orderData.id,
        userId: authUser.id,
        amountPaise,
        inrAmount: pack.inr,
        coins: pack.coins,
        keyId,
        userName: String(userRow?.name || 'Indigo User'),
        userEmail: authUser.email,
        userPhone: authUser.phone,
      });
    } catch (cacheErr) {
      logger.warn(
        'payments',
        'redis_cache_order_failed',
        { error: cacheErr instanceof Error ? cacheErr.message : 'unknown' },
        { throttleKey: 'payments:redis_cache_order_failed', throttleMs: 30_000 },
      );
    }

    const checkoutToken = signCheckoutToken(orderData.id, authUser.id);
    const checkoutUrl = buildCanonicalCheckoutUrl(
      req.get('host'),
      req.get('x-forwarded-proto') || req.protocol,
      orderData.id,
      checkoutToken,
    );

    res.json({
      orderId: orderData.id,
      amountPaise,
      currency: orderData.currency || 'INR',
      keyId,
      coins: pack.coins,
      inrAmount: pack.inr,
      checkoutUrl,
      mode: 'razorpay',
    });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Payment order initialization failed',
    });
  }
});

router.get('/checkout', async (req, res) => {
  const orderId = String(req.query.orderId || '').trim();
  const token = String(req.query.token || '').trim();
  const verifiedToken = verifyCheckoutToken(token, orderId);
  if (!verifiedToken) {
    res.status(403).send('Invalid or expired checkout link.');
    return;
  }

  let meta = await getCheckoutOrderRedis(orderId).catch(() => null);
  if (meta && meta.userId !== verifiedToken.userId) {
    res.status(403).send('Checkout session does not match order owner.');
    return;
  }

  if (!meta) {
    if (!db) {
      res.status(404).send('Order expired or not found.');
      return;
    }
    const { data: dbOrder } = await db
      .from('coin_orders')
      .select('gateway_order_id, user_id, inr_amount, coins, status')
      .eq('gateway_order_id', orderId)
      .eq('user_id', verifiedToken.userId)
      .eq('status', 'created')
      .maybeSingle();

    if (!dbOrder) {
      res.status(404).send('Order expired or not found.');
      return;
    }

    const keyId = process.env.RAZORPAY_KEY_ID || '';
    if (!keyId) {
      res.status(503).send('Payment gateway is not configured.');
      return;
    }

    meta = {
      orderId: String(dbOrder.gateway_order_id),
      userId: String(dbOrder.user_id),
      amountPaise: Math.round(Number(dbOrder.inr_amount) * 100),
      inrAmount: Number(dbOrder.inr_amount),
      coins: Number(dbOrder.coins),
      keyId,
      userName: 'Indigo User',
      userEmail: '',
      userPhone: '',
    };
    await setCheckoutOrderRedis(orderId, meta).catch(() => undefined);
  }

  // Never prefill or leak user PII (email/phone/real name) in unauthenticated webview HTML.
  const safeConfig = JSON.stringify({
    key: meta.keyId,
    amount: meta.amountPaise,
    currency: 'INR',
    name: 'Indigo',
    description: `${meta.coins.toLocaleString()} Indigo Coins`,
    order_id: meta.orderId,
    prefill: {
      name: 'Indigo User',
    },
    theme: { color: '#F5D08A' },
  }).replace(/</g, '\\u003c');

  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.send(`<!DOCTYPE html>
<html>
<head>
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Indigo Checkout</title>
  <script src="https://checkout.razorpay.com/v1/checkout.js"></script>
  <style>
    body { margin:0; background:#05060A; color:#F8FAFC; font-family:system-ui,-apple-system,sans-serif; display:flex; align-items:center; justify-content:center; min-height:100vh; }
    .card { text-align:center; padding:24px; background:#11131D; border-radius:20px; border:1px solid rgba(255,255,255,0.08); max-width:340px; width:90%; }
    button { margin-top:16px; background:#F5D08A; color:#05060A; border:0; padding:12px 22px; border-radius:999px; font-weight:800; font-size:14px; cursor:pointer; }
  </style>
</head>
<body>
  <div class="card">
    <h2>Indigo Coin Recharge</h2>
    <p>${meta.coins.toLocaleString()} Coins • ₹${meta.inrAmount}</p>
    <button id="payBtn">Open UPI / Card Checkout</button>
  </div>
  <script>
    var cfg = ${safeConfig};
    cfg.handler = function(response) {
      var q = 'razorpay_order_id=' + encodeURIComponent(response.razorpay_order_id)
        + '&razorpay_payment_id=' + encodeURIComponent(response.razorpay_payment_id)
        + '&razorpay_signature=' + encodeURIComponent(response.razorpay_signature);
      window.location.href = 'indigo://payment/callback?' + q;
    };
    cfg.modal = {
      ondismiss: function() {
        window.location.href = 'indigo://payment/callback?cancelled=1';
      }
    };
    function openRz() {
      var rzp = new Razorpay(cfg);
      rzp.open();
    }
    document.getElementById('payBtn').addEventListener('click', openRz);
    window.onload = openRz;
  </script>
</body>
</html>`);
});

router.post('/verify', async (req, res) => {
  const authUser = await authFn(req, res);
  if (!authUser || !db) return;

  const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = req.body as {
    razorpay_order_id?: string;
    razorpay_payment_id?: string;
    razorpay_signature?: string;
  };

  if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
    res.status(400).json({ error: 'Missing Razorpay payment signature parameters' });
    return;
  }

  const keySecret = process.env.RAZORPAY_KEY_SECRET || '';
  if (!keySecret) {
    res.status(503).json({ error: 'Razorpay is not configured on backend' });
    return;
  }

  if (!verifyRazorpaySignature(razorpay_order_id, razorpay_payment_id, razorpay_signature, keySecret)) {
    res.status(400).json({ error: 'Invalid payment signature' });
    return;
  }

  const { data, error } = await (db as any).rpc('credit_coin_order_atomic', {
    p_user_id: authUser.id,
    p_gateway_order_id: razorpay_order_id,
    p_gateway_payment_id: razorpay_payment_id,
  });

  if (error) {
    res.status(400).json({ error: error.message });
    return;
  }

  await deleteCheckoutOrderRedis(razorpay_order_id).catch(() => undefined);
  const result = (data || {}) as {
    status?: string;
    coins_credited?: number;
    inr_amount?: number;
    coins?: number;
  };
  res.json({
    status: result.status || 'ok',
    coinsCredited: Number(result.coins_credited ?? 0),
    inrAmount: Number(result.inr_amount ?? 0),
    coins: Number(result.coins ?? 0),
  });
});

router.post('/webhook', async (req, res) => {
  if (!db) {
    res.status(503).json({ error: 'Database unavailable' });
    return;
  }

  const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET || '';
  if (!webhookSecret) {
    res.status(503).json({ error: 'Webhook secret not configured' });
    return;
  }

  const signature = String(req.headers['x-razorpay-signature'] || '');
  const rawBody =
    typeof (req as { rawBody?: unknown }).rawBody === 'string'
      ? String((req as { rawBody?: string }).rawBody)
      : typeof req.body === 'string'
        ? req.body
        : '';
  if (!rawBody || !verifyRazorpayWebhookSignature(rawBody, signature, webhookSecret)) {
    res.status(400).json({ error: 'Invalid webhook signature' });
    return;
  }

  const payloadObj =
    req.body && typeof req.body === 'object' ? (req.body as Record<string, any>) : {};
  const entityObj =
    payloadObj?.payload?.payment?.entity ||
    payloadObj?.payload?.order?.entity ||
    payloadObj?.payload?.payout?.entity;
  const eventId =
    payloadObj?.event && entityObj?.id ? `${String(payloadObj.event)}_${String(entityObj.id)}` : '';

  let webhookEventsReady = true;
  if (eventId) {
    const { data: existingEvent, error: evLookupErr } = await db
      .from('webhook_events')
      .select('id, status')
      .eq('event_id', eventId)
      .maybeSingle();

    if (evLookupErr) {
      webhookEventsReady = !isMissingDbObjectError(evLookupErr);
      logger.warn('payments', 'webhook_events_lookup_failed', {
        eventId,
        error: evLookupErr.message,
      }, { throttleKey: 'payments:webhook_events', throttleMs: 60_000 });
    } else if (existingEvent?.status === 'completed') {
      res.json({ ok: true, action: 'duplicate' });
      return;
    } else if (!existingEvent) {
      const { error: evInsertErr } = await db
        .from('webhook_events')
        .insert({
          provider: 'razorpay',
          event_id: eventId,
          status: 'processing',
          payload: payloadObj,
        });
      if (evInsertErr) {
        webhookEventsReady = !isMissingDbObjectError(evInsertErr);
      }
    }
  }

  const result = await processRazorpayWebhook(req.body, db as typeof supabase);
  if (eventId && webhookEventsReady) {
    await db
      .from('webhook_events')
      .update({
        status: result.ok ? 'completed' : 'failed',
        updated_at: new Date().toISOString(),
      })
      .eq('event_id', eventId)
      .then(undefined, () => undefined);
  }
  if (!result.ok) {
    res.status(result.status).json({ error: result.error });
    return;
  }

  res.json({ ok: true, action: result.action });
});

  return router;
}

export type WebhookProcessResult =
  | { ok: true; action: 'credited' | 'duplicate' | 'failed_marked' | 'expired_marked' | 'ignored' }
  | { ok: false; status: number; error: string };

export async function processRazorpayWebhook(
  payloadBody: unknown,
  dbClient = supabase,
): Promise<WebhookProcessResult> {
  if (!dbClient) {
    return { ok: false, status: 503, error: 'Database unavailable' };
  }

  const body = (payloadBody && typeof payloadBody === 'object' ? payloadBody : {}) as {
    event?: string;
    payload?: {
      payment?: {
        entity?: {
          id?: string;
          order_id?: string;
          amount?: number;
          currency?: string;
          status?: string;
        };
      };
      order?: {
        entity?: {
          id?: string;
        };
      };
    };
  };

  const event = String(body.event || '');
  const paymentEntity = body.payload?.payment?.entity;
  const gatewayOrderId = String(paymentEntity?.order_id || body.payload?.order?.entity?.id || '');
  const gatewayPaymentId = String(paymentEntity?.id || '');

  if ((event === 'payment.captured' || event === 'order.paid') && gatewayOrderId && gatewayPaymentId) {
    const { data: orderRow, error: orderErr } = await dbClient
      .from('coin_orders')
      .select('user_id, inr_amount, status')
      .eq('gateway_order_id', gatewayOrderId)
      .maybeSingle();

    if (orderErr) {
      return { ok: false, status: 500, error: orderErr.message };
    }
    if (!orderRow?.user_id) {
      return { ok: true, action: 'ignored' };
    }

    const expectedPaise = Math.round(Number(orderRow.inr_amount ?? 0) * 100);
    const paidAmount = Number(paymentEntity?.amount ?? 0);
    const paidCurrency = String(paymentEntity?.currency || 'INR');
    if (expectedPaise <= 0 || paidAmount !== expectedPaise || paidCurrency !== 'INR') {
      logger.warn('payments', 'webhook_amount_mismatch', {
        gatewayOrderId,
        expectedPaise,
        paidAmount,
        paidCurrency,
      });
      return { ok: false, status: 400, error: 'Webhook amount or currency mismatch' };
    }

    const { data, error: rpcErr } = await dbClient.rpc('credit_coin_order_atomic', {
      p_user_id: String(orderRow.user_id),
      p_gateway_order_id: gatewayOrderId,
      p_gateway_payment_id: gatewayPaymentId,
    });
    if (rpcErr) {
      return { ok: false, status: 500, error: rpcErr.message };
    }
    await deleteCheckoutOrderRedis(gatewayOrderId).catch(() => undefined);
    const rpcStatus = String((data as { status?: string } | null)?.status || 'ok');
    return { ok: true, action: rpcStatus === 'duplicate' ? 'duplicate' : 'credited' };
  }

  if (event === 'payment.failed' && gatewayOrderId) {
    await dbClient
      .from('coin_orders')
      .update({ status: 'failed' })
      .eq('gateway_order_id', gatewayOrderId)
      .eq('status', 'created');
    return { ok: true, action: 'failed_marked' };
  }

  if (event === 'order.expired' && gatewayOrderId) {
    await dbClient
      .from('coin_orders')
      .update({ status: 'expired' })
      .eq('gateway_order_id', gatewayOrderId)
      .eq('status', 'created');
    return { ok: true, action: 'expired_marked' };
  }

  return { ok: true, action: 'ignored' };
}

export async function recoverOrderFromRazorpay(
  userId: string,
  gatewayOrderId: string,
  inrAmount: number,
  options?: {
    keyId?: string;
    keySecret?: string;
    fetchImpl?: typeof fetch;
    dbClient?: typeof supabase;
  },
): Promise<{ status: 'paid'; userCoins: number; coinsCredited: number } | null> {
  const keyId = options?.keyId ?? process.env.RAZORPAY_KEY_ID ?? '';
  const keySecret = options?.keySecret ?? process.env.RAZORPAY_KEY_SECRET ?? '';
  const dbClient = options?.dbClient ?? supabase;
  const fetchFn = options?.fetchImpl ?? fetch;

  if (!keyId || !keySecret || !dbClient) return null;

  try {
    const authBasic = Buffer.from(`${keyId}:${keySecret}`).toString('base64');
    const rzRes = await fetchFn(
      `https://api.razorpay.com/v1/orders/${encodeURIComponent(gatewayOrderId)}/payments`,
      {
        method: 'GET',
        headers: { Authorization: `Basic ${authBasic}` },
      },
    );
    if (!rzRes.ok) return null;

    const payload = (await rzRes.json()) as {
      items?: Array<{ id?: string; status?: string; amount?: number; currency?: string }>;
    };
    const expectedPaise = Math.round(inrAmount * 100);
    const captured = (payload.items || []).find(
      (p) =>
        p.status === 'captured' &&
        Number(p.amount) === expectedPaise &&
        String(p.currency || 'INR') === 'INR' &&
        Boolean(p.id),
    );
    if (!captured?.id) return null;

    const { data, error } = await dbClient.rpc('credit_coin_order_atomic', {
      p_user_id: userId,
      p_gateway_order_id: gatewayOrderId,
      p_gateway_payment_id: captured.id,
    });
    if (error) return null;

    await deleteCheckoutOrderRedis(gatewayOrderId).catch(() => undefined);
    const result = (data || {}) as { coins?: number; coins_credited?: number };
    return {
      status: 'paid',
      userCoins: Number(result.coins ?? 0),
      coinsCredited: Number(result.coins_credited ?? 0),
    };
  } catch {
    return null;
  }
}

export default createPaymentsRouter();
