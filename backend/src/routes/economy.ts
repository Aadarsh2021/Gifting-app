import { Router } from 'express';
import { requireAuth } from '../middleware/auth';
import { supabase, isUuid } from '../lib/supabase';
import {
  VIP_TIERS,
  VANITY_ID_PRICES,
  VANITY_PRICE,
  WARDROBE_ITEMS,
  CP_RING_PRICES,
  CP_PRICE,
  REFERRAL_BONUS,
  GIFT_CATALOG,
} from '../lib/constants';

const router = Router();

router.post('/vip/purchase', async (req, res) => {
  const authUser = await requireAuth(req, res);
  if (!authUser || !supabase) return;

  const { tier, days } = req.body as { tier?: number; days?: number };
  const tierNum = Number(tier);
  const daysNum = Number(days);
  const tierConfig = VIP_TIERS[tierNum];
  if (!tierConfig || !Number.isInteger(tierNum) || !Number.isInteger(daysNum)) {
    res.status(400).json({ error: 'Invalid VIP tier or duration' });
    return;
  }
  if (daysNum !== tierConfig.days) {
    res.status(400).json({ error: 'Invalid VIP duration for selected tier' });
    return;
  }
  const cost = tierConfig.cost;

  const { error } = await supabase.rpc('purchase_vip_atomic', {
    p_user_id: authUser.id,
    p_tier: tierNum,
    p_cost: cost,
    p_days: daysNum,
  });
  if (error) {
    res.status(400).json({ error: error.message });
    return;
  }

  const { data: userRow, error: userErr } = await supabase
    .from('users')
    .select('coins, vip_tier, vip_expires_at')
    .eq('id', authUser.id)
    .single();
  if (userErr || !userRow) {
    res.status(500).json({ error: 'VIP purchased but failed to load updated balance' });
    return;
  }

  res.json({
    status: 'success',
    coins: Number(userRow.coins ?? 0),
    vip_tier: Number(userRow.vip_tier ?? tierNum),
    vip_expires_at: userRow.vip_expires_at,
  });
});

router.post('/vanity/claim', async (req, res) => {
  const authUser = await requireAuth(req, res);
  if (!authUser || !supabase) return;

  const { vanityUid } = req.body as { vanityUid?: string | number };
  const vanityUidNum = Number(vanityUid);
  if (!Number.isFinite(vanityUidNum) || !Number.isInteger(vanityUidNum) || vanityUidNum < 100000) {
    res.status(400).json({ error: 'Invalid vanity UID' });
    return;
  }

  const cost = VANITY_ID_PRICES[vanityUidNum] ?? VANITY_PRICE;
  const { error } = await supabase.rpc('claim_vanity_id_atomic', {
    p_user_id: authUser.id,
    p_uid: vanityUidNum,
    p_cost: cost,
  });
  if (error) {
    res.status(400).json({ error: error.message });
    return;
  }

  const { data: userRow, error: userErr } = await supabase
    .from('users')
    .select('coins, uid, is_vanity_id')
    .eq('id', authUser.id)
    .single();
  if (userErr || !userRow) {
    res.status(500).json({ error: 'Vanity claimed but failed to load updated balance' });
    return;
  }

  res.json({
    status: 'success',
    coins: Number(userRow.coins ?? 0),
    uid: Number(userRow.uid ?? vanityUidNum),
    is_vanity_id: Boolean(userRow.is_vanity_id),
  });
});

router.post('/wardrobe/equip', async (req, res) => {
  const authUser = await requireAuth(req, res);
  if (!authUser || !supabase) return;

  const { itemType, itemKey, isUnlock } = req.body as {
    itemType?: 'frame' | 'ride' | 'chat_bubble' | 'mic_wave';
    itemKey?: string;
    isUnlock?: boolean;
  };

  const allowedTypes = new Set(['frame', 'ride', 'chat_bubble', 'mic_wave']);
  if (!itemType || !allowedTypes.has(itemType)) {
    res.status(400).json({ error: 'Invalid item type' });
    return;
  }
  if (typeof itemKey !== 'string' || !itemKey.trim()) {
    res.status(400).json({ error: 'Invalid item key' });
    return;
  }

  const typeCatalog = WARDROBE_ITEMS[itemType];
  if (!typeCatalog || !(itemKey in typeCatalog)) {
    res.status(400).json({ error: 'Unknown wardrobe item' });
    return;
  }

  const cost = isUnlock ? Number(typeCatalog[itemKey] ?? 0) : 0;
  const { error } = await supabase.rpc('equip_wardrobe_item_atomic', {
    p_user_id: authUser.id,
    p_item_type: itemType,
    p_item_key: itemKey,
    p_cost: cost,
  });
  if (error) {
    res.status(400).json({ error: error.message });
    return;
  }

  const { data: userRow, error: userErr } = await supabase
    .from('users')
    .select('coins')
    .eq('id', authUser.id)
    .single();
  if (userErr || !userRow) {
    res.status(500).json({ error: 'Wardrobe updated but failed to load updated balance' });
    return;
  }

  res.json({
    status: 'success',
    coins: Number(userRow.coins ?? 0),
    equipped: itemKey,
    itemType,
  });
});

