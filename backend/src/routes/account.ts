import { Router, Request, Response } from 'express';
import { requireAuth } from '../middleware/auth';
import { supabase } from '../lib/supabase';
import { roomSeats } from '../lib/state';

const router = Router();

export async function handleDeleteAccount(req: Request, res: Response) {
  const authUser = await requireAuth(req, res);
  if (!authUser || !supabase) return;

  try {
    const { error } = await supabase.auth.admin.deleteUser(authUser.id);
    if (error) {
      res.status(500).json({ error: error.message });
      return;
    }

    const io = req.app.get('io');
    for (const [roomId, seats] of roomSeats.entries()) {
      let changed = false;
      for (const seat of seats) {
        if (seat.userId === authUser.id) {
          seat.userId = '';
          seat.userName = 'Open';
          seat.avatar = '';
          seat.muted = true;
          seat.speaking = false;
          changed = true;
        }
      }
      if (changed && io) io.to(roomId).emit('seat:update', seats);
    }
    res.json({ deleted: true });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Account deletion failed' });
  }
}

router.delete('/', (req, res) => {
  void handleDeleteAccount(req, res);
});

router.post('/delete', (req, res) => {
  void handleDeleteAccount(req, res);
});

export default router;
