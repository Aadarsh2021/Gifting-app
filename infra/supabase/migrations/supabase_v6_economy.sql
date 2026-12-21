-- Indigo V6 Economy Integrity Migration (Idempotent)
-- Purpose: server-authoritative VIP, Vanity ID, Wardrobe, CP bond, Referral.
-- Safe to re-run. Uses IF NOT EXISTS / CREATE OR REPLACE / DROP POLICY IF EXISTS.

-- ═══════════════════════════════════════════════════
-- 1. USERS TABLE EXTENSIONS
-- ═══════════════════════════════════════════════════
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS vip_tier SMALLINT DEFAULT 0;
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS equipped_frame TEXT;
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS equipped_ride TEXT;
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS equipped_chat_bubble TEXT;
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS equipped_mic_wave TEXT;
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS referral_code TEXT UNIQUE;
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS referred_by UUID REFERENCES public.users(id);
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS vanities_claimed TEXT[] DEFAULT '{}';

-- ═══════════════════════════════════════════════════
-- 2. USER INVENTORY (owned wardrobe/cosmetic items)
-- ═══════════════════════════════════════════════════
CREATE TABLE IF NOT EXISTS public.user_inventory (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  item_type TEXT NOT NULL,
  item_key TEXT NOT NULL,
  unlocked_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT user_inventory_user_type_key_unique UNIQUE (user_id, item_type, item_key)
);

CREATE INDEX IF NOT EXISTS idx_user_inventory_user_id ON public.user_inventory(user_id);
CREATE INDEX IF NOT EXISTS idx_user_inventory_user_type ON public.user_inventory(user_id, item_type);

ALTER TABLE public.user_inventory ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "user_inventory_select_own" ON public.user_inventory;
CREATE POLICY "user_inventory_select_own" ON public.user_inventory
  FOR SELECT
  USING (auth.uid() = user_id);

-- No INSERT/UPDATE/DELETE policies for authenticated/anon.
-- Writes happen only via SECURITY DEFINER RPCs (service_role).

