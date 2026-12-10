import path from 'path';
import crypto from 'node:crypto';
import dotenv from 'dotenv';
dotenv.config({ path: path.resolve(__dirname, '../../.env') });
dotenv.config();
import express, { Request, Response } from 'express';
import http from 'http';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { Server } from 'socket.io';
import { AccessToken } from 'livekit-server-sdk';
import { createClient, SupabaseClient } from '@supabase/supabase-js';

interface PKSession {
  roomId: string;
  redScore: number;
  blueScore: number;
  endsAt: number;
  status: 'running' | 'finished';
}

interface AuthUserRecord {
  id: string;
  uid: number;
  identifier: string;
  name: string;
  language: string;
  coins: number;
  points: number;
  wealthLevel: number;
  charmLevel: number;
  vipDaysLeft: number;
  isVanityId: boolean;
}

interface RoomSeat {
  seatNo: number;
  userId: string;
  userName: string;
  avatar: string;
  locked: boolean;
  muted: boolean;
  speaking: boolean;
  coinsEarned: number;
}

interface LudoMatch {
  userId: string;
  bet: number;
  pos: number[];
}

interface CheckoutOrderMeta {
  orderId: string;
  userId: string;
  amountPaise: number;
  inrAmount: number;
  coins: number;
  keyId: string;
  userName: string;
  userPhone?: string;
  userEmail?: string;
}

const allowedOrigins = process.env.CORS_ORIGIN
  ? process.env.CORS_ORIGIN.split(',').map((o) => o.trim()).filter(Boolean)
  : '*';

const app = express();
app.use(helmet({ contentSecurityPolicy: false }));
app.use(cors({ origin: allowedOrigins }));
app.use(express.json({ limit: '100kb' }));

const generalLimiter = rateLimit({
  windowMs: 60_000,
  max: 120,
  standardHeaders: true,
  legacyHeaders: false,
});

const strictLimiter = rateLimit({
  windowMs: 60_000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
});

app.use('/api/', generalLimiter);
app.use(
  ['/api/payments', '/api/payouts', '/api/kyc', '/api/account', '/api/notifications', '/api/games'],
  strictLimiter,
);

const server = http.createServer(app);
const io = new Server(server, { cors: { origin: allowedOrigins } });

const supabaseUrl = process.env.SUPABASE_URL;
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const supabase: SupabaseClient | null =
  supabaseUrl && supabaseKey ? createClient(supabaseUrl, supabaseKey) : null;

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
function isUuid(val?: string | null): val is string {
  return Boolean(val && UUID_REGEX.test(val));
}

const COIN_PACKS: Record<string, { inr: number; coins: number }> = {
  p1: { inr: 49, coins: 500 },
  p2: { inr: 199, coins: 2200 },
  p3: { inr: 499, coins: 5800 },
  p4: { inr: 999, coins: 12000 },
};

const VALID_BETS = new Set([10, 50, 100, 500]);

const GIFT_CATALOG: Record<number, { name: string; coinCost: number; isLucky: boolean; maxMultiplier: number }> = {
  1: { name: 'Rose', coinCost: 10, isLucky: false, maxMultiplier: 1 },
  2: { name: 'Chai Cup', coinCost: 25, isLucky: false, maxMultiplier: 1 },
  3: { name: 'Heart Mic', coinCost: 99, isLucky: false, maxMultiplier: 1 },
  4: { name: 'Lucky Crown', coinCost: 100, isLucky: true, maxMultiplier: 50 },
  5: { name: 'Lucky Diya', coinCost: 250, isLucky: true, maxMultiplier: 25 },
  6: { name: 'Sports Car', coinCost: 2000, isLucky: false, maxMultiplier: 1 },
  7: { name: 'Royal Castle', coinCost: 10000, isLucky: false, maxMultiplier: 1 },
  8: { name: 'Golden Jet', coinCost: 25000, isLucky: false, maxMultiplier: 1 },
};

const GREEDY_TIERS = [
  { label: '2x Food', sliceIndices: [0, 1, 3, 5, 7], multiplier: 2, winChanceBps: 4750 },
  { label: '5x Star', sliceIndices: [4, 6], multiplier: 5, winChanceBps: 1900 },
  { label: '10x Crown', sliceIndices: [2], multiplier: 10, winChanceBps: 950 },
] as const;

const pkSessions = new Map<string, PKSession>();
const usersByIdentifier = new Map<string, AuthUserRecord>();
const roomSeats = new Map<string, RoomSeat[]>();
const roomHostIds = new Map<string, string>();
const ludoMatches = new Map<string, LudoMatch>();
const checkoutOrders = new Map<string, CheckoutOrderMeta>();

async function getAuthUser(req: Request): Promise<{ id: string; email?: string; phone?: string } | null> {
  if (!supabase) return null;
  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!token) return null;
  try {
    const { data, error } = await supabase.auth.getUser(token);
    if (error || !data?.user) return null;
    return {
      id: data.user.id,
      email: data.user.email ?? undefined,
      phone: data.user.phone ?? undefined,
    };
  } catch {
    return null;
  }
}

