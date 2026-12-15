import { Router } from 'express';
import { requireAuth } from '../middleware/auth';
import { supabase } from '../lib/supabase';

const router = Router();

router.post('/verify', async (req, res) => {
  const authUser = await requireAuth(req, res);
  if (!authUser || !supabase) return;

  const targetStatus = process.env.ALLOW_DEV_KYC === 'true' ? 'verified' : 'pending_review';
  const { error } = await supabase
    .from('users')
    .update({ kyc_status: targetStatus })
    .eq('id', authUser.id);

  if (error) {
    res.status(500).json({ error: error.message });
    return;
  }
  res.json({ kycStatus: targetStatus });
});

export default router;
