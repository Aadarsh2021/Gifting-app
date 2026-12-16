import { Router } from 'express';
import { supabase } from '../lib/supabase';

const router = Router();

router.get('/', async (req, res) => {
  if (!supabase) {
    res.json({ topHosts: [], topGifters: [], topFamilies: [] });
    return;
  }

  const period = req.query.period === 'weekly' ? 'weekly' : 'daily';
  const sinceIso = new Date(Date.now() - (period === 'weekly' ? 7 : 1) * 86_400_000).toISOString();

  const [{ data: usersRows }, { data: giftRows }] = await Promise.all([
    supabase
      .from('users')
      .select('id, uid, name, avatar_url, wealth_xp, charm_xp, vip_expires_at')
      .order('charm_xp', { ascending: false })
      .limit(50),
    supabase
      .from('gift_transactions')
      .select('sender_id, receiver_id, coins_spent, created_at')
      .gte('created_at', sinceIso)
      .limit(500),
  ]);

  const userById = new Map<
    string,
    {
      id: string;
      uid: number;
      name: string;
      avatar: string;
      wealthXp: number;
      charmXp: number;
      isVip: boolean;
    }
  >();
  for (const row of usersRows || []) {
    const vipExp = row.vip_expires_at ? new Date(String(row.vip_expires_at)).getTime() : 0;
    userById.set(String(row.id), {
      id: String(row.id),
      uid: Number(row.uid ?? 100000),
      name: String(row.name || 'Creator'),
      avatar: String(row.avatar_url || ''),
      wealthXp: Number(row.wealth_xp ?? 0),
      charmXp: Number(row.charm_xp ?? 0),
      isVip: vipExp > Date.now(),
    });
  }

  const hostScores = new Map<string, number>();
  const gifterScores = new Map<string, number>();
  for (const tx of giftRows || []) {
    const coins = Number(tx.coins_spent ?? 0);
    if (tx.receiver_id) {
      const rId = String(tx.receiver_id);
      hostScores.set(rId, (hostScores.get(rId) || 0) + coins);
    }
    if (tx.sender_id) {
      const sId = String(tx.sender_id);
      gifterScores.set(sId, (gifterScores.get(sId) || 0) + coins);
    }
  }

  const topHosts = Array.from(userById.values())
    .map((u) => ({ ...u, score: hostScores.get(u.id) ?? 0 }))
    .sort((a, b) => b.score - a.score || b.charmXp - a.charmXp)
    .slice(0, 20);

  const topGifters = Array.from(userById.values())
    .map((u) => ({ ...u, score: gifterScores.get(u.id) ?? 0 }))
    .sort((a, b) => b.score - a.score || b.wealthXp - a.wealthXp)
    .slice(0, 20);

  res.json({
    period,
    topHosts,
    topGifters,
    topFamilies: [],
  });
});

export default router;
