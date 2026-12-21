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

  const [{ data: topCharmUsers }, { data: topWealthUsers }, { data: giftRows }] = await Promise.all([
    supabase
      .from('users')
      .select('id, uid, name, avatar_url, wealth_xp, charm_xp, vip_expires_at')
      .order('charm_xp', { ascending: false })
      .limit(50),
    supabase
      .from('users')
      .select('id, uid, name, avatar_url, wealth_xp, charm_xp, vip_expires_at')
      .order('wealth_xp', { ascending: false })
      .limit(50),
    supabase
      .from('gift_transactions')
      .select('sender_id, receiver_id, coins_spent, created_at')
      .gte('created_at', sinceIso)
      .limit(2000),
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

  const registerUsers = (rows: any[] | null | undefined) => {
    for (const row of rows || []) {
      const id = String(row.id);
      if (userById.has(id)) continue;
      const vipExp = row.vip_expires_at ? new Date(String(row.vip_expires_at)).getTime() : 0;
      userById.set(id, {
        id,
        uid: Number(row.uid ?? 100000),
        name: String(row.name || 'Creator'),
        avatar: String(row.avatar_url || ''),
        wealthXp: Number(row.wealth_xp ?? 0),
        charmXp: Number(row.charm_xp ?? 0),
        isVip: vipExp > Date.now(),
      });
    }
  };

  registerUsers(topCharmUsers);
  registerUsers(topWealthUsers);

  const hostScores = new Map<string, number>();
  const gifterScores = new Map<string, number>();
  const missingUserIds = new Set<string>();
  for (const tx of giftRows || []) {
    const coins = Number(tx.coins_spent ?? 0);
    if (tx.receiver_id) {
      const rId = String(tx.receiver_id);
      hostScores.set(rId, (hostScores.get(rId) || 0) + coins);
      if (!userById.has(rId)) missingUserIds.add(rId);
    }
    if (tx.sender_id) {
      const sId = String(tx.sender_id);
      gifterScores.set(sId, (gifterScores.get(sId) || 0) + coins);
      if (!userById.has(sId)) missingUserIds.add(sId);
    }
  }

  if (missingUserIds.size > 0) {
    const { data: extraUsers } = await supabase
      .from('users')
      .select('id, uid, name, avatar_url, wealth_xp, charm_xp, vip_expires_at')
      .in('id', Array.from(missingUserIds).slice(0, 100));
    registerUsers(extraUsers);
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
