import { Server, Socket } from 'socket.io';
import { PKSession, pkSessions } from '../lib/state';
import { endPkSession, savePkSessionToDb } from '../services/pk';
import { isRoomHostOrUnowned } from '../services/rooms';

export function attachPkHandlers(socket: Socket, io: Server, authedUserId: string) {
  socket.on(
    'pk:start',
    ({
      roomId,
      mode,
      opponentName,
    }: {
      roomId: string;
      mode?: 'voice' | 'video' | 'fourway';
      opponentName?: string;
    }) => {
      if (!isRoomHostOrUnowned(roomId, authedUserId)) return;
      const session: PKSession = {
        roomId,
        mode: mode ?? 'voice',
        opponentName: opponentName || 'Opponent',
        redScore: 0,
        blueScore: 0,
        fourWayScores: [0, 0, 0, 0],
        endsAt: Date.now() + 180_000,
        status: 'running',
      };
      pkSessions.set(roomId, session);
      void savePkSessionToDb(session);
      io.to(roomId).emit('pk:update', {
        ...session,
        secondsLeft: 180,
        is2xBuff: false,
      });
    },
  );

  socket.on('pk:mode', ({ roomId, mode }: { roomId: string; mode: 'voice' | 'video' | 'fourway' }) => {
    if (!isRoomHostOrUnowned(roomId, authedUserId)) return;
    const session = pkSessions.get(roomId);
    if (!session || session.status !== 'running') return;
    session.mode = mode;
    const secondsLeft = Math.max(0, Math.ceil((session.endsAt - Date.now()) / 1000));
    io.to(roomId).emit('pk:update', {
      ...session,
      secondsLeft,
      is2xBuff: secondsLeft <= 30,
    });
    void savePkSessionToDb(session);
  });

  socket.on('pk:end', ({ roomId }: { roomId: string }) => {
    if (!isRoomHostOrUnowned(roomId, authedUserId)) return;
    endPkSession(roomId, io);
  });

  socket.on('pk:invite', (payload: { roomId: string; fromName: string; targetName: string }) => {
    io.to(payload.roomId).emit('pk:invite', payload);
  });

  socket.on(
    'pk:score',
    ({
      roomId,
      side,
      delta,
      squadIdx,
    }: {
      roomId: string;
      side: 'red' | 'blue';
      delta: number;
      squadIdx?: number;
    }) => {
      const session = pkSessions.get(roomId);
      if (!session || session.status !== 'running') return;
      const safeDelta = Number(delta);
      if (!Number.isFinite(safeDelta) || safeDelta <= 0 || safeDelta > 500_000) return;
      const secondsLeft = Math.max(0, Math.ceil((session.endsAt - Date.now()) / 1000));
      const is2xBuff = secondsLeft <= 30;
      const appliedDelta = Math.floor(safeDelta);

      if (typeof squadIdx === 'number' && squadIdx >= 0 && squadIdx < 4) {
        session.fourWayScores[squadIdx] += appliedDelta;
      }
      if (side === 'red') session.redScore += appliedDelta;
      else session.blueScore += appliedDelta;

      io.to(roomId).emit('pk:update', {
        ...session,
        secondsLeft,
        is2xBuff,
      });
      void savePkSessionToDb(session);
    },
  );
}