-- ═══════════════════════════════════════════════════
-- 3. CP BONDS (instant bond, MVP)
-- ═══════════════════════════════════════════════════
CREATE TABLE IF NOT EXISTS public.cp_bonds (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  partner_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
  ring_name TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_cp_bonds_user_id ON public.cp_bonds(user_id);
CREATE INDEX IF NOT EXISTS idx_cp_bonds_partner_id ON public.cp_bonds(partner_id);
CREATE INDEX IF NOT EXISTS idx_cp_bonds_status ON public.cp_bonds(user_id, status);

-- Enforce at most one active bond per user.
CREATE UNIQUE INDEX IF NOT EXISTS uq_cp_bonds_one_active_per_user
  ON public.cp_bonds(user_id)
  WHERE status = 'active';

ALTER TABLE public.cp_bonds ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "cp_bonds_select_own" ON public.cp_bonds;
CREATE POLICY "cp_bonds_select_own" ON public.cp_bonds
  FOR SELECT
  USING (auth.uid() = user_id OR auth.uid() = partner_id);

-- No INSERT/UPDATE/DELETE policies for authenticated/anon.
-- Writes happen only via SECURITY DEFINER RPCs (service_role).

-- ═══════════════════════════════════════════════════
-- 4. REFERRAL REDEMPTIONS
-- ═══════════════════════════════════════════════════
CREATE TABLE IF NOT EXISTS public.referral_redemptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  redeemer_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  referrer_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
  code TEXT NOT NULL,
  bonus_coins INT NOT NULL DEFAULT 0 CHECK (bonus_coins >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT referral_redemptions_redeemer_unique UNIQUE (redeemer_id)
);

CREATE INDEX IF NOT EXISTS idx_referral_redemptions_referrer ON public.referral_redemptions(referrer_id);
CREATE INDEX IF NOT EXISTS idx_referral_redemptions_code ON public.referral_redemptions(code);

ALTER TABLE public.referral_redemptions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "referral_redemptions_select_own" ON public.referral_redemptions;
CREATE POLICY "referral_redemptions_select_own" ON public.referral_redemptions
  FOR SELECT
  USING (auth.uid() = redeemer_id OR auth.uid() = referrer_id);

-- No INSERT/UPDATE/DELETE policies for authenticated/anon.
-- Writes happen only via SECURITY DEFINER RPCs (service_role).

-- ═══════════════════════════════════════════════════
-- 5. PROTECT SENSITIVE USER FIELDS (updated)
-- ═══════════════════════════════════════════════════
CREATE OR REPLACE FUNCTION public.protect_user_sensitive_fields()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  v_role TEXT := COALESCE(current_setting('request.jwt.claim.role', true), '');
  v_bypass TEXT := COALESCE(current_setting('app.bypass_balance_guard', true), '');
BEGIN
  IF v_role = 'service_role' OR v_bypass = 'true' OR current_user = 'postgres' THEN
    RETURN NEW;
  END IF;

  IF NEW.coins IS DISTINCT FROM OLD.coins
     OR NEW.points IS DISTINCT FROM OLD.points
     OR NEW.wealth_xp IS DISTINCT FROM OLD.wealth_xp
     OR NEW.charm_xp IS DISTINCT FROM OLD.charm_xp
     OR NEW.kyc_status IS DISTINCT FROM OLD.kyc_status
     OR NEW.is_vanity_id IS DISTINCT FROM OLD.is_vanity_id
     OR NEW.vip_expires_at IS DISTINCT FROM OLD.vip_expires_at
     OR NEW.uid IS DISTINCT FROM OLD.uid
     OR NEW.vip_tier IS DISTINCT FROM OLD.vip_tier
     OR NEW.equipped_frame IS DISTINCT FROM OLD.equipped_frame
     OR NEW.equipped_ride IS DISTINCT FROM OLD.equipped_ride
     OR NEW.equipped_chat_bubble IS DISTINCT FROM OLD.equipped_chat_bubble
     OR NEW.equipped_mic_wave IS DISTINCT FROM OLD.equipped_mic_wave
     OR NEW.referral_code IS DISTINCT FROM OLD.referral_code
     OR NEW.referred_by IS DISTINCT FROM OLD.referred_by
     OR NEW.vanities_claimed IS DISTINCT FROM OLD.vanities_claimed THEN
    RAISE EXCEPTION 'Protected user fields cannot be modified directly by client';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_protect_user_sensitive_fields ON public.users;
CREATE TRIGGER trg_protect_user_sensitive_fields
  BEFORE UPDATE ON public.users
  FOR EACH ROW
  EXECUTE FUNCTION public.protect_user_sensitive_fields();

-- ═══════════════════════════════════════════════════
-- 6. ATOMIC RPC: purchase_vip_atomic
-- ═══════════════════════════════════════════════════
CREATE OR REPLACE FUNCTION public.purchase_vip_atomic(
  p_user_id UUID,
  p_tier SMALLINT,
  p_cost INT,
  p_days INT
) RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_user public.users%ROWTYPE;
  v_new_coins BIGINT;
  v_new_expires TIMESTAMPTZ;
BEGIN
  IF p_tier IS NULL OR p_tier < 0 THEN
    RAISE EXCEPTION 'Invalid VIP tier';
  END IF;
  IF p_cost IS NULL OR p_cost <= 0 THEN
    RAISE EXCEPTION 'Invalid VIP cost';
  END IF;
  IF p_days IS NULL OR p_days <= 0 THEN
    RAISE EXCEPTION 'Invalid VIP duration';
  END IF;

  PERFORM set_config('app.bypass_balance_guard', 'true', true);

  SELECT * INTO v_user
  FROM public.users
  WHERE id = p_user_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'User not found';
  END IF;

  IF v_user.coins < p_cost THEN
    RAISE EXCEPTION 'Insufficient coins';
  END IF;

  v_new_expires := GREATEST(COALESCE(v_user.vip_expires_at, NOW()), NOW()) + make_interval(days => p_days);
  v_new_coins := v_user.coins - p_cost;

  UPDATE public.users
  SET coins = v_new_coins,
      vip_tier = p_tier,
      vip_expires_at = v_new_expires
  WHERE id = p_user_id;

  RETURN jsonb_build_object(
    'status', 'ok',
    'coins', v_new_coins,
    'vip_tier', p_tier,
    'vip_expires_at', v_new_expires
  );
END;
$$;

-- ═══════════════════════════════════════════════════
-- 7. ATOMIC RPC: claim_vanity_id_atomic
-- ═══════════════════════════════════════════════════
CREATE OR REPLACE FUNCTION public.claim_vanity_id_atomic(
  p_user_id UUID,
  p_uid BIGINT,
  p_cost INT
) RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_user public.users%ROWTYPE;
  v_new_coins BIGINT;
  v_existing_owner UUID;
BEGIN
  IF p_uid IS NULL OR p_uid < 100000 THEN
    RAISE EXCEPTION 'Invalid vanity UID';
  END IF;
  IF p_cost IS NULL OR p_cost < 0 THEN
    RAISE EXCEPTION 'Invalid vanity cost';
  END IF;

  PERFORM set_config('app.bypass_balance_guard', 'true', true);

  SELECT * INTO v_user
  FROM public.users
  WHERE id = p_user_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'User not found';
  END IF;

  IF v_user.uid = p_uid THEN
    RETURN jsonb_build_object(
      'status', 'ok',
      'coins', v_user.coins,
      'uid', v_user.uid,
      'is_vanity_id', COALESCE(v_user.is_vanity_id, false),
      'already_owned', true
    );
  END IF;

  IF v_user.coins < p_cost THEN
    RAISE EXCEPTION 'Insufficient coins';
  END IF;

  SELECT id INTO v_existing_owner
  FROM public.users
  WHERE uid = p_uid
    AND id <> p_user_id
  LIMIT 1;

  IF v_existing_owner IS NOT NULL THEN
    RAISE EXCEPTION 'UID already taken';
  END IF;

  v_new_coins := v_user.coins - p_cost;

  UPDATE public.users
  SET coins = v_new_coins,
      uid = p_uid,
      is_vanity_id = true,
      vanities_claimed = CASE
        WHEN COALESCE(vanities_claimed, '{}') @> ARRAY[p_uid::TEXT] THEN COALESCE(vanities_claimed, '{}')
        ELSE array_append(COALESCE(vanities_claimed, '{}'), p_uid::TEXT)
      END
  WHERE id = p_user_id;

  RETURN jsonb_build_object(
    'status', 'ok',
    'coins', v_new_coins,
    'uid', p_uid,
    'is_vanity_id', true,
    'already_owned', false
  );
END;
$$;

-- ═══════════════════════════════════════════════════
-- 8. ATOMIC RPC: equip_wardrobe_item_atomic
-- ═══════════════════════════════════════════════════
CREATE OR REPLACE FUNCTION public.equip_wardrobe_item_atomic(
  p_user_id UUID,
  p_item_type TEXT,
  p_item_key TEXT,
  p_cost INT DEFAULT 0
) RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_user public.users%ROWTYPE;
  v_new_coins BIGINT;
  v_owned BOOLEAN := false;
  v_purchased BOOLEAN := false;
  v_cost INT := GREATEST(COALESCE(p_cost, 0), 0);
BEGIN
  IF p_item_type IS NULL OR btrim(p_item_type) = '' THEN
    RAISE EXCEPTION 'Invalid item type';
  END IF;
  IF p_item_key IS NULL OR btrim(p_item_key) = '' THEN
    RAISE EXCEPTION 'Invalid item key';
  END IF;
  IF p_item_type NOT IN ('frame', 'ride', 'chat_bubble', 'mic_wave') THEN
    RAISE EXCEPTION 'Unsupported item type';
  END IF;

  PERFORM set_config('app.bypass_balance_guard', 'true', true);

  SELECT * INTO v_user
  FROM public.users
  WHERE id = p_user_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'User not found';
  END IF;

  SELECT EXISTS (
    SELECT 1
    FROM public.user_inventory
    WHERE user_id = p_user_id
      AND item_type = p_item_type
      AND item_key = p_item_key
  ) INTO v_owned;

  v_new_coins := v_user.coins;

  IF NOT v_owned THEN
    IF v_cost > 0 THEN
      IF v_user.coins < v_cost THEN
        RAISE EXCEPTION 'Insufficient coins';
      END IF;
      v_new_coins := v_user.coins - v_cost;
      UPDATE public.users
      SET coins = v_new_coins
      WHERE id = p_user_id;
    END IF;

    INSERT INTO public.user_inventory (user_id, item_type, item_key)
    VALUES (p_user_id, p_item_type, p_item_key)
    ON CONFLICT (user_id, item_type, item_key) DO NOTHING;

    v_purchased := true;
    v_owned := true;
  END IF;

  UPDATE public.users
  SET equipped_frame = CASE WHEN p_item_type = 'frame' THEN p_item_key ELSE equipped_frame END,
      equipped_ride = CASE WHEN p_item_type = 'ride' THEN p_item_key ELSE equipped_ride END,
      equipped_chat_bubble = CASE WHEN p_item_type = 'chat_bubble' THEN p_item_key ELSE equipped_chat_bubble END,
      equipped_mic_wave = CASE WHEN p_item_type = 'mic_wave' THEN p_item_key ELSE equipped_mic_wave END
  WHERE id = p_user_id;

  RETURN jsonb_build_object(
    'status', 'ok',
    'item_type', p_item_type,
    'item_key', p_item_key,
    'purchased', v_purchased,
    'coins', v_new_coins
  );
END;
$$;

-- ═══════════════════════════════════════════════════
-- 9. ATOMIC RPC: create_cp_bond_atomic
-- ═══════════════════════════════════════════════════
CREATE OR REPLACE FUNCTION public.create_cp_bond_atomic(
  p_user_id UUID,
  p_partner_id UUID,
  p_ring_name TEXT,
  p_cost INT
) RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_user public.users%ROWTYPE;
  v_new_coins BIGINT;
  v_bond_id UUID;
  v_ring_name TEXT := COALESCE(NULLIF(btrim(p_ring_name), ''), 'CP Bond');
BEGIN
  IF p_partner_id IS NULL THEN
    RAISE EXCEPTION 'Partner is required';
  END IF;
  IF p_user_id = p_partner_id THEN
    RAISE EXCEPTION 'Cannot create a CP bond with yourself';
  END IF;
  IF p_cost IS NULL OR p_cost < 0 THEN
    RAISE EXCEPTION 'Invalid CP bond cost';
  END IF;

  PERFORM set_config('app.bypass_balance_guard', 'true', true);

  SELECT * INTO v_user
  FROM public.users
  WHERE id = p_user_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'User not found';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.users WHERE id = p_partner_id) THEN
    RAISE EXCEPTION 'Partner not found';
  END IF;

  IF v_user.coins < p_cost THEN
    RAISE EXCEPTION 'Insufficient coins';
  END IF;

  v_new_coins := v_user.coins - p_cost;

  UPDATE public.users
  SET coins = v_new_coins
  WHERE id = p_user_id;

  -- End any existing active bonds for this user (instant-bond MVP behavior).
  UPDATE public.cp_bonds
  SET status = 'ended'
  WHERE user_id = p_user_id
    AND status = 'active';

  INSERT INTO public.cp_bonds (user_id, partner_id, ring_name, status)
  VALUES (p_user_id, p_partner_id, v_ring_name, 'active')
  RETURNING id INTO v_bond_id;

  RETURN jsonb_build_object(
    'status', 'ok',
    'bond_id', v_bond_id,
    'coins', v_new_coins,
    'partner_id', p_partner_id,
    'ring_name', v_ring_name
  );