async function requireAuth(
  req: Request,
  res: Response,
): Promise<{ id: string; email?: string; phone?: string } | null> {
  if (!supabase) {
    res.status(503).json({ error: 'Database auth is not configured on backend' });
    return null;
  }
  const user = await getAuthUser(req);
  if (!user) {
    res.status(401).json({ error: 'Unauthorized: valid Supabase session token required' });
    return null;
  }
  return user;
}

async function sendExpoPush(
  tokens: string[],
  title: string,
  body: string,
  data?: Record<string, unknown>,
) {
  const validTokens = Array.from(new Set(tokens)).filter(
    (t) => t.startsWith('ExponentPushToken[') || t.startsWith('ExpoPushToken['),
  );
  if (validTokens.length === 0) return;

  const messages = validTokens.slice(0, 100).map((to) => ({
    to,
    sound: 'default',
    title,
    body,
    data: data ?? {},
  }));

  try {
    await fetch('https://exp.host/--/api/v2/push/send', {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Accept-Encoding': 'gzip, deflate',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(messages),
    });
  } catch {
    // Non-fatal push delivery error
  }
}

function getOrCreateRoomSeats(roomId: string, seatCount = 12): RoomSeat[] {
  if (!roomSeats.has(roomId)) {
    const initialSeats: RoomSeat[] = Array.from({ length: seatCount }, (_, i) => ({
      seatNo: i + 1,
      userId: '',
      userName: 'Open',
      avatar: '',
      locked: i === seatCount - 1,
      muted: true,
      speaking: false,
      coinsEarned: 0,
    }));
    roomSeats.set(roomId, initialSeats);
  }
  return roomSeats.get(roomId)!;
}

async function hydrateSeatsFromSupabase(roomId: string, seatCount = 12): Promise<RoomSeat[]> {
  const seats = getOrCreateRoomSeats(roomId, seatCount);
  if (!supabase) return seats;
  try {
    const { data } = await supabase
      .from('room_seats')
      .select('seat_no, user_id, user_name, avatar_url, is_locked, is_muted')
      .eq('room_id', roomId);
    if (data && data.length > 0) {
      for (const row of data) {
        const seat = seats.find((s) => s.seatNo === Number(row.seat_no));
        if (!seat) continue;
        seat.userId = row.user_id ? String(row.user_id) : '';
        seat.userName = row.user_name ? String(row.user_name) : seat.userId ? 'Speaker' : 'Open';
        seat.avatar = row.avatar_url ? String(row.avatar_url) : '';
        seat.locked = Boolean(row.is_locked);
        seat.muted = Boolean(row.is_muted);
        seat.speaking = Boolean(seat.userId && !seat.muted);
      }
    }
  } catch {
    // Keep memory state if DB read fails
  }
  return seats;
}

async function persistSeatToSupabase(roomId: string, seat: RoomSeat) {
  if (!supabase) return;
  try {
    await supabase.from('room_seats').upsert({
      room_id: roomId,
      seat_no: seat.seatNo,
      user_id: isUuid(seat.userId) ? seat.userId : null,
      user_name: seat.userId ? seat.userName : null,
      avatar_url: seat.avatar || null,
      is_locked: seat.locked,
      is_muted: seat.muted,
      updated_at: new Date().toISOString(),
    });
  } catch {
    // Demo room IDs not in public.rooms will fail FK cleanly; ignore
  }
}

function mutateRoomSeat(
  roomId: string,
  action: 'take' | 'leave' | 'lock' | 'unlock' | 'mute' | 'unmute',
  seatNo: number,
  user?: { id?: string; name?: string; avatar?: string },
): RoomSeat[] | null {
  const seats = roomSeats.get(roomId);
  if (!seats) return null;
  const seat = seats.find((s) => s.seatNo === seatNo);
  if (!seat) return null;

  if (action === 'take' && user?.id) {
    if (seat.locked) return null;
    // Leave any previous seat occupied by this user in the same room
    for (const other of seats) {
      if (other.seatNo !== seatNo && other.userId === user.id) {
        other.userId = '';
        other.userName = 'Open';
        other.avatar = '';
        other.muted = true;
        other.speaking = false;
        void persistSeatToSupabase(roomId, other);
      }
    }
    seat.userId = user.id;
    seat.userName = user.name || 'Speaker';
    seat.avatar = user.avatar || '';
    seat.muted = false;
    seat.speaking = true;
  } else if (action === 'leave') {
    seat.userId = '';
    seat.userName = 'Open';
    seat.avatar = '';
    seat.muted = true;
    seat.speaking = false;
  } else if (action === 'lock') {
    seat.locked = true;
  } else if (action === 'unlock') {
    seat.locked = false;
  } else if (action === 'mute') {
    seat.muted = true;
    seat.speaking = false;
  } else if (action === 'unmute') {
    seat.muted = false;
    seat.speaking = Boolean(seat.userId);
  }

  void persistSeatToSupabase(roomId, seat);
  return seats;
}

