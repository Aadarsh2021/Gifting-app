import { Server } from 'socket.io';
import { logger } from '../lib/logger';
import { supabase } from '../lib/supabase';
import { PKRequest, PKSession, PKSupporter, pkRequests, pkRequestTimers, pkSessions } from '../lib/state';

export const PK_REQUEST_TTL_MS = 20_000;
export const PK_COUNTDOWN_MS = 3_000;
export const PK_BATTLE_DURATION_MS = 300_000;
export const PK_POINTS_PER_COIN = 1;
export const PK_FINAL_BUFF_WINDOW_SECONDS = 30;
export const PK_FINAL_BUFF_MULTIPLIER = 2;

export function computePkPoints(
  appliedCoins: number,
  secondsLeft: number,
): { pkPoints: number; multiplier: number; is2xBuff: boolean } {
  const safeCoins = Math.max(0, Math.floor(appliedCoins));
  const is2xBuff = secondsLeft <= PK_FINAL_BUFF_WINDOW_SECONDS;
  const multiplier = is2xBuff ? PK_FINAL_BUFF_MULTIPLIER : 1;
  return {
    pkPoints: safeCoins * PK_POINTS_PER_COIN * multiplier,
    multiplier,
    is2xBuff,
  };
}

function recordSupporter(
  list: PKSupporter[],
  sender: { userId: string; userName: string },
  points: number,
): PKSupporter[] {
  const map = new Map<string, PKSupporter>();
  for (const item of list) {
    map.set(item.userId, { ...item });
  }
  const existing = map.get(sender.userId);
  if (existing) {
    existing.points += points;
    if (sender.userName) existing.userName = sender.userName;
  } else {
    map.set(sender.userId, {
      userId: sender.userId,
      userName: sender.userName || 'Supporter',
      points,
    });
  }
  return Array.from(map.values())
    .sort((a, b) => b.points - a.points || a.userId.localeCompare(b.userId))
    .slice(0, 3);
}

export function clearPkRequestTimer(requestId: string): void {
  const timer = pkRequestTimers.get(requestId);
  if (timer) {
    clearTimeout(timer);
    pkRequestTimers.delete(requestId);
  }
}

export function resolvePendingPkRequest(
  roomId: string,
  status: 'accepted' | 'rejected' | 'cancelled' | 'expired',
  io?: Server,
  reason?: string,
): PKRequest | null {
  const req = pkRequests.get(roomId);
  if (!req) return null;
  clearPkRequestTimer(req.requestId);
  pkRequests.delete(roomId);
  const resolved: PKRequest = { ...req, status };
  if (io) {
    const payload = {
      requestId: resolved.requestId,
      roomId: resolved.roomId,
      status,
      challengerId: resolved.challengerId,
      targetUserId: resolved.targetUserId,
      targetName: resolved.targetName,
      challengerName: resolved.challengerName,
      ...(reason ? { reason } : {}),
    };
    io.to(`user:${resolved.challengerId}`).emit('pk:request_resolved', payload);
    io.to(`user:${resolved.targetUserId}`).emit('pk:request_resolved', payload);
  }
  return resolved;
}

export function startPkCountdownAndSession(
  roomId: string,
  req: PKRequest,
  io: Server,
): PKSession {
  const now = Date.now();
  const countdownEndsAt = now + PK_COUNTDOWN_MS;
  const session: PKSession = {
    roomId,
    mode: req.mode,
    challengerId: req.challengerId,
    challengerName: req.challengerName,
    opponentId: req.targetUserId,
    opponentName: req.targetName,
    opponentAvatar: req.targetAvatar,
    redScore: 0,
    blueScore: 0,
    fourWayScores: [0, 0, 0, 0],
    supporters: { red: [], blue: [] },
    countdownEndsAt,
    endsAt: countdownEndsAt + PK_BATTLE_DURATION_MS,
    status: 'countdown',
  };
  pkSessions.set(roomId, session);
  io.to(roomId).emit('pk:update', {
    ...session,
    countdownSeconds: Math.ceil(PK_COUNTDOWN_MS / 1000),
    secondsLeft: Math.ceil(PK_BATTLE_DURATION_MS / 1000),
    is2xBuff: false,
  });
  return session;
}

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
    logger.error('pk', 'db_sync_failed', { roomId: session.roomId, error: err }, { throttleKey: `pk_sync:${session.roomId}`, throttleMs: 30_000 });
  }
}

export async function loadPkSessionsFromDb() {
  logger.debug('pk', 'recovery_checking');
  if (!supabase) return;
  try {
    const { data, error } = await supabase
      .from('pk_sessions')
      .select('*')
      .eq('status', 'running');

    if (error) {
      logger.error('pk', 'recovery_load_failed', { error });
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
      logger.info('pk', 'session_restored', { roomId: session.roomId });
    }
  } catch (error) {
    logger.error('pk', 'recovery_load_failed', { error });
  }
}

export function applyGiftPkScore(
  roomId: string,
  appliedCoins: number,
  pkSide?: 'red' | 'blue',
  pkSquadIdx?: number,
  io?: Server,
  sender?: { userId: string; userName: string },
) {
  const session = pkSessions.get(roomId);
  if (!session || session.status !== 'running' || appliedCoins <= 0) return;
  if (
    session.mode !== 'fourway' &&
    sender?.userId &&
    (sender.userId === session.challengerId || sender.userId === session.opponentId)
  ) {
    return;
  }
  const hasSquad = typeof pkSquadIdx === 'number' && pkSquadIdx >= 0 && pkSquadIdx < 4;
  if (!hasSquad && pkSide !== 'red' && pkSide !== 'blue') return;

  const secondsLeft = Math.max(0, Math.ceil((session.endsAt - Date.now()) / 1000));
  const { pkPoints, multiplier, is2xBuff } = computePkPoints(appliedCoins, secondsLeft);
  if (pkPoints <= 0) return;

  let scoredTeam: 'red' | 'blue' = pkSide === 'blue' ? 'blue' : 'red';
  if (session.mode === 'fourway') {
    if (hasSquad && pkSquadIdx !== undefined) {
      session.fourWayScores[pkSquadIdx] += pkPoints;
      if (pkSquadIdx === 0) {
        session.redScore += pkPoints;
        scoredTeam = 'red';
      } else {
        session.blueScore += pkPoints;
        scoredTeam = 'blue';
      }
    }
  } else {
    if (pkSide === 'blue') {
      session.blueScore += pkPoints;
      scoredTeam = 'blue';
    } else if (pkSide === 'red') {
      session.redScore += pkPoints;
      scoredTeam = 'red';
    }
  }

  if (!session.supporters) {
    session.supporters = { red: [], blue: [] };
  }
  if (sender?.userId) {
    session.supporters[scoredTeam] = recordSupporter(
      session.supporters[scoredTeam],
      sender,
      pkPoints,
    );
  }
  session.lastScoreEvent = {
    team: scoredTeam,
    points: pkPoints,
    multiplier,
    senderName: sender?.userName || 'Supporter',
    at: Date.now(),
  };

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
      supporters: session.supporters ?? { red: [], blue: [] },
    });
  }
}
