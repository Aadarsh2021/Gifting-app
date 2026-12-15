import { Server } from 'socket.io';
import { supabase } from '../lib/supabase';
import { deletingUserIds, pendingHostDisconnectTimers } from '../lib/state';
import { endHostLiveRooms } from '../services/rooms';
import { attachRoomHandlers, leaveRoomAndCleanup } from './room';
import { attachGiftHandlers } from './gift';
import { attachPkHandlers } from './pk';
import { attachCallHandlers } from './calls';

export function attachSocketHandlers(io: Server): void {
  io.use(async (socket, next) => {
    if (!supabase) {
      if (process.env.NODE_ENV === 'production') {
        return next(new Error('Unauthorized: authentication service unavailable'));
      }
      const fallbackId =
        typeof socket.handshake.auth?.userId === 'string'
          ? socket.handshake.auth.userId.trim()
          : '';
      if (!fallbackId) {
        return next(new Error('Unauthorized: user identity required'));
      }
      if (deletingUserIds.has(fallbackId)) {
        return next(new Error('Unauthorized: account deletion in progress'));
      }
      socket.data.userId = fallbackId;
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
      if (deletingUserIds.has(data.user.id)) {
        return next(new Error('Unauthorized: account deletion in progress'));
      }
      socket.data.userId = data.user.id;
      return next();
    } catch {
      return next(new Error('Unauthorized'));
    }
  });

  io.on('connection', (socket) => {
    const authedUserId = String(socket.data.userId || '');
    if (authedUserId) {
      if (deletingUserIds.has(authedUserId)) {
        socket.disconnect(true);
        return;
      }
      socket.join(`user:${authedUserId}`);
      const existingTimer = pendingHostDisconnectTimers.get(authedUserId);
      if (existingTimer) {
        clearTimeout(existingTimer);
        pendingHostDisconnectTimers.delete(authedUserId);
      }
    }

    socket.on('disconnecting', () => {
      for (const roomId of socket.rooms) {
        if (roomId !== socket.id && !roomId.startsWith('user:') && !roomId.startsWith('call-')) {
          void leaveRoomAndCleanup(socket, io, authedUserId, roomId);
        }
      }
    });

    socket.on('disconnect', () => {
      if (!authedUserId) return;
      const remainingSockets = io.sockets.adapter.rooms.get(`user:${authedUserId}`)?.size ?? 0;
      if (remainingSockets > 0) return;

      const existingTimer = pendingHostDisconnectTimers.get(authedUserId);
      if (existingTimer) clearTimeout(existingTimer);

      const timer = setTimeout(() => {
        pendingHostDisconnectTimers.delete(authedUserId);
        const activeCount = io.sockets.adapter.rooms.get(`user:${authedUserId}`)?.size ?? 0;
        if (activeCount === 0) {
          void endHostLiveRooms(authedUserId, io).catch((err) => {
            console.error('[Socket] Failed to end host live rooms on disconnect:', err);
          });
        }
      }, 25000);
      pendingHostDisconnectTimers.set(authedUserId, timer);
    });

    attachRoomHandlers(socket, io, authedUserId);
    attachGiftHandlers(socket, io, authedUserId);
    attachPkHandlers(socket, io, authedUserId);
    attachCallHandlers(socket, io, authedUserId);
  });
}