END;
$$;

-- ═══════════════════════════════════════════════════
-- 10. ATOMIC RPC: redeem_referral_atomic
-- ═══════════════════════════════════════════════════
CREATE OR REPLACE FUNCTION public.redeem_referral_atomic(
  p_user_id UUID,
  p_code TEXT,
  p_bonus INT DEFAULT 250
) RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_user public.users%ROWTYPE;
  v_referrer public.users%ROWTYPE;
  v_new_coins BIGINT;
  v_code TEXT := upper(btrim(COALESCE(p_code, '')));
  v_bonus INT := GREATEST(COALESCE(p_bonus, 0), 0);
BEGIN
  IF v_code = '' THEN
    RAISE EXCEPTION 'Referral code is required';
  END IF;
  IF v_bonus <= 0 THEN
    RAISE EXCEPTION 'Invalid referral bonus';
  END IF;

  PERFORM set_config('app.bypass_balance_guard', 'true', true);

  SELECT * INTO v_user
  FROM public.users
  WHERE id = p_user_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'User not found';
  END IF;

  IF v_user.referred_by IS NOT NULL THEN
    RAISE EXCEPTION 'Referral already redeemed';
  END IF;

  IF EXISTS (SELECT 1 FROM public.referral_redemptions WHERE redeemer_id = p_user_id) THEN
    RAISE EXCEPTION 'Referral already redeemed';
  END IF;

  SELECT * INTO v_referrer
  FROM public.users
  WHERE upper(btrim(COALESCE(referral_code, ''))) = v_code
  LIMIT 1
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Invalid referral code';
  END IF;

  IF v_referrer.id = p_user_id THEN
    RAISE EXCEPTION 'Cannot redeem your own referral code';
  END IF;

  v_new_coins := v_user.coins + v_bonus;

  UPDATE public.users
  SET coins = v_new_coins,
      referred_by = v_referrer.id
  WHERE id = p_user_id;

  INSERT INTO public.referral_redemptions (redeemer_id, referrer_id, code, bonus_coins)
  VALUES (p_user_id, v_referrer.id, v_code, v_bonus);

  RETURN jsonb_build_object(
    'status', 'ok',
    'coins', v_new_coins,
    'bonus', v_bonus,
    'referrer_id', v_referrer.id
  );
END;
$$;

-- ═══════════════════════════════════════════════════
-- 11. RPC PERMISSIONS (service_role only)
-- ═══════════════════════════════════════════════════
REVOKE ALL ON FUNCTION public.purchase_vip_atomic(UUID, SMALLINT, INT, INT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.purchase_vip_atomic(UUID, SMALLINT, INT, INT) TO service_role;

REVOKE ALL ON FUNCTION public.claim_vanity_id_atomic(UUID, BIGINT, INT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_vanity_id_atomic(UUID, BIGINT, INT) TO service_role;

REVOKE ALL ON FUNCTION public.equip_wardrobe_item_atomic(UUID, TEXT, TEXT, INT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.equip_wardrobe_item_atomic(UUID, TEXT, TEXT, INT) TO service_role;

REVOKE ALL ON FUNCTION public.create_cp_bond_atomic(UUID, UUID, TEXT, INT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_cp_bond_atomic(UUID, UUID, TEXT, INT) TO service_role;

REVOKE ALL ON FUNCTION public.redeem_referral_atomic(UUID, TEXT, INT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.redeem_referral_atomic(UUID, TEXT, INT) TO service_role;
