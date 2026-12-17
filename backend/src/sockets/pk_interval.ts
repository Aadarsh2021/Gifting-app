import { Server } from 'socket.io';
import { pkSessions } from '../lib/state';
import { endPkSession, PK_BATTLE_DURATION_MS, PK_FINAL_BUFF_WINDOW_SECONDS, savePkSessionToDb } from '../services/pk';

export function startPkInterval(io: Server): void {
  setInterval(() => {
    const now = Date.now();
    for (const [roomId, session] of pkSessions.entries()) {
      if (session.status === 'countdown') {
        const countdownSeconds = Math.max(0, Math.ceil(((session.countdownEndsAt ?? now) - now) / 1000));
        if (countdownSeconds <= 0) {
          session.status = 'running';
          session.endsAt = now + PK_BATTLE_DURATION_MS;
          void savePkSessionToDb(session);
          io.to(roomId).emit('pk:update', {
            ...session,
            countdownSeconds: 0,
            secondsLeft: Math.ceil(PK_BATTLE_DURATION_MS / 1000),
            is2xBuff: false,
          });
        } else {
          io.to(roomId).emit('pk:update', {
            ...session,
            countdownSeconds,
            secondsLeft: Math.ceil(PK_BATTLE_DURATION_MS / 1000),
            is2xBuff: false,
          });
        }
        continue;
      }

      if (session.status !== 'running') continue;
      const secondsLeft = Math.max(0, Math.ceil((session.endsAt - now) / 1000));
      if (secondsLeft <= 0) {
        endPkSession(roomId, io);
      } else {
        io.to(roomId).emit('pk:update', {
          ...session,
          secondsLeft,
          is2xBuff: secondsLeft <= PK_FINAL_BUFF_WINDOW_SECONDS,
        });
      }
    }
  }, 1000);
}
