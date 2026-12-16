import { Server, Socket } from 'socket.io';
import { isUuid, supabase } from '../lib/supabase';
import {
  MicRequestItem,
  deletingUserIds,
  micRequestsByRoom,
  pkSessions,
  roomListeners,
  roomSeats,
} from '../lib/state';
import {
  LiveKitRoomService,
  removeLiveKitParticipant,
  revokeLiveKitParticipantPublish,
} from '../services/livekit';
import {
  RedisBackend,
  defaultRedisBackend,
  deleteSeatInviteRedis,
  getListenersRedis,
  getMicQRedis,
  getSeatsRedis,
  getThemeRedis,
  setMicQRedis,
  setThemeRedis,
} from '../services/redis';
import {
  RoomDbClient,
  addRoomListener,
  consumeSeatInvite,
  createSeatInvite,
  endRoomAuthoritative,
  hydrateSeatsFromSupabase,
  isPairBlocked,
  isValidRoomId,
  mutateRoomSeatLocked,
  rejectSeatInvite,
  removeRoomListener,
  verifyLiveRoomAccess,
  verifyRoomHost,
} from '../services/rooms';

export interface RoomHandlerDeps {
  supabaseClient?: RoomDbClient;
  redisBackend?: RedisBackend;
  livekitService?: LiveKitRoomService | null;
}

function hasOtherActiveSocketInRoom(
  io: Server,
  roomId: string,
  userId: string,
  excludeSocketId: string,
): boolean {
  const roomSocketIds = io.sockets?.adapter?.rooms?.get(roomId);
  const socketsMap = io.sockets?.sockets;
  if (!roomSocketIds || !socketsMap) return false;
  for (const sid of roomSocketIds) {
    if (sid === excludeSocketId) continue;
    const other = socketsMap.get(sid);
    if (other && String(other.data?.userId || '') === userId) {
      return true;
    }
  }
  return false;
}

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

