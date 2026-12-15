import { Router, Request, Response } from 'express';
import { requireAuth } from '../middleware/auth';
import { supabase } from '../lib/supabase';
import { containsProfanity } from '../middleware/moderation';

const router = Router();

const userMomentPostTimestamps = new Map<string, number[]>();

function checkUserMomentRateLimit(userId: string): boolean {
  const now = Date.now();
  const windowMs = 60_000;
  const maxPosts = 5;
  const timestamps = (userMomentPostTimestamps.get(userId) || []).filter((t) => now - t < windowMs);
  if (timestamps.length >= maxPosts) {
    return false;
  }
  timestamps.push(now);
  userMomentPostTimestamps.set(userId, timestamps);
  return true;
}

router.post('/create', async (req: Request, res: Response) => {
  const authUser = await requireAuth(req, res);
  if (!authUser) return;

  if (!checkUserMomentRateLimit(authUser.id)) {
    res.status(429).json({ error: 'Rate limit exceeded. Maximum 5 posts per minute allowed.' });
    return;
  }

  const { content, mediaUrl, audioUrl, authorName, authorAvatar } = req.body as {
    content?: string;
    mediaUrl?: string;
    audioUrl?: string;
    authorName?: string;
    authorAvatar?: string;
  };

  const textContent = (content || '').trim();
  if (!textContent && !mediaUrl && !audioUrl) {
    res.status(400).json({ error: 'Post content or media is required' });
    return;
  }

  if (containsProfanity(textContent)) {
    res.status(400).json({ error: 'Content contains inappropriate language' });
    return;
  }

  if (mediaUrl && typeof mediaUrl === 'string') {
    const isValidMediaUrl =
      mediaUrl.startsWith('http://') || mediaUrl.startsWith('https://') || mediaUrl.startsWith('data:image/');
    if (!isValidMediaUrl) {
      res.status(400).json({ error: 'Invalid media URL format' });
      return;
    }
  }

  if (audioUrl && typeof audioUrl === 'string') {
    const isValidAudioUrl =
      audioUrl.startsWith('http://') || audioUrl.startsWith('https://') || audioUrl.startsWith('voice://') || audioUrl.startsWith('data:audio/');
    if (!isValidAudioUrl) {
      res.status(400).json({ error: 'Invalid audio URL format' });
      return;
    }
  }

  if (!supabase) {
    res.status(503).json({ error: 'Database service unavailable' });
    return;
  }

  try {
    const { data, error } = await supabase
      .from('moments')
      .insert({
        user_id: authUser.id,
        author_name: authorName || 'Indigo User',
        author_avatar: authorAvatar || null,
        content: textContent,
        media_url: mediaUrl || null,
        audio_url: audioUrl || null,
        likes_count: 1,
      })
      .select('*')
      .single();

    if (error) {
      res.status(500).json({ error: error.message });
      return;
    }

    res.json({ ok: true, moment: data });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Could not create moment';
    res.status(500).json({ error: msg });
  }
});

export default router;
