import { Server, Socket } from 'socket.io';
import { supabase } from '../lib/supabase';
import { micRequestsByRoom, pkSessions, roomHostIds, roomSeats, roomThemesByRoom } from '../lib/state';
import { deleteRoomRedis, getThemeRedis, getMicQRedis, setThemeRedis, setMicQRedis } from '../services/redis';
import { endHostLiveRooms, hydrateSeatsFromSupabase, isRoomHostOrUnowned, mutateRoomSeat, persistSeatToSupabase } from '../services/rooms';

export function attachRoomHandlers(socket: Socket, io: Server, authedUserId: string) {
  const chatBucket = { count: 0, resetAt: Date.now() + 10_000 };
  const checkChatRateLimit = () => {
    const now = Date.now();
    if (now > chatBucket.resetAt) {
      chatBucket.count = 0;
      chatBucket.resetAt = now + 10_000;
    }
    chatBucket.count += 1;
    return chatBucket.count <= 15;
  };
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
    if (!roomThemesByRoom.has(roomId)) {
      const cachedTheme = await getThemeRedis(roomId);
      if (cachedTheme) roomThemesByRoom.set(roomId, cachedTheme);
    }
    if (!micRequestsByRoom.has(roomId)) {
      const cachedMicQ = await getMicQRedis(roomId);
      if (cachedMicQ) micRequestsByRoom.set(roomId, cachedMicQ);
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
      void endHostLiveRooms(authedUserId, io);
    }
  });

  socket.on('seat:join', ({ roomId, seatNo, user }: { roomId: string; seatNo: number; user?: { id: string; name: string; avatar: string } }) => {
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
  });

  socket.on('seat:leave', ({ roomId, seatNo }: { roomId: string; seatNo: number }) => {
    const seat = roomSeats.get(roomId)?.find((s) => s.seatNo === seatNo);
    if (!seat) return;
    if (seat.userId && seat.userId !== authedUserId && !isRoomHostOrUnowned(roomId, authedUserId)) {
      return;
    }
    const updated = mutateRoomSeat(roomId, 'leave', seatNo);
    if (updated) io.to(roomId).emit('seat:update', updated);
  });

  socket.on('seat:lock', ({ roomId, seatNo, locked }: { roomId: string; seatNo: number; locked?: boolean }) => {
    if (!isRoomHostOrUnowned(roomId, authedUserId)) return;
    const seats = roomSeats.get(roomId);
    const seat = seats?.find((s) => s.seatNo === seatNo);
    if (!seat) return;
    const shouldLock = typeof locked === 'boolean' ? locked : !seat.locked;
    const updated = mutateRoomSeat(roomId, shouldLock ? 'lock' : 'unlock', seatNo);
    if (updated) io.to(roomId).emit('seat:update', updated);
  });

  socket.on('seat:mute', ({ roomId, seatNo, muted }: { roomId: string; seatNo: number; muted?: boolean }) => {
    const seats = roomSeats.get(roomId);
    const seat = seats?.find((s) => s.seatNo === seatNo);
    if (!seat) return;
    if (seat.userId !== authedUserId && !isRoomHostOrUnowned(roomId, authedUserId)) return;
    const shouldMute = typeof muted === 'boolean' ? muted : !seat.muted;
    const updated = mutateRoomSeat(roomId, shouldMute ? 'mute' : 'unmute', seatNo);
    if (updated) io.to(roomId).emit('seat:update', updated);
  });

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

  socket.on('chat:message', (payload: { roomId: string; user: string; userId?: string; text: string }) => {
    if (!checkChatRateLimit()) {
      socket.emit('chat:error', { error: 'Rate limit exceeded' });
      return;
    }
    io.to(payload.roomId).emit('chat:message', {
      ...payload,
      userId: authedUserId || payload.userId,
    });
  });

  socket.on('seat:reaction', (payload: { roomId: string; seatNo?: number; emoji: string }) => {
    io.to(payload.roomId).emit('seat:reaction', {
      ...payload,
      senderId: authedUserId,
    });
  });

  socket.on('room:theme', async ({ roomId, themeId }: { roomId: string; themeId: string }) => {
    if (!roomId || !themeId) return;
    if (!isRoomHostOrUnowned(roomId, authedUserId)) return;
    roomThemesByRoom.set(roomId, themeId);
    void setThemeRedis(roomId, themeId);
    if (supabase) {
      try {
        await supabase.from('rooms').update({ theme_id: themeId }).eq('id', roomId);
      } catch {
        // Ignore transient Supabase theme sync error
      }
    }
    io.to(roomId).emit('room:theme_updated', { roomId, themeId });
  });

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
        void setMicQRedis(roomId, list);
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
      void setMicQRedis(roomId, nextList);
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
}
