import path from 'path';
import dotenv from 'dotenv';
dotenv.config({ path: path.resolve(__dirname, '../../.env') });
dotenv.config();
import express from 'express';
import http from 'http';
import cors from 'cors';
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

const app = express();
app.use(cors());
app.use(express.json());

const server = http.createServer(app);
const io = new Server(server, { cors: { origin: '*' } });

const supabaseUrl = process.env.SUPABASE_URL;
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const supabase: SupabaseClient | null =
  supabaseUrl && supabaseKey ? createClient(supabaseUrl, supabaseKey) : null;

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

const pkSessions = new Map<string, PKSession>();
const usersByIdentifier = new Map<string, AuthUserRecord>();
const roomSeats = new Map<string, RoomSeat[]>();

app.get('/health', (_req, res) => {
  res.json({ ok: true, service: 'indigo-backend', supabaseConfigured: Boolean(supabase) });
});

app.post('/api/auth/continue', (req, res) => {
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
  const { roomId, userId, userName, canPublish = false } = req.body as {
    roomId: string;
    userId: string;
    userName: string;
    canPublish?: boolean;
  };
  const apiKey = process.env.LIVEKIT_API_KEY || 'devkey';
  const apiSecret = process.env.LIVEKIT_API_SECRET || 'secret';

  const token = new AccessToken(apiKey, apiSecret, {
    identity: String(userId),
    name: userName,
  });
  token.addGrant({
    roomJoin: true,
    room: roomId,
    canPublish,
    canSubscribe: true,
  });

  res.json({ token: await token.toJwt() });
});

io.on('connection', (socket) => {
  socket.on('room:join', ({ roomId, seatCount = 12 }: { roomId: string, seatCount?: number }) => {
    socket.join(roomId);

    if (!roomSeats.has(roomId)) {
      const initialSeats: RoomSeat[] = Array.from({ length: seatCount }, (_, i) => ({
        seatNo: i + 1,
        userId: '',
        userName: 'Open',
        avatar: '',
        locked: i === seatCount - 1,
        muted: true,
        speaking: false,
        coinsEarned: 0
      }));
      roomSeats.set(roomId, initialSeats);
    }

    socket.emit('room:joined', { roomId, seats: roomSeats.get(roomId) });
  });

  socket.on('seat:action', ({ roomId, action, seatNo, user }: { roomId: string, action: 'take'|'leave'|'lock'|'unlock'|'mute'|'unmute', seatNo: number, user?: { id: string, name: string, avatar: string } }) => {
    const seats = roomSeats.get(roomId);
    if (!seats) return;

    const seat = seats.find(s => s.seatNo === seatNo);
    if (!seat) return;

    if (action === 'take' && user) {
      seat.userId = user.id;
      seat.userName = user.name;
      seat.avatar = user.avatar;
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
      seat.speaking = true;
    }

    io.to(roomId).emit('seat:update', seats);
  });

  socket.on('chat:message', (payload: { roomId: string; user: string; text: string }) => {
    io.to(payload.roomId).emit('chat:message', payload);
  });

  socket.on(
    'gift:send',
    async (payload: {
      idempotencyKey: string;
      senderId: string;
      receiverId: string;
      roomId: string;
      giftId: number;
      coins: number;
      luckyBonus?: number;
    }) => {
      if (supabase) {
        const { data, error } = await supabase.rpc('send_gift_atomic', {
          p_idempotency_key: payload.idempotencyKey,
          p_sender_id: payload.senderId,
          p_receiver_id: payload.receiverId,
          p_room_id: payload.roomId,
          p_gift_id: payload.giftId,
          p_coins: payload.coins,
          p_lucky_bonus: payload.luckyBonus ?? 0,
        });
        if (error) {
          socket.emit('gift:error', { message: error.message });
          return;
        }
        io.to(payload.roomId).emit('gift:received', { ...payload, ledger: data });
      } else {
        const hostPoints = Math.floor((payload.coins * 75) / 100);
        io.to(payload.roomId).emit('gift:received', {
          ...payload,
          ledger: { status: 'ok', host_points: hostPoints, lucky_bonus: payload.luckyBonus ?? 0 },
        });
      }
    },
  );

  socket.on('pk:start', ({ roomId }: { roomId: string }) => {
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

  socket.on('pk:score', ({ roomId, side, delta }: { roomId: string; side: 'red' | 'blue'; delta: number }) => {
    const session = pkSessions.get(roomId);
    if (!session || session.status !== 'running') return;
    const secondsLeft = Math.max(0, Math.ceil((session.endsAt - Date.now()) / 1000));
    const is2xBuff = secondsLeft <= 30;
    const appliedDelta = is2xBuff ? delta * 2 : delta;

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
