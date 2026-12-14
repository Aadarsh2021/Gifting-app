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
import Redis from 'ioredis';

const redisUrl = process.env.REDIS_URL || 'redis://127.0.0.1:6379';
const redis = new Redis(redisUrl, {
  lazyConnect: true,
  maxRetriesPerRequest: 1,
  retryStrategy: () => null,
});

let isRedisConnected = false;
redis.on('connect', () => {
  isRedisConnected = true;
  console.log('[Redis] Connected to Redis instance');
});
redis.on('error', (err) => {
  isRedisConnected = false;
  console.warn('[Redis] Connection warning (using in-memory fallback):', err.message);
});
void redis.connect().catch(() => undefined);

interface PKSession {
  roomId: string;
  mode?: 'voice' | 'video' | 'fourway';
  opponentName?: string;
  redScore: number;
  blueScore: number;
  fourWayScores: [number, number, number, number];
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

// ═══════════════════════════════════════════════════
// GAMES DISABLED — v1 launch scope
// Re-enable in future sprint: mini-games + external provider
// Affected endpoints: /api/games/ticker, /api/games/play,
//   /api/games/provider/catalog, /api/games/provider/launch,
//   /api/games/provider/callback
// Affected socket events: room:game:bet, room:game:state,
//   room:game:result, room:game:balance
// Affected memory state: roomGamesByRoom, ludoMatches
// DB tables left intact: game_provider_sessions,
//   game_provider_transactions, greedy_game_ledger
// ═══════════════════════════════════════════════════
/*
interface LudoMatch {
  userId: string;
  bet: number;
  pos: number[];
}
*/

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
  ['/api/payments', '/api/payouts', '/api/kyc', '/api/account', '/api/notifications', '/api/games', '/api/economy'],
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

const VIP_TIERS: Record<number, { cost: number; days: number }> = {
  1: { cost: 499, days: 30 },
  2: { cost: 999, days: 30 },
  3: { cost: 1999, days: 30 },
  4: { cost: 3499, days: 30 },
  5: { cost: 5999, days: 30 },
  6: { cost: 9999, days: 30 },
  7: { cost: 14999, days: 30 },
};

const VANITY_ID_PRICES: Record<number, number> = {
  7777: 999,
  1001: 1499,
  8888: 2499,
  9999: 3499,
  107: 4999,
};
const VANITY_PRICE = 999;

const WARDROBE_ITEMS: Record<string, Record<string, number>> = {
  frame: {
    gold: 0,
    neon: 0,
    royal: 499,
    emerald: 799,
  },
  ride: {
    'Neon Sports Car': 0,
    'Royal Carriage': 899,
    'Cyber Superbike': 1299,
    'Golden Jet': 2499,
  },
  chat_bubble: {
    default: 0,
    gold: 299,
    neon: 499,
    rose: 699,
  },
  mic_wave: {
    aurora: 0,
    solar: 399,
    neon: 599,
    crimson: 899,
  },
};

const CP_RING_PRICES: Record<string, number> = {
  'Silver Promise': 199,
  'Velvet Diamond': 999,
  'Eternal Crown': 2999,
};
const CP_PRICE = 199;

const REFERRAL_BONUS = 250;

/* GAMES DISABLED — v1 launch scope
const VALID_BETS = new Set([10, 50, 100, 500, 1000]);
*/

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

let giftsCatalogSeeded = false;
async function ensureGiftsCatalogSeeded(force = false): Promise<string | null> {
  if (!supabase) return 'Supabase service client not configured';
  if (giftsCatalogSeeded && !force) return null;
  try {
    const rows = Object.entries(GIFT_CATALOG).map(([id, g]) => ({
      id: Number(id),
      name: g.name,
      coin_cost: g.coinCost,
      is_lucky: g.isLucky,
      max_multiplier: g.maxMultiplier,
    }));
    const { error } = await supabase.from('gifts').upsert(rows, { onConflict: 'id' });
    if (!error) {
      giftsCatalogSeeded = true;
      console.log(`[gifts-seed] Synced ${rows.length} gifts in public.gifts`);
      return null;
    }
    console.warn('[gifts-seed] upsert failed:', error.message);
    return error.message;
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.warn('[gifts-seed] error:', msg);
    return msg;
  }
}

/* GAMES DISABLED — v1 launch scope
const GREEDY_TIERS = [
  { label: '2x Food', sliceIndices: [0, 1, 3, 5, 7], multiplier: 2, winChanceBps: 4750 },
  { label: '5x Star', sliceIndices: [4, 6], multiplier: 5, winChanceBps: 1900 },
  { label: '10x Crown', sliceIndices: [2], multiplier: 10, winChanceBps: 950 },
] as const;
*/

const pkSessions = new Map<string, PKSession>();

async function savePkSessionToDb(session: PKSession) {
  if (!supabase) return;
  try {
    await supabase.from('pk_sessions').upsert({
      room_id: session.roomId,
      mode: session.mode || 'voice',
      opponent_name: session.opponentName || 'Opponent',
      red_score: session.redScore,
      blue_score: session.blueScore,
      four_way_scores: session.fourWayScores,
      ends_at: new Date(session.endsAt).toISOString(),
      status: session.status,
      updated_at: new Date().toISOString(),
    });
  } catch (err) {
    console.error('[PK DB Sync] Failed to save PK:', err);
  }
}

async function loadPkSessionsFromDb() {
  console.log('[PK Recovery] Checking database for active PKs...');
  if (!supabase) return;
  try {
    const { data, error } = await supabase
      .from('pk_sessions')
      .select('*')
      .eq('status', 'running');

    if (error) {
      console.error('[PK Recovery] Failed to load PKs:', error);
      return;
    }
    if (!data) return;

    const now = Date.now();
    for (const row of data) {
      const endsAt = new Date(row.ends_at).getTime();
      if (endsAt <= now) {
        void supabase.from('pk_sessions').delete().eq('room_id', row.room_id);
        continue;
      }

      const session: PKSession = {
        roomId: row.room_id,
        mode: row.mode as any,
        opponentName: row.opponent_name,
        redScore: row.red_score,
        blueScore: row.blue_score,
        fourWayScores: row.four_way_scores as [number, number, number, number],
        endsAt,
        status: 'running',
      };
      pkSessions.set(session.roomId, session);
      console.log(`[PK Recovery] Restored PK for room: ${session.roomId}`);
    }
  } catch (error) {
    console.error('[PK Recovery] Failed to load PKs:', error);
  }
}

const usersByIdentifier = new Map<string, AuthUserRecord>();
const roomSeats = new Map<string, RoomSeat[]>();
const roomHostIds = new Map<string, string>();
const checkoutOrders = new Map<string, CheckoutOrderMeta>();
/* GAMES DISABLED — v1 launch scope
const ludoMatches = new Map<string, LudoMatch>();
const recentGameTicker: {
  id: string;
  text: string;
  won: boolean;
  multiplier?: number;
  game: string;
  at: number;
}[] = [];

async function pushGameTicker(params: {
  userId: string;
  game: 'Greedy' | 'Dice' | 'Ludo';
  bet: number;
  payout: number;
  multiplier?: number;
  won: boolean;
}) {
  let playerName = 'Player';
  if (supabase && params.userId) {
    try {
      const { data } = await supabase
        .from('users')
        .select('name')
        .eq('id', params.userId)
        .maybeSingle();
      if (data?.name) playerName = String(data.name);
    } catch {
      // ignore name lookup failure
    }
  }
  const entry = {
    id: `gt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    text: params.won
      ? `${playerName} won +${params.payout}c (${params.game}${params.multiplier ? ` ${params.multiplier}x` : ''})`
      : `${playerName} bet ${params.bet}c on ${params.game}`,
    won: params.won,
    multiplier: params.multiplier,
    game: params.game,
    at: Date.now(),
  };
  recentGameTicker.unshift(entry);
  if (recentGameTicker.length > 15) recentGameTicker.length = 15;
  io.emit('game:ticker', entry);
}
*/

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
    if (seat.userId && seat.userId !== user.id) {
      return null;
    }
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

/*
// ═══════════════════════════════════════════════════
// GAMES DISABLED — v1 launch scope
// Re-enable in future sprint: mini-games + external provider
// Affected endpoints: /api/games/ticker, /api/games/play,
//   /api/games/provider/catalog, /api/games/provider/launch,
//   /api/games/provider/callback
// ═══════════════════════════════════════════════════
// Phase 2: Server-Side Game RNG & Atomic Coin Execution
app.get('/api/games/ticker', (_req, res) => {
  res.json({ items: recentGameTicker });
});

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
    const finalPayout = Number(rpcResult.payout ?? (won ? safeBet * multiplier : 0));
    void pushGameTicker({
      userId: authUser.id,
      game: 'Greedy',
      bet: safeBet,
      payout: finalPayout,
      multiplier: won ? tier.multiplier : undefined,
      won,
    });
    res.json({
      game: 'Greedy',
      won,
      bet: safeBet,
      multiplier,
      payout: finalPayout,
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
    void pushGameTicker({
      userId: authUser.id,
      game: 'Dice',
      bet: safeBet,
      payout,
      multiplier: won ? 1.9 : undefined,
      won,
    });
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

    const LUDO_GOAL = 57;
    const SAFE_TRACK_INDICES = new Set([0, 8, 13, 21, 26, 34, 39, 47]);
    const toTrackIdx = (pIdx: number, pos: number) =>
      pos >= 1 && pos <= 51 ? (pos - 1 + pIdx * 13) % 52 : -1;

    const myRoll = crypto.randomInt(1, 7);
    const nextPos = [...match.pos];
    let capturedName: string | undefined;

    for (let idx = 0; idx < nextPos.length; idx += 1) {
      const step = idx === 0 ? myRoll : crypto.randomInt(1, 7);
      const candidate = nextPos[idx] + step;
      if (candidate <= LUDO_GOAL) {
        nextPos[idx] = candidate;
      }
      const landedTrack = toTrackIdx(idx, nextPos[idx]);
      if (landedTrack !== -1 && !SAFE_TRACK_INDICES.has(landedTrack)) {
        for (let other = 0; other < nextPos.length; other += 1) {
          if (other !== idx && toTrackIdx(other, nextPos[other]) === landedTrack) {
            nextPos[other] = 0;
            if (idx === 0) capturedName = ['You', 'Kabir', 'Riya', 'Simran'][other];
          }
        }
      }
    }
    match.pos = nextPos;

    const winnerIdx = nextPos.findIndex((p) => p >= LUDO_GOAL);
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
        capturedName,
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

// --- Real Game Provider Feed (generic WebView/iframe + signed callbacks) ---
// This integrates an external game provider while keeping Indigo coins/points ledger authoritative.
const GAME_PROVIDER_NAME = (process.env.GAME_PROVIDER_NAME || 'ExternalProvider').trim();
const GAME_PROVIDER_LAUNCH_URL = (process.env.GAME_PROVIDER_LAUNCH_URL || '').trim();
const GAME_PROVIDER_SECRET = (process.env.GAME_PROVIDER_SECRET || '').trim();
const GAME_PROVIDER_CALLBACK_IPS = (process.env.GAME_PROVIDER_CALLBACK_IPS || '')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);

type ProviderLaunchBody = {
  roomId?: string;
  gameCode?: string;
  mode?: 'real' | 'demo';
  userName?: string;
  returnUrl?: string;
};

function signGamePayload(payload: string): string {
  return crypto.createHmac('sha256', GAME_PROVIDER_SECRET).update(payload).digest('hex');
}

function verifyGameSignature(payload: string, signature?: string | null): boolean {
  if (!GAME_PROVIDER_SECRET || !signature) return false;
  const expected = signGamePayload(payload);
  try {
    const a = Buffer.from(expected, 'hex');
    const b = Buffer.from(String(signature).trim(), 'hex');
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

function getClientIp(req: Request): string {
  const xf = (req.headers['x-forwarded-for'] as string | undefined)?.split(',')[0]?.trim();
  return xf || req.socket.remoteAddress || '';
}

function isProviderIpAllowed(req: Request): boolean {
  if (GAME_PROVIDER_CALLBACK_IPS.length === 0) return true; // dev-friendly; set allowlist in prod
  const ip = getClientIp(req);
  return GAME_PROVIDER_CALLBACK_IPS.some((allowed) => ip === allowed || ip.endsWith(allowed));
}

function buildProviderLaunchUrl(base: string, params: Record<string, string>): string {
  const sep = base.includes('?') ? '&' : '?';
  const qs = Object.entries(params)
    .filter(([, v]) => v !== undefined && v !== null && v !== '')
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`)
    .join('&');
  return qs ? `${base}${sep}${qs}` : base;
}

app.get('/api/games/provider/catalog', async (_req, res) => {
  res.json({
    provider: GAME_PROVIDER_NAME,
    configured: Boolean(GAME_PROVIDER_LAUNCH_URL && GAME_PROVIDER_SECRET),
    mode: 'webview',
    currency: 'COINS',
    games: [
      { code: 'ludo', name: 'Ludo Real', format: 'webview' },
      { code: 'greedy', name: 'Greedy Real', format: 'webview' },
      { code: 'dice', name: 'Dice Real', format: 'webview' },
    ],
    note:
      'Provider runs the game; Indigo wallet is authoritative. Configure GAME_PROVIDER_LAUNCH_URL/SECRET and a signed callback.',
  });
});

app.post('/api/games/provider/launch', async (req, res) => {
  const authUser = await requireAuth(req, res);
  if (!authUser || !supabase) return;
  if (!GAME_PROVIDER_LAUNCH_URL || !GAME_PROVIDER_SECRET) {
    res.status(503).json({
      error: 'Game provider not configured',
      required: ['GAME_PROVIDER_LAUNCH_URL', 'GAME_PROVIDER_SECRET'],
    });
    return;
  }

  const { roomId, gameCode = 'ludo', mode = 'real', userName, returnUrl } = (req.body || {}) as ProviderLaunchBody;
  const safeGame = String(gameCode || 'ludo').toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 32) || 'ludo';
  const safeMode = mode === 'demo' ? 'demo' : 'real';
  const sessionId = crypto.randomUUID();
  const ts = Date.now().toString();

  const { data: userRow } = await supabase
    .from('users')
    .select('name, coins, points')
    .eq('id', authUser.id)
    .maybeSingle();
  const balanceCoins = Number(userRow?.coins ?? 0);
  const displayName = (userName || (userRow?.name as string) || 'Player').toString().slice(0, 40);

  const payload = `${sessionId}.${authUser.id}.${safeGame}.${ts}`;
  const signature = signGamePayload(payload);

  const launchUrl = buildProviderLaunchUrl(GAME_PROVIDER_LAUNCH_URL, {
    sessionId,
    userId: authUser.id,
    userName: displayName,
    roomId: roomId ? String(roomId) : '',
    game: safeGame,
    mode: safeMode,
    currency: 'COINS',
    balance: String(balanceCoins),
    ts,
    signature,
    returnUrl: returnUrl ? String(returnUrl) : '',
  });

  const { error: insErr } = await supabase.from('game_provider_sessions').insert({
    id: sessionId,
    provider: GAME_PROVIDER_NAME,
    user_id: authUser.id,
    room_id: roomId ? String(roomId) : null,
    game_code: safeGame,
    mode: safeMode,
    currency: 'COINS',
    status: 'created',
    launch_url: launchUrl,
  });
  if (insErr) {
    // Table may not exist yet; still return signed launch URL so integration can be tested.
    console.warn('[game-provider] session insert failed:', insErr.message);
  }

  res.json({
    provider: GAME_PROVIDER_NAME,
    sessionId,
    gameCode: safeGame,
    mode: safeMode,
    launchUrl,
    signature,
    expiresInSec: 300,
  });
});

// Provider -> Indigo wallet callback (signed, idempotent).
// Expected body: { providerTxId, sessionId, userId, txType: 'debit'|'credit'|'rollback', amount, gameCode?, roomId?, signature }
// signature = HMAC_SHA256(secret, ${providerTxId}....)
app.post('/api/games/provider/callback', async (req, res) => {
  if (!supabase) {
    res.status(503).json({ error: 'Database not configured' });
    return;
  }
  if (!GAME_PROVIDER_SECRET) {
    res.status(503).json({ error: 'GAME_PROVIDER_SECRET not configured' });
    return;
  }
  if (!isProviderIpAllowed(req)) {
    res.status(403).json({ error: 'Callback IP not allowed' });
    return;
  }

  const body = (req.body || {}) as {
    provider?: string;
    providerTxId?: string;
    sessionId?: string;
    userId?: string;
    txType?: 'debit' | 'credit' | 'rollback';
    amount?: number;
    gameCode?: string;
    roomId?: string;
    signature?: string;
  };

  const provider = String(body.provider || GAME_PROVIDER_NAME).slice(0, 64);
  const providerTxId = String(body.providerTxId || '').slice(0, 128);
  const sessionId = body.sessionId ? String(body.sessionId) : null;
  const userId = String(body.userId || '');
  const txType = body.txType;
  const amount = Math.floor(Number(body.amount ?? 0));
  const gameCode = body.gameCode ? String(body.gameCode).slice(0, 32) : null;
  const roomId = body.roomId ? String(body.roomId).slice(0, 128) : null;

  if (!providerTxId || !isUuid(userId) || !txType || !['debit', 'credit', 'rollback'].includes(txType)) {
    res.status(400).json({ error: 'providerTxId, userId, txType required' });
    return;
  }
  if (!Number.isFinite(amount) || amount < 0 || amount > 10_000_000) {
    res.status(400).json({ error: 'Invalid amount' });
    return;
  }

  const sigPayload = `${providerTxId}.${sessionId || ''}.${userId}.${txType}.${amount}`;
  const sigHeader = (req.headers['x-provider-signature'] as string | undefined) || body.signature;
  if (!verifyGameSignature(sigPayload, sigHeader)) {
    res.status(401).json({ error: 'Invalid signature' });
    return;
  }

  const { data, error } = await supabase.rpc('settle_game_provider_tx_atomic', {
    p_provider: provider,
    p_provider_tx_id: providerTxId,
    p_user_id: userId,
    p_session_id: sessionId && isUuid(sessionId) ? sessionId : null,
    p_room_id: roomId,
    p_game_code: gameCode,
    p_tx_type: txType,
    p_amount: amount,
    p_raw_payload: body as unknown as Record<string, unknown>,
  });

  if (error) {
    res.status(400).json({ error: error.message });
    return;
  }

  const result = (data || {}) as { status?: string; coins?: number; delta?: number; reason?: string };
  if (result.status === 'applied' && typeof result.coins === 'number') {
    io.to(`user:${userId}`).emit('room:game:balance', { coins: result.coins, delta: result.delta ?? 0 });
    if (roomId) {
      io.to(roomId).emit('game:provider:settled', {
        provider,
        userId,
        txType,
        amount,
        coins: result.coins,
        gameCode,
      });
    }
  }

  res.json({ ok: true, ...result });
});
*/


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

app.get('/api/payments/checkout', async (req, res) => {
  const orderId = String(req.query.orderId || '');
  let meta = checkoutOrders.get(orderId);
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
    checkoutOrders.set(orderId, meta);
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

// ─── Economy (server-authoritative) ───
app.post('/api/economy/vip/purchase', async (req, res) => {
  const authUser = await requireAuth(req, res);
  if (!authUser || !supabase) return;

  const { tier, days } = req.body as { tier?: number; days?: number };
  const tierNum = Number(tier);
  const daysNum = Number(days);
  const tierConfig = VIP_TIERS[tierNum];
  if (!tierConfig || !Number.isInteger(tierNum) || !Number.isInteger(daysNum)) {
    res.status(400).json({ error: 'Invalid VIP tier or duration' });
    return;
  }
  if (daysNum !== tierConfig.days) {
    res.status(400).json({ error: 'Invalid VIP duration for selected tier' });
    return;
  }
  const cost = tierConfig.cost;

  const { error } = await supabase.rpc('purchase_vip_atomic', {
    p_user_id: authUser.id,
    p_tier: tierNum,
    p_cost: cost,
    p_days: daysNum,
  });
  if (error) {
    res.status(400).json({ error: error.message });
    return;
  }

  const { data: userRow, error: userErr } = await supabase
    .from('users')
    .select('coins, vip_tier, vip_expires_at')
    .eq('id', authUser.id)
    .single();
  if (userErr || !userRow) {
    res.status(500).json({ error: 'VIP purchased but failed to load updated balance' });
    return;
  }

  res.json({
    status: 'success',
    coins: Number(userRow.coins ?? 0),
    vip_tier: Number(userRow.vip_tier ?? tierNum),
    vip_expires_at: userRow.vip_expires_at,
  });
});

app.post('/api/economy/vanity/claim', async (req, res) => {
  const authUser = await requireAuth(req, res);
  if (!authUser || !supabase) return;

  const { vanityUid } = req.body as { vanityUid?: string | number };
  const vanityUidNum = Number(vanityUid);
  if (!Number.isFinite(vanityUidNum) || !Number.isInteger(vanityUidNum) || vanityUidNum < 100000) {
    res.status(400).json({ error: 'Invalid vanity UID' });
    return;
  }

  const cost = VANITY_ID_PRICES[vanityUidNum] ?? VANITY_PRICE;
  const { error } = await supabase.rpc('claim_vanity_id_atomic', {
    p_user_id: authUser.id,
    p_uid: vanityUidNum,
    p_cost: cost,
  });
  if (error) {
    res.status(400).json({ error: error.message });
    return;
  }

  const { data: userRow, error: userErr } = await supabase
    .from('users')
    .select('coins, uid, is_vanity_id')
    .eq('id', authUser.id)
    .single();
  if (userErr || !userRow) {
    res.status(500).json({ error: 'Vanity claimed but failed to load updated balance' });
    return;
  }

  res.json({
    status: 'success',
    coins: Number(userRow.coins ?? 0),
    uid: Number(userRow.uid ?? vanityUidNum),
    is_vanity_id: Boolean(userRow.is_vanity_id),
  });
});

app.post('/api/economy/wardrobe/equip', async (req, res) => {
  const authUser = await requireAuth(req, res);
  if (!authUser || !supabase) return;

  const { itemType, itemKey, isUnlock } = req.body as {
    itemType?: 'frame' | 'ride' | 'chat_bubble' | 'mic_wave';
    itemKey?: string;
    isUnlock?: boolean;
  };

  const allowedTypes = new Set(['frame', 'ride', 'chat_bubble', 'mic_wave']);
  if (!itemType || !allowedTypes.has(itemType)) {
    res.status(400).json({ error: 'Invalid item type' });
    return;
  }
  if (typeof itemKey !== 'string' || !itemKey.trim()) {
    res.status(400).json({ error: 'Invalid item key' });
    return;
  }

  const typeCatalog = WARDROBE_ITEMS[itemType];
  if (!typeCatalog || !(itemKey in typeCatalog)) {
    res.status(400).json({ error: 'Unknown wardrobe item' });
    return;
  }

  const cost = isUnlock ? Number(typeCatalog[itemKey] ?? 0) : 0;
  const { error } = await supabase.rpc('equip_wardrobe_item_atomic', {
    p_user_id: authUser.id,
    p_item_type: itemType,
    p_item_key: itemKey,
    p_cost: cost,
  });
  if (error) {
    res.status(400).json({ error: error.message });
    return;
  }

  const { data: userRow, error: userErr } = await supabase
    .from('users')
    .select('coins')
    .eq('id', authUser.id)
    .single();
  if (userErr || !userRow) {
    res.status(500).json({ error: 'Wardrobe updated but failed to load updated balance' });
    return;
  }

  res.json({
    status: 'success',
    coins: Number(userRow.coins ?? 0),
    equipped: itemKey,
    itemType,
  });
});

app.post('/api/economy/cp/create', async (req, res) => {
  const authUser = await requireAuth(req, res);
  if (!authUser || !supabase) return;

  const { partnerId, partnerName, ringName } = req.body as {
    partnerId?: string;
    partnerName?: string;
    ringName?: string;
  };

  if (typeof partnerId !== 'string' || !isUuid(partnerId)) {
    res.status(400).json({ error: 'Invalid partner' });
    return;
  }
  if (partnerId === authUser.id) {
    res.status(400).json({ error: 'Cannot create a CP bond with yourself' });
    return;
  }
  const cleanRingName = typeof ringName === 'string' && ringName.trim() ? ringName.trim() : 'CP Bond';
  const cost = CP_RING_PRICES[cleanRingName] ?? CP_PRICE;
  void partnerName;

  const { error } = await supabase.rpc('create_cp_bond_atomic', {
    p_user_id: authUser.id,
    p_partner_id: partnerId,
    p_ring_name: cleanRingName,
    p_cost: cost,
  });
  if (error) {
    res.status(400).json({ error: error.message });
    return;
  }

  const { data: userRow, error: userErr } = await supabase
    .from('users')
    .select('coins')
    .eq('id', authUser.id)
    .single();
  if (userErr || !userRow) {
    res.status(500).json({ error: 'CP bond created but failed to load updated balance' });
    return;
  }

  res.json({
    status: 'success',
    coins: Number(userRow.coins ?? 0),
    cp: { partnerId, ringName: cleanRingName, level: 1 },
  });
});

app.post('/api/economy/referral/redeem', async (req, res) => {
  const authUser = await requireAuth(req, res);
  if (!authUser || !supabase) return;

  const { code } = req.body as { code?: string };
  const cleanCode = typeof code === 'string' ? code.trim().toUpperCase() : '';
  if (cleanCode.length < 4) {
    res.status(400).json({ error: 'Invalid referral code' });
    return;
  }

  const { error } = await supabase.rpc('redeem_referral_atomic', {
    p_user_id: authUser.id,
    p_code: cleanCode,
    p_bonus: REFERRAL_BONUS,
  });
  if (error) {
    res.status(400).json({ error: error.message });
    return;
  }

  const { data: userRow, error: userErr } = await supabase
    .from('users')
    .select('coins')
    .eq('id', authUser.id)
    .single();
  if (userErr || !userRow) {
    res.status(500).json({ error: 'Referral redeemed but failed to load updated balance' });
    return;
  }

  res.json({
    status: 'success',
    coins: Number(userRow.coins ?? 0),
    bonus: REFERRAL_BONUS,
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
    /* GAMES DISABLED — v1 launch scope
    for (const [matchId, match] of ludoMatches.entries()) {
      if (match.userId === authUser.id) ludoMatches.delete(matchId);
    }
    */
    for (const [roomId, seats] of roomSeats.entries()) {
      let changed = false;
      for (const seat of seats) {
        if (seat.userId === authUser.id) {
          seat.userId = '';
          seat.userName = 'Open';
          seat.avatar = '';
          seat.muted = true;
          seat.speaking = false;
          void persistSeatToSupabase(roomId, seat);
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

// Daily Check-in & Tasks Rewards (server-authoritative)
const DAILY_TASK_CATALOG = [
  { id: 'join_room', title: 'Join a Live Party Room', reward: 30, target: 1 },
  { id: 'send_gift', title: 'Send Any Virtual Gift', reward: 50, target: 1 },
  { id: 'post_moment', title: 'Share a Moment or Voice Note', reward: 40, target: 1 },
] as const;

const todayIsoDate = () => new Date().toISOString().slice(0, 10);

app.get('/api/rewards/status', async (req, res) => {
  const authUser = await requireAuth(req, res);
  if (!authUser || !supabase) return;

  const { data: userRow, error } = await supabase
    .from('users')
    .select('check_in_streak, last_check_in, daily_tasks_state')
    .eq('id', authUser.id)
    .maybeSingle();

  if (error) {
    res.status(500).json({ error: error.message });
    return;
  }

  const today = todayIsoDate();
  const lastCheckIn = userRow?.last_check_in ? String(userRow.last_check_in).slice(0, 10) : null;
  const checkedInToday = lastCheckIn === today;
  const streak = Number(userRow?.check_in_streak ?? 0);
  const rawState = (userRow?.daily_tasks_state || {}) as Record<string, string>;

  const tasks = DAILY_TASK_CATALOG.map((task) => ({
    ...task,
    claimedToday: rawState[task.id] === today,
  }));

  res.json({
    checkInStreak: streak,
    checkedInToday,
    tasks,
  });
});

app.post('/api/rewards/checkin', async (req, res) => {
  const authUser = await requireAuth(req, res);
  if (!authUser || !supabase) return;

  const { data: userRow, error } = await supabase
    .from('users')
    .select('coins, check_in_streak, last_check_in')
    .eq('id', authUser.id)
    .maybeSingle();

  if (error || !userRow) {
    res.status(404).json({ error: error?.message || 'User not found' });
    return;
  }

  const today = todayIsoDate();
  const lastCheckIn = userRow.last_check_in ? String(userRow.last_check_in).slice(0, 10) : null;
  if (lastCheckIn === today) {
    res.status(400).json({ error: 'Already checked in today' });
    return;
  }

  const yesterday = new Date(Date.now() - 86_400_000).toISOString().slice(0, 10);
  const prevStreak = lastCheckIn === yesterday ? Number(userRow.check_in_streak ?? 0) : 0;
  const nextStreak = prevStreak >= 7 ? 1 : prevStreak + 1;
  const reward = nextStreak === 7 ? 500 : 50 * nextStreak;
  const newCoins = Number(userRow.coins ?? 0) + reward;

  const { error: updateError } = await supabase
    .from('users')
    .update({
      coins: newCoins,
      check_in_streak: nextStreak,
      last_check_in: today,
    })
    .eq('id', authUser.id);

  if (updateError) {
    res.status(500).json({ error: updateError.message });
    return;
  }

  res.json({
    reward,
    checkInStreak: nextStreak,
    checkedInToday: true,
    coins: newCoins,
  });
});

app.post('/api/rewards/task', async (req, res) => {
  const authUser = await requireAuth(req, res);
  if (!authUser || !supabase) return;

  const { taskId } = req.body as { taskId?: string };
  const task = DAILY_TASK_CATALOG.find((item) => item.id === taskId);
  if (!task) {
    res.status(400).json({ error: 'Invalid taskId' });
    return;
  }

  const { data: userRow, error } = await supabase
    .from('users')
    .select('coins, daily_tasks_state')
    .eq('id', authUser.id)
    .maybeSingle();

  if (error || !userRow) {
    res.status(404).json({ error: error?.message || 'User not found' });
    return;
  }

  const today = todayIsoDate();
  const state = { ...((userRow.daily_tasks_state || {}) as Record<string, string>) };
  if (state[task.id] === today) {
    res.status(400).json({ error: 'Task reward already claimed today' });
    return;
  }

  state[task.id] = today;
  const newCoins = Number(userRow.coins ?? 0) + task.reward;
  const { error: updateError } = await supabase
    .from('users')
    .update({
      coins: newCoins,
      daily_tasks_state: state,
    })
    .eq('id', authUser.id);

  if (updateError) {
    res.status(500).json({ error: updateError.message });
    return;
  }

  res.json({
    taskId: task.id,
    reward: task.reward,
    coins: newCoins,
  });
});

// Dedicated Leaderboard Endpoint (Top Hosts, Top Gifters, Top Families)
app.get('/api/leaderboard', async (req, res) => {
  if (!supabase) {
    res.json({ topHosts: [], topGifters: [], topFamilies: [] });
    return;
  }

  const period = req.query.period === 'weekly' ? 'weekly' : 'daily';
  const sinceIso = new Date(Date.now() - (period === 'weekly' ? 7 : 1) * 86_400_000).toISOString();

  const [{ data: usersRows }, { data: giftRows }] = await Promise.all([
    supabase
      .from('users')
      .select('id, uid, name, avatar_url, wealth_xp, charm_xp, vip_expires_at')
      .order('charm_xp', { ascending: false })
      .limit(50),
    supabase
      .from('gift_transactions')
      .select('sender_id, receiver_id, coins_spent, created_at')
      .gte('created_at', sinceIso)
      .limit(500),
  ]);

  const userById = new Map<string, { id: string; uid: number; name: string; avatar: string; wealthXp: number; charmXp: number; isVip: boolean }>();
  for (const row of usersRows || []) {
    const vipExp = row.vip_expires_at ? new Date(String(row.vip_expires_at)).getTime() : 0;
    userById.set(String(row.id), {
      id: String(row.id),
      uid: Number(row.uid ?? 100000),
      name: String(row.name || 'Creator'),
      avatar: String(row.avatar_url || ''),
      wealthXp: Number(row.wealth_xp ?? 0),
      charmXp: Number(row.charm_xp ?? 0),
      isVip: vipExp > Date.now(),
    });
  }

  const hostScores = new Map<string, number>();
  const gifterScores = new Map<string, number>();
  for (const tx of giftRows || []) {
    const coins = Number(tx.coins_spent ?? 0);
    if (tx.receiver_id) {
      const rId = String(tx.receiver_id);
      hostScores.set(rId, (hostScores.get(rId) || 0) + coins);
    }
    if (tx.sender_id) {
      const sId = String(tx.sender_id);
      gifterScores.set(sId, (gifterScores.get(sId) || 0) + coins);
    }
  }

  const topHosts = Array.from(userById.values())
    .map((u) => ({ ...u, score: hostScores.get(u.id) ?? u.charmXp }))
    .sort((a, b) => b.score - a.score)
    .slice(0, 20);

  const topGifters = Array.from(userById.values())
    .map((u) => ({ ...u, score: gifterScores.get(u.id) ?? u.wealthXp }))
    .sort((a, b) => b.score - a.score)
    .slice(0, 20);

  res.json({
    period,
    topHosts,
    topGifters,
    topFamilies: [],
  });
});

// Host Earnings & Live Stats Summary
app.get('/api/host/stats', async (req, res) => {
  const authUser = await requireAuth(req, res);
  if (!authUser || !supabase) return;

  const todayStartIso = new Date(new Date().setHours(0, 0, 0, 0)).toISOString();
  const [{ data: userRow }, { data: allGifts }, { data: roomsRows }] = await Promise.all([
    supabase
      .from('users')
      .select('points, charm_xp, host_live_seconds')
      .eq('id', authUser.id)
      .maybeSingle(),
    supabase
      .from('gift_transactions')
      .select('sender_id, coins_spent, created_at')
      .eq('receiver_id', authUser.id)
      .order('created_at', { ascending: false })
      .limit(300),
    supabase
      .from('rooms')
      .select('id, title, is_live, listeners_count')
      .eq('host_id', authUser.id),
  ]);

  let todayCoinsReceived = 0;
  let totalCoinsReceived = 0;
  const supporterMap = new Map<string, number>();

  for (const row of allGifts || []) {
    const coins = Number(row.coins_spent ?? 0);
    totalCoinsReceived += coins;
    if (row.created_at && String(row.created_at) >= todayStartIso) {
      todayCoinsReceived += coins;
    }
    if (row.sender_id) {
      const sId = String(row.sender_id);
      supporterMap.set(sId, (supporterMap.get(sId) || 0) + coins);
    }
  }

  const totalLiveSeconds = Number(userRow?.host_live_seconds ?? 0);
  const points = Number(userRow?.points ?? 0);
  const estimatedInr = Number(((points / 10000) * 80).toFixed(2));

  res.json({
    points,
    estimatedInr,
    charmXp: Number(userRow?.charm_xp ?? 0),
    totalLiveMinutes: Math.floor(totalLiveSeconds / 60),
    todayDiamonds: Math.floor(todayCoinsReceived * 0.75),
    totalDiamonds: Math.floor(totalCoinsReceived * 0.75),
    totalGiftsCount: (allGifts || []).length,
    activeRoomsCount: (roomsRows || []).filter((r) => r.is_live).length,
    totalRoomsHosted: (roomsRows || []).length,
  });
});

app.post('/api/host/heartbeat', async (req, res) => {
  const authUser = await requireAuth(req, res);
  if (!authUser || !supabase) return;

  const { data: userRow } = await supabase
    .from('users')
    .select('host_live_seconds')
    .eq('id', authUser.id)
    .maybeSingle();

  const nextSeconds = Number(userRow?.host_live_seconds ?? 0) + 30;
  await supabase
    .from('users')
    .update({ host_live_seconds: nextSeconds })
    .eq('id', authUser.id);

  res.json({ totalLiveMinutes: Math.floor(nextSeconds / 60) });
});

app.post('/api/rooms/end-my-live', async (req, res) => {
  const authUser = await requireAuth(req, res);
  if (!authUser) return;
  await endHostLiveRooms(authUser.id);
  res.json({ ok: true });
});

interface MicRequestItem {
  userId: string;
  userName: string;
  avatar: string;
  requestedAt: number;
}

/* GAMES DISABLED — v1 launch scope
interface RoomGameBet {
  userId: string;
  userName: string;
  optionId: number;
  amount: number;
}

interface RoomGameRound {
  roomId: string;
  gameType: 'greedy' | 'dice';
  roundId: string;
  endsAt: number;
  bets: RoomGameBet[];
  status: 'betting' | 'resolved';
}
*/

const micRequestsByRoom = new Map<string, MicRequestItem[]>();
const roomThemesByRoom = new Map<string, string>();

async function getSeatsRedis(roomId: string): Promise<RoomSeat[] | null> {
  if (isRedisConnected) {
    try {
      const data = await redis.get(`seats:${roomId}`);
      if (data) return JSON.parse(data) as RoomSeat[];
    } catch {}
  }
  return roomSeats.get(roomId) || null;
}

async function setSeatsRedis(roomId: string, seats: RoomSeat[]): Promise<void> {
  roomSeats.set(roomId, seats);
  if (isRedisConnected) {
    try {
      await redis.set(`seats:${roomId}`, JSON.stringify(seats), 'EX', 86400);
    } catch {}
  }
}

async function getThemeRedis(roomId: string): Promise<string> {
  if (isRedisConnected) {
    try {
      const data = await redis.get(`theme:${roomId}`);
      if (data) return data;
    } catch {}
  }
  return roomThemesByRoom.get(roomId) || 'Obsidian';
}

async function setThemeRedis(roomId: string, themeId: string): Promise<void> {
  roomThemesByRoom.set(roomId, themeId);
  if (isRedisConnected) {
    try {
      await redis.set(`theme:${roomId}`, themeId, 'EX', 86400);
    } catch {}
  }
}

async function getMicQRedis(roomId: string): Promise<MicRequestItem[]> {
  if (isRedisConnected) {
    try {
      const data = await redis.get(`micq:${roomId}`);
      if (data) return JSON.parse(data) as MicRequestItem[];
    } catch {}
  }
  return micRequestsByRoom.get(roomId) || [];
}

async function setMicQRedis(roomId: string, queue: MicRequestItem[]): Promise<void> {
  micRequestsByRoom.set(roomId, queue);
  if (isRedisConnected) {
    try {
      await redis.set(`micq:${roomId}`, JSON.stringify(queue), 'EX', 86400);
    } catch {}
  }
}

async function getCheckoutOrderRedis(orderId: string): Promise<CheckoutOrderMeta | null> {
  if (isRedisConnected) {
    try {
      const data = await redis.get(`checkout:${orderId}`);
      if (data) return JSON.parse(data) as CheckoutOrderMeta;
    } catch {}
  }
  return checkoutOrders.get(orderId) || null;
}

async function setCheckoutOrderRedis(orderId: string, order: CheckoutOrderMeta): Promise<void> {
  checkoutOrders.set(orderId, order);
  if (isRedisConnected) {
    try {
      await redis.set(`checkout:${orderId}`, JSON.stringify(order), 'EX', 3600);
    } catch {}
  }
}

async function deleteRoomRedis(roomId: string): Promise<void> {
  roomHostIds.delete(roomId);
  roomSeats.delete(roomId);
  pkSessions.delete(roomId);
  micRequestsByRoom.delete(roomId);
  roomThemesByRoom.delete(roomId);
  if (isRedisConnected) {
    try {
      await redis.del(`seats:${roomId}`, `theme:${roomId}`, `micq:${roomId}`);
    } catch {}
  }
}

interface RateBucket {
  tokens: number;
  lastRefill: number;
  max: number;
  refillRate: number;
}

function checkRateLimit(bucket: RateBucket): boolean {
  const now = Date.now();
  const elapsed = (now - bucket.lastRefill) / 1000;
  bucket.tokens = Math.min(bucket.max, bucket.tokens + elapsed * bucket.refillRate);
  bucket.lastRefill = now;
  if (bucket.tokens >= 1) {
    bucket.tokens -= 1;
    return true;
  }
  return false;
}
/* GAMES DISABLED — v1 launch scope
const roomGamesByRoom = new Map<string, RoomGameRound>();

const GREEDY_OPTIONS = [
  { id: 0, label: '2x Food', mult: 2, weightBps: 4750 },
  { id: 1, label: '5x Star', mult: 5, weightBps: 1900 },
  { id: 2, label: '10x Crown', mult: 10, weightBps: 950 },
];

const DICE_OPTIONS = [
  { id: 1, label: 'Even (2,4,6)', mult: 1.9, weightBps: 5000 },
  { id: 2, label: 'Odd (1,3,5)', mult: 1.9, weightBps: 5000 },
];

function pickWeightedOption<T extends { weightBps: number }>(catalog: readonly T[]): T {
  const totalWeight = catalog.reduce((sum, item) => sum + item.weightBps, 0);
  let roll = crypto.randomInt(0, totalWeight);
  for (const item of catalog) {
    if (roll < item.weightBps) return item;
    roll -= item.weightBps;
  }
  return catalog[0];
}
*/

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

const pendingHostDisconnectTimers = new Map<string, NodeJS.Timeout>();

async function endHostLiveRooms(hostUserId: string): Promise<void> {
  if (!hostUserId) return;
  const endedRoomIds = new Set<string>();

  for (const [roomId, hId] of roomHostIds.entries()) {
    if (hId === hostUserId) {
      endedRoomIds.add(roomId);
    }
  }

  if (supabase) {
    try {
      const { data: liveRooms } = await supabase
        .from('rooms')
        .select('id')
        .eq('host_id', hostUserId)
        .eq('is_live', true);
      for (const row of liveRooms || []) {
        if (row?.id) endedRoomIds.add(String(row.id));
      }
      await supabase
        .from('rooms')
        .update({ is_live: false })
        .eq('host_id', hostUserId)
        .eq('is_live', true);
    } catch {
      // Ignore transient Supabase cleanup errors
    }
  }

  for (const roomId of endedRoomIds) {
    void deleteRoomRedis(roomId);
    if (supabase) {
      void supabase
        .from('room_seats')
        .update({ user_id: null, user_name: null, avatar_url: null, is_muted: true })
        .eq('room_id', roomId)
        .then(() => undefined, () => undefined);
    }
    io.to(roomId).emit('room:ended', { roomId });
  }
}

io.on('connection', (socket) => {
  const authedUserId = String(socket.data.userId || '');
  const chatBucket: RateBucket = { tokens: 3, lastRefill: Date.now(), max: 3, refillRate: 3 };
  const giftBucket: RateBucket = { tokens: 10, lastRefill: Date.now(), max: 10, refillRate: 10 };
  const seatBucket: RateBucket = { tokens: 10, lastRefill: Date.now(), max: 10, refillRate: 10 };
  if (authedUserId) {
    socket.join(`user:${authedUserId}`);
    const existingTimer = pendingHostDisconnectTimers.get(authedUserId);
    if (existingTimer) {
      clearTimeout(existingTimer);
      pendingHostDisconnectTimers.delete(authedUserId);
    }
  }

  const emitRoomListeners = (roomId: string) => {
    const count = io.sockets.adapter.rooms.get(roomId)?.size ?? 0;
    io.to(roomId).emit('room:listeners', { roomId, count });
    if (supabase) {
      void supabase
        .from('rooms')
        .update({ listeners_count: count })
        .eq('id', roomId)
        .then(() => undefined, () => undefined);
    }
    return count;
  };

  const leaveRoomAndCleanup = (roomId: string) => {
    const seats = roomSeats.get(roomId);
    if (seats && authedUserId) {
      let changed = false;
      for (const seat of seats) {
        if (seat.userId === authedUserId) {
          seat.userId = '';
          seat.userName = 'Open';
          seat.avatar = '';
          seat.muted = true;
          seat.speaking = false;
          void persistSeatToSupabase(roomId, seat);
          changed = true;
        }
      }
      if (changed) {
        io.to(roomId).emit('seat:update', seats);
      }
    }
    socket.leave(roomId);
    emitRoomListeners(roomId);
  };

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
    const activePk = pkSessions.get(roomId);
    const listeners = emitRoomListeners(roomId);
    socket.emit('room:joined', {
      roomId,
      seats,
      listeners,
      themeId: roomThemesByRoom.get(roomId) || 'midnight',
      micQueue: micRequestsByRoom.get(roomId) || [],
      roomGame: null,
      pk:
        activePk && activePk.status === 'running'
          ? {
              ...activePk,
              secondsLeft: Math.max(0, Math.ceil((activePk.endsAt - Date.now()) / 1000)),
              is2xBuff: Math.ceil((activePk.endsAt - Date.now()) / 1000) <= 30,
            }
          : null,
    });
  });

  socket.on('room:leave', ({ roomId }: { roomId: string }) => {
    if (!roomId) return;
    leaveRoomAndCleanup(roomId);
  });

  socket.on('room:end', async ({ roomId }: { roomId: string }) => {
    if (!roomId) return;
    if (!isRoomHostOrUnowned(roomId, authedUserId)) return;
    void deleteRoomRedis(roomId);
    if (supabase) {
      try {
        await supabase.from('rooms').update({ is_live: false }).eq('id', roomId);
        void supabase
          .from('room_seats')
          .update({ user_id: null, user_name: null, avatar_url: null, is_muted: true })
          .eq('room_id', roomId)
          .then(() => undefined, () => undefined);
      } catch {
        // Ignore transient Supabase cleanup errors
      }
    }
    io.to(roomId).emit('room:ended', { roomId });
    if (authedUserId) {
      void endHostLiveRooms(authedUserId);
    }
  });

  socket.on('disconnecting', () => {
    for (const roomId of socket.rooms) {
      if (roomId !== socket.id) {
        leaveRoomAndCleanup(roomId);
      }
    }
  });

  socket.on('disconnect', () => {
    if (!authedUserId) return;
    const remainingSockets = io.sockets.adapter.rooms.get(`user:${authedUserId}`)?.size ?? 0;
    if (remainingSockets > 0) return;

    const existingTimer = pendingHostDisconnectTimers.get(authedUserId);
    if (existingTimer) clearTimeout(existingTimer);

    // Grace period lets backgrounded/reconnecting apps stay live, while killed apps end cleanly
    const timer = setTimeout(() => {
      pendingHostDisconnectTimers.delete(authedUserId);
      const activeCount = io.sockets.adapter.rooms.get(`user:${authedUserId}`)?.size ?? 0;
      if (activeCount === 0) {
        void endHostLiveRooms(authedUserId);
      }
    }, 25000);
    pendingHostDisconnectTimers.set(authedUserId, timer);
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
      if (updated) {
        io.to(roomId).emit('seat:update', updated);
      } else {
        socket.emit('seat:error', { seatNo, message: 'Seat already taken' });
      }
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
      if (!checkRateLimit(chatBucket)) {
        socket.emit('chat:error', { error: 'Rate limit exceeded' });
        return;
      }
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
      pkSide?: 'red' | 'blue';
      pkSquadIdx?: number;
    }) => {
      if (!checkRateLimit(giftBucket)) {
        socket.emit('gift:error', { message: 'Sending gifts too fast! Rate limit exceeded.' });
        return;
      }
      const applyGiftPkScore = (appliedCoins: number) => {
        const session = pkSessions.get(payload.roomId);
        if (!session || session.status !== 'running' || appliedCoins <= 0) return;
        const hasSquad =
          typeof payload.pkSquadIdx === 'number' &&
          payload.pkSquadIdx >= 0 &&
          payload.pkSquadIdx < 4;
        if (!hasSquad && payload.pkSide !== 'red' && payload.pkSide !== 'blue') return;

        const secondsLeft = Math.max(0, Math.ceil((session.endsAt - Date.now()) / 1000));
        const is2xBuff = secondsLeft <= 30;
        const finalCoins = is2xBuff ? appliedCoins * 2 : appliedCoins;
        if (hasSquad && payload.pkSquadIdx !== undefined) {
          session.fourWayScores[payload.pkSquadIdx] += finalCoins;
        }
        if (payload.pkSide === 'blue') session.blueScore += finalCoins;
        else if (payload.pkSide === 'red') session.redScore += finalCoins;

        io.to(payload.roomId).emit('pk:update', {
          ...session,
          secondsLeft,
          is2xBuff,
        });
      };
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
          await ensureGiftsCatalogSeeded();
          const rpcParams = {
            p_idempotency_key: payload.idempotencyKey,
            p_sender_id: effectiveSenderId,
            p_receiver_id: resolvedReceiverUuid,
            p_room_id: payload.roomId,
            p_gift_id: Number(payload.giftId),
            p_coins: authoritativeCoins,
            p_lucky_bonus: authoritativeLuckyBonus,
          };
          let { data, error } = await supabase.rpc('send_gift_atomic', rpcParams);
          let errorMessage = error?.message ?? null;
          if (error && error.message.includes('gift_transactions_gift_id_fkey')) {
            const seedErr = await ensureGiftsCatalogSeeded(true);
            if (!seedErr) {
              const retry = await supabase.rpc('send_gift_atomic', rpcParams);
              data = retry.data;
              error = retry.error;
              errorMessage = error?.message ?? null;
            } else {
              errorMessage = `${error.message} (seed failed: ${seedErr})`;
            }
          }
          if (errorMessage) {
            socket.emit('gift:error', { message: errorMessage });
            return;
          }
          let senderNewBalance: number | null = null;
          const { data: senderRow } = await supabase
            .from('users')
            .select('coins')
            .eq('id', effectiveSenderId)
            .single();
          if (senderRow && typeof senderRow.coins === 'number') {
            senderNewBalance = senderRow.coins;
          }
          io.to(payload.roomId).emit('gift:received', {
            ...payload,
            senderId: effectiveSenderId,
            coins: authoritativeCoins,
            luckyBonus: authoritativeLuckyBonus,
            multiplier: authoritativeMultiplier,
            senderNewBalance,
            ledger: data,
          });
          applyGiftPkScore(authoritativeCoins);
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
        let senderNewBalance: number | null = null;
        const { data: senderRow } = await supabase
          .from('users')
          .select('coins')
          .eq('id', effectiveSenderId)
          .single();
        if (senderRow && typeof senderRow.coins === 'number') {
          senderNewBalance = senderRow.coins;
        }
        const hostPoints = Math.floor((authoritativeCoins * 75) / 100);
        io.to(payload.roomId).emit('gift:received', {
          ...payload,
          senderId: effectiveSenderId,
          coins: authoritativeCoins,
          luckyBonus: authoritativeLuckyBonus,
          multiplier: authoritativeMultiplier,
          senderNewBalance,
          ledger: { status: 'ok', host_points: hostPoints, lucky_bonus: authoritativeLuckyBonus },
        });
        applyGiftPkScore(authoritativeCoins);
        return;
      }

      const hostPoints = Math.floor((authoritativeCoins * 75) / 100);
      io.to(payload.roomId).emit('gift:received', {
        ...payload,
        senderId: effectiveSenderId,
        coins: authoritativeCoins,
        luckyBonus: authoritativeLuckyBonus,
        multiplier: authoritativeMultiplier,
        senderNewBalance: null,
        ledger: { status: 'ok', host_points: hostPoints, lucky_bonus: authoritativeLuckyBonus },
      });
      applyGiftPkScore(authoritativeCoins);
    },
  );

  socket.on(
    'pk:start',
    ({
      roomId,
      mode,
      opponentName,
    }: {
      roomId: string;
      mode?: 'voice' | 'video' | 'fourway';
      opponentName?: string;
    }) => {
      if (!isRoomHostOrUnowned(roomId, authedUserId)) return;
      const session: PKSession = {
        roomId,
        mode: mode ?? 'voice',
        opponentName: opponentName || 'Opponent',
        redScore: 0,
        blueScore: 0,
        fourWayScores: [0, 0, 0, 0],
        endsAt: Date.now() + 180_000,
        status: 'running',
      };
      pkSessions.set(roomId, session);
      void savePkSessionToDb(session);
      io.to(roomId).emit('pk:update', {
        ...session,
        secondsLeft: 180,
        is2xBuff: false,
      });
    },
  );

  socket.on('pk:mode', ({ roomId, mode }: { roomId: string; mode: 'voice' | 'video' | 'fourway' }) => {
    if (!isRoomHostOrUnowned(roomId, authedUserId)) return;
    const session = pkSessions.get(roomId);
    if (!session || session.status !== 'running') return;
    session.mode = mode;
    const secondsLeft = Math.max(0, Math.ceil((session.endsAt - Date.now()) / 1000));
    io.to(roomId).emit('pk:update', {
      ...session,
      secondsLeft,
      is2xBuff: secondsLeft <= 30,
    });
    void savePkSessionToDb(session);
  });

  socket.on('pk:end', ({ roomId }: { roomId: string }) => {
    if (!isRoomHostOrUnowned(roomId, authedUserId)) return;
    const session = pkSessions.get(roomId);
    if (!session) return;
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
    if (supabase) {
      void supabase.from('pk_sessions').delete().eq('room_id', roomId);
    }
  });

  socket.on('pk:invite', (payload: { roomId: string; fromName: string; targetName: string }) => {
    io.to(payload.roomId).emit('pk:invite', payload);
  });

  // 1v1 Voice & Video Call Signaling
  socket.on(
    'call:invite',
    (payload: {
      callRoomId: string;
      targetUserId: string;
      callerName: string;
      callerAvatar?: string;
      mode: 'voice' | 'video';
    }) => {
      if (!payload?.targetUserId || !payload?.callRoomId) return;
      socket.join(payload.callRoomId);
      io.to(`user:${payload.targetUserId}`).emit('call:incoming', {
        callRoomId: payload.callRoomId,
        callerUserId: authedUserId,
        callerName: payload.callerName || 'Indigo User',
        callerAvatar: payload.callerAvatar || '',
        mode: payload.mode === 'video' ? 'video' : 'voice',
      });
    },
  );

  socket.on(
    'call:accept',
    (payload: { callRoomId: string; callerUserId: string }) => {
      if (!payload?.callRoomId) return;
      socket.join(payload.callRoomId);
      if (payload.callerUserId) {
        io.to(`user:${payload.callerUserId}`).emit('call:accepted', {
          callRoomId: payload.callRoomId,
          responderUserId: authedUserId,
        });
      }
      io.to(payload.callRoomId).emit('call:accepted', {
        callRoomId: payload.callRoomId,
      });
    },
  );

  socket.on(
    'call:reject',
    (payload: { callRoomId: string; targetUserId?: string }) => {
      if (!payload?.callRoomId) return;
      if (payload.targetUserId) {
        io.to(`user:${payload.targetUserId}`).emit('call:rejected', {
          callRoomId: payload.callRoomId,
        });
      }
      io.to(payload.callRoomId).emit('call:rejected', {
        callRoomId: payload.callRoomId,
      });
    },
  );

  socket.on(
    'call:end',
    (payload: { callRoomId: string; targetUserId?: string }) => {
      if (!payload?.callRoomId) return;
      if (payload.targetUserId) {
        io.to(`user:${payload.targetUserId}`).emit('call:ended', {
          callRoomId: payload.callRoomId,
        });
      }
      io.to(payload.callRoomId).emit('call:ended', {
        callRoomId: payload.callRoomId,
      });
    },
  );

  socket.on(
    'call:video-request',
    (payload: { callRoomId: string; targetUserId?: string; requesterName?: string }) => {
      if (!payload?.callRoomId) return;
      const out = {
        callRoomId: payload.callRoomId,
        requesterUserId: authedUserId,
        requesterName: payload.requesterName || 'Partner',
      };
      if (payload.targetUserId) {
        io.to(`user:${payload.targetUserId}`).emit('call:video-request', out);
      }
      socket.to(payload.callRoomId).emit('call:video-request', out);
    },
  );

  socket.on(
    'call:video-response',
    (payload: { callRoomId: string; targetUserId?: string; accepted: boolean }) => {
      if (!payload?.callRoomId) return;
      const out = {
        callRoomId: payload.callRoomId,
        accepted: Boolean(payload.accepted),
      };
      if (payload.targetUserId) {
        io.to(`user:${payload.targetUserId}`).emit('call:video-response', out);
      }
      socket.to(payload.callRoomId).emit('call:video-response', out);
    },
  );

  socket.on(
    'pk:score',
    ({
      roomId,
      side,
      delta,
      squadIdx,
    }: {
      roomId: string;
      side: 'red' | 'blue';
      delta: number;
      squadIdx?: number;
    }) => {
      const session = pkSessions.get(roomId);
      if (!session || session.status !== 'running') return;
      const safeDelta = Number(delta);
      if (!Number.isFinite(safeDelta) || safeDelta <= 0 || safeDelta > 500_000) return;
      const secondsLeft = Math.max(0, Math.ceil((session.endsAt - Date.now()) / 1000));
      const is2xBuff = secondsLeft <= 30;
      const appliedDelta = Math.floor(safeDelta); // FIX: Strictly use exact coins, no 2x buff multiplier on PK points.

      if (typeof squadIdx === 'number' && squadIdx >= 0 && squadIdx < 4) {
        session.fourWayScores[squadIdx] += appliedDelta;
      }
      if (side === 'red') session.redScore += appliedDelta;
      else session.blueScore += appliedDelta;

      io.to(roomId).emit('pk:update', {
        ...session,
        secondsLeft,
        is2xBuff,
      });
      void savePkSessionToDb(session);
    },
  );

  // Room Theme Sync
  socket.on('room:theme', async ({ roomId, themeId }: { roomId: string; themeId: string }) => {
    if (!roomId || !themeId) return;
    if (!isRoomHostOrUnowned(roomId, authedUserId)) return;
    roomThemesByRoom.set(roomId, themeId);
    if (supabase) {
      try {
        await supabase.from('rooms').update({ theme_id: themeId }).eq('id', roomId);
      } catch {
        // Ignore transient Supabase theme sync error
      }
    }
    io.to(roomId).emit('room:theme_updated', { roomId, themeId });
  });

  // Room & Seat Emoji Reactions (works for both seated speakers and listeners)
  socket.on(
    'seat:reaction',
    ({
      roomId,
      seatNo,
      emoji,
      senderId,
      senderName,
    }: {
      roomId: string;
      seatNo?: number | null;
      emoji: string;
      senderId?: string;
      senderName?: string;
    }) => {
      if (!roomId || !emoji) return;
      io.to(roomId).emit('seat:reaction', {
        roomId,
        seatNo: typeof seatNo === 'number' && seatNo > 0 ? seatNo : null,
        emoji: String(emoji).slice(0, 16),
        senderId: senderId || authedUserId || '',
        senderName: senderName || '',
        userId: authedUserId,
      });
    },
  );

  // Mic Request Queue (Raise Hand -> Host Approve / Reject)
  socket.on(
    'mic:request',
    ({ roomId, userName, avatar }: { roomId: string; userName?: string; avatar?: string }) => {
      if (!roomId || !authedUserId) return;
      const list = micRequestsByRoom.get(roomId) || [];
      if (!list.some((item) => item.userId === authedUserId)) {
        list.push({
          userId: authedUserId,
          userName: userName || 'Listener',
          avatar: avatar || '',
          requestedAt: Date.now(),
        });
        micRequestsByRoom.set(roomId, list);
      }
      io.to(roomId).emit('mic:queue', list);
    },
  );

  socket.on(
    'mic:resolve',
    ({ roomId, targetUserId, approve }: { roomId: string; targetUserId: string; approve: boolean }) => {
      if (!roomId || !targetUserId || !isRoomHostOrUnowned(roomId, authedUserId)) return;
      const list = micRequestsByRoom.get(roomId) || [];
      const target = list.find((item) => item.userId === targetUserId);
      const nextList = list.filter((item) => item.userId !== targetUserId);
      micRequestsByRoom.set(roomId, nextList);
      io.to(roomId).emit('mic:queue', nextList);

      if (approve && target) {
        const seats = roomSeats.get(roomId) || [];
        const openSeat = seats.find((s) => !s.userId && !s.locked);
        if (openSeat) {
          const updated = mutateRoomSeat(roomId, 'take', openSeat.seatNo, {
            id: target.userId,
            name: target.userName,
            avatar: target.avatar,
          });
          if (updated) io.to(roomId).emit('seat:update', updated);
          io.to(`user:${targetUserId}`).emit('mic:resolved', {
            roomId,
            approved: true,
            seatNo: openSeat.seatNo,
          });
        }
      } else {
        io.to(`user:${targetUserId}`).emit('mic:resolved', {
          roomId,
          approved: false,
        });
      }
    },
  );

  /* GAMES DISABLED — v1 launch scope
  // Shared Room Mini-Game Round (Greedy / Dice)
  socket.on(
    'room:game:bet',
    async ({
      roomId,
      gameType = 'greedy',
      optionId,
      amount,
      userName,
    }: {
      roomId: string;
      gameType?: 'greedy' | 'dice';
      optionId: number;
      amount: number;
      userName?: string;
    }) => {
      if (!roomId || !authedUserId) return;
      const betAmount = Math.floor(Number(amount));
      if (!Number.isFinite(betAmount) || betAmount < 10 || betAmount > 50_000) return;

      let round = roomGamesByRoom.get(roomId);
      if (!round || round.status !== 'betting' || round.endsAt <= Date.now()) {
        round = {
          roomId,
          gameType,
          roundId: `rg-${roomId}-${Date.now()}`,
          endsAt: Date.now() + 20_000,
          bets: [],
          status: 'betting',
        };
        roomGamesByRoom.set(roomId, round);
      }

      if (supabase && isUuid(authedUserId)) {
        const { data: betData, error } = await supabase.rpc('play_room_game_atomic', {
          p_user_id: authedUserId,
          p_bet: betAmount,
          p_payout: 0,
          p_idempotency_key: `${round.roundId}-${authedUserId}-${round.bets.length}-${Date.now()}`,
        });
        if (error) {
          socket.emit('room:game:error', { message: error.message });
          return;
        }
        const updatedCoins = Number(((betData || {}) as { coins?: number }).coins ?? NaN);
        if (Number.isFinite(updatedCoins)) {
          socket.emit('room:game:balance', { coins: updatedCoins });
        }
      }

      round.bets.push({
        userId: authedUserId,
        userName: userName || 'Player',
        optionId: Number(optionId),
        amount: betAmount,
      });

      io.to(roomId).emit('room:game:state', {
        roundId: round.roundId,
        gameType: round.gameType,
        secondsLeft: Math.max(0, Math.ceil((round.endsAt - Date.now()) / 1000)),
        betsCount: round.bets.length,
        totalPool: round.bets.reduce((sum, b) => sum + b.amount, 0),
      });
    },
  );
  */
});

/* GAMES DISABLED — v1 launch scope
setInterval(async () => {
  const now = Date.now();
  for (const [roomId, round] of roomGamesByRoom.entries()) {
    if (round.status !== 'betting') continue;
    const secondsLeft = Math.max(0, Math.ceil((round.endsAt - now) / 1000));
    if (secondsLeft <= 0) {
      round.status = 'resolved';
      const catalog = round.gameType === 'dice' ? DICE_OPTIONS : GREEDY_OPTIONS;
      const winningOpt = pickWeightedOption(catalog);
      const winners: { userId: string; userName: string; payout: number }[] = [];

      for (const bet of round.bets) {
        if (bet.optionId === winningOpt.id) {
          const payout = Math.floor(bet.amount * winningOpt.mult);
          winners.push({ userId: bet.userId, userName: bet.userName, payout });
          if (supabase && isUuid(bet.userId)) {
            const { data: winData } = await supabase.rpc('play_room_game_atomic', {
              p_user_id: bet.userId,
              p_bet: 0,
              p_payout: payout,
              p_idempotency_key: `win-${round.roundId}-${bet.userId}-${crypto.randomUUID()}`,
            });
            const winCoins = Number(((winData || {}) as { coins?: number }).coins ?? NaN);
            if (Number.isFinite(winCoins)) {
              io.to(`user:${bet.userId}`).emit('room:game:balance', { coins: winCoins, payout });
            }
          }
          void pushGameTicker({
            userId: bet.userId,
            game: round.gameType === 'dice' ? 'Dice' : 'Greedy',
            bet: bet.amount,
            payout,
            multiplier: winningOpt.mult,
            won: true,
          });
        }
      }

      io.to(roomId).emit('room:game:result', {
        roundId: round.roundId,
        gameType: round.gameType,
        winningOption: winningOpt,
        winners,
      });
      roomGamesByRoom.delete(roomId);
    } else {
      io.to(roomId).emit('room:game:state', {
        roundId: round.roundId,
        gameType: round.gameType,
        secondsLeft,
        betsCount: round.bets.length,
        totalPool: round.bets.reduce((sum, b) => sum + b.amount, 0),
      });
    }
  }
}, 1000);
*/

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
      if (supabase) {
        void supabase.from('pk_sessions').delete().eq('room_id', roomId);
      }
    } else {
      io.to(roomId).emit('pk:update', {
        ...session,
        secondsLeft,
        is2xBuff: secondsLeft <= 30,
      });
    }
  }
}, 1000);

const PORT = Number(process.env.PORT || 4000);
server.listen(PORT, '0.0.0.0', () => {
  console.log(`Backend listening on port ${PORT}`);
  void loadPkSessionsFromDb(); // Run after server is up
  void ensureGiftsCatalogSeeded();
});
