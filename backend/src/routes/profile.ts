import { Router, Request, Response } from 'express';
import { logger } from '../lib/logger';
import { requireAuth } from '../middleware/auth';
import { perUserLimiter } from '../middleware/rateLimit';
import { isUuid, supabase } from '../lib/supabase';
import { containsProfanity, sanitizeText } from '../middleware/moderation';
import { VALID_LANGUAGES } from '../lib/constants';
import { isPairBlocked, RoomDbClient } from '../services/rooms';

export interface ProfileRouterDeps {
  requireAuthFn?: typeof requireAuth;
  supabaseClient?: RoomDbClient;
}

const VALID_GENDERS = ['Male', 'Female', 'Other'] as const;

export function createProfileRouter(deps: ProfileRouterDeps = {}) {
  const router = Router();
  const authFn = deps.requireAuthFn ?? requireAuth;
  const db = deps.supabaseClient !== undefined ? deps.supabaseClient : supabase;

router.get('/search', perUserLimiter(30), async (req: Request, res: Response) => {
  const authUser = await authFn(req, res);
  if (!authUser) return;

  const rawQuery = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  const cleanQuery = rawQuery.replace(/[,()*%]/g, '').trim().slice(0, 40);
  if (cleanQuery.length < 2) {
    res.json({ users: [] });
    return;
  }

  if (!db) {
    res.status(503).json({ error: 'Database service unavailable' });
    return;
  }

  try {
    const isNumeric = /^\d+$/.test(cleanQuery);
    const matchesById = new Map<string, any>();

    const [{ data: nameMatches, error: nameErr }, uidResult] = await Promise.all([
      db
        .from('users')
        .select('id, uid, name, avatar_url, city, vip_expires_at')
        .ilike('name', `%${cleanQuery}%`)
        .limit(10),
      isNumeric
        ? db
            .from('users')
            .select('id, uid, name, avatar_url, city, vip_expires_at')
            .eq('uid', Number(cleanQuery))
            .limit(5)
        : Promise.resolve({ data: [] as any[], error: null }),
    ]);

    if (nameErr || uidResult.error) {
      res.status(500).json({ error: (nameErr || uidResult.error)?.message || 'User search failed' });
      return;
    }

    for (const row of [...(uidResult.data || []), ...(nameMatches || [])]) {
      const id = String(row.id);
      if (id && id !== authUser.id && !matchesById.has(id)) {
        matchesById.set(id, row);
      }
    }

    const candidates = Array.from(matchesById.values()).slice(0, 10);
    const blockedChecks = await Promise.all(
      candidates.map((row) => isPairBlocked(authUser.id, String(row.id), db)),
    );

    const users = candidates
      .filter((_, idx) => !blockedChecks[idx])
      .map((u) => ({
        id: String(u.id),
        uid: Number(u.uid ?? 100000),
        name: String(u.name || 'User'),
        avatar: String(u.avatar_url || ''),
        city: String(u.city || 'India'),
        isVip: u.vip_expires_at ? new Date(String(u.vip_expires_at)).getTime() > Date.now() : false,
      }));

    res.json({ users });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'User search failed' });
  }
});

