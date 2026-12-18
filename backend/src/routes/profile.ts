import { Router, Request, Response } from 'express';
import { logger } from '../lib/logger';
import { requireAuth } from '../middleware/auth';
import { perUserLimiter } from '../middleware/rateLimit';
import { supabase } from '../lib/supabase';
import { containsProfanity, sanitizeText } from '../middleware/moderation';
import { VALID_LANGUAGES } from '../lib/constants';

const router = Router();

const VALID_GENDERS = ['Male', 'Female', 'Other'] as const;

router.post('/update', perUserLimiter(10), async (req: Request, res: Response) => {
  const authUser = await requireAuth(req, res);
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

  if (!supabase) {
    res.status(503).json({ error: 'Database service unavailable' });
    return;
  }

  try {
    const { data, error } = await supabase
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

export default router;
