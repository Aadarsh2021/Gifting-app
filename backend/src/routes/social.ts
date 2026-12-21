import { Router, Request, Response } from 'express';
import { logger } from '../lib/logger';
import { requireAuth } from '../middleware/auth';
import { perUserLimiter } from '../middleware/rateLimit';
import {
  supabase,
  isUuid,
  isMissingOnConflictConstraintError,
} from '../lib/supabase';
import { sanitizeText } from '../middleware/moderation';
import { isPairBlocked, RoomDbClient } from '../services/rooms';

const VALID_REASONS = [
  'Harassment or bullying',
  'Spam or scam',
  'Inappropriate audio or media',
  'Hate speech',
  'Underage or safety concern',
  'Harassment',
  'Spam',
  'Fake Profile',
  'Underage',
  'Other',
] as const;

const VALID_REASON_LOOKUP = new Map<string, string>(
  VALID_REASONS.map((r) => [r.toLowerCase(), r]),
);

export interface SocialRouterDeps {
  requireAuthFn?: typeof requireAuth;
  supabaseClient?: RoomDbClient;
}

export function createSocialRouter(deps: SocialRouterDeps = {}) {
  const router = Router();
  const authFn = deps.requireAuthFn ?? requireAuth;
  const db = deps.supabaseClient !== undefined ? deps.supabaseClient : supabase;

async function resolveTargetUser(
  targetUserId?: string,
  targetName?: string,
): Promise<{ id: string; name: string } | { error: string; status: number }> {
  if (!db) return { error: 'Database service unavailable', status: 503 };

  if (targetUserId) {
    if (!isUuid(targetUserId)) {
      return { error: 'Invalid target user ID', status: 400 };
    }
    const { data, error } = await db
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
    const { data, error } = await db
      .from('users')
      .select('id, name')
      .ilike('name', cleanName)
      .limit(2);
    if (error || !data || data.length === 0) {
      return { error: 'User not found', status: 404 };
    }
    if (data.length > 1) {
      return { error: 'Multiple users share that display name; targetUserId is required', status: 409 };
    }
    const row = data[0];
    return { id: String(row.id), name: String(row.name || cleanName) };
  }

  return { error: 'targetUserId or targetName required', status: 400 };
}

async function upsertSocialEdgeWithV12Fallback(
  db: NonNullable<RoomDbClient>,
  params: {
    table: 'follows' | 'blocked_users';
    ownerCol: 'follower_id' | 'blocker_id';
    targetIdCol: 'target_user_id' | 'blocked_id';
    targetNameCol: 'target_name' | 'blocked_name';
    ownerId: string;
    targetId: string;
    targetName: string;
  },
): Promise<{ error: { code?: string; message: string } | null }> {
  const { table, ownerCol, targetIdCol, targetNameCol, ownerId, targetId, targetName } = params;
  const row: Record<string, string> = {
    [ownerCol]: ownerId,
    [targetIdCol]: targetId,
    [targetNameCol]: targetName,
  };

  const { error: upsertError } = await db
    .from(table)
    .upsert(row, { onConflict: `${ownerCol},${targetIdCol}` });

  if (!upsertError) return { error: null };
  if (!isMissingOnConflictConstraintError(upsertError)) {
    return { error: upsertError };
  }

  // Live v12 compatibility: primary key is (ownerCol, targetNameCol) without a unique index on
  // (ownerCol, targetIdCol). Check existing edge by UUID first to avoid duplicates or 42P10.
  const { data: existingRows, error: lookupErr } = await db
    .from(table)
    .select(`${targetIdCol}, ${targetNameCol}`)
    .eq(ownerCol, ownerId)
    .eq(targetIdCol, targetId)
    .limit(1);

  if (lookupErr) return { error: lookupErr };
  if (Array.isArray(existingRows) && existingRows.length > 0) {
    return { error: null };
  }

  const { error: insertErr } = await db.from(table).insert(row);
  if (!insertErr) return { error: null };

  if (String((insertErr as { code?: string }).code || '') === '23505') {
    const { data: racedRows } = await db
      .from(table)
      .select(targetIdCol)
      .eq(ownerCol, ownerId)
      .eq(targetIdCol, targetId)
      .limit(1);
    if (Array.isArray(racedRows) && racedRows.length > 0) {
      return { error: null };
    }

    // Legacy row with same target_name but null target_id: attach UUID safely
    const { data: staleNameRow } = await db
      .from(table)
      .select(`${targetIdCol}, ${targetNameCol}`)
      .eq(ownerCol, ownerId)
      .eq(targetNameCol, targetName)
      .maybeSingle();
    if (staleNameRow && !(staleNameRow as Record<string, unknown>)[targetIdCol]) {
      const { error: claimErr } = await db
        .from(table)
        .update({ [targetIdCol]: targetId })
        .eq(ownerCol, ownerId)
        .eq(targetNameCol, targetName);
      if (!claimErr) return { error: null };
      return { error: claimErr };
    }
  }

  return { error: insertErr };
}

router.post('/follow', perUserLimiter(30), async (req: Request, res: Response) => {
  const authUser = await authFn(req, res);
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

  if (await isPairBlocked(authUser.id, target.id, db)) {
    res.status(403).json({ error: 'Cannot follow a blocked user' });
    return;
  }

  try {
    const { error: upsertError } = await upsertSocialEdgeWithV12Fallback(db!, {
      table: 'follows',
      ownerCol: 'follower_id',
      targetIdCol: 'target_user_id',
      targetNameCol: 'target_name',
      ownerId: authUser.id,
      targetId: target.id,
      targetName: target.name,
    });

    if (upsertError) {
      res.status(500).json({ error: upsertError.message });
      return;
    }

    logger.debug('social', 'follow', { followerId: authUser.id, targetId: target.id });
    res.json({ ok: true });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Could not follow user';
    res.status(500).json({ error: msg });
  }
});

router.post('/unfollow', perUserLimiter(30), async (req: Request, res: Response) => {
  const authUser = await authFn(req, res);
  if (!authUser) return;

  const { targetUserId, targetName } = req.body as { targetUserId?: string; targetName?: string };
  const target = await resolveTargetUser(targetUserId, targetName);
  if ('error' in target) {
    res.status(target.status).json({ error: target.error });
    return;
  }

  try {
    const { error } = await db!
      .from('follows')
      .delete()
      .eq('follower_id', authUser.id)
      .eq('target_user_id', target.id);

    if (error) {
      res.status(500).json({ error: error.message });
      return;
    }

    logger.debug('social', 'unfollow', { followerId: authUser.id, targetId: target.id });
    res.json({ ok: true });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Could not unfollow user';
    res.status(500).json({ error: msg });
  }
});

router.post('/block', perUserLimiter(20), async (req: Request, res: Response) => {
  const authUser = await authFn(req, res);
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
    const cleanBlockedName = sanitizeText(targetName || target.name, 40) || target.name;
    const { error: blockErr } = await upsertSocialEdgeWithV12Fallback(db!, {
      table: 'blocked_users',
      ownerCol: 'blocker_id',
      targetIdCol: 'blocked_id',
      targetNameCol: 'blocked_name',
      ownerId: authUser.id,
      targetId: target.id,
      targetName: cleanBlockedName,
    });

    if (blockErr) {
      res.status(500).json({ error: blockErr.message });
      return;
    }

    // Automatically remove follow relationships in both directions
    await Promise.all([
      db!
        .from('follows')
        .delete()
        .eq('follower_id', authUser.id)
        .eq('target_user_id', target.id),
      db!
        .from('follows')
        .delete()
        .eq('follower_id', target.id)
        .eq('target_user_id', authUser.id),
    ]);

    logger.debug('social', 'block', { blockerId: authUser.id, targetId: target.id });
    res.json({ ok: true });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Could not block user';
    res.status(500).json({ error: msg });
  }
});

