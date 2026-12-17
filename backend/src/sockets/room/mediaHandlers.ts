import { pkSessions, roomSeats } from '../../lib/state';
import { getSeatsRedis, setThemeRedis } from '../../services/redis';
import { verifyRoomHost } from '../../services/rooms';
import { RoomSocketContext } from './context';

export function attachMediaHandlers(ctx: RoomSocketContext): void {
  const {
    socket,
    io,
    authedUserId,
    db,
    redisBackend,
    chatBucket,
    reactionBucket,
    checkBucket,
    resolveUserProfile,
    requireRoomMembership,
  } = ctx;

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

      const [profile, isHost] = await Promise.all([
        resolveUserProfile(authedUserId, roomId),
        verifyRoomHost(roomId, authedUserId, db, redisBackend),
      ]);
      const activePk = pkSessions.get(roomId);
      let pkTeam: 'red' | 'blue' | undefined;
      if (
        activePk &&
        (activePk.status === 'running' || activePk.status === 'countdown') &&
        activePk.mode !== 'fourway'
      ) {
        if (authedUserId === activePk.challengerId) pkTeam = 'red';
        else if (authedUserId === activePk.opponentId) pkTeam = 'blue';
      }
      io.to(roomId).emit('chat:message', {
        clientMsgId: payload?.clientMsgId,
        roomId,
        user: profile.name,
        userId: authedUserId,
        text,
        ...(isHost ? { isHost: true } : {}),
        ...(pkTeam ? { pkTeam } : {}),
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
}
