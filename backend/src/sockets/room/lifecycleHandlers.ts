import { Server, Socket } from 'socket.io';
import { supabase } from '../../lib/supabase';
import {
  MicRequestItem,
  deletingUserIds,
  micRequestsByRoom,
  pkSessions,
  roomListeners,
  roomSeats,
} from '../../lib/state';
import { revokeLiveKitParticipantPublish } from '../../services/livekit';
import {
  defaultRedisBackend,
  deleteSeatInviteRedis,
  getMicQRedis,
  getSeatsRedis,
  getThemeRedis,
  setMicQRedis,
} from '../../services/redis';
import {
  addRoomListener,
  endRoomAuthoritative,
  hydrateSeatsFromSupabase,
  isValidRoomId,
  mutateRoomSeatLocked,
  removeRoomListener,
  verifyLiveRoomAccess,
  verifyRoomHost,
} from '../../services/rooms';
import { RoomHandlerDeps, RoomSocketContext, hasOtherActiveSocketInRoom } from './context';

export async function leaveRoomAndCleanup(
  socket: Socket,
  io: Server,
  authedUserId: string,
  roomId: string,
  deps: RoomHandlerDeps = {},
): Promise<void> {
  if (!isValidRoomId(roomId)) return;
  const db = deps.supabaseClient !== undefined ? deps.supabaseClient : supabase;
  const redisBackend = deps.redisBackend ?? defaultRedisBackend;
  const livekitService = deps.livekitService;

  const wasInRoom = socket.rooms.has(roomId);
  if (wasInRoom) {
    socket.leave(roomId);
  }

  const stillConnectedElsewhere =
    Boolean(authedUserId) && hasOtherActiveSocketInRoom(io, roomId, authedUserId, socket.id);

  if (!stillConnectedElsewhere && authedUserId) {
    try {
      await deleteSeatInviteRedis(roomId, authedUserId, redisBackend);
    } catch {
      // Ignore cleanup errors on disconnect
    }

    try {
      const micQueue = await getMicQRedis(roomId, redisBackend).catch(
        () => micRequestsByRoom.get(roomId) || [],
      );
      if (micQueue.some((item) => item.userId === authedUserId)) {
        const nextMicQ = micQueue.filter((item) => item.userId !== authedUserId);
        micRequestsByRoom.set(roomId, nextMicQ);
        await setMicQRedis(roomId, nextMicQ, redisBackend).catch(() => undefined);
        io.to(roomId).emit('mic:queue', nextMicQ);
      }
    } catch {
      // Best-effort mic queue cleanup on disconnect
    }

    try {
      const currentSeats = (await getSeatsRedis(roomId, redisBackend)) ?? roomSeats.get(roomId) ?? [];
      for (const seat of currentSeats) {
        if (seat.userId === authedUserId) {
          const res = await mutateRoomSeatLocked(roomId, 'leave', seat.seatNo, undefined, {
            db,
            redisBackend,
          });
          if (res.ok && res.changed) {
            io.to(roomId).emit('seat:update', res.seats);
            await revokeLiveKitParticipantPublish(roomId, authedUserId, livekitService);
          }
        }
      }
    } catch {
      // Best-effort cleanup on disconnect
    }

    try {
      const listenersList = await removeRoomListener(roomId, authedUserId, redisBackend);
      const socketCount = io.sockets?.adapter?.rooms?.get(roomId)?.size ?? 0;
      const count = Math.max(listenersList.length, socketCount);
      io.to(roomId).emit('room:listeners', { roomId, count, listenersList });
      if (db) {
        void Promise.resolve(
          db.from('rooms').update({ listeners_count: count }).eq('id', roomId),
        ).catch(() => undefined);
      }
    } catch {
      // Ignore transient listener cleanup error
    }
  } else {
    const listenersList = roomListeners.get(roomId) || [];
    const socketCount = io.sockets?.adapter?.rooms?.get(roomId)?.size ?? 0;
    const count = Math.max(listenersList.length, socketCount);
    io.to(roomId).emit('room:listeners', { roomId, count, listenersList });
  }
}

