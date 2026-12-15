import { Router } from 'express';
import { requireAuth } from '../middleware/auth';
import { endHostLiveRooms } from '../services/rooms';

const router = Router();

router.post('/end-my-live', async (req, res) => {
  const authUser = await requireAuth(req, res);
  if (!authUser) return;
  await endHostLiveRooms(authUser.id);
  res.json({ ok: true });
});

export default router;
