import { Server } from 'socket.io';
import { supabase } from '../lib/supabase';
import { pendingHostDisconnectTimers, roomSeats } from '../lib/state';
import { endHostLiveRooms, persistSeatToSupabase } from '../services/rooms';
import { attachRoomHandlers } from './room';
import { attachGiftHandlers } from './gift';
import { attachPkHandlers } from './pk';
import { attachCallHandlers } from './calls';

export function attachSocketHandlers(io: Server): void {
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

  io.on('connection', (socket) => {
    const authedUserId = String(socket.data.userId || '');
    if (authedUserId) {
      socket.join(`user:${authedUserId}`);
      const existingTimer = pendingHostDisconnectTimers.get(authedUserId);
      if (existingTimer) {
        clearTimeout(existingTimer);
        pendingHostDisconnectTimers.delete(authedUserId);
      }
    }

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
      const count = io.sockets.adapter.rooms.get(roomId)?.size ?? 0;
      io.to(roomId).emit('room:listeners', { roomId, count });
    };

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

      const timer = setTimeout(() => {
        pendingHostDisconnectTimers.delete(authedUserId);
        const activeCount = io.sockets.adapter.rooms.get(`user:${authedUserId}`)?.size ?? 0;
        if (activeCount === 0) {
          void endHostLiveRooms(authedUserId, io);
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