app.get('/health', (_req, res) => {
  res.json({
    ok: true,
    service: 'indigo-backend',
    supabaseConfigured: Boolean(supabase),
    razorpayConfigured: Boolean(process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET),
  });
});

app.post('/api/auth/continue', (req, res) => {
  if (supabase && process.env.ALLOW_LEGACY_AUTH !== 'true') {
    res.status(410).json({ error: 'Legacy auth disabled; use Supabase Phone OTP or Google Sign-In' });
    return;
  }
  const { identifier, method = 'OTP' } = req.body as {
    identifier?: string;
    method?: 'OTP' | 'Google' | 'Apple';
  };
  const normalized = (identifier || '').trim().toLowerCase();
  if (!normalized) {
    res.status(400).json({ error: 'identifier is required' });
    return;
  }

  const existing = usersByIdentifier.get(normalized);
  if (existing) {
    res.json({ isNewUser: false, user: existing });
    return;
  }

  const uid = Math.floor(100000 + Math.random() * 899999);
  const created: AuthUserRecord = {
    id: `user-${uid}`,
    uid,
    identifier: normalized,
    name: method === 'OTP' ? `User_${normalized.slice(-4)}` : `${method}_Host`,
    language: 'Hindi',
    coins: 5000,
    points: 0,
    wealthLevel: 1,
    charmLevel: 1,
    vipDaysLeft: 3,
    isVanityId: false,
  };
  usersByIdentifier.set(normalized, created);
  res.json({ isNewUser: true, user: created });
});

app.post('/api/auth/name', (req, res) => {
  if (supabase && process.env.ALLOW_LEGACY_AUTH !== 'true') {
    res.status(410).json({ error: 'Legacy auth disabled; use Supabase profile update' });
    return;
  }
  const { identifier, name } = req.body as { identifier?: string; name?: string };
  const normalized = (identifier || '').trim().toLowerCase();
  const cleanName = (name || '').trim();
  if (!normalized || !cleanName) {
    res.status(400).json({ error: 'identifier and name are required' });
    return;
  }
  const existing = usersByIdentifier.get(normalized);
  if (!existing) {
    res.status(404).json({ error: 'user not found' });
    return;
  }
  existing.name = cleanName;
  res.json({ user: existing });
});

app.post('/api/livekit/token', async (req, res) => {
  const authUser = await requireAuth(req, res);
  if (!authUser) return;

  const { roomId, userName, canPublish = false } = req.body as {
    roomId: string;
    userId?: string;
    userName?: string;
    canPublish?: boolean;
  };
  if (!roomId) {
    res.status(400).json({ error: 'roomId is required' });
    return;
  }

  const apiKey = process.env.LIVEKIT_API_KEY || (process.env.NODE_ENV === 'production' ? '' : 'devkey');
  const apiSecret =
    process.env.LIVEKIT_API_SECRET || (process.env.NODE_ENV === 'production' ? '' : 'secret');
  if (!apiKey || !apiSecret) {
    res.status(503).json({ error: 'LiveKit credentials are not configured' });
    return;
  }

  const token = new AccessToken(apiKey, apiSecret, {
    identity: authUser.id,
    name: userName || 'Guest',
  });
  token.addGrant({
    roomJoin: true,
    room: roomId,
    canPublish: Boolean(canPublish),
    canSubscribe: true,
  });

  res.json({ token: await token.toJwt() });
});