export function attachLifecycleHandlers(ctx: RoomSocketContext): void {
  const { socket, io, authedUserId, deps, db, redisBackend, livekitService, resolveUserProfile } = ctx;

  socket.on('room:join', async (payload: { roomId?: string; seatCount?: number } | undefined) => {
    const roomId = typeof payload?.roomId === 'string' ? payload.roomId.trim() : '';
    if (!authedUserId) {
      socket.emit('room:error', { code: 'UNAUTHORIZED', message: 'Authentication required' });
      return;
    }
    if (deletingUserIds.has(authedUserId)) {
      socket.emit('room:error', {
        roomId,
        code: 'ACCOUNT_DELETING',
        message: 'Account deletion in progress',
      });
      return;
    }
    if (!isValidRoomId(roomId)) {
      socket.emit('room:error', { code: 'INVALID_ROOM_ID', message: 'Invalid room ID' });
      return;
    }

    try {
      const access = await verifyLiveRoomAccess(roomId, authedUserId, db, redisBackend);
      if (!access.ok) {
        socket.emit('room:error', {
          roomId,
          code: access.code,
          message: access.message,
        });
        return;
      }

      if (!socket.rooms.has(roomId)) {
        socket.join(roomId);
      }

      const resolvedTheme = await getThemeRedis(roomId, redisBackend).catch(
        () => access.room.theme_id || 'midnight',
      );
      const themeId =
        resolvedTheme === 'midnight' && access.room.theme_id ? access.room.theme_id : resolvedTheme;
      const micQueue = await getMicQRedis(roomId, redisBackend).catch(
        () => [] as MicRequestItem[],
      );

      const seats = await hydrateSeatsFromSupabase(
        roomId,
        access.room.max_seats ?? payload?.seatCount ?? 12,
        db,
        redisBackend,
      );
      const profile = await resolveUserProfile(authedUserId);
      const listenersList = await addRoomListener(
        roomId,
        {
          userId: authedUserId,
          userName: profile.name,
          avatar: profile.avatar,
          joinedAt: Date.now(),
        },
        redisBackend,
      );
      const socketCount = io.sockets?.adapter?.rooms?.get(roomId)?.size ?? 0;
      const listeners = Math.max(listenersList.length, socketCount);

      if (db) {
        void Promise.resolve(
          db.from('rooms').update({ listeners_count: listeners }).eq('id', roomId),
        ).catch(() => undefined);
      }

      io.to(roomId).emit('room:listeners', { roomId, count: listeners, listenersList });
      if (typeof socket.to === 'function') {
        socket.to(roomId).emit('room:user_joined', {
          roomId,
          userId: authedUserId,
          userName: profile.name,
        });
      }

      const activePk = pkSessions.get(roomId);
      socket.emit('room:joined', {
        roomId,
        hostId: access.room.host_id,
        seats,
        listeners,
        listenersList,
        themeId,
        micQueue,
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
    } catch (err) {
      socket.emit('room:error', {
        roomId,
        code: 'ROOM_JOIN_FAILED',
        message: err instanceof Error ? err.message : 'Unable to join room',
      });
    }
  });

  socket.on('room:leave', async (payload: { roomId?: string } | undefined) => {
    const roomId = typeof payload?.roomId === 'string' ? payload.roomId.trim() : '';
    if (!roomId) return;
    await leaveRoomAndCleanup(socket, io, authedUserId, roomId, deps);
  });

  socket.on('room:end', async (payload: { roomId?: string } | undefined) => {
    const roomId = typeof payload?.roomId === 'string' ? payload.roomId.trim() : '';
    if (!isValidRoomId(roomId) || !authedUserId) {
      socket.emit('room:error', { code: 'INVALID_ROOM_ID', message: 'Invalid room ID' });
      return;
    }

    const isHost = await verifyRoomHost(roomId, authedUserId, db, redisBackend);
    if (!isHost) {
      socket.emit('room:error', {
        roomId,
        code: 'FORBIDDEN',
        message: 'Only the room host can end this room',
      });
      return;
    }

    try {
      await endRoomAuthoritative(roomId, io, db, redisBackend, livekitService);
    } catch (err) {
      socket.emit('room:error', {
        roomId,
        code: 'ROOM_END_FAILED',
        message: err instanceof Error ? err.message : 'Failed to end room',
      });
    }
  });
}
