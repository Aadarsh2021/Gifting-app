import { Server, Socket } from 'socket.io';
import { PKSession, pkSessions } from '../lib/state';
import { endPkSession, savePkSessionToDb } from '../services/pk';
import { verifyRoomHost, RoomDbClient } from '../services/rooms';
import { RedisBackend, defaultRedisBackend } from '../services/redis';

const ALLOWED_PK_MODES = new Set(['voice', 'video', 'fourway']);

export interface PkHandlerDeps {
  supabaseClient?: RoomDbClient;
  redisBackend?: RedisBackend;
}

export function attachPkHandlers(
  socket: Socket,
  io: Server,
  authedUserId: string,
  deps: PkHandlerDeps = {},
) {
  const db = deps.supabaseClient;
  const redisBackend = deps.redisBackend ?? defaultRedisBackend;

  socket.on(
    'pk:start',
    async ({
      roomId,
      mode,
      opponentName,
    }: {
      roomId: string;
      mode?: 'voice' | 'video' | 'fourway';
      opponentName?: string;
    }) => {
      if (
        !roomId ||
        !socket.rooms.has(roomId) ||
        !(await verifyRoomHost(roomId, authedUserId, db, redisBackend))
      ) {
        socket.emit('pk:error', { message: 'Only the room host can start PK' });
        return;
      }
      const existing = pkSessions.get(roomId);
      if (existing && existing.status === 'running') return;
      const safeMode = mode && ALLOWED_PK_MODES.has(mode) ? mode : 'voice';
      const session: PKSession = {
        roomId,
        mode: safeMode,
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

  socket.on('pk:mode', async ({ roomId, mode }: { roomId: string; mode: 'voice' | 'video' | 'fourway' }) => {
    if (
      !roomId ||
      !socket.rooms.has(roomId) ||
      !(await verifyRoomHost(roomId, authedUserId, db, redisBackend))
    ) {
      socket.emit('pk:error', { message: 'Only the room host can change PK mode' });
      return;
    }
    if (!ALLOWED_PK_MODES.has(mode)) return;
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

  socket.on('pk:end', async ({ roomId }: { roomId: string }) => {
    if (
      !roomId ||
      !socket.rooms.has(roomId) ||
      !(await verifyRoomHost(roomId, authedUserId, db, redisBackend))
    ) {
      socket.emit('pk:error', { message: 'Only the room host can end PK' });
      return;
    }
    endPkSession(roomId, io);
  });

  socket.on('pk:invite', async (payload: { roomId: string; fromName: string; targetName: string }) => {
    if (
      !payload?.roomId ||
      !socket.rooms.has(payload.roomId) ||
      !(await verifyRoomHost(payload.roomId, authedUserId, db, redisBackend))
    ) {
      socket.emit('pk:error', { message: 'Only the room host can send PK invites' });
      return;
    }
    io.to(payload.roomId).emit('pk:invite', payload);
  });

  // Client-supplied PK scores are rejected; only server-verified gifts update PK score
  socket.on('pk:score', () => {
    socket.emit('pk:error', { message: 'Direct PK score updates are not allowed' });
  });
}