router.post('/cp/create', async (req, res) => {
  const authUser = await requireAuth(req, res);
  if (!authUser || !supabase) return;

  const { partnerId, partnerName, ringName } = req.body as {
    partnerId?: string;
    partnerName?: string;
    ringName?: string;
  };

  if (typeof partnerId !== 'string' || !isUuid(partnerId)) {
    res.status(400).json({ error: 'Invalid partner' });
    return;
  }
  if (partnerId === authUser.id) {
    res.status(400).json({ error: 'Cannot create a CP bond with yourself' });
    return;
  }
  const cleanRingName = typeof ringName === 'string' && ringName.trim() ? ringName.trim() : 'CP Bond';
  const cost = CP_RING_PRICES[cleanRingName] ?? CP_PRICE;
  void partnerName;

  const { error } = await supabase.rpc('create_cp_bond_atomic', {
    p_user_id: authUser.id,
    p_partner_id: partnerId,
    p_ring_name: cleanRingName,
    p_cost: cost,
  });
  if (error) {
    res.status(400).json({ error: error.message });
    return;
  }

  const { data: userRow, error: userErr } = await supabase
    .from('users')
    .select('coins')
    .eq('id', authUser.id)
    .single();
  if (userErr || !userRow) {
    res.status(500).json({ error: 'CP bond created but failed to load updated balance' });
    return;
  }

  res.json({
    status: 'success',
    coins: Number(userRow.coins ?? 0),
    cp: { partnerId, ringName: cleanRingName, level: 1 },
  });
});

router.post('/referral/redeem', async (req, res) => {
  const authUser = await requireAuth(req, res);
  if (!authUser || !supabase) return;

  const { code } = req.body as { code?: string };
  const cleanCode = typeof code === 'string' ? code.trim().toUpperCase() : '';
  if (cleanCode.length < 4) {
    res.status(400).json({ error: 'Invalid referral code' });
    return;
  }

  const { error } = await supabase.rpc('redeem_referral_atomic', {
    p_user_id: authUser.id,
    p_code: cleanCode,
    p_bonus: REFERRAL_BONUS,
  });
  if (error) {
    res.status(400).json({ error: error.message });
    return;
  }

  const { data: userRow, error: userErr } = await supabase
    .from('users')
    .select('coins')
    .eq('id', authUser.id)
    .single();
  if (userErr || !userRow) {
    res.status(500).json({ error: 'Referral redeemed but failed to load updated balance' });
    return;
  }

  res.json({
    status: 'success',
    coins: Number(userRow.coins ?? 0),
    bonus: REFERRAL_BONUS,
  });
});

export function validateGiftStorePurchase(
  giftId: unknown,
  quantity: unknown,
  idempotencyKey: unknown,
):
  | { ok: true; giftId: number; quantity: number; totalCost: number; giftName: string; idempotencyKey: string }
  | { ok: false; error: string; status: number } {
  const gId = Number(giftId);
  const qty = Number(quantity);
  const key = typeof idempotencyKey === 'string' ? idempotencyKey.trim() : '';

  if (!Number.isInteger(gId) || !GIFT_CATALOG[gId]) {
    return { ok: false, error: 'Invalid gift selected', status: 400 };
  }
  if (!Number.isInteger(qty) || qty < 1 || qty > 99) {
    return { ok: false, error: 'Quantity must be between 1 and 99', status: 400 };
  }
  if (!key || key.length < 8 || key.length > 120) {
    return { ok: false, error: 'Valid idempotencyKey is required', status: 400 };
  }

  const gift = GIFT_CATALOG[gId];
  return {
    ok: true,
    giftId: gId,
    quantity: qty,
    totalCost: gift.coinCost * qty,
    giftName: gift.name,
    idempotencyKey: key,
  };
}

router.get('/gifts', async (req, res) => {
  const authUser = await requireAuth(req, res);
  if (!authUser || !supabase) return;

  const { data: userRow } = await supabase
    .from('users')
    .select('coins')
    .eq('id', authUser.id)
    .maybeSingle();

  const gifts = Object.entries(GIFT_CATALOG).map(([id, g]) => ({
    id: Number(id),
    name: g.name,
    coinCost: g.coinCost,
    isLucky: g.isLucky,
    maxMultiplier: g.maxMultiplier,
    category: g.category,
  }));

  res.json({
    gifts,
    categories: ['All', 'Luxury', 'Effects', 'Festival'],
    coins: Number(userRow?.coins ?? 0),
  });
});

router.post('/gifts/purchase', async (req, res) => {
  const authUser = await requireAuth(req, res);
  if (!authUser || !supabase) return;

  const { giftId, quantity, idempotencyKey } = req.body as {
    giftId?: unknown;
    quantity?: unknown;
    idempotencyKey?: unknown;
  };

  const validated = validateGiftStorePurchase(giftId, quantity, idempotencyKey);
  if (!validated.ok) {
    res.status(validated.status).json({ error: validated.error });
    return;
  }

  const { data, error } = await supabase.rpc('purchase_store_gift_atomic', {
    p_user_id: authUser.id,
    p_gift_id: validated.giftId,
    p_quantity: validated.quantity,
    p_total_cost: validated.totalCost,
    p_idempotency_key: validated.idempotencyKey,
  });

  if (error) {
    const msg = error.message || 'Gift purchase failed';
    const status = /insufficient/i.test(msg) ? 402 : 400;
    res.status(status).json({ error: msg });
    return;
  }

  const result = (data || {}) as { status?: string; coins?: number };
  res.json({
    status: result.status || 'ok',
    coins: Number(result.coins ?? 0),
    giftId: validated.giftId,
    giftName: validated.giftName,
    quantity: validated.quantity,
    totalCost: validated.totalCost,
  });
});

export default router;