router.get('/:userId/public', perUserLimiter(40), async (req: Request, res: Response) => {
  const authUser = await authFn(req, res);
  if (!authUser) return;

  const targetUserId = String(req.params.userId || '').trim();
  if (!isUuid(targetUserId)) {
    res.status(400).json({ error: 'Invalid user ID' });
    return;
  }

  if (!db) {
    res.status(503).json({ error: 'Database service unavailable' });
    return;
  }

  try {
    if (targetUserId !== authUser.id && (await isPairBlocked(authUser.id, targetUserId, db))) {
      res.status(403).json({ error: 'Profile unavailable' });
      return;
    }

    const [uRes, fRes, fgRes, mRes, gRes] = await Promise.all([
      db
        .from('users')
        .select('id, uid, name, avatar_url, city, language, gender, wealth_xp, charm_xp, vip_expires_at, vip_tier, kyc_status')
        .eq('id', targetUserId)
        .maybeSingle(),
      db
        .from('follows')
        .select('follower_id', { count: 'exact', head: true })
        .eq('target_user_id', targetUserId),
      db
        .from('follows')
        .select('target_user_id', { count: 'exact', head: true })
        .eq('follower_id', targetUserId),
      db
        .from('moments')
        .select('media_url')
        .eq('user_id', targetUserId)
        .not('media_url', 'is', null)
        .order('created_at', { ascending: false })
        .limit(9),
      db
        .from('gift_transactions')
        .select('gift_id, coins_spent')
        .eq('receiver_id', targetUserId)
        .limit(300),
    ]);

    if (uRes.error) {
      res.status(500).json({ error: uRes.error.message });
      return;
    }
    if (!uRes.data) {
      res.status(404).json({ error: 'User not found' });
      return;
    }

    const u = uRes.data;
    const vipActive = u.vip_expires_at
      ? new Date(String(u.vip_expires_at)).getTime() > Date.now()
      : false;
    const gCounts = { rose: 0, crown: 0, castle: 0, car: 0 };
    let totalCoinsReceived = 0;
    for (const row of gRes.data || []) {
      totalCoinsReceived += Number(row.coins_spent || 0);
      const gid = Number(row.gift_id);
      if (gid === 1) gCounts.rose += 1;
      else if (gid === 4) gCounts.crown += 1;
      else if (gid === 7) gCounts.castle += 1;
      else if (gid === 6) gCounts.car += 1;
    }

    res.json({
      profile: {
        userId: String(u.id),
        uid: u.uid ? Number(u.uid) : undefined,
        name: String(u.name || 'Indigo User'),
        avatar: u.avatar_url ? String(u.avatar_url) : undefined,
        city: u.city ? String(u.city) : undefined,
        language: u.language ? String(u.language) : undefined,
        gender: u.gender ? String(u.gender) : undefined,
        wealthLevel: u.wealth_xp != null ? Math.max(1, Math.floor(Number(u.wealth_xp) / 1000) + 1) : 1,
        charmLevel: u.charm_xp != null ? Math.max(1, Math.floor(Number(u.charm_xp) / 1000) + 1) : 1,
        vipLevel: vipActive ? Math.max(1, Number(u.vip_tier ?? 6)) : 0,
        isVerified: String(u.kyc_status || '') === 'verified',
        followersCount: typeof fRes.count === 'number' ? fRes.count : 0,
        followingCount: typeof fgRes.count === 'number' ? fgRes.count : 0,
        giftsCoinsTotal: totalCoinsReceived,
        photos: (mRes.data || [])
          .map((row) => String(row.media_url || ''))
          .filter(Boolean),
        giftWall: [
          { emoji: '🌹', name: 'Rose', count: String(gCounts.rose) },
          { emoji: '👑', name: 'Crown', count: String(gCounts.crown) },
          { emoji: '🏰', name: 'Castle', count: String(gCounts.castle) },
          { emoji: '🏎️', name: 'Sports Car', count: String(gCounts.car) },
        ],
      },
    });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load profile' });
  }
});

router.post('/update', perUserLimiter(10), async (req: Request, res: Response) => {
  const authUser = await authFn(req, res);
  if (!authUser) return;

  const { name, language, city, avatar, gender } = req.body as {
    name?: string;
    language?: string;
    city?: string;
    avatar?: string;
    gender?: 'Male' | 'Female' | 'Other';
  };

  const dbPatch: Record<string, unknown> = {};

  if (typeof name === 'string' && name.trim()) {
    const cleanName = sanitizeText(name, 24);
    if (cleanName.length < 2) {
      res.status(400).json({ error: 'Stage name must be at least 2 characters' });
      return;
    }
    if (containsProfanity(cleanName)) {
      res.status(400).json({ error: 'Stage name contains inappropriate language' });
      return;
    }
    dbPatch.name = cleanName;
  }

  if (typeof language === 'string' && language.trim()) {
    const cleanLang = language.trim();
    if (!VALID_LANGUAGES.includes(cleanLang as any)) {
      res.status(400).json({
        error: `Invalid language selection. Supported: ${VALID_LANGUAGES.join(', ')}`,
      });
      return;
    }
    dbPatch.language = cleanLang;
  }

  if (typeof city === 'string' && city.trim()) {
    dbPatch.city = sanitizeText(city, 40);
  }

  if (typeof avatar === 'string' && avatar.trim()) {
    const cleanAvatar = avatar.trim();
    if (!cleanAvatar.startsWith('http://') && !cleanAvatar.startsWith('https://')) {
      res.status(400).json({ error: 'Avatar must be a valid HTTP(S) URL' });
      return;
    }
    dbPatch.avatar_url = cleanAvatar;
  }

  if (typeof gender === 'string' && gender.trim()) {
    if (!VALID_GENDERS.includes(gender as any)) {
      res.status(400).json({ error: 'Invalid gender selection' });
      return;
    }
    dbPatch.gender = gender;
  }

  if (Object.keys(dbPatch).length === 0) {
    res.status(400).json({ error: 'No valid fields provided to update' });
    return;
  }

  if (!db) {
    res.status(503).json({ error: 'Database service unavailable' });
    return;
  }

  try {
    const { data, error } = await db
      .from('users')
      .update(dbPatch)
      .eq('id', authUser.id)
      .select('id, uid, name, avatar_url, language, city, gender')
      .single();

    if (error) {
      res.status(500).json({ error: error.message });
      return;
    }

    logger.debug('profile', 'updated', { userId: authUser.id, fields: Object.keys(dbPatch) });
    res.json({ ok: true, user: data });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Could not update profile';
    res.status(500).json({ error: msg });
  }
});

  return router;
}

export default createProfileRouter();
