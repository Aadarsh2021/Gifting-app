import crypto from 'node:crypto';
import { Server, Socket } from 'socket.io';
import { isUuid } from '../lib/supabase';
import {
  PKRequest,
  pkRequests,
  pkRequestTimers,
  pkSessions,
  roomListeners,
  roomSeats,
} from '../lib/state';
import {
  clearPkRequestTimer,
  endPkSession,
  PK_REQUEST_TTL_MS,
  resolvePendingPkRequest,
  savePkSessionToDb,
  startPkCountdownAndSession,
} from '../services/pk';
import { verifyRoomHost, RoomDbClient } from '../services/rooms';
import { RedisBackend, defaultRedisBackend, getSeatsRedis } from '../services/redis';

const ALLOWED_PK_MODES = new Set(['voice', 'video', 'fourway']);

export interface PkHandlerDeps {
  supabaseClient?: RoomDbClient;
  redisBackend?: RedisBackend;
}

async function findRoomParticipant(
  roomId: string,
  userId: string,
  redisBackend: RedisBackend,
): Promise<{ userId: string; userName: string; avatar: string } | null> {
  const seats = (await getSeatsRedis(roomId, redisBackend).catch(() => null)) ?? roomSeats.get(roomId) ?? [];
  const seated = seats.find((s) => s.userId === userId);
  if (seated) {
    return { userId: seated.userId, userName: seated.userName || 'User', avatar: seated.avatar || '' };
  }
  const listeners = roomListeners.get(roomId) ?? [];
  const listener = listeners.find((l) => l.userId === userId);
  if (listener) {
    return { userId: listener.userId, userName: listener.userName || 'User', avatar: listener.avatar || '' };
  }
  return null;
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
    'pk:request',
    async (payload: { roomId?: string; targetUserId?: string; mode?: 'voice' | 'video' | 'fourway' } | undefined) => {
      const roomId = typeof payload?.roomId === 'string' ? payload.roomId.trim() : '';
      const targetUserId = typeof payload?.targetUserId === 'string' ? payload.targetUserId.trim() : '';
      if (
        !roomId ||
        !socket.rooms.has(roomId) ||
        !(await verifyRoomHost(roomId, authedUserId, db, redisBackend))
      ) {
        socket.emit('pk:error', { code: 'UNAUTHORIZED', message: 'Only the room host can send PK requests' });
        return;
      }
      if (!targetUserId || targetUserId === authedUserId) {
        socket.emit('pk:error', { code: 'INVALID_OPPONENT', message: 'Select another participant in the room to challenge' });
        return;
      }

      const activeSession = pkSessions.get(roomId);
      if (activeSession && (activeSession.status === 'running' || activeSession.status === 'countdown')) {
        socket.emit('pk:error', { code: 'PK_ALREADY_ACTIVE', message: 'A PK battle is already in progress' });
        return;
      }

      const existingReq = pkRequests.get(roomId);
      if (existingReq && existingReq.status === 'requested' && existingReq.expiresAt > Date.now()) {
        socket.emit('pk:error', { code: 'PENDING_REQUEST_EXISTS', message: 'A PK request is already pending' });
        return;
      }
      if (existingReq) {
        clearPkRequestTimer(existingReq.requestId);
        pkRequests.delete(roomId);
      }

      const target = await findRoomParticipant(roomId, targetUserId, redisBackend);
      if (!target) {
        socket.emit('pk:error', { code: 'OPPONENT_NOT_IN_ROOM', message: 'Selected opponent is no longer in this room' });
        return;
      }

      const challenger = await findRoomParticipant(roomId, authedUserId, redisBackend);
      const safeMode = payload?.mode && ALLOWED_PK_MODES.has(payload.mode) ? payload.mode : 'voice';
      const now = Date.now();
      const request: PKRequest = {
        requestId: crypto.randomUUID(),
        roomId,
        mode: safeMode,
        challengerId: authedUserId,
        challengerName: challenger?.userName || 'Host',
        challengerAvatar: challenger?.avatar || '',
        targetUserId: target.userId,
        targetName: target.userName,
        targetAvatar: target.avatar,
        status: 'requested',
        createdAt: now,
        expiresAt: now + PK_REQUEST_TTL_MS,
      };

      pkRequests.set(roomId, request);

      const timer = setTimeout(() => {
        const current = pkRequests.get(roomId);
        if (current && current.requestId === request.requestId && current.status === 'requested') {
          resolvePendingPkRequest(roomId, 'expired', io, 'PK request timed out');
        }
      }, PK_REQUEST_TTL_MS);
      pkRequestTimers.set(request.requestId, timer);

      io.to(`user:${request.challengerId}`).emit('pk:request', request);
      io.to(`user:${request.targetUserId}`).emit('pk:request', request);
    },
  );

  socket.on(
    'pk:accept',
    async (payload: { roomId?: string; requestId?: string } | undefined) => {
      const roomId = typeof payload?.roomId === 'string' ? payload.roomId.trim() : '';
      const requestId = typeof payload?.requestId === 'string' ? payload.requestId.trim() : '';
      if (!roomId || !requestId || !socket.rooms.has(roomId)) {
        socket.emit('pk:error', { code: 'INVALID_REQUEST', message: 'Invalid PK request' });
        return;
      }

      const req = pkRequests.get(roomId);
      if (!req || req.requestId !== requestId || req.status !== 'requested') {
        socket.emit('pk:error', { code: 'REQUEST_NOT_FOUND', message: 'PK request is no longer active' });
        return;
      }
      if (req.targetUserId !== authedUserId) {
        socket.emit('pk:error', { code: 'UNAUTHORIZED', message: 'Only the challenged opponent can accept' });
        return;
      }
      if (req.expiresAt <= Date.now()) {
        resolvePendingPkRequest(roomId, 'expired', io, 'PK request expired');
        return;
      }

      const activeSession = pkSessions.get(roomId);
      if (activeSession && (activeSession.status === 'running' || activeSession.status === 'countdown')) {
        resolvePendingPkRequest(roomId, 'cancelled', io, 'PK battle already active');
        return;
      }

      resolvePendingPkRequest(roomId, 'accepted', io);
      startPkCountdownAndSession(roomId, req, io);
    },
  );

  socket.on(
    'pk:reject',
    (payload: { roomId?: string; requestId?: string } | undefined) => {
      const roomId = typeof payload?.roomId === 'string' ? payload.roomId.trim() : '';
      const requestId = typeof payload?.requestId === 'string' ? payload.requestId.trim() : '';
      if (!roomId || !requestId) return;
      const req = pkRequests.get(roomId);
      if (!req || req.requestId !== requestId || req.status !== 'requested') return;
      if (req.targetUserId !== authedUserId) {
        socket.emit('pk:error', { code: 'UNAUTHORIZED', message: 'Only the challenged opponent can decline' });
        return;
      }
      resolvePendingPkRequest(roomId, 'rejected', io, `${req.targetName} declined the PK challenge`);
    },
  );

  socket.on(
    'pk:cancel',
    async (payload: { roomId?: string; requestId?: string } | undefined) => {
      const roomId = typeof payload?.roomId === 'string' ? payload.roomId.trim() : '';
      const requestId = typeof payload?.requestId === 'string' ? payload.requestId.trim() : '';
      if (!roomId || !requestId) return;
      const req = pkRequests.get(roomId);
      if (!req || req.requestId !== requestId || req.status !== 'requested') return;
      const isHost = await verifyRoomHost(roomId, authedUserId, db, redisBackend);
      if (req.challengerId !== authedUserId && !isHost) {
        socket.emit('pk:error', { code: 'UNAUTHORIZED', message: 'Only the challenger can cancel the PK request' });
        return;
      }
      resolvePendingPkRequest(roomId, 'cancelled', io, 'PK challenge cancelled');
    },
  );

  socket.on('pk:start', () => {
    socket.emit('pk:error', {
      code: 'REQUEST_REQUIRED',
      message: 'Send a PK request and wait for opponent acceptance to start a battle.',
    });
  });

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
    if (!session || (session.status !== 'running' && session.status !== 'countdown')) return;
    session.mode = mode;
    const secondsLeft = Math.max(0, Math.ceil((session.endsAt - Date.now()) / 1000));
    io.to(roomId).emit('pk:update', {
      ...session,
      secondsLeft,
      is2xBuff: session.status === 'running' && secondsLeft <= 30,
    });
    if (session.status === 'running') {
      void savePkSessionToDb(session);
    }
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

  socket.on('pk:invite', async (payload: { roomId: string; fromName?: string; targetName: string }) => {
    if (
      !payload?.roomId ||
      !socket.rooms.has(payload.roomId) ||
      !(await verifyRoomHost(payload.roomId, authedUserId, db, redisBackend))
    ) {
      socket.emit('pk:error', { message: 'Only the room host can send PK invites' });
      return;
    }

    let safeFromName = 'Host';
    if (db && isUuid(authedUserId)) {
      const { data: hostRow } = await db
        .from('users')
        .select('name')
        .eq('id', authedUserId)
        .maybeSingle();
      if (hostRow?.name) {
        safeFromName = String(hostRow.name).slice(0, 60);
      }
    }

    io.to(payload.roomId).emit('pk:invite', {
      roomId: payload.roomId,
      fromUserId: authedUserId,
      fromName: safeFromName,
      targetName: typeof payload.targetName === 'string' ? payload.targetName.trim().slice(0, 60) : '',
    });
  });

  // Client-supplied PK scores are rejected; only server-verified gifts update PK score
  socket.on('pk:score', () => {
    socket.emit('pk:error', { message: 'Direct PK score updates are not allowed' });
  });
}
