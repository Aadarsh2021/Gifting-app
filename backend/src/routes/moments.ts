import { Router, Request, Response } from 'express';
import { requireAuth } from '../middleware/auth';
import { perUserLimiter } from '../middleware/rateLimit';
import { isMissingDbObjectError, isUuid, supabase } from '../lib/supabase';
import { containsProfanity, sanitizeText } from '../middleware/moderation';
import { RoomDbClient } from '../services/rooms';

const MOMENT_GIFT_COINS = 10;

export interface MomentsRouterDeps {
  requireAuthFn?: typeof requireAuth;
  supabaseClient?: RoomDbClient;
}

function isValidHttpUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function createMomentsRouter(deps: MomentsRouterDeps = {}) {
  const router = Router();
  const authFn = deps.requireAuthFn ?? requireAuth;
  const db = deps.supabaseClient !== undefined ? deps.supabaseClient : supabase;

  router.post('/create', perUserLimiter(5), async (req: Request, res: Response) => {
    const authUser = await authFn(req, res);
    if (!authUser) return;

    const { content, mediaUrl, audioUrl } = req.body as {
      content?: string;
      mediaUrl?: string;
      audioUrl?: string;
    };

    const textContent = sanitizeText(content || '', 600);
    if (!textContent && !mediaUrl && !audioUrl) {
      res.status(400).json({ error: 'Post content or media is required' });
      return;
    }

    if (textContent && containsProfanity(textContent)) {
      res.status(400).json({ error: 'Content contains inappropriate language' });
      return;
    }

    if (mediaUrl !== undefined && mediaUrl !== null && mediaUrl !== '') {
      if (typeof mediaUrl !== 'string' || !isValidHttpUrl(mediaUrl)) {
        res.status(400).json({ error: 'Invalid media URL format' });
        return;
      }
    }

    if (audioUrl !== undefined && audioUrl !== null && audioUrl !== '') {
      if (typeof audioUrl !== 'string' || !isValidHttpUrl(audioUrl)) {
        res.status(400).json({ error: 'Invalid audio URL format' });
        return;
      }
    }

    if (!db) {
      res.status(503).json({ error: 'Database service unavailable' });
      return;
    }

    try {
      const { data: userRow } = await db
        .from('users')
        .select('name, avatar_url')
        .eq('id', authUser.id)
        .maybeSingle();

      const authorName = String((userRow as { name?: string } | null)?.name || 'Indigo User');
      const authorAvatar = (userRow as { avatar_url?: string | null } | null)?.avatar_url || null;

      const { data, error } = await db
        .from('moments')
        .insert({
          user_id: authUser.id,
          author_name: authorName,
          author_avatar: authorAvatar,
          content: textContent,
          media_url: mediaUrl || null,
          audio_url: audioUrl || null,
          likes_count: 0,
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

  router.post('/:momentId/like', perUserLimiter(60), async (req: Request, res: Response) => {
    const authUser = await authFn(req, res);
    if (!authUser) return;

    const momentId = String(req.params.momentId || '');
    if (!isUuid(momentId)) {
      res.status(400).json({ error: 'Invalid moment ID' });
      return;
    }

    if (!db) {
      res.status(503).json({ error: 'Database service unavailable' });
      return;
    }

    try {
      const { data, error } = await (db as any).rpc('toggle_moment_like', {
        p_moment_id: momentId,
        p_user_id: authUser.id,
      });

      if (error) {
        if (isMissingDbObjectError(error)) {
          res.status(503).json({
            error: 'Moment likes require database migration v13/v16.',
            code: 'MIGRATION_REQUIRED',
          });
          return;
        }
        res.status(500).json({ error: error.message });
        return;
      }

      const row = Array.isArray(data) ? data[0] : data;
      res.json({
        ok: true,
        liked: Boolean(row?.liked),
        likesCount: Number(row?.likes_count ?? 0),
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not toggle like';
      res.status(500).json({ error: msg });
    }
  });

  router.get('/:momentId/comments', perUserLimiter(60), async (req: Request, res: Response) => {
    const authUser = await authFn(req, res);
    if (!authUser) return;

    const momentId = String(req.params.momentId || '');
    if (!isUuid(momentId)) {
      res.status(400).json({ error: 'Invalid moment ID' });
      return;
    }

    if (!db) {
      res.status(503).json({ error: 'Database service unavailable' });
      return;
    }

    try {
      const { data, error } = await db
        .from('moment_comments')
        .select('id, moment_id, user_id, author_name, author_avatar, text, created_at')
        .eq('moment_id', momentId)
        .order('created_at', { ascending: true })
        .limit(100);

      if (error) {
        if (isMissingDbObjectError(error)) {
          res.status(503).json({
            error: 'Moment comments require database migration v13.',
            code: 'MIGRATION_REQUIRED',
          });
          return;
        }
        res.status(500).json({ error: error.message });
        return;
      }

      res.json({ ok: true, comments: data ?? [] });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not fetch comments';
      res.status(500).json({ error: msg });
    }
  });

  router.post('/:momentId/comment', perUserLimiter(20), async (req: Request, res: Response) => {
    const authUser = await authFn(req, res);
    if (!authUser) return;

    const momentId = String(req.params.momentId || '');
    if (!isUuid(momentId)) {
      res.status(400).json({ error: 'Invalid moment ID' });
      return;
    }

    const cleanText = sanitizeText((req.body as { text?: string })?.text || '', 300);
    if (!cleanText) {
      res.status(400).json({ error: 'Comment text is required' });
      return;
    }

    if (containsProfanity(cleanText)) {
      res.status(400).json({ error: 'Comment contains inappropriate language' });
      return;
    }

    if (!db) {
      res.status(503).json({ error: 'Database service unavailable' });
      return;
    }

    try {
      const { data: momentRow, error: momentErr } = await db
        .from('moments')
        .select('id, comments_count')
        .eq('id', momentId)
        .maybeSingle();

      if (momentErr) {
        if (isMissingDbObjectError(momentErr)) {
          res.status(503).json({
            error: 'Moment comments require database migration v13.',
            code: 'MIGRATION_REQUIRED',
          });
          return;
        }
        res.status(500).json({ error: momentErr.message });
        return;
      }
      if (!momentRow) {
        res.status(404).json({ error: 'Moment not found' });
        return;
      }

      const { data: userRow } = await db
        .from('users')
        .select('name, avatar_url')
        .eq('id', authUser.id)
        .maybeSingle();

      const authorName = String((userRow as { name?: string } | null)?.name || 'Indigo User');
      const authorAvatar = (userRow as { avatar_url?: string | null } | null)?.avatar_url || null;

      const { data: comment, error } = await db
        .from('moment_comments')
        .insert({
          moment_id: momentId,
          user_id: authUser.id,
          author_name: authorName,
          author_avatar: authorAvatar,
          text: cleanText,
        })
        .select('*')
        .single();

      if (error) {
        if (isMissingDbObjectError(error)) {
          res.status(503).json({
            error: 'Moment comments require database migration v13.',
            code: 'MIGRATION_REQUIRED',
          });
          return;
        }
        res.status(500).json({ error: error.message });
        return;
      }

      let nextCount = Number((momentRow as { comments_count?: number }).comments_count ?? 0) + 1;
      try {
        const { data: rpcCount, error: rpcCountErr } = await (db as any).rpc(
          'increment_moment_counter_atomic',
          {
            p_moment_id: momentId,
            p_field: 'comments_count',
          },
        );
        if (!rpcCountErr && typeof rpcCount === 'number' && rpcCount > 0) {
          nextCount = rpcCount;
        } else {
          await db.from('moments').update({ comments_count: nextCount }).eq('id', momentId);
        }
      } catch {
        await db.from('moments').update({ comments_count: nextCount }).eq('id', momentId);
      }

      res.json({ ok: true, comment, commentsCount: nextCount });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not post comment';
      res.status(500).json({ error: msg });
    }
  });

  router.post('/:momentId/gift', perUserLimiter(20), async (req: Request, res: Response) => {
    const authUser = await authFn(req, res);
    if (!authUser) return;

    const momentId = String(req.params.momentId || '');
    if (!isUuid(momentId)) {
      res.status(400).json({ error: 'Invalid moment ID' });
      return;
    }

    if (!db) {
      res.status(503).json({ error: 'Database service unavailable' });
      return;
    }

    try {
      const { data: momentRow, error: mErr } = await db
        .from('moments')
        .select('id, user_id, gifts_count')
        .eq('id', momentId)
        .maybeSingle();

      if (mErr) {
        if (isMissingDbObjectError(mErr)) {
          res.status(503).json({
            error: 'Moment gifting requires database migration v13/v16.',
            code: 'MIGRATION_REQUIRED',
          });
          return;
        }
        res.status(500).json({ error: mErr.message });
        return;
      }
      if (!momentRow) {
        res.status(404).json({ error: 'Moment not found' });
        return;
      }

      const receiverId = String((momentRow as { user_id: string }).user_id);
      if (receiverId === authUser.id) {
        res.status(400).json({ error: 'Cannot gift your own moment' });
        return;
      }

      const idempotencyKey =
        typeof (req.body as { idempotencyKey?: unknown })?.idempotencyKey === 'string' &&
        (req.body as { idempotencyKey: string }).idempotencyKey.trim()
          ? (req.body as { idempotencyKey: string }).idempotencyKey.trim()
          : `moment-gift-${momentId}-${authUser.id}-${Date.now()}`;

      const { data: rpcData, error: rpcErr } = await (db as any).rpc('send_gift_atomic', {
        p_idempotency_key: idempotencyKey,
        p_sender_id: authUser.id,
        p_receiver_id: receiverId,
        p_room_id: `moment:${momentId}`,
        p_gift_id: 9,
        p_coins: MOMENT_GIFT_COINS,
        p_lucky_bonus: 0,
      });

      if (rpcErr) {
        const msg = rpcErr.message || 'Gift failed';
        if (isMissingDbObjectError(rpcErr) || /gift_transactions_gift_id_fkey/i.test(msg)) {
          res.status(503).json({
            error: 'Moment gifting requires database migration v16 (Moment Rose gift & ledger).',
            code: 'MIGRATION_REQUIRED',
          });
          return;
        }
        res.status(msg.toLowerCase().includes('insufficient') ? 400 : 500).json({ error: msg });
        return;
      }

      const rpcRow = Array.isArray(rpcData) ? rpcData[0] : rpcData;
      let resolvedSenderCoins =
        typeof rpcRow?.sender_coins === 'number' ? Number(rpcRow.sender_coins) : undefined;
      if (resolvedSenderCoins === undefined) {
        const { data: senderRow } = await db
          .from('users')
          .select('coins')
          .eq('id', authUser.id)
          .maybeSingle();
        if (typeof (senderRow as { coins?: unknown } | null)?.coins === 'number') {
          resolvedSenderCoins = Number((senderRow as { coins: number }).coins);
        }
      }

      let nextGifts = Number((momentRow as { gifts_count?: number }).gifts_count ?? 0);
      if (rpcRow?.status !== 'duplicate') {
        nextGifts += 1;
        try {
          const { data: rpcCount, error: rpcCountErr } = await (db as any).rpc(
            'increment_moment_counter_atomic',
            {
              p_moment_id: momentId,
              p_field: 'gifts_count',
            },
          );
          if (!rpcCountErr && typeof rpcCount === 'number' && rpcCount > 0) {
            nextGifts = rpcCount;
          } else {
            await db.from('moments').update({ gifts_count: nextGifts }).eq('id', momentId);
          }
        } catch {
          await db.from('moments').update({ gifts_count: nextGifts }).eq('id', momentId);
        }
      }

      res.json({
        ok: true,
        giftsCount: nextGifts,
        senderCoins: resolvedSenderCoins,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not gift moment';
      res.status(500).json({ error: msg });
    }
  });

  router.delete('/:momentId', perUserLimiter(20), async (req: Request, res: Response) => {
    const authUser = await authFn(req, res);
    if (!authUser) return;

    const momentId = String(req.params.momentId || '');
    if (!isUuid(momentId)) {
      res.status(400).json({ error: 'Invalid moment ID' });
      return;
    }

    if (!db) {
      res.status(503).json({ error: 'Database service unavailable' });
      return;
    }

    try {
      const { error } = await db
        .from('moments')
        .delete()
        .eq('id', momentId)
        .eq('user_id', authUser.id);

      if (error) {
        res.status(500).json({ error: error.message });
        return;
      }

      res.json({ ok: true });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not delete moment';
      res.status(500).json({ error: msg });
    }
  });

  return router;
}

export default createMomentsRouter();
