import { Router, Request, Response } from 'express';
import { requireAuth } from '../middleware/auth';
import { perUserLimiter } from '../middleware/rateLimit';
import { supabase, isUuid } from '../lib/supabase';
import { sanitizeText } from '../middleware/moderation';

const router = Router();

const VALID_REASONS = ['Harassment', 'Spam', 'Fake Profile', 'Underage', 'Other'] as const;

async function resolveTargetUser(
  targetUserId?: string,
  targetName?: string,
): Promise<{ id: string; name: string } | { error: string; status: number }> {
  if (!supabase) return { error: 'Database service unavailable', status: 503 };

  if (targetUserId) {
    if (!isUuid(targetUserId)) {
      return { error: 'Invalid target user ID', status: 400 };
    }
    const { data, error } = await supabase
      .from('users')
      .select('id, name')
      .eq('id', targetUserId)
      .maybeSingle();
    if (error || !data) {
      return { error: 'Target user not found', status: 404 };
    }
    return { id: String(data.id), name: String(data.name || 'User') };
  }

  const cleanName = (targetName || '').trim();
  if (cleanName) {
    const { data, error } = await supabase
      .from('users')
      .select('id, name')
      .ilike('name', cleanName)
      .maybeSingle();
    if (error || !data) {
      return { error: 'User not found', status: 404 };
    }
    return { id: String(data.id), name: String(data.name || cleanName) };
  }

  return { error: 'targetUserId or targetName required', status: 400 };
}

router.post('/follow', perUserLimiter(30), async (req: Request, res: Response) => {
  const authUser = await requireAuth(req, res);
  if (!authUser) return;

  const { targetUserId, targetName } = req.body as { targetUserId?: string; targetName?: string };
  const target = await resolveTargetUser(targetUserId, targetName);
  if ('error' in target) {
    res.status(target.status).json({ error: target.error });
    return;
  }

  if (target.id === authUser.id) {
    res.status(400).json({ error: 'Cannot follow yourself' });
    return;
  }

  try {
    const { error: upsertError } = await supabase!.from('follows').upsert(
      {
        follower_id: authUser.id,
        target_user_id: target.id,
        target_name: target.name,
      },
      { onConflict: 'follower_id,target_user_id' },
    );

    if (upsertError) {
      res.status(500).json({ error: upsertError.message });
      return;
    }

    console.log(`[social/follow] ${authUser.id} -> ${target.id} (${target.name})`);
    res.json({ ok: true });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Could not follow user';
    res.status(500).json({ error: msg });
  }
});

router.post('/unfollow', perUserLimiter(30), async (req: Request, res: Response) => {
  const authUser = await requireAuth(req, res);
  if (!authUser) return;

  const { targetUserId, targetName } = req.body as { targetUserId?: string; targetName?: string };
  const target = await resolveTargetUser(targetUserId, targetName);
  if ('error' in target) {
    res.status(target.status).json({ error: target.error });
    return;
  }

  try {
    const { error } = await supabase!
      .from('follows')
      .delete()
      .eq('follower_id', authUser.id)
      .eq('target_user_id', target.id);

    if (error) {
      res.status(500).json({ error: error.message });
      return;
    }

    console.log(`[social/unfollow] ${authUser.id} -> ${target.id}`);
    res.json({ ok: true });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Could not unfollow user';
    res.status(500).json({ error: msg });
  }
});

router.post('/block', perUserLimiter(20), async (req: Request, res: Response) => {
  const authUser = await requireAuth(req, res);
  if (!authUser) return;

  const { targetUserId, targetName } = req.body as { targetUserId?: string; targetName?: string };
  const target = await resolveTargetUser(targetUserId, targetName);
  if ('error' in target) {
    res.status(target.status).json({ error: target.error });
    return;
  }

  if (target.id === authUser.id) {
    res.status(400).json({ error: 'Cannot block yourself' });
    return;
  }

  try {
    const { error: blockErr } = await supabase!.from('blocked_users').upsert(
      {
        blocker_id: authUser.id,
        blocked_id: target.id,
        blocked_name: sanitizeText(targetName || target.name, 40),
      },
      { onConflict: 'blocker_id,blocked_id' },
    );

    if (blockErr) {
      res.status(500).json({ error: blockErr.message });
      return;
    }

    // Automatically remove follow if present
    await supabase!
      .from('follows')
      .delete()
      .eq('follower_id', authUser.id)
      .eq('target_user_id', target.id);

    console.log(`[social/block] ${authUser.id} -> ${target.id}`);
    res.json({ ok: true });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Could not block user';
    res.status(500).json({ error: msg });
  }
});

router.post('/unblock', perUserLimiter(20), async (req: Request, res: Response) => {
  const authUser = await requireAuth(req, res);
  if (!authUser) return;

  const { targetUserId, targetName } = req.body as { targetUserId?: string; targetName?: string };
  const target = await resolveTargetUser(targetUserId, targetName);
  if ('error' in target) {
    res.status(target.status).json({ error: target.error });
    return;
  }

  try {
    const { error } = await supabase!
      .from('blocked_users')
      .delete()
      .eq('blocker_id', authUser.id)
      .eq('blocked_id', target.id);

    if (error) {
      res.status(500).json({ error: error.message });
      return;
    }

    console.log(`[social/unblock] ${authUser.id} -> ${target.id}`);
    res.json({ ok: true });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Could not unblock user';
    res.status(500).json({ error: msg });
  }
});

router.post('/report', perUserLimiter(10), async (req: Request, res: Response) => {
  const authUser = await requireAuth(req, res);
  if (!authUser) return;

  const { targetUserId, targetName, roomId, reason, details } = req.body as {
    targetUserId?: string;
    targetName?: string;
    roomId?: string;
    reason?: string;
    details?: string;
  };

  const cleanReason = (reason || '').trim();
  if (!cleanReason || !VALID_REASONS.includes(cleanReason as any)) {
    res.status(400).json({
      error: `Invalid report reason. Must be one of: ${VALID_REASONS.join(', ')}`,
    });
    return;
  }

  if (targetUserId) {
    if (!isUuid(targetUserId)) {
      res.status(400).json({ error: 'Invalid target user ID' });
      return;
    }
    if (targetUserId === authUser.id) {
      res.status(400).json({ error: 'Cannot report yourself' });
      return;
    }
  }

  if (!supabase) {
    res.status(503).json({ error: 'Database service unavailable' });
    return;
  }

  try {
    const { data, error } = await supabase
      .from('reports')
      .insert({
        reporter_id: authUser.id,
        target_user_id: targetUserId || null,
        target_name: sanitizeText(targetName || '', 50) || null,
        room_id: sanitizeText(roomId || '', 50) || null,
        reason: cleanReason,
        details: sanitizeText(details || '', 500) || null,
      })
      .select('id')
      .single();

    if (error) {
      res.status(500).json({ error: error.message });
      return;
    }

    console.log(
      `[social/report] reporter=${authUser.id} target=${targetUserId || 'room:' + (roomId || 'none')} reason=${cleanReason}`,
    );
    res.json({ ok: true, reportId: data?.id });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Could not submit report';
    res.status(500).json({ error: msg });
  }
});

export default router;
