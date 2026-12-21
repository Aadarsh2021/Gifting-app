import { Router } from 'express';
import { requireAuth } from '../middleware/auth';
import { isUuid, supabase } from '../lib/supabase';
import { sanitizeText } from '../middleware/moderation';
import { isPairBlocked, isValidRoomId } from '../services/rooms';
import { sendExpoPush } from '../services/push';

const router = Router();

router.post('/room-live', async (req, res) => {
  const authUser = await requireAuth(req, res);
  if (!authUser || !supabase) return;

  const { roomId, title } = req.body as {
    roomId?: string;
    title?: string;
    hostName?: string;
  };
  const cleanRoomId = typeof roomId === 'string' ? roomId.trim() : '';
  const cleanTitle = sanitizeText(typeof title === 'string' ? title : '', 100);
  if (!cleanRoomId || !isValidRoomId(cleanRoomId) || !cleanTitle) {
    res.status(400).json({ error: 'Valid roomId and title are required' });
    return;
  }

  const [{ data: roomRow }, { data: hostRow }] = await Promise.all([
    supabase
      .from('rooms')
      .select('id, host_id, is_live, title')
      .eq('id', cleanRoomId)
      .maybeSingle(),
    supabase
      .from('users')
      .select('name')
      .eq('id', authUser.id)
      .maybeSingle(),
  ]);

  if (!roomRow || !roomRow.is_live || String(roomRow.host_id || '') !== authUser.id) {
    res.status(403).json({ error: 'Only the active host of this live room can notify followers' });
    return;
  }

  const safeHost = String(hostRow?.name || 'A host you follow').trim();
  const { data: byIdRows } = await supabase
    .from('follows')
    .select('follower_id')
    .eq('target_user_id', authUser.id);

  const candidateFollowerIds = Array.from(
    new Set(
      (byIdRows ?? [])
        .map((f) => String(f.follower_id))
        .filter((id) => isUuid(id) && id !== authUser.id),
    ),
  );
  if (candidateFollowerIds.length === 0) {
    res.json({ sent: 0 });
    return;
  }

  const [{ data: blockedByHost }, { data: blockedByFollower }, { data: users }] = await Promise.all([
    supabase
      .from('blocked_users')
      .select('blocked_id')
      .eq('blocker_id', authUser.id)
      .in('blocked_id', candidateFollowerIds),
    supabase
      .from('blocked_users')
      .select('blocker_id')
      .eq('blocked_id', authUser.id)
      .in('blocker_id', candidateFollowerIds),
    supabase
      .from('users')
      .select('id, push_token')
      .in('id', candidateFollowerIds)
      .not('push_token', 'is', null),
  ]);

  const blockedSet = new Set<string>([
    ...(blockedByHost ?? []).map((b) => String(b.blocked_id)),
    ...(blockedByFollower ?? []).map((b) => String(b.blocker_id)),
  ]);

  const tokens = (users ?? [])
    .filter((u) => !blockedSet.has(String(u.id)))
    .map((u) => String(u.push_token))
    .filter(Boolean);

  if (tokens.length > 0) {
    await sendExpoPush(tokens, `${safeHost} is live now`, String(roomRow.title || cleanTitle), {
      type: 'room_live',
      roomId: cleanRoomId,
    });
  }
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
  if (receiverId === authUser.id) {
    res.json({ sent: 0 });
    return;
  }

  const [blocked, { data: senderRow }, { data: receiverRow }] = await Promise.all([
    isPairBlocked(authUser.id, receiverId, supabase),
    supabase.from('users').select('name').eq('id', authUser.id).maybeSingle(),
    supabase.from('users').select('push_token').eq('id', receiverId).maybeSingle(),
  ]);

  if (blocked || !receiverRow?.push_token) {
    res.json({ sent: 0 });
    return;
  }

  const senderName = String(senderRow?.name || 'New message');
  await sendExpoPush([String(receiverRow.push_token)], senderName, sanitizeText(text, 120), {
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
  const cleanRoomId = typeof roomId === 'string' ? roomId.trim() : '';
  if (!cleanRoomId || !isValidRoomId(cleanRoomId)) {
    res.status(400).json({ error: 'Valid roomId is required' });
    return;
  }

  const [{ data: roomRow }, { data: senderRow }] = await Promise.all([
    supabase
      .from('rooms')
      .select('id, host_id, is_live, title')
      .eq('id', cleanRoomId)
      .maybeSingle(),
    supabase
      .from('users')
      .select('name')
      .eq('id', authUser.id)
      .maybeSingle(),
  ]);

  if (!roomRow || !roomRow.is_live || String(roomRow.host_id || '') !== authUser.id) {
    res.status(403).json({ error: 'Only the active room host can send PK invite notifications' });
    return;
  }
  const senderName = String(senderRow?.name || 'Host');

  let resolvedTargetId: string | null = null;
  let token: string | null = null;
  if (isUuid(targetUserId)) {
    const { data: targetRow } = await supabase
      .from('users')
      .select('id, push_token')
      .eq('id', targetUserId)
      .maybeSingle();
    if (targetRow?.id) {
      resolvedTargetId = String(targetRow.id);
      token = targetRow.push_token ? String(targetRow.push_token) : null;
    }
  } else if (typeof targetName === 'string' && targetName.trim()) {
    const { data: targetRows } = await supabase
      .from('users')
      .select('id, push_token')
      .ilike('name', targetName.trim())
      .limit(2);
    if (targetRows && targetRows.length === 1) {
      resolvedTargetId = String(targetRows[0].id);
      token = targetRows[0].push_token ? String(targetRows[0].push_token) : null;
    }
  }

  if (!resolvedTargetId || resolvedTargetId === authUser.id) {
    res.json({ sent: 0 });
    return;
  }

  if (await isPairBlocked(authUser.id, resolvedTargetId, supabase)) {
    res.json({ sent: 0 });
    return;
  }

  if (token) {
    await sendExpoPush(
      [token],
      'PK Battle Challenge!',
      `${senderName} invited you to a PK battle in ${String(roomRow.title || sanitizeText(roomTitle || '', 60) || cleanRoomId)}`,
      { type: 'pk_invite', roomId: cleanRoomId },
    );
  }
  res.json({ sent: token ? 1 : 0 });
});

export default router;