router.post('/unblock', perUserLimiter(20), async (req: Request, res: Response) => {
  const authUser = await authFn(req, res);
  if (!authUser) return;

  const { targetUserId, targetName } = req.body as { targetUserId?: string; targetName?: string };
  const target = await resolveTargetUser(targetUserId, targetName);
  if ('error' in target) {
    res.status(target.status).json({ error: target.error });
    return;
  }

  try {
    const { error } = await db!
      .from('blocked_users')
      .delete()
      .eq('blocker_id', authUser.id)
      .eq('blocked_id', target.id);

    if (error) {
      res.status(500).json({ error: error.message });
      return;
    }

    logger.debug('social', 'unblock', { blockerId: authUser.id, targetId: target.id });
    res.json({ ok: true });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Could not unblock user';
    res.status(500).json({ error: msg });
  }
});

router.post('/report', perUserLimiter(10), async (req: Request, res: Response) => {
  const authUser = await authFn(req, res);
  if (!authUser) return;

  const { targetUserId, targetName, roomId, reason, details } = req.body as {
    targetUserId?: string;
    targetName?: string;
    roomId?: string;
    reason?: string;
    details?: string;
  };

  const normalizedReason = VALID_REASON_LOOKUP.get((reason || '').trim().toLowerCase());
  if (!normalizedReason) {
    res.status(400).json({
      error: `Invalid report reason. Must be one of: ${VALID_REASONS.slice(0, 5).join(', ')}`,
    });
    return;
  }
  const cleanReason = normalizedReason;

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

  if (!db) {
    res.status(503).json({ error: 'Database service unavailable' });
    return;
  }

  try {
    const { data, error } = await db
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

    logger.info('social', 'report_submitted', {
      reporterId: authUser.id,
      target: targetUserId || `room:${roomId || 'none'}`,
      reason: cleanReason,
    });
    res.json({ ok: true, reportId: data?.id });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Could not submit report';
    res.status(500).json({ error: msg });
  }
});

  return router;
}

export default createSocialRouter();
