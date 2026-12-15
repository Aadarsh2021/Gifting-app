import { Server } from 'socket.io';
import { pkSessions } from '../lib/state';
import { endPkSession } from '../services/pk';

export function startPkInterval(io: Server): void {
  setInterval(() => {
    const now = Date.now();
    for (const [roomId, session] of pkSessions.entries()) {
      if (session.status !== 'running') continue;
      const secondsLeft = Math.max(0, Math.ceil((session.endsAt - now) / 1000));
      if (secondsLeft <= 0) {
        endPkSession(roomId, io);
      } else {
        io.to(roomId).emit('pk:update', {
          ...session,
          secondsLeft,
          is2xBuff: secondsLeft <= 30,
        });
      }
    }
  }, 1000);
}
