import { Router } from 'express';
import { requireAuth } from '../middleware/auth';
import { supabase } from '../lib/supabase';

const router = Router();

router.get('/stats', async (req, res) => {
  const authUser = await requireAuth(req, res);
  if (!authUser || !supabase) return;

  const todayStartIso = new Date(new Date().setHours(0, 0, 0, 0)).toISOString();
  const [{ data: userRow }, { data: allGifts }, { data: roomsRows }] = await Promise.all([
    supabase
      .from('users')
      .select('points, charm_xp, host_live_seconds')
      .eq('id', authUser.id)
      .maybeSingle(),
    supabase
      .from('gift_transactions')
      .select('sender_id, coins_spent, created_at')
      .eq('receiver_id', authUser.id)
      .order('created_at', { ascending: false })
      .limit(300),
    supabase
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
  const authUser = await requireAuth(req, res);
  if (!authUser || !supabase) return;

  const { data: userRow } = await supabase
    .from('users')
    .select('host_live_seconds')
    .eq('id', authUser.id)
    .maybeSingle();

  const nextSeconds = Number(userRow?.host_live_seconds ?? 0) + 30;
  await supabase
    .from('users')
    .update({ host_live_seconds: nextSeconds })
    .eq('id', authUser.id);

  res.json({ totalLiveMinutes: Math.floor(nextSeconds / 60) });
});

export default router;