// Phase 2: Server-Side Game RNG & Atomic Coin Execution
app.post('/api/games/play', async (req, res) => {
  const authUser = await requireAuth(req, res);
  if (!authUser || !supabase) return;

  const {
    game,
    bet,
    pick,
    action = 'play',
    matchId,
    idempotencyKey,
  } = req.body as {
    game?: 'Greedy' | 'Dice' | 'Ludo';
    bet?: number;
    pick?: number | 'Even' | 'Odd';
    action?: 'play' | 'entry' | 'roll';
    matchId?: string;
    idempotencyKey?: string;
  };

  if (!game || !idempotencyKey) {
    res.status(400).json({ error: 'game and idempotencyKey are required' });
    return;
  }

  const safeBet = Number(bet ?? 0);
  if (action !== 'roll' && !VALID_BETS.has(safeBet)) {
    res.status(400).json({ error: 'Invalid bet amount' });
    return;
  }

  if (game === 'Greedy') {
    const tierIdx = Number(pick ?? 0);
    const tier = GREEDY_TIERS[tierIdx];
    if (!tier) {
      res.status(400).json({ error: 'Invalid Greedy tier selection' });
      return;
    }

    const roll = crypto.randomInt(0, 10_000);
    const won = roll < tier.winChanceBps;
    const allIndices = [0, 1, 2, 3, 4, 5, 6, 7];
    const matching = tier.sliceIndices;
    const nonMatching = allIndices.filter((i) => !(matching as readonly number[]).includes(i));
    const pool = won ? matching : nonMatching;
    const landingIdx = pool[crypto.randomInt(0, pool.length)];
    const multiplier = won ? tier.multiplier : 0;

    const { data, error } = await supabase.rpc('play_greedy_game_atomic', {
      p_user_id: authUser.id,
      p_bet: safeBet,
      p_multiplier: multiplier,
      p_idempotency_key: idempotencyKey,
    });

    if (error) {
      res.status(400).json({ error: error.message });
      return;
    }

    const rpcResult = (data || {}) as { coins?: number; payout?: number };
    res.json({
      game: 'Greedy',
      won,
      bet: safeBet,
      multiplier,
      payout: Number(rpcResult.payout ?? (won ? safeBet * multiplier : 0)),
      landingIdx,
      coins: Number(rpcResult.coins ?? 0),
    });
    return;
  }

  if (game === 'Dice') {
    const dicePick = pick === 'Odd' ? 'Odd' : 'Even';
    const rolledFace = crypto.randomInt(1, 7);
    const parity = rolledFace % 2 === 0 ? 'Even' : 'Odd';
    const won = parity === dicePick;
    const payout = won ? Math.floor(safeBet * 1.9) : 0;

    const { data, error } = await supabase.rpc('play_room_game_atomic', {
      p_user_id: authUser.id,
      p_bet: safeBet,
      p_payout: payout,
      p_idempotency_key: idempotencyKey,
    });

    if (error) {
      res.status(400).json({ error: error.message });
      return;
    }

    const rpcResult = (data || {}) as { coins?: number };
    res.json({
      game: 'Dice',
      won,
      bet: safeBet,
      payout,
      rolledFace,
      coins: Number(rpcResult.coins ?? 0),
    });
    return;
  }

  if (game === 'Ludo') {
    const activeMatchId = matchId || `${authUser.id}-default`;
    if (action === 'entry') {
      const { data, error } = await supabase.rpc('play_room_game_atomic', {
        p_user_id: authUser.id,
        p_bet: safeBet,
        p_payout: 0,
        p_idempotency_key: idempotencyKey,
      });
      if (error) {
        res.status(400).json({ error: error.message });
        return;
      }
      ludoMatches.set(activeMatchId, {
        userId: authUser.id,
        bet: safeBet,
        pos: [0, 0, 0, 0],
      });
      const rpcResult = (data || {}) as { coins?: number };
      res.json({
        game: 'Ludo',
        won: false,
        bet: safeBet,
        payout: 0,
        ludoPos: [0, 0, 0, 0],
        ludoActive: true,
        coins: Number(rpcResult.coins ?? 0),
      });
      return;
    }

    const match = ludoMatches.get(activeMatchId);
    if (!match || match.userId !== authUser.id) {
      res.status(404).json({ error: 'No active Ludo match found' });
      return;
    }

    const myRoll = crypto.randomInt(1, 7);
    const nextPos = match.pos.map((pos, idx) => {
      const step = idx === 0 ? myRoll : crypto.randomInt(1, 7);
      return Math.min(20, pos + step);
    });
    match.pos = nextPos;

    const winnerIdx = nextPos.findIndex((p) => p >= 20);
    if (winnerIdx === -1) {
      const { data: userRow } = await supabase
        .from('users')
        .select('coins')
        .eq('id', authUser.id)
        .single();
      res.json({
        game: 'Ludo',
        won: false,
        bet: match.bet,
        payout: 0,
        rolledFace: myRoll,
        ludoPos: nextPos,
        ludoWinnerIdx: -1,
        ludoActive: true,
        coins: Number(userRow?.coins ?? 0),
      });
      return;
    }

    ludoMatches.delete(activeMatchId);
    const won = winnerIdx === 0;
    const payout = won ? Math.floor(match.bet * 3.6) : 0;

    let coins = 0;
    if (won) {
      const { data, error } = await supabase.rpc('play_room_game_atomic', {
        p_user_id: authUser.id,
        p_bet: 0,
        p_payout: payout,
        p_idempotency_key: idempotencyKey,
      });
      if (error) {
        res.status(400).json({ error: error.message });
        return;
      }
      coins = Number(((data || {}) as { coins?: number }).coins ?? 0);
    } else {
      const { data: userRow } = await supabase
        .from('users')
        .select('coins')
        .eq('id', authUser.id)
        .single();
      coins = Number(userRow?.coins ?? 0);
    }

    res.json({
      game: 'Ludo',
      won,
      bet: match.bet,
      payout,
      rolledFace: myRoll,
      ludoPos: nextPos,
      ludoWinnerIdx: winnerIdx,
      ludoActive: false,
      coins,
    });
    return;
  }

  res.status(400).json({ error: 'Unsupported game type' });
});

