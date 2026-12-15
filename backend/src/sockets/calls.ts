import { Server, Socket } from 'socket.io';

export function attachCallHandlers(socket: Socket, io: Server, authedUserId: string) {
  socket.on(
    'call:invite',
    (payload: {
      callRoomId: string;
      targetUserId: string;
      callerName: string;
      callerAvatar?: string;
      mode: 'voice' | 'video';
    }) => {
      if (!payload?.targetUserId || !payload?.callRoomId) return;
      socket.join(payload.callRoomId);
      io.to(`user:${payload.targetUserId}`).emit('call:incoming', {
        callRoomId: payload.callRoomId,
        callerUserId: authedUserId,
        callerName: payload.callerName || 'Indigo User',
        callerAvatar: payload.callerAvatar || '',
        mode: payload.mode === 'video' ? 'video' : 'voice',
      });
    },
  );

  socket.on('call:accept', (payload: { callRoomId: string; callerUserId: string }) => {
    if (!payload?.callRoomId) return;
    socket.join(payload.callRoomId);
    if (payload.callerUserId) {
      io.to(`user:${payload.callerUserId}`).emit('call:accepted', {
        callRoomId: payload.callRoomId,
        responderUserId: authedUserId,
      });
    }
    io.to(payload.callRoomId).emit('call:accepted', {
      callRoomId: payload.callRoomId,
    });
  });

  socket.on('call:reject', (payload: { callRoomId: string; targetUserId?: string }) => {
    if (!payload?.callRoomId) return;
    if (payload.targetUserId) {
      io.to(`user:${payload.targetUserId}`).emit('call:rejected', {
        callRoomId: payload.callRoomId,
      });
    }
    io.to(payload.callRoomId).emit('call:rejected', {
      callRoomId: payload.callRoomId,
    });
  });

  socket.on('call:end', (payload: { callRoomId: string; targetUserId?: string }) => {
    if (!payload?.callRoomId) return;
    if (payload.targetUserId) {
      io.to(`user:${payload.targetUserId}`).emit('call:ended', {
        callRoomId: payload.callRoomId,
      });
    }
    io.to(payload.callRoomId).emit('call:ended', {
      callRoomId: payload.callRoomId,
    });
  });

  socket.on('call:video-request', (payload: { callRoomId: string; targetUserId?: string; requesterName?: string }) => {
    if (!payload?.callRoomId) return;
    const out = {
      callRoomId: payload.callRoomId,
      requesterUserId: authedUserId,
      requesterName: payload.requesterName || 'Partner',
    };
    if (payload.targetUserId) {
      io.to(`user:${payload.targetUserId}`).emit('call:video-request', out);
    }
    socket.to(payload.callRoomId).emit('call:video-request', out);
  });

  socket.on('call:video-response', (payload: { callRoomId: string; targetUserId?: string; accepted: boolean }) => {
    if (!payload?.callRoomId) return;
    const out = {
      callRoomId: payload.callRoomId,
      accepted: Boolean(payload.accepted),
    };
    if (payload.targetUserId) {
      io.to(`user:${payload.targetUserId}`).emit('call:video-response', out);
    }
    socket.to(payload.callRoomId).emit('call:video-response', out);
  });
}
