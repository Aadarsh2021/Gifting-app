import { Server, Socket } from 'socket.io';
import { isUuid, supabase } from '../lib/supabase';
import { getPushTokensForUserIds, sendExpoPush } from '../services/push';
import { isPairBlocked, RoomDbClient } from '../services/rooms';

export const CALL_ROOM_REGEX =
  /^call-([0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})-([0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})-(\d+)$/i;

export function isValidCallRoomForPair(
  callRoomId: string,
  userA: string,
  userB: string,
): boolean {
  const match = CALL_ROOM_REGEX.exec(callRoomId);
  if (!match) return false;
  const p1 = match[1].toLowerCase();
  const p2 = match[2].toLowerCase();
  const a = userA.toLowerCase();
  const b = userB.toLowerCase();
  return (p1 === a && p2 === b) || (p1 === b && p2 === a);
}

export type CallMode = 'voice' | 'video';
export type CallState = 'ringing' | 'accepted';

export interface CallSession {
  callRoomId: string;
  callerUserId: string;
  calleeUserId: string;
  mode: CallMode;
  state: CallState;
  createdAt: number;
  timeoutHandle: ReturnType<typeof setTimeout> | null;
}

export interface CallHandlerDeps {
  supabaseClient?: RoomDbClient;
  getPushTokensFn?: typeof getPushTokensForUserIds;
  sendPushFn?: typeof sendExpoPush;
  ringTimeoutMs?: number;
}

const DEFAULT_RING_TIMEOUT_MS = 45_000;

export const activeCalls = new Map<string, CallSession>();
export const userActiveCall = new Map<string, string>();

function clearCallSession(callRoomId: string): CallSession | null {
  const session = activeCalls.get(callRoomId);
  if (!session) return null;
  if (session.timeoutHandle) {
    clearTimeout(session.timeoutHandle);
    session.timeoutHandle = null;
  }
  activeCalls.delete(callRoomId);
  if (userActiveCall.get(session.callerUserId) === callRoomId) {
    userActiveCall.delete(session.callerUserId);
  }
  if (userActiveCall.get(session.calleeUserId) === callRoomId) {
    userActiveCall.delete(session.calleeUserId);
  }
  return session;
}

function emitToCallParticipants(
  io: Server,
  session: CallSession,
  event: string,
  payload: Record<string, unknown>,
): void {
  io.to(`user:${session.callerUserId}`).emit(event, payload);
  io.to(`user:${session.calleeUserId}`).emit(event, payload);
  io.to(session.callRoomId).emit(event, payload);
}

export function cleanupUserCallsOnDisconnect(io: Server, userId: string): void {
  if (!userId) return;
  const callRoomId = userActiveCall.get(userId);
  if (!callRoomId) return;
  const session = clearCallSession(callRoomId);
  if (!session) return;
  const event = session.state === 'ringing' && userId === session.calleeUserId ? 'call:rejected' : 'call:ended';
  emitToCallParticipants(io, session, event, {
    callRoomId: session.callRoomId,
    endedBy: userId,
    reason: 'disconnect',
  });
}

