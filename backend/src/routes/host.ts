import { Router } from 'express';
import { requireAuth } from '../middleware/auth';
import { isMissingDbObjectError, supabase } from '../lib/supabase';
import { RoomDbClient } from '../services/rooms';

export interface HostRouterDeps {
  requireAuthFn?: typeof requireAuth;
  supabaseClient?: RoomDbClient;
}

export function createHostRouter(deps: HostRouterDeps = {}) {
  const router = Router();
  const authFn = deps.requireAuthFn ?? requireAuth;
  const db = deps.supabaseClient !== undefined ? deps.supabaseClient : supabase;

  router.get('/stats', async (req, res) => {
    const authUser = await authFn(req, res);
    if (!authUser || !db) return;

    const todayStartIso = new Date(new Date().setHours(0, 0, 0, 0)).toISOString();
    const [{ data: userRow }, { data: allGifts }, { data: roomsRows }] = await Promise.all([
      db
        .from('users')
        .select('points, charm_xp, host_live_seconds')
        .eq('id', authUser.id)
        .maybeSingle(),
      db
        .from('gift_transactions')
        .select('sender_id, coins_spent, created_at')
        .eq('receiver_id', authUser.id)
        .order('created_at', { ascending: false })
        .limit(2000),
      db
        .from('rooms')
        .select('id, title, is_live, listeners_count')
        .eq('host_id', authUser.id),
    ]);

    let todayCoinsReceived = 0;
    let totalCoinsReceived = 0;
    const supporterMap = new Map<string, number>();

    for (const row of allGifts || []) {
      const coins = Number(row.coins_spent ?? 0);
      totalCoinsReceived += coins;
      if (row.created_at && String(row.created_at) >= todayStartIso) {
        todayCoinsReceived += coins;
      }
      if (row.sender_id) {
        const sId = String(row.sender_id);
        supporterMap.set(sId, (supporterMap.get(sId) || 0) + coins);
      }
    }

    const totalLiveSeconds = Number(userRow?.host_live_seconds ?? 0);
    const points = Number(userRow?.points ?? 0);
    const estimatedInr = Number(((points / 10000) * 80).toFixed(2));

    res.json({
      points,
      estimatedInr,
      charmXp: Number(userRow?.charm_xp ?? 0),
      totalLiveMinutes: Math.floor(totalLiveSeconds / 60),
      todayDiamonds: Math.floor(todayCoinsReceived * 0.75),
      totalDiamonds: Math.floor(totalCoinsReceived * 0.75),
      totalGiftsCount: (allGifts || []).length,
      activeRoomsCount: (roomsRows || []).filter((r) => r.is_live).length,
      totalRoomsHosted: (roomsRows || []).length,
    });
  });

  router.post('/heartbeat', async (req, res) => {
    const authUser = await authFn(req, res);
    if (!authUser || !db) return;

    const { roomId } = (req.body || {}) as { roomId?: unknown };
    const cleanRoomId = typeof roomId === 'string' ? roomId.trim() : '';
    if (!cleanRoomId) {
      res.status(400).json({ error: 'roomId is required for host heartbeat' });
      return;
    }

    const { data, error } = await db.rpc('record_host_heartbeat_atomic', {
      p_user_id: authUser.id,
      p_room_id: cleanRoomId,
      p_cooldown_seconds: 25,
      p_increment_seconds: 30,
    });

    if (error) {
      if (isMissingDbObjectError(error)) {
        res.status(503).json({
          error: 'Host live-time heartbeat requires database migration v16.',
          code: 'MIGRATION_REQUIRED',
        });
        return;
      }
      const msg = error.message || 'Heartbeat failed';
      const status = /active hosted live room/i.test(msg) ? 403 : 400;
      res.status(status).json({ error: msg });
      return;
    }

    const row = (Array.isArray(data) ? data[0] : data) as {
      throttled?: boolean;
      host_live_seconds?: number;
      last_host_heartbeat_at?: string | null;
    } | null;

    const nextSeconds = Number(row?.host_live_seconds ?? 0);
    const payload: {
      totalLiveMinutes: number;
      throttled: boolean;
      lastHeartbeatAt?: string;
    } = {
      totalLiveMinutes: Math.floor(nextSeconds / 60),
      throttled: Boolean(row?.throttled),
    };
    if (typeof row?.last_host_heartbeat_at === 'string' && row.last_host_heartbeat_at) {
      payload.lastHeartbeatAt = row.last_host_heartbeat_at;
    }
    res.json(payload);
  });

  return router;
}

export default createHostRouter();