export function attachRoomHandlers(
  socket: Socket,
  io: Server,
  authedUserId: string,
  deps: RoomHandlerDeps = {},
) {
  const db = deps.supabaseClient !== undefined ? deps.supabaseClient : supabase;
  const redisBackend = deps.redisBackend ?? defaultRedisBackend;
  const livekitService = deps.livekitService;

  const chatBucket = { count: 0, resetAt: Date.now() + 10_000 };
  const reactionBucket = { count: 0, resetAt: Date.now() + 10_000 };

  const checkBucket = (bucket: { count: number; resetAt: number }, max: number) => {
    const now = Date.now();
    if (now > bucket.resetAt) {
      bucket.count = 0;
      bucket.resetAt = now + 10_000;
    }
    bucket.count += 1;
    return bucket.count <= max;
  };

  const resolveUserProfile = async (
    userId: string,
    roomId?: string,
  ): Promise<{ name: string; avatar: string }> => {
    if (roomId) {
      const cachedListener = (roomListeners.get(roomId) || []).find((l) => l.userId === userId);
      if (cachedListener) return { name: cachedListener.userName, avatar: cachedListener.avatar };
    }
    if (db && isUuid(userId)) {
      try {
        const { data } = await db
          .from('users')
          .select('name, avatar_url')
          .eq('id', userId)
          .maybeSingle();
        if (data) {
          return {
            name: String(data.name || 'Speaker').slice(0, 60),
            avatar: data.avatar_url ? String(data.avatar_url) : '',
          };
        }
      } catch {
        // Fallback below
      }
    }
    return { name: 'Guest', avatar: '' };
  };

  const requireRoomMembership = (roomId: unknown, errorEvent = 'seat:error'): roomId is string => {
    if (!isValidRoomId(roomId)) {
      socket.emit(errorEvent, { code: 'INVALID_ROOM_ID', message: 'Invalid room ID' });
      return false;
    }
    if (!authedUserId) {
      socket.emit(errorEvent, { code: 'UNAUTHORIZED', message: 'Authentication required' });
      return false;
    }
    if (deletingUserIds.has(authedUserId)) {
      socket.emit(errorEvent, {
        roomId,
        code: 'ACCOUNT_DELETING',
        message: 'Account deletion in progress',
      });
      return false;
    }
    if (!socket.rooms.has(roomId)) {
      socket.emit(errorEvent, {
        roomId,
        code: 'NOT_IN_ROOM',
        message: 'Join the room before performing this action',
      });
      return false;
    }
    return true;
  };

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

  socket.on(
    'seat:join',
    async (payload: { roomId?: string; seatNo?: number; user?: { id?: string; name?: string; avatar?: string } } | undefined) => {
      const roomId = payload?.roomId;
      if (!requireRoomMembership(roomId, 'seat:error')) return;

      const access = await verifyLiveRoomAccess(roomId, authedUserId, db, redisBackend);
      if (!access.ok) {
        socket.emit('seat:error', { roomId, code: access.code, message: access.message });
        return;
      }

      const seatNo = Number(payload?.seatNo);
      try {
        const profile = await resolveUserProfile(authedUserId, roomId);
        const result = await mutateRoomSeatLocked(
          roomId,
          'take',
          seatNo,
          { id: authedUserId, name: profile.name, avatar: profile.avatar },
          { db, redisBackend },
        );
        if (!result.ok) {
          socket.emit('seat:error', { roomId, seatNo, code: result.code, message: result.message });
          return;
        }
        if (result.changed) {
          io.to(roomId).emit('seat:update', result.seats);
        }
      } catch (err) {
        socket.emit('seat:error', {
          roomId,
          seatNo,
          code: 'SEAT_UNAVAILABLE',
          message: err instanceof Error ? err.message : 'Seat service temporarily unavailable',
        });
      }
    },
  );

  socket.on(
    'seat:invite',
    async (payload: { roomId?: string; targetUserId?: string; seatNo?: number } | undefined) => {
      const roomId = payload?.roomId;
      if (!requireRoomMembership(roomId, 'seat:error')) return;

      const isHost = await verifyRoomHost(roomId, authedUserId, db, redisBackend);
      if (!isHost) {
        socket.emit('seat:error', {
          roomId,
          code: 'FORBIDDEN',
          message: 'Only the room host can invite participants to a seat',
        });
        return;
      }

      const targetUserId =
        typeof payload?.targetUserId === 'string' ? payload.targetUserId.trim() : '';
      if (!targetUserId || targetUserId === authedUserId) {
        socket.emit('seat:error', { roomId, code: 'INVALID_TARGET', message: 'Invalid invite target' });
        return;
      }

      if (await isPairBlocked(authedUserId, targetUserId, db)) {
        socket.emit('seat:error', { roomId, code: 'BLOCKED', message: 'Cannot invite blocked user' });
        return;
      }

      try {
        const listeners = (await getListenersRedis(roomId, redisBackend)) ?? [];
        if (!listeners.some((l) => l.userId === targetUserId)) {
          socket.emit('seat:error', {
            roomId,
            code: 'NOT_IN_ROOM',
            message: 'Participant must be in the room to be invited',
          });
          return;
        }

        const seats = (await getSeatsRedis(roomId, redisBackend)) ?? roomSeats.get(roomId) ?? [];
        if (seats.some((s) => s.userId === targetUserId)) {
          socket.emit('seat:error', {
            roomId,
            code: 'ALREADY_SEATED',
            message: 'Participant is already on a seat',
          });
          return;
        }

        const requestedSeatNo = payload?.seatNo !== undefined ? Number(payload.seatNo) : null;
        const targetSeat = requestedSeatNo
          ? seats.find((s) => s.seatNo === requestedSeatNo && !s.userId)
          : seats.find((s) => s.seatNo > 1 && !s.userId && !s.locked) ??
            seats.find((s) => s.seatNo > 1 && !s.userId);
        if (!targetSeat) {
          socket.emit('seat:error', {
            roomId,
            code: 'NO_OPEN_SEAT',
            message: 'No open seat available for invitation',
          });
          return;
        }

        const hostProfile = await resolveUserProfile(authedUserId, roomId);
        const expiresAt = Date.now() + 45_000;
        await createSeatInvite(
          {
            roomId,
            seatNo: targetSeat.seatNo,
            hostId: authedUserId,
            hostName: hostProfile.name,
            targetUserId,
            expiresAt,
          },
          45,
          redisBackend,
        );

        io.to(`user:${targetUserId}`).emit('seat:invited', {
          roomId,
          seatNo: targetSeat.seatNo,
          hostId: authedUserId,
          hostName: hostProfile.name,
          expiresAt,
        });
        socket.emit('seat:invite_sent', {
          roomId,
          targetUserId,
          seatNo: targetSeat.seatNo,
          expiresAt,
        });
      } catch (err) {
        socket.emit('seat:error', {
          roomId,
          code: 'INVITE_FAILED',
          message: err instanceof Error ? err.message : 'Failed to send seat invitation',
        });
      }
    },
  );

  socket.on('seat:accept', async (payload: { roomId?: string; seatNo?: number } | undefined) => {
    const roomId = payload?.roomId;
    if (!requireRoomMembership(roomId, 'seat:error')) return;

    const seatNo = Number(payload?.seatNo);
    try {
      const inviteCheck = await consumeSeatInvite(roomId, authedUserId, seatNo, redisBackend);
      if (!inviteCheck.ok) {
        socket.emit('seat:error', {
          roomId,
          seatNo,
          code: 'INVITE_REQUIRED',
          message: inviteCheck.message,
        });
        return;
      }

      const profile = await resolveUserProfile(authedUserId, roomId);
      const result = await mutateRoomSeatLocked(
        roomId,
        'take',
        seatNo,
        { id: authedUserId, name: profile.name, avatar: profile.avatar },
        { viaInvite: true, db, redisBackend },
      );
      if (!result.ok) {
        socket.emit('seat:error', { roomId, seatNo, code: result.code, message: result.message });
        return;
      }

      io.to(roomId).emit('seat:update', result.seats);
      io.to(`user:${authedUserId}`).emit('seat:accepted', { roomId, seatNo });
    } catch (err) {
      socket.emit('seat:error', {
        roomId,
        seatNo,
        code: 'SEAT_UNAVAILABLE',
        message: err instanceof Error ? err.message : 'Failed to accept seat invitation',
      });
    }
  });

  socket.on('seat:reject', async (payload: { roomId?: string; seatNo?: number } | undefined) => {
    const roomId = payload?.roomId;
    if (!requireRoomMembership(roomId, 'seat:error')) return;

    const seatNo = payload?.seatNo !== undefined ? Number(payload.seatNo) : undefined;
    try {
      const invite = await rejectSeatInvite(roomId, authedUserId, seatNo, redisBackend);
      if (invite) {
        io.to(`user:${invite.hostId}`).emit('seat:rejected', {
          roomId,
          seatNo: invite.seatNo,
          targetUserId: authedUserId,
        });
      }
    } catch {
      // Idempotent reject
    }
  });

  socket.on('seat:remove', async (payload: { roomId?: string; seatNo?: number } | undefined) => {
    const roomId = payload?.roomId;
    if (!requireRoomMembership(roomId, 'seat:error')) return;

    const seatNo = Number(payload?.seatNo);
    const isHost = await verifyRoomHost(roomId, authedUserId, db, redisBackend);
    if (!isHost) {
      socket.emit('seat:error', {
        roomId,
        seatNo,
        code: 'FORBIDDEN',
        message: 'Only the room host can remove a speaker from a seat',
      });
      return;
    }
    if (seatNo === 1) {
      socket.emit('seat:error', {
        roomId,
        seatNo,
        code: 'FORBIDDEN',
        message: 'Host seat #1 cannot be forcibly removed',
      });
      return;
    }

    try {
      const result = await mutateRoomSeatLocked(roomId, 'leave', seatNo, undefined, {
        db,
        redisBackend,
      });
      if (!result.ok) {
        socket.emit('seat:error', { roomId, seatNo, code: result.code, message: result.message });
        return;
      }
      if (result.changed) {
        io.to(roomId).emit('seat:update', result.seats);
        if (result.previousUserId && result.previousUserId !== authedUserId) {
          io.to(`user:${result.previousUserId}`).emit('seat:removed', { roomId, seatNo });
          await revokeLiveKitParticipantPublish(roomId, result.previousUserId, livekitService);
          await removeLiveKitParticipant(roomId, result.previousUserId, {
            service: livekitService,
          });
        }
      }
    } catch (err) {
      socket.emit('seat:error', {
        roomId,
        seatNo,
        code: 'SEAT_UNAVAILABLE',
        message: err instanceof Error ? err.message : 'Failed to remove speaker',
      });
    }
  });

  socket.on('seat:leave', async (payload: { roomId?: string; seatNo?: number } | undefined) => {
    const roomId = payload?.roomId;
    if (!requireRoomMembership(roomId, 'seat:error')) return;

    const seatNo = Number(payload?.seatNo);
    try {
      const currentSeats = (await getSeatsRedis(roomId, redisBackend)) ?? roomSeats.get(roomId) ?? [];
      const seat = currentSeats.find((s) => s.seatNo === seatNo);
      if (!seat) {
        socket.emit('seat:error', { roomId, seatNo, code: 'SEAT_NOT_FOUND', message: 'Seat not found' });
        return;
      }
      if (!seat.userId) return; // Idempotent leave

      const isHost = await verifyRoomHost(roomId, authedUserId, db, redisBackend);
      if (seat.userId !== authedUserId && !isHost) {
        socket.emit('seat:error', {
          roomId,
          seatNo,
          code: 'FORBIDDEN',
          message: 'Not authorized to remove another user from this seat',
        });
        return;
      }

      const result = await mutateRoomSeatLocked(roomId, 'leave', seatNo, undefined, {
        db,
        redisBackend,
      });
      if (result.ok && result.changed) {
        io.to(roomId).emit('seat:update', result.seats);
        const departedUserId = result.previousUserId || authedUserId;
        await revokeLiveKitParticipantPublish(roomId, departedUserId, livekitService);
        if (result.previousUserId && result.previousUserId !== authedUserId) {
          io.to(`user:${result.previousUserId}`).emit('seat:removed', { roomId, seatNo });
          await removeLiveKitParticipant(roomId, result.previousUserId, {
            service: livekitService,
          });
        }
      }
    } catch (err) {
      socket.emit('seat:error', {
        roomId,
        seatNo,
        code: 'SEAT_UNAVAILABLE',
        message: err instanceof Error ? err.message : 'Failed to vacate seat',
      });
    }
  });

  socket.on(
    'seat:lock',
    async (payload: { roomId?: string; seatNo?: number; locked?: boolean } | undefined) => {
      const roomId = payload?.roomId;
      if (!requireRoomMembership(roomId, 'seat:error')) return;

      const seatNo = Number(payload?.seatNo);
      const isHost = await verifyRoomHost(roomId, authedUserId, db, redisBackend);
      if (!isHost) {
        socket.emit('seat:error', {
          roomId,
          seatNo,
          code: 'FORBIDDEN',
          message: 'Only the room host can lock or unlock seats',
        });
        return;
      }

      try {
        const currentSeats = (await getSeatsRedis(roomId, redisBackend)) ?? roomSeats.get(roomId) ?? [];
        const seat = currentSeats.find((s) => s.seatNo === seatNo);
        if (!seat) return;
        const shouldLock = typeof payload?.locked === 'boolean' ? payload.locked : !seat.locked;
        const result = await mutateRoomSeatLocked(
          roomId,
          shouldLock ? 'lock' : 'unlock',
          seatNo,
          undefined,
          { db, redisBackend },
        );
        if (result.ok && result.changed) {
          io.to(roomId).emit('seat:update', result.seats);
        }
      } catch (err) {
        socket.emit('seat:error', {
          roomId,
          seatNo,
          code: 'SEAT_UNAVAILABLE',
          message: err instanceof Error ? err.message : 'Failed to update seat lock',
        });
      }
    },
  );

  socket.on(
    'seat:mute',
    async (payload: { roomId?: string; seatNo?: number; muted?: boolean } | undefined) => {
      const roomId = payload?.roomId;
      if (!requireRoomMembership(roomId, 'seat:error')) return;

      const seatNo = Number(payload?.seatNo);
      try {
        const currentSeats = (await getSeatsRedis(roomId, redisBackend)) ?? roomSeats.get(roomId) ?? [];
        const seat = currentSeats.find((s) => s.seatNo === seatNo);
        if (!seat) return;

        const isHost = await verifyRoomHost(roomId, authedUserId, db, redisBackend);
        if (seat.userId !== authedUserId && !isHost) {
          socket.emit('seat:error', {
            roomId,
            seatNo,
            code: 'FORBIDDEN',
            message: 'Not authorized to mute or unmute this seat',
          });
          return;
        }

        const shouldMute = typeof payload?.muted === 'boolean' ? payload.muted : !seat.muted;
        const result = await mutateRoomSeatLocked(
          roomId,
          shouldMute ? 'mute' : 'unmute',
          seatNo,
          undefined,
          { db, redisBackend },
        );
        if (result.ok && result.changed) {
          io.to(roomId).emit('seat:update', result.seats);
        }
      } catch (err) {
        socket.emit('seat:error', {
          roomId,
          seatNo,
          code: 'SEAT_UNAVAILABLE',
          message: err instanceof Error ? err.message : 'Failed to update seat mute',
        });
      }
    },
  );

  socket.on(
    'chat:message',
    async (payload: { clientMsgId?: string; roomId?: string; user?: string; text?: string } | undefined) => {
      const roomId = payload?.roomId;
      if (!requireRoomMembership(roomId, 'chat:error')) return;
      if (!checkBucket(chatBucket, 15)) {
        socket.emit('chat:error', { error: 'Rate limit exceeded' });
        return;
      }
      const text = typeof payload?.text === 'string' ? payload.text.trim().slice(0, 500) : '';
      if (!text) return;

      const profile = await resolveUserProfile(authedUserId, roomId);
      io.to(roomId).emit('chat:message', {
        clientMsgId: payload?.clientMsgId,
        roomId,
        user: profile.name,
        userId: authedUserId,
        text,
      });
    },
  );

  socket.on(
    'seat:reaction',
    async (payload: { roomId?: string; seatNo?: number; emoji?: string } | undefined) => {
      const roomId = payload?.roomId;
      if (!requireRoomMembership(roomId, 'seat:error')) return;
      if (!checkBucket(reactionBucket, 30)) return;

      const emoji = typeof payload?.emoji === 'string' ? payload.emoji.trim().slice(0, 16) : '';
      if (!emoji) return;

      let validatedSeatNo: number | undefined;
      if (payload?.seatNo !== undefined && payload?.seatNo !== null) {
        const sNo = Number(payload.seatNo);
        const seats = (await getSeatsRedis(roomId, redisBackend)) ?? roomSeats.get(roomId) ?? [];
        if (seats.some((s) => s.seatNo === sNo && s.userId === authedUserId)) {
          validatedSeatNo = sNo;
        }
      }

      io.to(roomId).emit('seat:reaction', {
        roomId,
        seatNo: validatedSeatNo,
        emoji,
        senderId: authedUserId,
      });
    },
  );

  socket.on('room:theme', async (payload: { roomId?: string; themeId?: string } | undefined) => {
    const roomId = payload?.roomId;
    if (!requireRoomMembership(roomId, 'room:error')) return;

    const themeId = typeof payload?.themeId === 'string' ? payload.themeId.trim().slice(0, 40) : '';
    if (!themeId) return;

    const isHost = await verifyRoomHost(roomId, authedUserId, db, redisBackend);
    if (!isHost) {
      socket.emit('room:error', {
        roomId,
        code: 'FORBIDDEN',
        message: 'Only the room host can change the room theme',
      });
      return;
    }

    try {
      await setThemeRedis(roomId, themeId, redisBackend);
    } catch (err) {
      socket.emit('room:error', {
        roomId,
        code: 'THEME_UNAVAILABLE',
        message: err instanceof Error ? err.message : 'Failed to persist room theme',
      });
      return;
    }
    if (db) {
      try {
        await db.from('rooms').update({ theme_id: themeId }).eq('id', roomId);
      } catch {
        // Ignore transient Supabase theme sync error
      }
    }
    io.to(roomId).emit('room:theme_updated', { roomId, themeId });
  });

  socket.on('room:notice', async (payload: { roomId?: string; notice?: string } | undefined) => {
    const roomId = payload?.roomId;
    if (!requireRoomMembership(roomId, 'room:error')) return;

    const isHost = await verifyRoomHost(roomId, authedUserId, db, redisBackend);
    if (!isHost) {
      socket.emit('room:error', {
        roomId,
        code: 'FORBIDDEN',
        message: 'Only the room host can update the room notice',
      });
      return;
    }

    const notice = typeof payload?.notice === 'string' ? payload.notice.trim().slice(0, 140) : '';
    io.to(roomId).emit('room:notice_updated', { roomId, notice });
  });

  socket.on('seat:lock_all', async (payload: { roomId?: string; locked?: boolean } | undefined) => {
    const roomId = payload?.roomId;
    if (!requireRoomMembership(roomId, 'seat:error')) return;

    const isHost = await verifyRoomHost(roomId, authedUserId, db, redisBackend);
    if (!isHost) {
      socket.emit('seat:error', {
        roomId,
        code: 'FORBIDDEN',
        message: 'Only the room host can lock or unlock all seats',
      });
      return;
    }

    try {
      const shouldLock = Boolean(payload?.locked);
      const currentSeats = (await getSeatsRedis(roomId, redisBackend)) ?? roomSeats.get(roomId) ?? [];
      let latestSeats = currentSeats;
      let anyChanged = false;
      for (const seat of currentSeats) {
        if (seat.seatNo <= 1 || seat.userId || seat.locked === shouldLock) continue;
        const result = await mutateRoomSeatLocked(
          roomId,
          shouldLock ? 'lock' : 'unlock',
          seat.seatNo,
          undefined,
          { db, redisBackend },
        );
        if (result.ok) {
          latestSeats = result.seats;
          if (result.changed) anyChanged = true;
        }
      }
      if (anyChanged) {
        io.to(roomId).emit('seat:update', latestSeats);
      }
    } catch (err) {
      socket.emit('seat:error', {
        roomId,
        code: 'SEAT_UNAVAILABLE',
        message: err instanceof Error ? err.message : 'Failed to update seat locks',
      });
    }
  });

  // Mic Request Queue (Raise Hand -> Host Approve / Reject)
  socket.on(
    'mic:request',
    async (payload: { roomId?: string; userName?: string; avatar?: string } | undefined) => {
      const roomId = payload?.roomId;
      if (!requireRoomMembership(roomId, 'seat:error')) return;

      try {
        const profile = await resolveUserProfile(authedUserId, roomId);
        const list = [...(await getMicQRedis(roomId, redisBackend))];
        if (!list.some((item) => item.userId === authedUserId)) {
          list.push({
            userId: authedUserId,
            userName: profile.name,
            avatar: profile.avatar,
            requestedAt: Date.now(),
          });
          await setMicQRedis(roomId, list, redisBackend);
        }
        io.to(roomId).emit('mic:queue', list);
      } catch (err) {
        socket.emit('seat:error', {
          roomId,
          code: 'MIC_QUEUE_UNAVAILABLE',
          message: err instanceof Error ? err.message : 'Mic queue temporarily unavailable',
        });
      }
    },
  );

  socket.on(
    'mic:resolve',
    async (payload: { roomId?: string; targetUserId?: string; approve?: boolean } | undefined) => {
      const roomId = payload?.roomId;
      if (!requireRoomMembership(roomId, 'seat:error')) return;

      const targetUserId =
        typeof payload?.targetUserId === 'string' ? payload.targetUserId.trim() : '';
      if (!targetUserId) return;

      const isHost = await verifyRoomHost(roomId, authedUserId, db, redisBackend);
      if (!isHost) {
        socket.emit('seat:error', {
          roomId,
          code: 'FORBIDDEN',
          message: 'Only the room host can resolve mic requests',
        });
        return;
      }

      let list: MicRequestItem[];
      try {
        list = await getMicQRedis(roomId, redisBackend);
      } catch (err) {
        socket.emit('seat:error', {
          roomId,
          code: 'MIC_QUEUE_UNAVAILABLE',
          message: err instanceof Error ? err.message : 'Mic queue temporarily unavailable',
        });
        return;
      }
      const target = list.find((item) => item.userId === targetUserId);
      const nextList = list.filter((item) => item.userId !== targetUserId);
      try {
        await setMicQRedis(roomId, nextList, redisBackend);
      } catch (err) {
        socket.emit('seat:error', {
          roomId,
          code: 'MIC_QUEUE_UNAVAILABLE',
          message: err instanceof Error ? err.message : 'Mic queue temporarily unavailable',
        });
        return;
      }
      io.to(roomId).emit('mic:queue', nextList);

      if (payload?.approve && target) {
        try {
          const seats = (await getSeatsRedis(roomId, redisBackend)) ?? roomSeats.get(roomId) ?? [];
          const openSeat = seats.find((s) => s.seatNo > 1 && !s.userId && !s.locked);
          if (!openSeat) {
            socket.emit('seat:error', {
              roomId,
              code: 'NO_OPEN_SEAT',
              message: 'No open unlocked seat available',
            });
            return;
          }
          const res = await mutateRoomSeatLocked(
            roomId,
            'take',
            openSeat.seatNo,
            {
              id: target.userId,
              name: target.userName,
              avatar: target.avatar,
            },
            { viaInvite: true, db, redisBackend },
          );
          if (res.ok) {
            io.to(roomId).emit('seat:update', res.seats);
            io.to(`user:${targetUserId}`).emit('mic:resolved', {
              roomId,
              approved: true,
              seatNo: openSeat.seatNo,
            });
          } else {
            socket.emit('seat:error', { roomId, code: res.code, message: res.message });
          }
        } catch (err) {
          socket.emit('seat:error', {
            roomId,
            code: 'SEAT_UNAVAILABLE',
            message: err instanceof Error ? err.message : 'Could not assign seat',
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
}