export function attachCallHandlers(
  socket: Socket,
  io: Server,
  authedUserId: string,
  deps: CallHandlerDeps = {},
): void {
  const db = deps.supabaseClient !== undefined ? deps.supabaseClient : supabase;
  const getPushTokens = deps.getPushTokensFn ?? getPushTokensForUserIds;
  const pushFn = deps.sendPushFn ?? sendExpoPush;
  const ringTimeoutMs = deps.ringTimeoutMs ?? DEFAULT_RING_TIMEOUT_MS;

  socket.on(
    'call:invite',
    async (payload: {
      callRoomId?: string;
      targetUserId?: string;
      callerName?: string;
      callerAvatar?: string;
      mode?: 'voice' | 'video';
    }) => {
      const callRoomId = typeof payload?.callRoomId === 'string' ? payload.callRoomId.trim() : '';
      const targetUserId = typeof payload?.targetUserId === 'string' ? payload.targetUserId.trim() : '';

      if (!isUuid(targetUserId) || !isUuid(authedUserId) || !isValidCallRoomForPair(callRoomId, authedUserId, targetUserId)) {
        return;
      }
      if (targetUserId === authedUserId) {
        socket.emit('call:rejected', { callRoomId, reason: 'self_call' });
        return;
      }

      // Deduplicate identical invite or reject if caller already in another call
      const existingCallerCall = userActiveCall.get(authedUserId);
      if (existingCallerCall) {
        if (existingCallerCall === callRoomId) return;
        socket.emit('call:busy', { callRoomId, targetUserId });
        return;
      }

      if (await isPairBlocked(authedUserId, targetUserId, db)) {
        socket.emit('call:rejected', { callRoomId, reason: 'blocked' });
        return;
      }

      // Busy check for callee
      if (userActiveCall.has(targetUserId) || activeCalls.has(callRoomId)) {
        socket.emit('call:busy', { callRoomId, targetUserId });
        return;
      }

      const mode: CallMode = payload?.mode === 'video' ? 'video' : 'voice';
      let callerName = 'Indigo User';
      let callerAvatar = '';
      if (db) {
        const { data: callerRow } = await db
          .from('users')
          .select('name, avatar_url')
          .eq('id', authedUserId)
          .maybeSingle();
        if (callerRow?.name) callerName = String(callerRow.name).slice(0, 60);
        if (typeof (callerRow as { avatar_url?: string } | null)?.avatar_url === 'string') {
          callerAvatar = String((callerRow as { avatar_url?: string }).avatar_url);
        }
      }

      const session: CallSession = {
        callRoomId,
        callerUserId: authedUserId,
        calleeUserId: targetUserId,
        mode,
        state: 'ringing',
        createdAt: Date.now(),
        timeoutHandle: null,
      };

      session.timeoutHandle = setTimeout(() => {
        const current = activeCalls.get(callRoomId);
        if (!current || current.state !== 'ringing') return;
        const cleared = clearCallSession(callRoomId);
        if (!cleared) return;
        emitToCallParticipants(io, cleared, 'call:missed', {
          callRoomId,
          callerUserId: cleared.callerUserId,
          calleeUserId: cleared.calleeUserId,
          reason: 'timeout',
        });
        emitToCallParticipants(io, cleared, 'call:ended', {
          callRoomId,
          reason: 'missed',
        });
      }, ringTimeoutMs);

      activeCalls.set(callRoomId, session);
      userActiveCall.set(authedUserId, callRoomId);
      userActiveCall.set(targetUserId, callRoomId);
      socket.join(callRoomId);

      io.to(`user:${targetUserId}`).emit('call:incoming', {
        callRoomId,
        callerUserId: authedUserId,
        callerName,
        callerAvatar,
        mode,
      });

      // Notify backgrounded/offline callee via Expo Push
      try {
        const tokens = await getPushTokens([targetUserId]);
        if (tokens.length > 0) {
          void pushFn(
            tokens,
            `Incoming ${mode === 'video' ? 'Video' : 'Voice'} Call`,
            `${callerName} is calling you on Indigo`,
            {
              type: 'call',
              callRoomId,
              callerUserId: authedUserId,
              callerName,
              mode,
            },
          );
        }
      } catch {
        // Non-fatal push error
      }
    },
  );

  socket.on('call:accept', (payload: { callRoomId?: string; callerUserId?: string }) => {
    const callRoomId = typeof payload?.callRoomId === 'string' ? payload.callRoomId.trim() : '';
    if (!callRoomId) return;
    const session = activeCalls.get(callRoomId);
    if (!session || session.calleeUserId !== authedUserId || session.state !== 'ringing') return;

    if (session.timeoutHandle) {
      clearTimeout(session.timeoutHandle);
      session.timeoutHandle = null;
    }
    session.state = 'accepted';
    socket.join(callRoomId);

    io.to(`user:${session.callerUserId}`).emit('call:accepted', {
      callRoomId,
      responderUserId: authedUserId,
    });
    io.to(callRoomId).emit('call:accepted', {
      callRoomId,
      responderUserId: authedUserId,
    });
  });

  socket.on('call:reject', (payload: { callRoomId?: string; targetUserId?: string }) => {
    const callRoomId = typeof payload?.callRoomId === 'string' ? payload.callRoomId.trim() : '';
    if (!callRoomId) return;
    const existing = activeCalls.get(callRoomId);
    if (!existing) return;
    if (existing.callerUserId !== authedUserId && existing.calleeUserId !== authedUserId) return;
    if (existing.state !== 'ringing') return;

    const cleared = clearCallSession(callRoomId);
    if (!cleared) return;

    emitToCallParticipants(io, cleared, 'call:rejected', {
      callRoomId,
      rejectedBy: authedUserId,
    });
  });

  socket.on('call:end', (payload: { callRoomId?: string; targetUserId?: string }) => {
    const callRoomId = typeof payload?.callRoomId === 'string' ? payload.callRoomId.trim() : '';
    if (!callRoomId) return;
    const existing = activeCalls.get(callRoomId);
    if (!existing) return;
    if (existing.callerUserId !== authedUserId && existing.calleeUserId !== authedUserId) return;

    const cleared = clearCallSession(callRoomId);
    if (!cleared) return;

    emitToCallParticipants(io, cleared, 'call:ended', {
      callRoomId,
      endedBy: authedUserId,
    });
  });

  socket.on('call:video-request', async (payload: { callRoomId?: string; requesterName?: string }) => {
    const callRoomId = typeof payload?.callRoomId === 'string' ? payload.callRoomId.trim() : '';
    if (!callRoomId) return;
    const session = activeCalls.get(callRoomId);
    if (!session || session.state !== 'accepted') return;
    if (session.callerUserId !== authedUserId && session.calleeUserId !== authedUserId) return;

    let requesterName = 'Partner';
    if (db && isUuid(authedUserId)) {
      const { data: reqRow } = await db
        .from('users')
        .select('name')
        .eq('id', authedUserId)
        .maybeSingle();
      if (reqRow?.name) requesterName = String(reqRow.name).slice(0, 60);
    }

    const peerId = session.callerUserId === authedUserId ? session.calleeUserId : session.callerUserId;
    const out = {
      callRoomId,
      requesterUserId: authedUserId,
      requesterName,
    };
    io.to(`user:${peerId}`).emit('call:video-request', out);
  });

  socket.on('call:video-response', (payload: { callRoomId?: string; accepted?: boolean }) => {
    const callRoomId = typeof payload?.callRoomId === 'string' ? payload.callRoomId.trim() : '';
    if (!callRoomId) return;
    const session = activeCalls.get(callRoomId);
    if (!session || session.state !== 'accepted') return;
    if (session.callerUserId !== authedUserId && session.calleeUserId !== authedUserId) return;

    const peerId = session.callerUserId === authedUserId ? session.calleeUserId : session.callerUserId;
    const accepted = Boolean(payload?.accepted);
    if (accepted) {
      session.mode = 'video';
    }
    io.to(`user:${peerId}`).emit('call:video-response', {
      callRoomId,
      accepted,
    });
  });
}
