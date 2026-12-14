import { Router } from 'express';
import { AccessToken } from 'livekit-server-sdk';
import { requireAuth } from '../middleware/auth';

const router = Router();

router.post('/token', async (req, res) => {
  const authUser = await requireAuth(req, res);
  if (!authUser) return;

  const { roomId, userName, canPublish = false } = req.body as {
    roomId: string;
    userId?: string;
    userName?: string;
    canPublish?: boolean;
  };
  if (!roomId) {
    res.status(400).json({ error: 'roomId is required' });
    return;
  }

  const apiKey = process.env.LIVEKIT_API_KEY || (process.env.NODE_ENV === 'production' ? '' : 'devkey');
  const apiSecret =
    process.env.LIVEKIT_API_SECRET || (process.env.NODE_ENV === 'production' ? '' : 'secret');
  if (!apiKey || !apiSecret) {
    res.status(503).json({ error: 'LiveKit credentials are not configured' });
    return;
  }

  const token = new AccessToken(apiKey, apiSecret, {
    identity: authUser.id,
    name: userName || 'Guest',
  });
  token.addGrant({
    roomJoin: true,
    room: roomId,
    canPublish: Boolean(canPublish),
    canSubscribe: true,
  });

  res.json({ token: await token.toJwt() });
});

export default router;
