import { Router, Request, Response } from 'express';
import { requireAuth } from '../middleware/auth';
import { perUserLimiter } from '../middleware/rateLimit';
import { supabase, isUuid } from '../lib/supabase';
import { containsProfanity, sanitizeText } from '../middleware/moderation';

const router = Router();

async function sendExpoPush(
  tokens: string[],
  title: string,
  body: string,
  data?: Record<string, unknown>,
) {
  const validTokens = Array.from(new Set(tokens)).filter(
    (t) => t.startsWith('ExponentPushToken[') || t.startsWith('ExpoPushToken['),
  );
  if (validTokens.length === 0) return;

  const messages = validTokens.slice(0, 100).map((to) => ({
    to,
    sound: 'default',
    title,
    body,
    data: data ?? {},
  }));

  try {
    await fetch('https://exp.host/--/api/v2/push/send', {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Accept-Encoding': 'gzip, deflate',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(messages),
    });
  } catch {
    // Non-fatal push delivery error
  }
}

router.post('/send-dm', perUserLimiter(30), async (req: Request, res: Response) => {
  const authUser = await requireAuth(req, res);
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

  if (!supabase) {
    res.status(503).json({ error: 'Database service unavailable' });
    return;
  }

  try {
    // Verify receiver exists
    const { data: receiverRow, error: receiverErr } = await supabase
      .from('users')
      .select('id, name, push_token')
      .eq('id', receiverId)
      .maybeSingle();

    if (receiverErr || !receiverRow) {
      res.status(404).json({ error: 'Receiver user not found' });
      return;
    }

    // Check if authUser is blocked by receiver
    const { data: blockRow } = await supabase
      .from('blocked_users')
      .select('id')
      .eq('blocker_id', receiverId)
      .eq('blocked_id', authUser.id)
      .maybeSingle();

    if (blockRow) {
      res.status(403).json({ error: 'You are blocked by this user' });
      return;
    }

    // Insert DM message
    const { data: msgData, error: msgErr } = await supabase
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
    const { data: senderRow } = await supabase
      .from('users')
      .select('name')
      .eq('id', authUser.id)
      .maybeSingle();

    const senderName = senderRow?.name || 'Indigo User';

    if (receiverRow.push_token) {
      void sendExpoPush(
        [receiverRow.push_token],
        `Message from ${senderName}`,
        cleanText.length > 80 ? `${cleanText.slice(0, 80)}...` : cleanText,
        { type: 'dm', senderId: authUser.id, senderName },
      );
    }

    console.log(`[chat/send-dm] ${authUser.id} -> ${receiverId} len=${cleanText.length}`);
    res.json({ ok: true, message: msgData });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Could not send message';
    res.status(500).json({ error: msg });
  }
});

router.post('/mark-read', perUserLimiter(60), async (req: Request, res: Response) => {
  const authUser = await requireAuth(req, res);
  if (!authUser) return;

  const { senderId } = req.body as { senderId?: string };
  if (!isUuid(senderId)) {
    res.status(400).json({ error: 'Invalid sender user ID' });
    return;
  }

  if (!supabase) {
    res.status(503).json({ error: 'Database service unavailable' });
    return;
  }

  try {
    const { error } = await supabase
      .from('dm_messages')
      .update({ is_read: true })
      .eq('receiver_id', authUser.id)
      .eq('sender_id', senderId)
      .eq('is_read', false);

    if (error) {
      if (error.message?.includes('is_read')) {
        res.json({ ok: true });
        return;
      }
      res.status(500).json({ error: error.message });
      return;
    }

    console.log(`[chat/mark-read] receiver=${authUser.id} sender=${senderId}`);
    res.json({ ok: true });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Could not mark messages read';
    res.status(500).json({ error: msg });
  }
});

export default router;
