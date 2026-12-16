import { Router } from 'express';
import crypto from 'node:crypto';
import { logger } from '../lib/logger';
import { requireAuth } from '../middleware/auth';
import { supabase } from '../lib/supabase';
import { COIN_PACKS } from '../lib/constants';
import {
  deleteCheckoutOrderRedis,
  getCheckoutOrderRedis,
  setCheckoutOrderRedis,
} from '../services/redis';

const router = Router();

router.post('/create-order', async (req, res) => {
  const authUser = await requireAuth(req, res);
  if (!authUser || !supabase) return;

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

    const { error: insertError } = await supabase.from('coin_orders').insert({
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

    const { data: userRow } = await supabase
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

    const host = req.get('host') || `localhost:${process.env.PORT || 4000}`;
    const proto = req.get('x-forwarded-proto') || req.protocol || 'http';
    const checkoutUrl = `${proto}://${host}/api/payments/checkout?orderId=${encodeURIComponent(orderData.id)}`;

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
  const orderId = String(req.query.orderId || '');
  let meta = await getCheckoutOrderRedis(orderId).catch(() => null);
  if (!meta) {
    if (!supabase) {
      res.status(404).send('Order expired or not found.');
      return;
    }
    const { data: dbOrder } = await supabase
      .from('coin_orders')
      .select('*')
      .eq('gateway_order_id', orderId)
      .eq('status', 'created')
      .maybeSingle();

    if (!dbOrder) {
      res.status(404).send('Order expired or not found.');
      return;
    }

    const { data: userRow } = await supabase
      .from('users')
      .select('name')
      .eq('id', dbOrder.user_id)
      .maybeSingle();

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
      userName: String(userRow?.name || 'Indigo User'),
      userEmail: '',
      userPhone: '',
    };
    await setCheckoutOrderRedis(orderId, meta).catch(() => undefined);
  }

  const safeConfig = JSON.stringify({
    key: meta.keyId,
    amount: meta.amountPaise,
    currency: 'INR',
    name: 'Indigo',
    description: `${meta.coins.toLocaleString()} Indigo Coins`,
    order_id: meta.orderId,
    prefill: {
      name: meta.userName,
      email: meta.userEmail || '',
      contact: meta.userPhone || '',
    },
    theme: { color: '#F5D08A' },
  }).replace(/</g, '\\u003c');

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
  const authUser = await requireAuth(req, res);
  if (!authUser || !supabase) return;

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

  const expectedSig = crypto
    .createHmac('sha256', keySecret)
    .update(`${razorpay_order_id}|${razorpay_payment_id}`)
    .digest('hex');

  const sigBuf = Buffer.from(razorpay_signature);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    res.status(400).json({ error: 'Invalid payment signature' });
    return;
  }

  const { data, error } = await supabase.rpc('credit_coin_order_atomic', {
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

export default router;
