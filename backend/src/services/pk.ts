import { Server } from 'socket.io';
import { supabase } from '../lib/supabase';
import { PKSession, pkSessions } from '../lib/state';

export async function savePkSessionToDb(session: PKSession) {
  if (!supabase) return;
  try {
    await supabase.from('pk_sessions').upsert({
      room_id: session.roomId,
      mode: session.mode || 'voice',
      opponent_name: session.opponentName || 'Opponent',
      red_score: session.redScore,
      blue_score: session.blueScore,
      four_way_scores: session.fourWayScores,
      ends_at: new Date(session.endsAt).toISOString(),
      status: session.status,
      updated_at: new Date().toISOString(),
    });
  } catch (err) {
    console.error('[PK DB Sync] Failed to save PK:', err);
  }
}

export async function loadPkSessionsFromDb() {
  console.log('[PK Recovery] Checking database for active PKs...');
  if (!supabase) return;
  try {
    const { data, error } = await supabase
      .from('pk_sessions')
      .select('*')
      .eq('status', 'running');

    if (error) {
      console.error('[PK Recovery] Failed to load PKs:', error);
      return;
    }
    if (!data) return;

    const now = Date.now();
    for (const row of data) {
      const endsAt = new Date(row.ends_at).getTime();
      if (endsAt <= now) {
        void supabase.from('pk_sessions').delete().eq('room_id', row.room_id);
        continue;
      }

      const session: PKSession = {
        roomId: row.room_id,
        mode: row.mode as any,
        opponentName: row.opponent_name,
        redScore: row.red_score,
        blueScore: row.blue_score,
        fourWayScores: row.four_way_scores as [number, number, number, number],
        endsAt,
        status: 'running',
      };
      pkSessions.set(session.roomId, session);
      console.log(`[PK Recovery] Restored PK for room: ${session.roomId}`);
    }
  } catch (error) {
    console.error('[PK Recovery] Failed to load PKs:', error);
  }
}

export function applyGiftPkScore(
  roomId: string,
  appliedCoins: number,
  pkSide?: 'red' | 'blue',
  pkSquadIdx?: number,
  io?: Server,
) {
  const session = pkSessions.get(roomId);
  if (!session || session.status !== 'running' || appliedCoins <= 0) return;
  const hasSquad = typeof pkSquadIdx === 'number' && pkSquadIdx >= 0 && pkSquadIdx < 4;
  if (!hasSquad && pkSide !== 'red' && pkSide !== 'blue') return;

  const secondsLeft = Math.max(0, Math.ceil((session.endsAt - Date.now()) / 1000));
  const is2xBuff = secondsLeft <= 30;
  const finalCoins = is2xBuff ? appliedCoins * 2 : appliedCoins;

  if (session.mode === 'fourway') {
    if (hasSquad && pkSquadIdx !== undefined) {
      session.fourWayScores[pkSquadIdx] += finalCoins;
      if (pkSquadIdx === 0) session.redScore += finalCoins;
      else session.blueScore += finalCoins;
    }
  } else {
    if (pkSide === 'blue') session.blueScore += finalCoins;
    else if (pkSide === 'red') session.redScore += finalCoins;
  }

  if (io) {
    io.to(roomId).emit('pk:update', {
      ...session,
      secondsLeft,
      is2xBuff,
    });
  }
  void savePkSessionToDb(session);
}

export function endPkSession(roomId: string, io?: Server) {
  const session = pkSessions.get(roomId);
  if (!session) return;
  session.status = 'finished';
  let winner: 'red' | 'blue' | 'draw' =
    session.redScore > session.blueScore
      ? 'red'
      : session.blueScore > session.redScore
        ? 'blue'
        : 'draw';
  if (session.mode === 'fourway') {
    const scores = session.fourWayScores;
    const maxScore = Math.max(...scores);
    const topCount = scores.filter((s) => s === maxScore).length;
    if (topCount > 1) {
      winner = 'draw';
    } else {
      const topIdx = scores.indexOf(maxScore);
      winner = topIdx === 0 ? 'red' : 'blue';
    }
  }
  pkSessions.delete(roomId);
  if (supabase) {
    void supabase.from('pk_sessions').delete().eq('room_id', roomId);
  }
  if (io) {
    io.to(roomId).emit('pk:ended', {
      roomId,
      winner,
      redScore: session.redScore,
      blueScore: session.blueScore,
      fourWayScores: session.fourWayScores,
    });
  }
}
