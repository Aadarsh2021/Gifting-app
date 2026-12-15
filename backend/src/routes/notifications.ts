import { Router } from 'express';
import { requireAuth } from '../middleware/auth';
import { isUuid, supabase } from '../lib/supabase';
import { sendExpoPush } from '../services/push';

const router = Router();

router.post('/room-live', async (req, res) => {
  const authUser = await requireAuth(req, res);
  if (!authUser || !supabase) return;

  const { roomId, title, hostName } = req.body as {
    roomId?: string;
    title?: string;
    hostName?: string;
  };
  if (!roomId || !title) {
    res.status(400).json({ error: 'roomId and title are required' });
    return;
  }

  const safeHost = (hostName || 'A host you follow').trim();
  const [{ data: byIdRows }, { data: byNameRows }] = await Promise.all([
    supabase.from('follows').select('follower_id').eq('target_user_id', authUser.id),
    supabase.from('follows').select('follower_id').eq('target_name', safeHost),
  ]);

  const followerIds = Array.from(
    new Set(
      [...(byIdRows ?? []), ...(byNameRows ?? [])]
        .map((f) => String(f.follower_id))
        .filter((id) => Boolean(id) && id !== authUser.id),
    ),
  );
  if (followerIds.length === 0) {
    res.json({ sent: 0 });
    return;
  }

  const { data: users } = await supabase
    .from('users')
    .select('push_token')
    .in('id', followerIds)
    .not('push_token', 'is', null);

  const tokens = (users ?? []).map((u) => String(u.push_token)).filter(Boolean);
  await sendExpoPush(tokens, `${safeHost} is live now`, title, {
    type: 'room_live',
    roomId,
  });
  res.json({ sent: tokens.length });
});

router.post('/dm', async (req, res) => {
  const authUser = await requireAuth(req, res);
  if (!authUser || !supabase) return;

  const { receiverId, text } = req.body as { receiverId?: string; text?: string };
  if (!isUuid(receiverId) || !text) {
    res.status(400).json({ error: 'Valid receiverId and text are required' });
    return;
  }

  const [{ data: blocked }, { data: senderRow }, { data: receiverRow }] = await Promise.all([
    supabase
      .from('blocked_users')
      .select('blocker_id')
      .eq('blocker_id', receiverId)
      .eq('blocked_id', authUser.id)
      .maybeSingle(),
    supabase.from('users').select('name').eq('id', authUser.id).maybeSingle(),
    supabase.from('users').select('push_token').eq('id', receiverId).maybeSingle(),
  ]);

  if (blocked || !receiverRow?.push_token) {
    res.json({ sent: 0 });
    return;
  }

  const senderName = String(senderRow?.name || 'New message');
  await sendExpoPush([String(receiverRow.push_token)], senderName, text.slice(0, 120), {
    type: 'dm',
    senderId: authUser.id,
  });
  res.json({ sent: 1 });
});

router.post('/pk-invite', async (req, res) => {
  const authUser = await requireAuth(req, res);
  if (!authUser || !supabase) return;

  const { targetUserId, targetName, roomId, roomTitle } = req.body as {
    targetUserId?: string;
    targetName?: string;
    roomId?: string;
    roomTitle?: string;
  };
  if (!roomId) {
    res.status(400).json({ error: 'roomId is required' });
    return;
  }

  const { data: senderRow } = await supabase
    .from('users')
    .select('name')
    .eq('id', authUser.id)
    .maybeSingle();
  const senderName = String(senderRow?.name || 'Host');

  let token: string | null = null;
  if (isUuid(targetUserId)) {
    const { data: targetRow } = await supabase
      .from('users')
      .select('push_token')
      .eq('id', targetUserId)
      .maybeSingle();
    token = targetRow?.push_token ? String(targetRow.push_token) : null;
  } else if (targetName) {
    const { data: targetRow } = await supabase
      .from('users')
      .select('push_token')
      .ilike('name', targetName)
      .limit(1)
      .maybeSingle();
    token = targetRow?.push_token ? String(targetRow.push_token) : null;
  }

  if (token) {
    await sendExpoPush(
      [token],
      'PK Battle Challenge!',
      `${senderName} invited you to a PK battle in ${roomTitle || roomId}`,
      { type: 'pk_invite', roomId },
    );
  }
  res.json({ sent: token ? 1 : 0 });
});

export default router;