// Phase 3.1: Razorpay Coin Recharge
app.post('/api/payments/create-order', async (req, res) => {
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

    checkoutOrders.set(orderData.id, {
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

app.get('/api/payments/checkout', (req, res) => {
  const orderId = String(req.query.orderId || '');
  const meta = checkoutOrders.get(orderId);
  if (!meta) {
    res.status(404).send('Order expired or not found.');
    return;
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

app.post('/api/payments/verify', async (req, res) => {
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

  checkoutOrders.delete(razorpay_order_id);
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

// Phase 3.2: Host UPI Payout & KYC
app.post('/api/payouts/request', async (req, res) => {
  const authUser = await requireAuth(req, res);
  if (!authUser || !supabase) return;

  const { upiId } = req.body as { upiId?: string };
  const cleanUpi = (upiId || '').trim();
  if (!/^[a-zA-Z0-9._-]{2,}@[a-zA-Z]{2,}$/.test(cleanUpi)) {
    res.status(400).json({ error: 'Enter a valid UPI ID (e.g. name@okicici)' });
    return;
  }

  const { data: userRow, error: userErr } = await supabase
    .from('users')
    .select('points, kyc_status')
    .eq('id', authUser.id)
    .single();

  if (userErr || !userRow) {
    res.status(404).json({ error: 'User profile not found' });
    return;
  }
  if (String(userRow.kyc_status || 'pending') !== 'verified') {
    res.status(403).json({ error: 'Selfie KYC verification required before UPI payout' });
    return;
  }

  const points = Number(userRow.points ?? 0);
  const inrAmount = Number(((points / 10000) * 80).toFixed(2));
  if (inrAmount < 100 || points < 12500) {
    res.status(400).json({ error: 'Minimum withdrawal is ₹100 (12,500 points)' });
    return;
  }

  const { data, error } = await supabase.rpc('request_payout_atomic', {
    p_user_id: authUser.id,
    p_upi_id: cleanUpi,
    p_points_amount: points,
    p_inr_amount: inrAmount,
  });

  if (error) {
    res.status(400).json({ error: error.message });
    return;
  }

  const result = (data || {}) as { payout_id?: string; points?: number; inr_amount?: number };
  res.json({
    status: 'ok',
    payoutId: String(result.payout_id || ''),
    points: Number(result.points ?? 0),
    inrAmount: Number(result.inr_amount ?? inrAmount),
  });
});

app.post('/api/kyc/verify', async (req, res) => {
  const authUser = await requireAuth(req, res);
  if (!authUser || !supabase) return;

  const targetStatus = process.env.ALLOW_DEV_KYC === 'true' ? 'verified' : 'pending_review';
  const { error } = await supabase
    .from('users')
    .update({ kyc_status: targetStatus })
    .eq('id', authUser.id);

  if (error) {
    res.status(500).json({ error: error.message });
    return;
  }
  res.json({ kycStatus: targetStatus });
});

// Phase 3.3: DPDP Account Deletion
async function handleDeleteAccount(req: Request, res: Response) {
  const authUser = await requireAuth(req, res);
  if (!authUser || !supabase) return;

  try {
    const { error } = await supabase.auth.admin.deleteUser(authUser.id);
    if (error) {
      res.status(500).json({ error: error.message });
      return;
    }
    for (const [matchId, match] of ludoMatches.entries()) {
      if (match.userId === authUser.id) ludoMatches.delete(matchId);
    }
    for (const [roomId, seats] of roomSeats.entries()) {
      let changed = false;
      for (const seat of seats) {
        if (seat.userId === authUser.id) {
          seat.userId = '';
          seat.userName = 'Open';
          seat.avatar = '';
          seat.muted = true;
          seat.speaking = false;
          changed = true;
        }
      }
      if (changed) io.to(roomId).emit('seat:update', seats);
    }
    res.json({ deleted: true });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Account deletion failed' });
  }
}

app.delete('/api/account', (req, res) => {
  void handleDeleteAccount(req, res);
});

app.post('/api/account/delete', (req, res) => {
  void handleDeleteAccount(req, res);
});

// Phase 3.4: Push Notifications (Live Room, DM, PK Invite)
app.post('/api/notifications/room-live', async (req, res) => {
  const authUser = await requireAuth(req, res);
  if (!authUser || !supabase) return;

  const { roomId, title, hostName } = req.body as {
    roomId?: string;
    title?: string;
    hostName?: string;
  };
  if (!roomId || !title) {
    res.status(400).json({ error: 'roomId and title are required' });
    return;
  }

  const safeHost = (hostName || 'A host you follow').trim();
  const [{ data: byIdRows }, { data: byNameRows }] = await Promise.all([
    supabase.from('follows').select('follower_id').eq('target_user_id', authUser.id),
    supabase.from('follows').select('follower_id').eq('target_name', safeHost),
  ]);

  const followerIds = Array.from(
    new Set(
      [...(byIdRows ?? []), ...(byNameRows ?? [])]
        .map((f) => String(f.follower_id))
        .filter((id) => Boolean(id) && id !== authUser.id),
    ),
  );
  if (followerIds.length === 0) {
    res.json({ sent: 0 });
    return;
  }

  const { data: users } = await supabase
    .from('users')
    .select('push_token')
    .in('id', followerIds)
    .not('push_token', 'is', null);

  const tokens = (users ?? []).map((u) => String(u.push_token)).filter(Boolean);
  await sendExpoPush(tokens, `${safeHost} is live now`, title, {
    type: 'room_live',
    roomId,
  });
  res.json({ sent: tokens.length });
});

app.post('/api/notifications/dm', async (req, res) => {
  const authUser = await requireAuth(req, res);
  if (!authUser || !supabase) return;

  const { receiverId, text } = req.body as { receiverId?: string; text?: string };
  if (!isUuid(receiverId) || !text) {
    res.status(400).json({ error: 'Valid receiverId and text are required' });
    return;
  }

  const [{ data: blocked }, { data: senderRow }, { data: receiverRow }] = await Promise.all([
    supabase
      .from('blocked_users')
      .select('blocker_id')
      .eq('blocker_id', receiverId)
      .eq('blocked_id', authUser.id)
      .maybeSingle(),
    supabase.from('users').select('name').eq('id', authUser.id).maybeSingle(),
    supabase.from('users').select('push_token').eq('id', receiverId).maybeSingle(),
  ]);

  if (blocked || !receiverRow?.push_token) {
    res.json({ sent: 0 });
    return;
  }

  const senderName = String(senderRow?.name || 'New message');
  await sendExpoPush([String(receiverRow.push_token)], senderName, text.slice(0, 120), {
    type: 'dm',
    senderId: authUser.id,
  });
  res.json({ sent: 1 });
});

app.post('/api/notifications/pk-invite', async (req, res) => {
  const authUser = await requireAuth(req, res);
  if (!authUser || !supabase) return;

  const { targetUserId, targetName, roomId, roomTitle } = req.body as {
    targetUserId?: string;
    targetName?: string;
    roomId?: string;
    roomTitle?: string;
  };
  if (!roomId) {
    res.status(400).json({ error: 'roomId is required' });
    return;
  }

  const { data: senderRow } = await supabase
    .from('users')
    .select('name')
    .eq('id', authUser.id)
    .maybeSingle();
  const senderName = String(senderRow?.name || 'Host');

  let token: string | null = null;
  if (isUuid(targetUserId)) {
    const { data: targetRow } = await supabase
      .from('users')
      .select('push_token')
      .eq('id', targetUserId)
      .maybeSingle();
    token = targetRow?.push_token ? String(targetRow.push_token) : null;
  } else if (targetName) {
    const { data: targetRow } = await supabase
      .from('users')
      .select('push_token')
      .ilike('name', targetName)
      .limit(1)
      .maybeSingle();
    token = targetRow?.push_token ? String(targetRow.push_token) : null;
  }

  io.to(roomId).emit('pk:invite', {
    roomId,
    fromUserId: authUser.id,
    fromName: senderName,
    targetName: targetName || 'Opponent',
  });

  if (token) {
    await sendExpoPush(
      [token],
      'PK Battle Challenge!',
      `${senderName} invited you to a PK battle in ${roomTitle || roomId}`,
      { type: 'pk_invite', roomId },
    );
  }
  res.json({ sent: token ? 1 : 0 });
});

// Phase 2: Multi-User Socket.io Sync (JWT authenticated when Supabase is configured)
io.use(async (socket, next) => {
  if (!supabase) {
    socket.data.userId = String(socket.handshake.auth?.userId || 'demo-user');
    return next();
  }
  const token =
    typeof socket.handshake.auth?.token === 'string' ? socket.handshake.auth.token.trim() : '';
  if (!token) {
    return next(new Error('Unauthorized: missing Supabase session token'));
  }
  try {
    const { data, error } = await supabase.auth.getUser(token);
    if (error || !data?.user) {
      return next(new Error('Unauthorized: invalid Supabase session token'));
    }
    socket.data.userId = data.user.id;
    return next();
  } catch {
    return next(new Error('Unauthorized'));
  }
});

function isRoomHostOrUnowned(roomId: string, userId: string): boolean {
  const hostId = roomHostIds.get(roomId);
  return !hostId || hostId === userId;
}

io.on('connection', (socket) => {
  const authedUserId = String(socket.data.userId || '');

  socket.on('room:join', async ({ roomId, seatCount = 12 }: { roomId: string; seatCount?: number }) => {
    if (!roomId) return;
    socket.join(roomId);
    if (supabase && !roomHostIds.has(roomId)) {
      const { data: roomRow } = await supabase
        .from('rooms')
        .select('host_id')
        .eq('id', roomId)
        .maybeSingle();
      if (roomRow?.host_id) {
        roomHostIds.set(roomId, String(roomRow.host_id));
      } else if (authedUserId) {
        roomHostIds.set(roomId, authedUserId);
      }
    }
    const seats = await hydrateSeatsFromSupabase(roomId, seatCount);
    socket.emit('room:joined', { roomId, seats });
  });

  // Dedicated Phase 2 seat events + backward-compatible seat:action
  socket.on(
    'seat:join',
    ({
      roomId,
      seatNo,
      user,
    }: {
      roomId: string;
      seatNo: number;
      user?: { id: string; name: string; avatar: string };
    }) => {
      const safeUser = {
        id: authedUserId || user?.id || '',
        name: user?.name || 'Speaker',
        avatar: user?.avatar || '',
      };
      const updated = mutateRoomSeat(roomId, 'take', seatNo, safeUser);
      if (updated) io.to(roomId).emit('seat:update', updated);
    },
  );

  socket.on('seat:leave', ({ roomId, seatNo }: { roomId: string; seatNo: number }) => {
    const seat = roomSeats.get(roomId)?.find((s) => s.seatNo === seatNo);
    if (!seat) return;
    if (seat.userId && seat.userId !== authedUserId && !isRoomHostOrUnowned(roomId, authedUserId)) {
      return;
    }
    const updated = mutateRoomSeat(roomId, 'leave', seatNo);
    if (updated) io.to(roomId).emit('seat:update', updated);
  });

  socket.on(
    'seat:lock',
    ({ roomId, seatNo, locked }: { roomId: string; seatNo: number; locked?: boolean }) => {
      if (!isRoomHostOrUnowned(roomId, authedUserId)) return;
      const seats = roomSeats.get(roomId);
      const seat = seats?.find((s) => s.seatNo === seatNo);
      if (!seat) return;
      const shouldLock = typeof locked === 'boolean' ? locked : !seat.locked;
      const updated = mutateRoomSeat(roomId, shouldLock ? 'lock' : 'unlock', seatNo);
      if (updated) io.to(roomId).emit('seat:update', updated);
    },
  );

  socket.on(
    'seat:mute',
    ({ roomId, seatNo, muted }: { roomId: string; seatNo: number; muted?: boolean }) => {
      const seats = roomSeats.get(roomId);
      const seat = seats?.find((s) => s.seatNo === seatNo);
      if (!seat) return;
      if (seat.userId !== authedUserId && !isRoomHostOrUnowned(roomId, authedUserId)) return;
      const shouldMute = typeof muted === 'boolean' ? muted : !seat.muted;
      const updated = mutateRoomSeat(roomId, shouldMute ? 'mute' : 'unmute', seatNo);
      if (updated) io.to(roomId).emit('seat:update', updated);
    },
  );

  socket.on(
    'seat:action',
    ({
      roomId,
      action,
      seatNo,
      user,
    }: {
      roomId: string;
      action: 'take' | 'leave' | 'lock' | 'unlock' | 'mute' | 'unmute';
      seatNo: number;
      user?: { id: string; name: string; avatar: string };
    }) => {
      const seat = roomSeats.get(roomId)?.find((s) => s.seatNo === seatNo);
      if ((action === 'lock' || action === 'unlock') && !isRoomHostOrUnowned(roomId, authedUserId)) {
        return;
      }
      if (
        (action === 'leave' || action === 'mute' || action === 'unmute') &&
        seat?.userId &&
        seat.userId !== authedUserId &&
        !isRoomHostOrUnowned(roomId, authedUserId)
      ) {
        return;
      }
      const safeUser =
        action === 'take'
          ? { id: authedUserId || user?.id || '', name: user?.name || 'Speaker', avatar: user?.avatar || '' }
          : user;
      const updated = mutateRoomSeat(roomId, action, seatNo, safeUser);
      if (updated) io.to(roomId).emit('seat:update', updated);
    },
  );

  socket.on(
    'chat:message',
    (payload: { roomId: string; user: string; userId?: string; text: string }) => {
      io.to(payload.roomId).emit('chat:message', {
        ...payload,
        userId: authedUserId || payload.userId,
      });
    },
  );

  socket.on(
    'gift:send',
    async (payload: {
      idempotencyKey: string;
      senderId?: string;
      senderName?: string;
      receiverId: string;
      roomId: string;
      giftId: number;
      combo?: number;
      coins?: number;
      luckyBonus?: number;
      multiplier?: number;
    }) => {
      const gift = GIFT_CATALOG[Number(payload.giftId)];
      if (!gift) {
        socket.emit('gift:error', { message: 'Unknown gift selected' });
        return;
      }
      const safeCombo =
        Number.isInteger(payload.combo) && (payload.combo ?? 0) >= 1 && (payload.combo ?? 0) <= 188
          ? Number(payload.combo)
          : 1;
      const authoritativeCoins = gift.coinCost * safeCombo;
      const wonLucky = gift.isLucky && crypto.randomInt(0, 100) >= 65;
      const authoritativeMultiplier = wonLucky
        ? crypto.randomInt(2, gift.maxMultiplier + 1)
        : 1;
      const authoritativeLuckyBonus =
        authoritativeMultiplier > 1
          ? Math.floor(authoritativeCoins * 0.25 * authoritativeMultiplier)
          : 0;
      const effectiveSenderId = authedUserId || payload.senderId || '';

      if (supabase && isUuid(effectiveSenderId)) {
        let resolvedReceiverUuid: string | null = isUuid(payload.receiverId)
          ? payload.receiverId
          : null;

        if (!resolvedReceiverUuid && payload.receiverId && payload.receiverId !== 'all-seats') {
          const { data: targetRow } = await supabase
            .from('users')
            .select('id')
            .ilike('name', payload.receiverId)
            .limit(1)
            .maybeSingle();
          if (targetRow?.id && isUuid(String(targetRow.id))) {
            resolvedReceiverUuid = String(targetRow.id);
          }
        }

        if (resolvedReceiverUuid) {
          const { data, error } = await supabase.rpc('send_gift_atomic', {
            p_idempotency_key: payload.idempotencyKey,
            p_sender_id: effectiveSenderId,
            p_receiver_id: resolvedReceiverUuid,
            p_room_id: payload.roomId,
            p_gift_id: payload.giftId,
            p_coins: authoritativeCoins,
            p_lucky_bonus: authoritativeLuckyBonus,
          });
          if (error) {
            socket.emit('gift:error', { message: error.message });
            return;
          }
          io.to(payload.roomId).emit('gift:received', {
            ...payload,
            senderId: effectiveSenderId,
            coins: authoritativeCoins,
            luckyBonus: authoritativeLuckyBonus,
            multiplier: authoritativeMultiplier,
            ledger: data,
          });
          return;
        }

        // Demo/all-seats recipient: still deduct sender's real coins atomically
        const { error: deductError } = await supabase.rpc('play_room_game_atomic', {
          p_user_id: effectiveSenderId,
          p_bet: authoritativeCoins,
          p_payout: authoritativeLuckyBonus,
          p_idempotency_key: `gift-${payload.idempotencyKey}`,
        });
        if (deductError) {
          socket.emit('gift:error', { message: deductError.message });
          return;
        }
        const hostPoints = Math.floor((authoritativeCoins * 75) / 100);
        io.to(payload.roomId).emit('gift:received', {
          ...payload,
          senderId: effectiveSenderId,
          coins: authoritativeCoins,
          luckyBonus: authoritativeLuckyBonus,
          multiplier: authoritativeMultiplier,
          ledger: { status: 'ok', host_points: hostPoints, lucky_bonus: authoritativeLuckyBonus },
        });
        return;
      }

      const hostPoints = Math.floor((authoritativeCoins * 75) / 100);
      io.to(payload.roomId).emit('gift:received', {
        ...payload,
        senderId: effectiveSenderId,
        coins: authoritativeCoins,
        luckyBonus: authoritativeLuckyBonus,
        multiplier: authoritativeMultiplier,
        ledger: { status: 'ok', host_points: hostPoints, lucky_bonus: authoritativeLuckyBonus },
      });
    },
  );

  socket.on('pk:start', ({ roomId }: { roomId: string }) => {
    if (!isRoomHostOrUnowned(roomId, authedUserId)) return;
    const session: PKSession = {
      roomId,
      redScore: 0,
      blueScore: 0,
      endsAt: Date.now() + 180_000,
      status: 'running',
    };
    pkSessions.set(roomId, session);
    io.to(roomId).emit('pk:update', {
      ...session,
      secondsLeft: 180,
      is2xBuff: false,
    });
  });

  socket.on('pk:invite', (payload: { roomId: string; fromName: string; targetName: string }) => {
    io.to(payload.roomId).emit('pk:invite', payload);
  });

  socket.on('pk:score', ({ roomId, side, delta }: { roomId: string; side: 'red' | 'blue'; delta: number }) => {
    const session = pkSessions.get(roomId);
    if (!session || session.status !== 'running') return;
    const safeDelta = Number(delta);
    if (!Number.isFinite(safeDelta) || safeDelta <= 0 || safeDelta > 500_000) return;
    const secondsLeft = Math.max(0, Math.ceil((session.endsAt - Date.now()) / 1000));
    const is2xBuff = secondsLeft <= 30;
    const appliedDelta = is2xBuff ? Math.floor(safeDelta) * 2 : Math.floor(safeDelta);

    if (side === 'red') session.redScore += appliedDelta;
    else session.blueScore += appliedDelta;

    io.to(roomId).emit('pk:update', {
      ...session,
      secondsLeft,
      is2xBuff,
    });
  });
});

setInterval(() => {
  const now = Date.now();
  for (const [roomId, session] of pkSessions.entries()) {
    if (session.status !== 'running') continue;
    const secondsLeft = Math.max(0, Math.ceil((session.endsAt - now) / 1000));
    if (secondsLeft <= 0) {
      session.status = 'finished';
      const winner =
        session.redScore > session.blueScore
          ? 'red'
          : session.blueScore > session.redScore
            ? 'blue'
            : 'draw';
      io.to(roomId).emit('pk:ended', {
        roomId,
        redScore: session.redScore,
        blueScore: session.blueScore,
        winner,
      });
      pkSessions.delete(roomId);
    } else {
      io.to(roomId).emit('pk:update', {
        ...session,
        secondsLeft,
        is2xBuff: secondsLeft <= 30,
      });
    }
  }
}, 1000);

const PORT = process.env.PORT || 4000;
server.listen(PORT, () => {
  console.log(`Backend listening on port ${PORT}`);
});
