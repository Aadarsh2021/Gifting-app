import { Router, Request, Response } from 'express';
import { logger } from '../lib/logger';
import { requireAuth } from '../middleware/auth';
import { perUserLimiter } from '../middleware/rateLimit';
import { supabase, isUuid } from '../lib/supabase';
import { containsProfanity, sanitizeText } from '../middleware/moderation';
import { sendExpoPush } from '../services/push';
import { isPairBlocked, RoomDbClient } from '../services/rooms';

export interface ChatRouterDeps {
  requireAuthFn?: typeof requireAuth;
  supabaseClient?: RoomDbClient;
  sendPushFn?: typeof sendExpoPush;
  emitToUserFn?: (userId: string, event: string, payload: unknown) => void;
}

function defaultEmitToUser(userId: string, event: string, payload: unknown): void {
  try {
    // Lazy import to avoid circular load during isolated tests
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const { io } = require('../main') as { io?: { to: (room: string) => { emit: (ev: string, p: unknown) => void } } };
    io?.to(`user:${userId}`).emit(event, payload);
  } catch {
    // Socket server not initialized in isolated test runs
  }
}

export function createChatRouter(deps: ChatRouterDeps = {}) {
  const router = Router();
  const authFn = deps.requireAuthFn ?? requireAuth;
  const db = deps.supabaseClient !== undefined ? deps.supabaseClient : supabase;
  const pushFn = deps.sendPushFn ?? sendExpoPush;
  const emitToUser = deps.emitToUserFn ?? defaultEmitToUser;

router.post('/send-dm', perUserLimiter(30), async (req: Request, res: Response) => {
  const authUser = await authFn(req, res);
  if (!authUser) return;

  const { receiverId, text } = req.body as { receiverId?: string; text?: string };
  if (!isUuid(receiverId)) {
    res.status(400).json({ error: 'Invalid receiver user ID' });
    return;
  }

  if (receiverId === authUser.id) {
    res.status(400).json({ error: 'Cannot DM yourself' });
    return;
  }

  const cleanText = sanitizeText(text || '', 1000);
  if (!cleanText) {
    res.status(400).json({ error: 'Message text is required' });
    return;
  }

  if (containsProfanity(cleanText)) {
    res.status(400).json({ error: 'Message contains inappropriate language' });
    return;
  }

  if (!db) {
    res.status(503).json({ error: 'Database service unavailable' });
    return;
  }

  try {
    // Verify receiver exists
    const { data: receiverRow, error: receiverErr } = await db
      .from('users')
      .select('id, name, push_token')
      .eq('id', receiverId)
      .maybeSingle();

    if (receiverErr || !receiverRow) {
      res.status(404).json({ error: 'Receiver user not found' });
      return;
    }

    // Bidirectional block check
    if (await isPairBlocked(authUser.id, receiverId, db)) {
      res.status(403).json({ error: 'Direct messaging is blocked between these users' });
      return;
    }

    // Insert DM message
    const { data: msgData, error: msgErr } = await db
      .from('dm_messages')
      .insert({
        sender_id: authUser.id,
        receiver_id: receiverId,
        text: cleanText,
      })
      .select('*')
      .single();

    if (msgErr) {
      res.status(500).json({ error: msgErr.message });
      return;
    }

    // Fetch sender name for notification
    const { data: senderRow } = await db
      .from('users')
      .select('name')
      .eq('id', authUser.id)
      .maybeSingle();

    const senderName = String((senderRow as { name?: string } | null)?.name || 'Indigo User');
    const pushToken = (receiverRow as { push_token?: string | null }).push_token;

    if (pushToken) {
      void pushFn(
        [pushToken],
        `Message from ${senderName}`,
        cleanText.length > 80 ? `${cleanText.slice(0, 80)}...` : cleanText,
        { type: 'dm', senderId: authUser.id, senderName },
      );
    }

    emitToUser(receiverId, 'dm:new', {
      senderId: authUser.id,
      receiverId,
      message: msgData,
    });

    logger.debug('chat', 'dm_sent', { senderId: authUser.id, receiverId, len: cleanText.length });
    res.json({ ok: true, message: msgData });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Could not send message';
    res.status(500).json({ error: msg });
  }
});

router.post('/mark-read', perUserLimiter(60), async (req: Request, res: Response) => {
  const authUser = await authFn(req, res);
  if (!authUser) return;

  const { senderId } = req.body as { senderId?: string };
  if (!isUuid(senderId)) {
    res.status(400).json({ error: 'Invalid sender user ID' });
    return;
  }

  if (senderId === authUser.id) {
    res.status(400).json({ error: 'Invalid sender user ID' });
    return;
  }

  if (!db) {
    res.status(503).json({ error: 'Database service unavailable' });
    return;
  }

  try {
    const readAt = new Date().toISOString();
    const { error } = await db
      .from('dm_messages')
      .update({ is_read: true, read_at: readAt })
      .eq('receiver_id', authUser.id)
      .eq('sender_id', senderId)
      .eq('is_read', false);

    if (error) {
      res.status(500).json({ error: error.message });
      return;
    }

    emitToUser(senderId, 'dm:read', {
      senderId,
      receiverId: authUser.id,
      readAt,
    });

    logger.debug('chat', 'dm_read', { receiverId: authUser.id, senderId });
    res.json({ ok: true, readAt });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Could not mark messages read';
    res.status(500).json({ error: msg });
  }
});

  return router;
}

export default createChatRouter();
