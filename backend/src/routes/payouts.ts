import { Router } from 'express';
import { requireAuth } from '../middleware/auth';
import { supabase } from '../lib/supabase';

const router = Router();

router.post('/request', async (req, res) => {
  const authUser = await requireAuth(req, res);
  if (!authUser || !supabase) return;

  const { upiId } = req.body as { upiId?: string };
  const cleanUpi = (upiId || '').trim();
  if (!/^[a-zA-Z0-9._-]{2,}@[a-zA-Z]{2,}$/.test(cleanUpi)) {
    res.status(400).json({ error: 'Enter a valid UPI ID (e.g. name@okicici)' });
    return;
  }

  const { data: userRow, error: userErr } = await supabase
    .from('users')
    .select('points, kyc_status')
    .eq('id', authUser.id)
    .single();

  if (userErr || !userRow) {
    res.status(404).json({ error: 'User profile not found' });
    return;
  }
  if (String(userRow.kyc_status || 'pending') !== 'verified') {
    res.status(403).json({ error: 'Selfie KYC verification required before UPI payout' });
    return;
  }

  const points = Number(userRow.points ?? 0);
  const inrAmount = Number(((points / 10000) * 80).toFixed(2));
  if (inrAmount < 100 || points < 12500) {
    res.status(400).json({ error: 'Minimum withdrawal is ₹100 (12,500 points)' });
    return;
  }

  const { data, error } = await supabase.rpc('request_payout_atomic', {
    p_user_id: authUser.id,
    p_upi_id: cleanUpi,
    p_points_amount: points,
    p_inr_amount: inrAmount,
  });

  if (error) {
    res.status(400).json({ error: error.message });
    return;
  }

  const result = (data || {}) as { payout_id?: string; points?: number; inr_amount?: number };
  res.json({
    status: 'ok',
    payoutId: String(result.payout_id || ''),
    points: Number(result.points ?? 0),
    inrAmount: Number(result.inr_amount ?? inrAmount),
  });
});

export default router;
