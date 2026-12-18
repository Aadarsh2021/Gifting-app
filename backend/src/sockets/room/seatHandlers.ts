import { MicRequestItem, roomSeats } from '../../lib/state';
import {
  removeLiveKitParticipant,
  revokeLiveKitParticipantPublish,
} from '../../services/livekit';
import {
  getListenersRedis,
  getMicQRedis,
  getSeatsRedis,
  setMicQRedis,
} from '../../services/redis';
import {
  consumeSeatInvite,
  createSeatInvite,
  isPairBlocked,
  lockAllSeatsLocked,
  mutateRoomSeatLocked,
  rejectSeatInvite,
  verifyLiveRoomAccess,
  verifyRoomHost,
} from '../../services/rooms';
import { RoomSocketContext } from './context';

export function attachSeatHandlers(ctx: RoomSocketContext): void {
  const {
    socket,
    io,
    authedUserId,
    db,
    redisBackend,
    livekitService,
    resolveUserProfile,
    requireRoomMembership,
  } = ctx;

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
          { db, redisBackend, isHost: access.room.host_id === authedUserId },
        );
        if (!result.ok) {
          socket.emit('seat:error', {
            roomId,
            seatNo,
            code: result.code,
            message: result.message,
            ...(result.seats ? { seats: result.seats } : {}),
          });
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
    'seat:switch',
    async (
      payload:
        | {
            roomId?: string;
            fromSeatNo?: number;
            toSeatNo?: number;
            seatNo?: number;
            user?: { id?: string; name?: string; avatar?: string };
          }
        | undefined,
    ) => {
      const roomId = payload?.roomId;
      if (!requireRoomMembership(roomId, 'seat:error')) return;

      const access = await verifyLiveRoomAccess(roomId, authedUserId, db, redisBackend);
      if (!access.ok) {
        socket.emit('seat:error', { roomId, code: access.code, message: access.message });
        return;
      }

      const toSeatNo = Number(payload?.toSeatNo ?? payload?.seatNo);
      const fromSeatNo =
        payload?.fromSeatNo !== undefined && Number.isInteger(Number(payload.fromSeatNo))
          ? Number(payload.fromSeatNo)
          : undefined;

      try {
        const profile = await resolveUserProfile(authedUserId, roomId);
        const result = await mutateRoomSeatLocked(
          roomId,
          'switch',
          toSeatNo,
          { id: authedUserId, name: profile.name, avatar: profile.avatar },
          { fromSeatNo, db, redisBackend },
        );
        if (!result.ok) {
          socket.emit('seat:error', {
            roomId,
            seatNo: toSeatNo,
            code: result.code,
            message: result.message,
            ...(result.seats ? { seats: result.seats } : {}),
          });
          return;
        }
        if (result.changed) {
          io.to(roomId).emit('seat:update', result.seats);
        }
        socket.emit('seat:switched', {
          roomId,
          fromSeatNo: result.fromSeatNo ?? fromSeatNo ?? null,
          toSeatNo,
          seats: result.seats,
        });
      } catch (err) {
        socket.emit('seat:error', {
          roomId,
          seatNo: toSeatNo,
          code: 'SEAT_UNAVAILABLE',
          message: err instanceof Error ? err.message : 'Seat switch temporarily unavailable',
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

    const access = await verifyLiveRoomAccess(roomId, authedUserId, db, redisBackend);
    if (!access.ok) {
      socket.emit('seat:error', { roomId, code: access.code, message: access.message });
      return;
    }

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
        socket.emit('seat:error', {
          roomId,
          seatNo,
          code: result.code,
          message: result.message,
          ...(result.seats ? { seats: result.seats } : {}),
        });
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
      const isHost = await verifyRoomHost(roomId, authedUserId, db, redisBackend);
      const result = await mutateRoomSeatLocked(roomId, 'leave', seatNo, undefined, {
        actorUserId: authedUserId,
        isHost,
        db,
        redisBackend,
      });
      if (!result.ok) {
        socket.emit('seat:error', {
          roomId,
          seatNo,
          code: result.code,
          message: result.message,
          ...(result.seats ? { seats: result.seats } : {}),
        });
        return;
      }
      if (result.changed) {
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
        const isHost = await verifyRoomHost(roomId, authedUserId, db, redisBackend);
        const currentSeats = (await getSeatsRedis(roomId, redisBackend)) ?? roomSeats.get(roomId) ?? [];
        const seat = currentSeats.find((s) => s.seatNo === seatNo);
        const shouldMute = typeof payload?.muted === 'boolean' ? payload.muted : !(seat?.muted ?? false);
        const result = await mutateRoomSeatLocked(
          roomId,
          shouldMute ? 'mute' : 'unmute',
          seatNo,
          undefined,
          { actorUserId: authedUserId, isHost, db, redisBackend },
        );
        if (!result.ok) {
          socket.emit('seat:error', {
            roomId,
            seatNo,
            code: result.code,
            message: result.message,
            ...(result.seats ? { seats: result.seats } : {}),
          });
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
          message: err instanceof Error ? err.message : 'Failed to update seat mute',
        });
      }
    },
  );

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
      const result = await lockAllSeatsLocked(roomId, shouldLock, { db, redisBackend });
      if (result.ok && result.changed) {
        io.to(roomId).emit('seat:update', result.seats);
      }
    } catch (err) {
      socket.emit('seat:error', {
        roomId,
        code: 'SEAT_UNAVAILABLE',
        message: err instanceof Error ? err.message : 'Failed to update seat locks',
      });
    }
  });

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
