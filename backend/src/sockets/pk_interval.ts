import { Server } from 'socket.io';
import { supabase } from '../lib/supabase';
import { pkSessions } from '../lib/state';

export function startPkInterval(io: Server): void {
  setInterval(() => {
    const now = Date.now();
    for (const [roomId, session] of pkSessions.entries()) {
      if (session.status !== 'running') continue;
      const secondsLeft = Math.max(0, Math.ceil((session.endsAt - now) / 1000));
      if (secondsLeft <= 0) {
        session.status = 'finished';
        const winner =
          session.redScore > session.blueScore
            ? 'red'
            : session.blueScore > session.redScore
              ? 'blue'
              : 'draw';
        io.to(roomId).emit('pk:ended', {
          roomId,
          redScore: session.redScore,
          blueScore: session.blueScore,
          winner,
        });
        pkSessions.delete(roomId);
        if (supabase) {
          void supabase.from('pk_sessions').delete().eq('room_id', roomId);
        }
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
