-- =============================================================================
-- Migration v16: Backend Security, Financial Integrity, Immutable Ledger,
-- Gift Backpack (gift_inventory), All-Seats Batch Gifting & KYC Hardening
-- Target: Staging & Production Supabase PostgreSQL (additive & idempotent)
-- Note: Gaming/mini-game tables and functions are intentionally untouched.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Expand wallet_ledger entry_type CHECK constraint (DB-01)
-- -----------------------------------------------------------------------------
DO $$
DECLARE
  v_con_name TEXT;
BEGIN
  FOR v_con_name IN
    SELECT c.conname
    FROM pg_constraint c
    JOIN pg_class t ON c.conrelid = t.oid
    JOIN pg_namespace n ON t.relnamespace = n.oid
    WHERE n.nspname = 'public'
      AND t.relname = 'wallet_ledger'
      AND c.contype = 'c'
      AND pg_get_constraintdef(c.oid) ILIKE '%entry_type%'
  LOOP
    EXECUTE format('ALTER TABLE public.wallet_ledger DROP CONSTRAINT IF EXISTS %I', v_con_name);
  END LOOP;
END $$;

ALTER TABLE public.wallet_ledger
  ADD CONSTRAINT wallet_ledger_entry_type_check CHECK (
    entry_type IN (
      'recharge',
      'gift_sent',
      'gift_received',
      'gift_store_purchase',
      'moment_gift',
      'payout',
      'vip_purchase',
      'vanity_claim',
      'wardrobe_unlock',
      'cp_bond',
      'referral',
      'lucky_bonus',
      'reward',
      'refund'
    )
  );

-- -----------------------------------------------------------------------------
-- 2. Additional KYC, Reward & Host Verification Columns on public.users
-- -----------------------------------------------------------------------------
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS kyc_selfie_url TEXT;
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS kyc_id_url TEXT;
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS kyc_submitted_at TIMESTAMPTZ;
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS kyc_notes TEXT;
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS last_host_heartbeat_at TIMESTAMPTZ;

-- Backfill referral codes for existing users & auto-generate on INSERT
CREATE OR REPLACE FUNCTION public.ensure_user_referral_code()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_candidate TEXT;
BEGIN
  IF NEW.referral_code IS NULL OR btrim(NEW.referral_code) = '' THEN
    LOOP
      v_candidate := 'IND' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6));
      EXIT WHEN NOT EXISTS (
        SELECT 1 FROM public.users WHERE referral_code = v_candidate
      );
    END LOOP;
    NEW.referral_code := v_candidate;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_ensure_user_referral_code ON public.users;
CREATE TRIGGER trg_ensure_user_referral_code
  BEFORE INSERT ON public.users
  FOR EACH ROW
  EXECUTE FUNCTION public.ensure_user_referral_code();

DO $$
DECLARE
  r RECORD;
  v_code TEXT;
BEGIN
  PERFORM set_config('app.bypass_balance_guard', 'true', true);
  FOR r IN SELECT id FROM public.users WHERE referral_code IS NULL OR btrim(referral_code) = '' LOOP
    LOOP
      v_code := 'IND' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6));
      EXIT WHEN NOT EXISTS (SELECT 1 FROM public.users WHERE referral_code = v_code);
    END LOOP;
    UPDATE public.users SET referral_code = v_code WHERE id = r.id;
  END LOOP;
END $$;

-- -----------------------------------------------------------------------------
-- 3. Harden protect_user_sensitive_fields() Trigger (SEC-02 + SEC-06)
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.protect_user_sensitive_fields()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public, pg_temp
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
     OR NEW.kyc_selfie_url IS DISTINCT FROM OLD.kyc_selfie_url
     OR NEW.kyc_id_url IS DISTINCT FROM OLD.kyc_id_url
     OR NEW.kyc_submitted_at IS DISTINCT FROM OLD.kyc_submitted_at
     OR NEW.kyc_notes IS DISTINCT FROM OLD.kyc_notes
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
     OR NEW.vanities_claimed IS DISTINCT FROM OLD.vanities_claimed
     OR NEW.check_in_streak IS DISTINCT FROM OLD.check_in_streak
     OR NEW.last_check_in IS DISTINCT FROM OLD.last_check_in
     OR NEW.daily_tasks_state IS DISTINCT FROM OLD.daily_tasks_state
     OR NEW.host_live_seconds IS DISTINCT FROM OLD.host_live_seconds
     OR NEW.last_host_heartbeat_at IS DISTINCT FROM OLD.last_host_heartbeat_at THEN
    RAISE EXCEPTION 'Protected user fields cannot be modified directly by client';
  END IF;

  RETURN NEW;
END;
$$;

-- -----------------------------------------------------------------------------
-- 4. Server-Authoritative Catalogs & Inventory Tables
--    - wardrobe_catalog (WARDROBE-FREE defense at DB layer)
--    - gift_inventory (BUG-05 Gift Backpack / Bag)
--    - user_daily_activity (SEC-02 verifiable task completion proof)
--    - webhook_events (Razorpay webhook atomic deduplication)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.wardrobe_catalog (
  item_type TEXT NOT NULL CHECK (item_type IN ('frame', 'ride', 'chat_bubble', 'mic_wave')),
  item_key TEXT NOT NULL,
  coin_cost INT NOT NULL DEFAULT 0 CHECK (coin_cost >= 0),
  PRIMARY KEY (item_type, item_key)
);

INSERT INTO public.wardrobe_catalog (item_type, item_key, coin_cost) VALUES
  ('frame', 'gold', 0),
  ('frame', 'neon', 0),
  ('frame', 'royal', 499),
  ('frame', 'emerald', 799),
  ('ride', 'Neon Sports Car', 0),
  ('ride', 'Royal Carriage', 899),
  ('ride', 'Cyber Superbike', 1299),
  ('ride', 'Golden Jet', 2499),
  ('chat_bubble', 'default', 0),
  ('chat_bubble', 'gold', 299),
  ('chat_bubble', 'neon', 499),
  ('chat_bubble', 'rose', 699),
  ('mic_wave', 'aurora', 0),
  ('mic_wave', 'solar', 399),
  ('mic_wave', 'neon', 599),
  ('mic_wave', 'crimson', 899)
ON CONFLICT (item_type, item_key) DO UPDATE SET coin_cost = EXCLUDED.coin_cost;

ALTER TABLE public.wardrobe_catalog ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "wardrobe_catalog_select_auth" ON public.wardrobe_catalog;
CREATE POLICY "wardrobe_catalog_select_auth"
  ON public.wardrobe_catalog FOR SELECT TO authenticated USING (true);
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.wardrobe_catalog FROM PUBLIC, anon, authenticated;

CREATE TABLE IF NOT EXISTS public.gift_inventory (
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  gift_id SMALLINT NOT NULL REFERENCES public.gifts(id) ON DELETE RESTRICT,
  quantity INT NOT NULL DEFAULT 0 CHECK (quantity >= 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, gift_id)
);

CREATE INDEX IF NOT EXISTS idx_gift_inventory_user_qty
  ON public.gift_inventory(user_id, quantity DESC)
  WHERE quantity > 0;

ALTER TABLE public.gift_inventory ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "gift_inventory_select_own" ON public.gift_inventory;
CREATE POLICY "gift_inventory_select_own"
  ON public.gift_inventory FOR SELECT TO authenticated USING ((select auth.uid()) = user_id);
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.gift_inventory FROM PUBLIC, anon, authenticated;

CREATE TABLE IF NOT EXISTS public.user_daily_activity (
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  activity_date DATE NOT NULL DEFAULT (NOW() AT TIME ZONE 'UTC')::date,
  joined_room_at TIMESTAMPTZ,
  sent_gift_at TIMESTAMPTZ,
  posted_moment_at TIMESTAMPTZ,
  PRIMARY KEY (user_id, activity_date)
);

ALTER TABLE public.user_daily_activity ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "user_daily_activity_select_own" ON public.user_daily_activity;
CREATE POLICY "user_daily_activity_select_own"
  ON public.user_daily_activity FOR SELECT TO authenticated USING ((select auth.uid()) = user_id);
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.user_daily_activity FROM PUBLIC, anon, authenticated;

CREATE TABLE IF NOT EXISTS public.webhook_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  provider TEXT NOT NULL DEFAULT 'razorpay',
  event_id TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'processing' CHECK (status IN ('processing', 'completed', 'failed')),
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.webhook_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.webhook_events FROM PUBLIC, anon, authenticated;

-- Seed Moment Rose (gift_id = 9) for Moment gifting (BUG-01)
INSERT INTO public.gifts (id, name, coin_cost, is_lucky, max_multiplier)
VALUES (9, 'Moment Rose', 10, FALSE, 1)
ON CONFLICT (id) DO NOTHING;

-- -----------------------------------------------------------------------------
-- 5. Ledger-Enabled Economy & Gift RPCs (DB-01, BUG-01, BUG-05, WARDROBE-FREE)
-- -----------------------------------------------------------------------------

-- 5a. send_gift_atomic: preserve 7-arg signature, write wallet_ledger + activity
CREATE OR REPLACE FUNCTION public.send_gift_atomic(
  p_idempotency_key TEXT,
  p_sender_id UUID,
  p_receiver_id UUID,
  p_room_id TEXT,
  p_gift_id INT,
  p_coins INT,
  p_lucky_bonus INT DEFAULT 0
) RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_host_points INT;
  v_sender_coins BIGINT;
  v_coins_before_lucky BIGINT;
  v_sender_new_coins BIGINT;
  v_clean_key TEXT := NULLIF(trim(p_idempotency_key), '');
  v_entry_type TEXT;
BEGIN
  IF v_clean_key IS NULL THEN
    RAISE EXCEPTION 'Idempotency key required';
  END IF;

  IF p_coins IS NULL OR p_coins <= 0 OR p_lucky_bonus IS NULL OR p_lucky_bonus < 0 THEN
    RAISE EXCEPTION 'Invalid gift amount';
  END IF;

  IF p_sender_id = p_receiver_id THEN
    RAISE EXCEPTION 'Cannot send gift to yourself';
  END IF;

  IF EXISTS (SELECT 1 FROM public.gift_transactions WHERE idempotency_key = v_clean_key) THEN
    SELECT coins INTO v_sender_coins FROM public.users WHERE id = p_sender_id;
    RETURN jsonb_build_object('status', 'duplicate', 'sender_coins', COALESCE(v_sender_coins, 0));
  END IF;

  PERFORM set_config('app.bypass_balance_guard', 'true', true);

  PERFORM 1 FROM public.users WHERE id IN (p_sender_id, p_receiver_id) ORDER BY id FOR UPDATE;

  SELECT coins INTO v_sender_coins FROM public.users WHERE id = p_sender_id;
  IF v_sender_coins IS NULL OR v_sender_coins < p_coins THEN
    RAISE EXCEPTION 'Insufficient coins';
  END IF;

  v_host_points := (p_coins * 75) / 100;
  v_coins_before_lucky := v_sender_coins - p_coins;
  v_sender_new_coins := v_coins_before_lucky + p_lucky_bonus;
  v_entry_type := CASE WHEN COALESCE(p_room_id, '') LIKE 'moment:%' THEN 'moment_gift' ELSE 'gift_sent' END;

  BEGIN
    UPDATE public.users
    SET coins = v_sender_new_coins,
        wealth_xp = wealth_xp + p_coins
    WHERE id = p_sender_id;

    UPDATE public.users
    SET points = points + v_host_points,
        charm_xp = charm_xp + v_host_points
    WHERE id = p_receiver_id;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Recipient not found';
    END IF;

    INSERT INTO public.gift_transactions (
      idempotency_key, sender_id, receiver_id, room_id, gift_id, coins_spent, points_credited, lucky_bonus_coins
    ) VALUES (
      v_clean_key, p_sender_id, p_receiver_id, p_room_id, p_gift_id, p_coins, v_host_points, p_lucky_bonus
    );

    INSERT INTO public.wallet_ledger (
      user_id, entry_type, amount_coins, balance_after, reference_id, idempotency_key, metadata
    ) VALUES (
      p_sender_id,
      v_entry_type,
      -p_coins,
      v_coins_before_lucky,
      p_room_id,
      v_entry_type || ':' || v_clean_key,
      jsonb_build_object('gift_id', p_gift_id, 'receiver_id', p_receiver_id, 'room_id', p_room_id)
    )
    ON CONFLICT (user_id, idempotency_key) DO NOTHING;

    IF p_lucky_bonus > 0 THEN
      INSERT INTO public.wallet_ledger (
        user_id, entry_type, amount_coins, balance_after, reference_id, idempotency_key, metadata
      ) VALUES (
        p_sender_id,
        'lucky_bonus',
        p_lucky_bonus,
        v_sender_new_coins,
        p_room_id,
        'lucky_bonus:' || v_clean_key,
        jsonb_build_object('gift_id', p_gift_id, 'receiver_id', p_receiver_id, 'room_id', p_room_id)
      )
      ON CONFLICT (user_id, idempotency_key) DO NOTHING;
    END IF;

    INSERT INTO public.user_daily_activity (user_id, activity_date, sent_gift_at)
    VALUES (p_sender_id, (NOW() AT TIME ZONE 'UTC')::date, NOW())
    ON CONFLICT (user_id, activity_date)
    DO UPDATE SET sent_gift_at = COALESCE(public.user_daily_activity.sent_gift_at, EXCLUDED.sent_gift_at);
  EXCEPTION
    WHEN unique_violation THEN
      SELECT coins INTO v_sender_coins FROM public.users WHERE id = p_sender_id;
      RETURN jsonb_build_object('status', 'duplicate', 'sender_coins', COALESCE(v_sender_coins, 0));
  END;

  RETURN jsonb_build_object(
    'status', 'ok',
    'host_points', v_host_points,
    'lucky_bonus', p_lucky_bonus,
    'sender_coins', v_sender_new_coins
  );
END;
$$;

REVOKE ALL ON FUNCTION public.send_gift_atomic(TEXT, UUID, UUID, TEXT, INT, INT, INT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.send_gift_atomic(TEXT, UUID, UUID, TEXT, INT, INT, INT) TO service_role;

-- 5b. purchase_store_gift_atomic: deduct coins, write ledger, AND credit gift_inventory (BUG-05)
CREATE OR REPLACE FUNCTION public.purchase_store_gift_atomic(
  p_user_id UUID,
  p_gift_id INTEGER,
  p_quantity INTEGER,
  p_total_cost BIGINT,
  p_idempotency_key TEXT
) RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_user public.users%ROWTYPE;
  v_new_coins BIGINT;
  v_existing RECORD;
  v_new_qty INT := 0;
  v_clean_key TEXT := NULLIF(trim(p_idempotency_key), '');
BEGIN
  IF p_quantity IS NULL OR p_quantity < 1 OR p_quantity > 99 THEN
    RAISE EXCEPTION 'Invalid gift quantity';
  END IF;
  IF p_total_cost IS NULL OR p_total_cost <= 0 THEN
    RAISE EXCEPTION 'Invalid gift cost';
  END IF;
  IF v_clean_key IS NULL THEN
    RAISE EXCEPTION 'Idempotency key required';
  END IF;

  PERFORM set_config('app.bypass_balance_guard', 'true', true);

  SELECT * INTO v_user
  FROM public.users
  WHERE id = p_user_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'User not found';
  END IF;

  SELECT balance_after, metadata INTO v_existing
  FROM public.wallet_ledger
  WHERE user_id = p_user_id AND idempotency_key = v_clean_key
  LIMIT 1;

  IF FOUND THEN
    IF COALESCE((v_existing.metadata->>'gift_id')::INTEGER, -1) <> p_gift_id
       OR COALESCE((v_existing.metadata->>'quantity')::INTEGER, -1) <> p_quantity THEN
      RAISE EXCEPTION 'Idempotency key reused with different parameters';
    END IF;
    SELECT COALESCE(quantity, 0) INTO v_new_qty
    FROM public.gift_inventory
    WHERE user_id = p_user_id AND gift_id = p_gift_id;

    RETURN jsonb_build_object(
      'status', 'duplicate',
      'coins', COALESCE(v_user.coins, 0),
      'balance_after', COALESCE(v_existing.balance_after, v_user.coins, 0),
      'gift_id', p_gift_id,
      'quantity', p_quantity,
      'total_cost', p_total_cost,
      'inventory_quantity', COALESCE(v_new_qty, 0)
    );
  END IF;

  IF COALESCE(v_user.coins, 0) < p_total_cost THEN
    RAISE EXCEPTION 'Insufficient coin balance';
  END IF;

  UPDATE public.users
  SET coins = coins - p_total_cost
  WHERE id = p_user_id
  RETURNING coins INTO v_new_coins;

  INSERT INTO public.gift_inventory (user_id, gift_id, quantity, updated_at)
  VALUES (p_user_id, p_gift_id::smallint, p_quantity, NOW())
  ON CONFLICT (user_id, gift_id)
  DO UPDATE SET
    quantity = public.gift_inventory.quantity + EXCLUDED.quantity,
    updated_at = NOW()
  RETURNING quantity INTO v_new_qty;

  INSERT INTO public.wallet_ledger (
    user_id, entry_type, amount_coins, balance_after, reference_id, idempotency_key, metadata
  ) VALUES (
    p_user_id,
    'gift_store_purchase',
    -p_total_cost,
    v_new_coins,
    p_gift_id::text,
    v_clean_key,
    jsonb_build_object('gift_id', p_gift_id, 'quantity', p_quantity, 'inventory_quantity', v_new_qty)
  );

  RETURN jsonb_build_object(
    'status', 'ok',
    'coins', v_new_coins,
    'gift_id', p_gift_id,
    'quantity', p_quantity,
    'total_cost', p_total_cost,
    'inventory_quantity', v_new_qty
  );
END;
$$;

REVOKE ALL ON FUNCTION public.purchase_store_gift_atomic(UUID, INTEGER, INTEGER, BIGINT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.purchase_store_gift_atomic(UUID, INTEGER, INTEGER, BIGINT, TEXT) TO service_role;

-- 5c. send_gift_from_inventory_atomic: spend Backpack item without charging coins twice
CREATE OR REPLACE FUNCTION public.send_gift_from_inventory_atomic(
  p_idempotency_key TEXT,
  p_sender_id UUID,
  p_receiver_id UUID,
  p_room_id TEXT,
  p_gift_id INT,
  p_combo INT,
  p_unit_coins INT,
  p_lucky_bonus INT DEFAULT 0
) RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_clean_key TEXT := NULLIF(trim(p_idempotency_key), '');
  v_total_coins INT;
  v_host_points INT;
  v_inv_qty INT;
  v_new_inv_qty INT;
  v_sender_coins BIGINT;
BEGIN
  IF v_clean_key IS NULL THEN
    RAISE EXCEPTION 'Idempotency key required';
  END IF;
  IF p_combo IS NULL OR p_combo < 1 OR p_combo > 188 OR p_unit_coins IS NULL OR p_unit_coins <= 0 OR p_lucky_bonus IS NULL OR p_lucky_bonus < 0 THEN
    RAISE EXCEPTION 'Invalid inventory gift parameters';
  END IF;
  IF p_sender_id = p_receiver_id THEN
    RAISE EXCEPTION 'Cannot send gift to yourself';
  END IF;

  IF EXISTS (SELECT 1 FROM public.gift_transactions WHERE idempotency_key = v_clean_key) THEN
    SELECT coins INTO v_sender_coins FROM public.users WHERE id = p_sender_id;
    SELECT COALESCE(quantity, 0) INTO v_inv_qty FROM public.gift_inventory WHERE user_id = p_sender_id AND gift_id = p_gift_id;
    RETURN jsonb_build_object(
      'status', 'duplicate',
      'sender_coins', COALESCE(v_sender_coins, 0),
      'inventory_quantity', COALESCE(v_inv_qty, 0)
    );
  END IF;

  PERFORM set_config('app.bypass_balance_guard', 'true', true);

  SELECT quantity INTO v_inv_qty
  FROM public.gift_inventory
  WHERE user_id = p_sender_id AND gift_id = p_gift_id
  FOR UPDATE;

  IF NOT FOUND OR v_inv_qty < p_combo THEN
    RAISE EXCEPTION 'Insufficient gift inventory in backpack';
  END IF;

  PERFORM 1 FROM public.users WHERE id IN (p_sender_id, p_receiver_id) ORDER BY id FOR UPDATE;

  v_total_coins := p_unit_coins * p_combo;
  v_host_points := (v_total_coins * 75) / 100;

  UPDATE public.gift_inventory
  SET quantity = quantity - p_combo,
      updated_at = NOW()
  WHERE user_id = p_sender_id AND gift_id = p_gift_id
  RETURNING quantity INTO v_new_inv_qty;

  UPDATE public.users
  SET coins = coins + p_lucky_bonus,
      wealth_xp = wealth_xp + v_total_coins
  WHERE id = p_sender_id
  RETURNING coins INTO v_sender_coins;

  UPDATE public.users
  SET points = points + v_host_points,
      charm_xp = charm_xp + v_host_points
  WHERE id = p_receiver_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Recipient not found';
  END IF;

  INSERT INTO public.gift_transactions (
    idempotency_key, sender_id, receiver_id, room_id, gift_id, coins_spent, points_credited, lucky_bonus_coins
  ) VALUES (
    v_clean_key, p_sender_id, p_receiver_id, p_room_id, p_gift_id, v_total_coins, v_host_points, p_lucky_bonus
  );

  IF p_lucky_bonus > 0 THEN
    INSERT INTO public.wallet_ledger (
      user_id, entry_type, amount_coins, balance_after, reference_id, idempotency_key, metadata
    ) VALUES (
      p_sender_id,
      'lucky_bonus',
      p_lucky_bonus,
      v_sender_coins,
      p_room_id,
      'lucky_bonus:' || v_clean_key,
      jsonb_build_object('gift_id', p_gift_id, 'receiver_id', p_receiver_id, 'from_inventory', true)
    )
    ON CONFLICT (user_id, idempotency_key) DO NOTHING;
  END IF;

  INSERT INTO public.user_daily_activity (user_id, activity_date, sent_gift_at)
  VALUES (p_sender_id, (NOW() AT TIME ZONE 'UTC')::date, NOW())
  ON CONFLICT (user_id, activity_date)
  DO UPDATE SET sent_gift_at = COALESCE(public.user_daily_activity.sent_gift_at, EXCLUDED.sent_gift_at);

  RETURN jsonb_build_object(
    'status', 'ok',
    'host_points', v_host_points,
    'lucky_bonus', p_lucky_bonus,
    'sender_coins', v_sender_coins,
    'inventory_quantity', COALESCE(v_new_inv_qty, 0)
  );
END;
$$;

REVOKE ALL ON FUNCTION public.send_gift_from_inventory_atomic(TEXT, UUID, UUID, TEXT, INT, INT, INT, INT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.send_gift_from_inventory_atomic(TEXT, UUID, UUID, TEXT, INT, INT, INT, INT) TO service_role;

-- 5d. send_all_seats_gift_atomic: atomic multi-recipient batch gifting (coin wallet or bag)
CREATE OR REPLACE FUNCTION public.send_all_seats_gift_atomic(
  p_idempotency_key TEXT,
  p_sender_id UUID,
  p_receiver_ids UUID[],
  p_room_id TEXT,
  p_gift_id INT,
  p_combo INT,
  p_unit_coins INT,
  p_use_inventory BOOLEAN DEFAULT FALSE,
  p_lucky_bonus INT DEFAULT 0
) RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_clean_key TEXT := NULLIF(trim(p_idempotency_key), '');
  v_unique_receivers UUID[];
  v_lock_ids UUID[];
  v_receiver_count INT;
  v_per_recipient_coins INT;
  v_total_coins INT;
  v_host_points_each INT;
  v_total_units INT;
  v_sender_coins BIGINT;
  v_coins_before_lucky BIGINT;
  v_inv_qty INT := 0;
  v_rid UUID;
BEGIN
  IF v_clean_key IS NULL THEN
    RAISE EXCEPTION 'Idempotency key required';
  END IF;
  IF p_combo IS NULL OR p_combo < 1 OR p_combo > 188 OR p_unit_coins IS NULL OR p_unit_coins <= 0 OR p_lucky_bonus IS NULL OR p_lucky_bonus < 0 THEN
    RAISE EXCEPTION 'Invalid all-seats gift parameters';
  END IF;

  SELECT ARRAY(
    SELECT DISTINCT r
    FROM unnest(COALESCE(p_receiver_ids, ARRAY[]::UUID[])) AS r
    WHERE r IS NOT NULL AND r <> p_sender_id
    ORDER BY r
  ) INTO v_unique_receivers;

  v_receiver_count := COALESCE(array_length(v_unique_receivers, 1), 0);
  IF v_receiver_count = 0 THEN
    RAISE EXCEPTION 'No valid recipients on stage';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.gift_transactions
    WHERE idempotency_key LIKE v_clean_key || ':%'
  ) THEN
    SELECT coins INTO v_sender_coins FROM public.users WHERE id = p_sender_id;
    SELECT COALESCE(quantity, 0) INTO v_inv_qty FROM public.gift_inventory WHERE user_id = p_sender_id AND gift_id = p_gift_id;
    RETURN jsonb_build_object(
      'status', 'duplicate',
      'sender_coins', COALESCE(v_sender_coins, 0),
      'inventory_quantity', COALESCE(v_inv_qty, 0),
      'recipient_count', v_receiver_count
    );
  END IF;

  PERFORM set_config('app.bypass_balance_guard', 'true', true);

  v_lock_ids := ARRAY(
    SELECT DISTINCT u FROM unnest(array_append(v_unique_receivers, p_sender_id)) AS u ORDER BY u
  );
  PERFORM 1 FROM public.users WHERE id = ANY(v_lock_ids) ORDER BY id FOR UPDATE;

  v_per_recipient_coins := p_unit_coins * p_combo;
  v_total_coins := v_per_recipient_coins * v_receiver_count;
  v_host_points_each := (v_per_recipient_coins * 75) / 100;
  v_total_units := p_combo * v_receiver_count;

  SELECT coins INTO v_sender_coins FROM public.users WHERE id = p_sender_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Sender not found';
  END IF;

  IF COALESCE(p_use_inventory, FALSE) THEN
    SELECT quantity INTO v_inv_qty
    FROM public.gift_inventory
    WHERE user_id = p_sender_id AND gift_id = p_gift_id
    FOR UPDATE;
    IF NOT FOUND OR v_inv_qty < v_total_units THEN
      RAISE EXCEPTION 'Insufficient gift inventory in backpack for all seats';
    END IF;
    UPDATE public.gift_inventory
    SET quantity = quantity - v_total_units,
        updated_at = NOW()
    WHERE user_id = p_sender_id AND gift_id = p_gift_id
    RETURNING quantity INTO v_inv_qty;

    v_coins_before_lucky := v_sender_coins;
    v_sender_coins := v_sender_coins + p_lucky_bonus;
  ELSE
    IF v_sender_coins < v_total_coins THEN
      RAISE EXCEPTION 'Insufficient coins for all seats';
    END IF;
    v_coins_before_lucky := v_sender_coins - v_total_coins;
    v_sender_coins := v_coins_before_lucky + p_lucky_bonus;
  END IF;

  UPDATE public.users
  SET coins = v_sender_coins,
      wealth_xp = wealth_xp + v_total_coins
  WHERE id = p_sender_id;

  FOREACH v_rid IN ARRAY v_unique_receivers LOOP
    UPDATE public.users
    SET points = points + v_host_points_each,
        charm_xp = charm_xp + v_host_points_each
    WHERE id = v_rid;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Recipient % not found', v_rid;
    END IF;

    INSERT INTO public.gift_transactions (
      idempotency_key, sender_id, receiver_id, room_id, gift_id, coins_spent, points_credited, lucky_bonus_coins
    ) VALUES (
      v_clean_key || ':' || v_rid::text,
      p_sender_id,
      v_rid,
      p_room_id,
      p_gift_id,
      v_per_recipient_coins,
      v_host_points_each,
      0
    );
  END LOOP;

  IF NOT COALESCE(p_use_inventory, FALSE) THEN
    INSERT INTO public.wallet_ledger (
      user_id, entry_type, amount_coins, balance_after, reference_id, idempotency_key, metadata
    ) VALUES (
      p_sender_id,
      'gift_sent',
      -v_total_coins,
      v_coins_before_lucky,
      p_room_id,
      'all_seats:' || v_clean_key,
      jsonb_build_object('gift_id', p_gift_id, 'receiver_count', v_receiver_count, 'receiver_ids', v_unique_receivers, 'room_id', p_room_id)
    )
    ON CONFLICT (user_id, idempotency_key) DO NOTHING;
  END IF;

  IF p_lucky_bonus > 0 THEN
    INSERT INTO public.wallet_ledger (
      user_id, entry_type, amount_coins, balance_after, reference_id, idempotency_key, metadata
    ) VALUES (
      p_sender_id,
      'lucky_bonus',
      p_lucky_bonus,
      v_sender_coins,
      p_room_id,
      'lucky_bonus:all_seats:' || v_clean_key,
      jsonb_build_object('gift_id', p_gift_id, 'receiver_count', v_receiver_count, 'from_inventory', COALESCE(p_use_inventory, FALSE))
    )
    ON CONFLICT (user_id, idempotency_key) DO NOTHING;
  END IF;

  INSERT INTO public.user_daily_activity (user_id, activity_date, sent_gift_at)
  VALUES (p_sender_id, (NOW() AT TIME ZONE 'UTC')::date, NOW())
  ON CONFLICT (user_id, activity_date)
  DO UPDATE SET sent_gift_at = COALESCE(public.user_daily_activity.sent_gift_at, EXCLUDED.sent_gift_at);

  RETURN jsonb_build_object(
    'status', 'ok',
    'recipient_count', v_receiver_count,
    'total_coins', v_total_coins,
    'host_points_each', v_host_points_each,
    'lucky_bonus', p_lucky_bonus,
    'sender_coins', v_sender_coins,
    'inventory_quantity', v_inv_qty
  );
END;
$$;

REVOKE ALL ON FUNCTION public.send_all_seats_gift_atomic(TEXT, UUID, UUID[], TEXT, INT, INT, INT, BOOLEAN, INT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.send_all_seats_gift_atomic(TEXT, UUID, UUID[], TEXT, INT, INT, INT, BOOLEAN, INT) TO service_role;

-- 5e. purchase_vip_atomic + wallet_ledger
DROP FUNCTION IF EXISTS public.purchase_vip_atomic(UUID, SMALLINT, INT, INT);
CREATE OR REPLACE FUNCTION public.purchase_vip_atomic(
  p_user_id UUID,
  p_tier SMALLINT,
  p_cost INT,
  p_days INT,
  p_idempotency_key TEXT DEFAULT NULL
) RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_user public.users%ROWTYPE;
  v_new_coins BIGINT;
  v_new_expires TIMESTAMPTZ;
  v_key TEXT := COALESCE(NULLIF(btrim(p_idempotency_key), ''), 'vip:' || p_user_id::text || ':' || gen_random_uuid()::text);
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

  IF EXISTS (SELECT 1 FROM public.wallet_ledger WHERE user_id = p_user_id AND idempotency_key = v_key) THEN
    RETURN jsonb_build_object(
      'status', 'duplicate',
      'coins', v_user.coins,
      'vip_tier', v_user.vip_tier,
      'vip_expires_at', v_user.vip_expires_at
    );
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

  INSERT INTO public.wallet_ledger (
    user_id, entry_type, amount_coins, balance_after, reference_id, idempotency_key, metadata
  ) VALUES (
    p_user_id,
    'vip_purchase',
    -p_cost,
    v_new_coins,
    'vip_tier:' || p_tier::text,
    v_key,
    jsonb_build_object('tier', p_tier, 'days', p_days)
  );

  RETURN jsonb_build_object(
    'status', 'ok',
    'coins', v_new_coins,
    'vip_tier', p_tier,
    'vip_expires_at', v_new_expires
  );
END;
$$;

REVOKE ALL ON FUNCTION public.purchase_vip_atomic(UUID, SMALLINT, INT, INT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.purchase_vip_atomic(UUID, SMALLINT, INT, INT, TEXT) TO service_role;

-- 5f. claim_vanity_id_atomic: allow curated VIP vanity IDs + >=100000 + wallet_ledger
DROP FUNCTION IF EXISTS public.claim_vanity_id_atomic(UUID, BIGINT, INT);
CREATE OR REPLACE FUNCTION public.claim_vanity_id_atomic(
  p_user_id UUID,
  p_uid BIGINT,
  p_cost INT,
  p_idempotency_key TEXT DEFAULT NULL
) RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_user public.users%ROWTYPE;
  v_new_coins BIGINT;
  v_existing_owner UUID;
  v_key TEXT := COALESCE(NULLIF(btrim(p_idempotency_key), ''), 'vanity:' || p_user_id::text || ':' || p_uid::text || ':' || gen_random_uuid()::text);
BEGIN
  IF p_uid IS NULL OR (p_uid NOT IN (107, 1001, 7777, 8888, 9999) AND (p_uid < 100000 OR p_uid > 999999999)) THEN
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

  IF EXISTS (SELECT 1 FROM public.wallet_ledger WHERE user_id = p_user_id AND idempotency_key = v_key) THEN
    RETURN jsonb_build_object(
      'status', 'duplicate',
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

  IF p_cost > 0 THEN
    INSERT INTO public.wallet_ledger (
      user_id, entry_type, amount_coins, balance_after, reference_id, idempotency_key, metadata
    ) VALUES (
      p_user_id,
      'vanity_claim',
      -p_cost,
      v_new_coins,
      p_uid::text,
      v_key,
      jsonb_build_object('vanity_uid', p_uid)
    );
  END IF;

  RETURN jsonb_build_object(
    'status', 'ok',
    'coins', v_new_coins,
    'uid', p_uid,
    'is_vanity_id', true,
    'already_owned', false
  );
END;
$$;

REVOKE ALL ON FUNCTION public.claim_vanity_id_atomic(UUID, BIGINT, INT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_vanity_id_atomic(UUID, BIGINT, INT, TEXT) TO service_role;

-- 5g. equip_wardrobe_item_atomic: close 0-coin WARDROBE-FREE exploit + wallet_ledger
DROP FUNCTION IF EXISTS public.equip_wardrobe_item_atomic(UUID, TEXT, TEXT, INT);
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
  v_catalog_cost INT := 0;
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

  SELECT coin_cost INTO v_catalog_cost
  FROM public.wardrobe_catalog
  WHERE item_type = p_item_type AND item_key = p_item_key;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Unknown wardrobe item';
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
    IF v_catalog_cost > 0 AND v_cost < v_catalog_cost THEN
      RAISE EXCEPTION 'Item must be unlocked before equipping';
    END IF;

    v_cost := GREATEST(v_catalog_cost, v_cost);
    IF v_cost > 0 THEN
      IF v_user.coins < v_cost THEN
        RAISE EXCEPTION 'Insufficient coins';
      END IF;
      v_new_coins := v_user.coins - v_cost;
      UPDATE public.users
      SET coins = v_new_coins
      WHERE id = p_user_id;

      INSERT INTO public.wallet_ledger (
        user_id, entry_type, amount_coins, balance_after, reference_id, idempotency_key, metadata
      ) VALUES (
        p_user_id,
        'wardrobe_unlock',
        -v_cost,
        v_new_coins,
        p_item_type || ':' || p_item_key,
        'wardrobe:' || p_user_id::text || ':' || p_item_type || ':' || p_item_key,
        jsonb_build_object('item_type', p_item_type, 'item_key', p_item_key)
      )
      ON CONFLICT (user_id, idempotency_key) DO NOTHING;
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

REVOKE ALL ON FUNCTION public.equip_wardrobe_item_atomic(UUID, TEXT, TEXT, INT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.equip_wardrobe_item_atomic(UUID, TEXT, TEXT, INT) TO service_role;

-- 5h. create_cp_bond_atomic + wallet_ledger
DROP FUNCTION IF EXISTS public.create_cp_bond_atomic(UUID, UUID, TEXT, INT);
CREATE OR REPLACE FUNCTION public.create_cp_bond_atomic(
  p_user_id UUID,
  p_partner_id UUID,
  p_ring_name TEXT,
  p_cost INT,
  p_idempotency_key TEXT DEFAULT NULL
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
  v_key TEXT := COALESCE(NULLIF(btrim(p_idempotency_key), ''), 'cp:' || p_user_id::text || ':' || gen_random_uuid()::text);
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

  IF EXISTS (SELECT 1 FROM public.wallet_ledger WHERE user_id = p_user_id AND idempotency_key = v_key) THEN
    RETURN jsonb_build_object(
      'status', 'duplicate',
      'coins', v_user.coins,
      'partner_id', p_partner_id,
      'ring_name', v_ring_name
    );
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

  UPDATE public.cp_bonds
  SET status = 'ended'
  WHERE user_id = p_user_id
    AND status = 'active';

  INSERT INTO public.cp_bonds (user_id, partner_id, ring_name, status)
  VALUES (p_user_id, p_partner_id, v_ring_name, 'active')
  RETURNING id INTO v_bond_id;

  IF p_cost > 0 THEN
    INSERT INTO public.wallet_ledger (
      user_id, entry_type, amount_coins, balance_after, reference_id, idempotency_key, metadata
    ) VALUES (
      p_user_id,
      'cp_bond',
      -p_cost,
      v_new_coins,
      v_bond_id::text,
      v_key,
      jsonb_build_object('partner_id', p_partner_id, 'ring_name', v_ring_name)
    );
  END IF;

  RETURN jsonb_build_object(
    'status', 'ok',
    'bond_id', v_bond_id,
    'coins', v_new_coins,
    'partner_id', p_partner_id,
    'ring_name', v_ring_name
  );
END;
$$;

REVOKE ALL ON FUNCTION public.create_cp_bond_atomic(UUID, UUID, TEXT, INT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_cp_bond_atomic(UUID, UUID, TEXT, INT, TEXT) TO service_role;

-- 5i. redeem_referral_atomic + wallet_ledger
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

  INSERT INTO public.wallet_ledger (
    user_id, entry_type, amount_coins, balance_after, reference_id, idempotency_key, metadata
  ) VALUES (
    p_user_id,
    'referral',
    v_bonus,
    v_new_coins,
    v_code,
    'referral:' || p_user_id::text,
    jsonb_build_object('referrer_id', v_referrer.id, 'code', v_code)
  )
  ON CONFLICT (user_id, idempotency_key) DO NOTHING;

  RETURN jsonb_build_object(
    'status', 'ok',
    'coins', v_new_coins,
    'bonus', v_bonus,
    'referrer_id', v_referrer.id
  );
END;
$$;

REVOKE ALL ON FUNCTION public.redeem_referral_atomic(UUID, TEXT, INT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.redeem_referral_atomic(UUID, TEXT, INT) TO service_role;

-- -----------------------------------------------------------------------------
-- 6. Atomic Rewards & Host Heartbeat RPCs (SEC-02 + DB-01)
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.claim_daily_checkin_atomic(p_user_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_user public.users%ROWTYPE;
  v_today DATE := (NOW() AT TIME ZONE 'UTC')::date;
  v_yesterday DATE := ((NOW() AT TIME ZONE 'UTC')::date - 1);
  v_last_date DATE;
  v_prev_streak INT;
  v_next_streak INT;
  v_reward INT;
  v_new_coins BIGINT;
BEGIN
  PERFORM set_config('app.bypass_balance_guard', 'true', true);

  SELECT * INTO v_user FROM public.users WHERE id = p_user_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'User not found';
  END IF;

  v_last_date := v_user.last_check_in;

  IF v_last_date = v_today THEN
    RAISE EXCEPTION 'Already checked in today';
  END IF;

  v_prev_streak := CASE WHEN v_last_date = v_yesterday THEN COALESCE(v_user.check_in_streak, 0) ELSE 0 END;
  v_next_streak := CASE WHEN v_prev_streak >= 7 THEN 1 ELSE v_prev_streak + 1 END;
  v_reward := CASE WHEN v_next_streak = 7 THEN 500 ELSE 50 * v_next_streak END;
  v_new_coins := COALESCE(v_user.coins, 0) + v_reward;

  UPDATE public.users
  SET coins = v_new_coins,
      check_in_streak = v_next_streak,
      last_check_in = v_today
  WHERE id = p_user_id;

  INSERT INTO public.wallet_ledger (
    user_id, entry_type, amount_coins, balance_after, reference_id, idempotency_key, metadata
  ) VALUES (
    p_user_id,
    'reward',
    v_reward,
    v_new_coins,
    'checkin:' || v_today::text,
    'checkin:' || p_user_id::text || ':' || v_today::text,
    jsonb_build_object('streak', v_next_streak, 'date', v_today::text)
  )
  ON CONFLICT (user_id, idempotency_key) DO NOTHING;

  RETURN jsonb_build_object(
    'reward', v_reward,
    'checkInStreak', v_next_streak,
    'checkedInToday', true,
    'coins', v_new_coins
  );
END;
$$;

REVOKE ALL ON FUNCTION public.claim_daily_checkin_atomic(UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_daily_checkin_atomic(UUID) TO service_role;

CREATE OR REPLACE FUNCTION public.claim_daily_task_atomic(
  p_user_id UUID,
  p_task_id TEXT,
  p_reward INT
) RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_user public.users%ROWTYPE;
  v_today DATE := (NOW() AT TIME ZONE 'UTC')::date;
  v_today_text TEXT := to_char((NOW() AT TIME ZONE 'UTC')::date, 'YYYY-MM-DD');
  v_today_start TIMESTAMPTZ := date_trunc('day', NOW() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC';
  v_state JSONB;
  v_verified BOOLEAN := false;
  v_new_coins BIGINT;
BEGIN
  IF p_task_id NOT IN ('join_room', 'send_gift', 'post_moment') THEN
    RAISE EXCEPTION 'Invalid taskId';
  END IF;
  IF p_reward IS NULL OR p_reward <= 0 OR p_reward > 500 THEN
    RAISE EXCEPTION 'Invalid task reward';
  END IF;

  PERFORM set_config('app.bypass_balance_guard', 'true', true);

  SELECT * INTO v_user FROM public.users WHERE id = p_user_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'User not found';
  END IF;

  v_state := COALESCE(v_user.daily_tasks_state, '{}'::jsonb);
  IF v_state ->> p_task_id = v_today_text THEN
    RAISE EXCEPTION 'Task reward already claimed today';
  END IF;

  -- Server-side DB proof of task completion today
  IF p_task_id = 'join_room' THEN
    SELECT (
      EXISTS (
        SELECT 1 FROM public.user_daily_activity
        WHERE user_id = p_user_id AND activity_date = v_today AND joined_room_at IS NOT NULL
      )
      OR EXISTS (
        SELECT 1 FROM public.rooms
        WHERE host_id = p_user_id AND created_at >= v_today_start
      )
      OR EXISTS (
        SELECT 1 FROM public.room_seats
        WHERE user_id = p_user_id AND updated_at >= v_today_start
      )
    ) INTO v_verified;
  ELSIF p_task_id = 'send_gift' THEN
    SELECT (
      EXISTS (
        SELECT 1 FROM public.gift_transactions
        WHERE sender_id = p_user_id AND created_at >= v_today_start
      )
      OR EXISTS (
        SELECT 1 FROM public.user_daily_activity
        WHERE user_id = p_user_id AND activity_date = v_today AND sent_gift_at IS NOT NULL
      )
    ) INTO v_verified;
  ELSIF p_task_id = 'post_moment' THEN
    SELECT (
      EXISTS (
        SELECT 1 FROM public.moments
        WHERE user_id = p_user_id AND created_at >= v_today_start
      )
      OR EXISTS (
        SELECT 1 FROM public.user_daily_activity
        WHERE user_id = p_user_id AND activity_date = v_today AND posted_moment_at IS NOT NULL
      )
    ) INTO v_verified;
  END IF;

  IF NOT v_verified THEN
    RAISE EXCEPTION 'Complete the task first before claiming this reward';
  END IF;

  v_state := jsonb_set(v_state, ARRAY[p_task_id], to_jsonb(v_today_text), true);
  v_new_coins := COALESCE(v_user.coins, 0) + p_reward;

  UPDATE public.users
  SET coins = v_new_coins,
      daily_tasks_state = v_state
  WHERE id = p_user_id;

  INSERT INTO public.wallet_ledger (
    user_id, entry_type, amount_coins, balance_after, reference_id, idempotency_key, metadata
  ) VALUES (
    p_user_id,
    'reward',
    p_reward,
    v_new_coins,
    'task:' || p_task_id,
    'task:' || p_task_id || ':' || p_user_id::text || ':' || v_today_text,
    jsonb_build_object('task_id', p_task_id, 'date', v_today_text)
  )
  ON CONFLICT (user_id, idempotency_key) DO NOTHING;

  RETURN jsonb_build_object(
    'taskId', p_task_id,
    'reward', p_reward,
    'coins', v_new_coins
  );
END;
$$;

REVOKE ALL ON FUNCTION public.claim_daily_task_atomic(UUID, TEXT, INT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_daily_task_atomic(UUID, TEXT, INT) TO service_role;

CREATE OR REPLACE FUNCTION public.record_host_heartbeat_atomic(
  p_user_id UUID,
  p_room_id TEXT,
  p_cooldown_seconds INT DEFAULT 25,
  p_increment_seconds INT DEFAULT 30
) RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_user public.users%ROWTYPE;
  v_next_seconds BIGINT;
BEGIN
  IF p_room_id IS NULL OR btrim(p_room_id) = '' THEN
    RAISE EXCEPTION 'roomId is required';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.rooms
    WHERE id = btrim(p_room_id)
      AND host_id = p_user_id
      AND is_live = true
  ) THEN
    RAISE EXCEPTION 'Active hosted live room required for heartbeat';
  END IF;

  PERFORM set_config('app.bypass_balance_guard', 'true', true);

  SELECT * INTO v_user FROM public.users WHERE id = p_user_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'User not found';
  END IF;

  IF v_user.last_host_heartbeat_at IS NOT NULL
     AND NOW() - v_user.last_host_heartbeat_at < make_interval(secs => GREATEST(COALESCE(p_cooldown_seconds, 25), 5)) THEN
    RETURN jsonb_build_object(
      'throttled', true,
      'host_live_seconds', COALESCE(v_user.host_live_seconds, 0)
    );
  END IF;

  v_next_seconds := COALESCE(v_user.host_live_seconds, 0) + GREATEST(LEAST(COALESCE(p_increment_seconds, 30), 60), 1);

  UPDATE public.users
  SET host_live_seconds = v_next_seconds,
      last_host_heartbeat_at = NOW()
  WHERE id = p_user_id;

  RETURN jsonb_build_object(
    'throttled', false,
    'host_live_seconds', v_next_seconds
  );
END;
$$;

REVOKE ALL ON FUNCTION public.record_host_heartbeat_atomic(UUID, TEXT, INT, INT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.record_host_heartbeat_atomic(UUID, TEXT, INT, INT) TO service_role;

-- -----------------------------------------------------------------------------
-- 7. Harden request_payout_atomic (search_path & exact conversion check)
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.request_payout_atomic(
  p_user_id UUID,
  p_upi_id TEXT,
  p_points_amount BIGINT,
  p_inr_amount NUMERIC
) RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_user public.users%ROWTYPE;
  v_new_points BIGINT;
  v_payout_id UUID;
  v_expected_inr NUMERIC;
BEGIN
  IF p_points_amount IS NULL OR p_points_amount < 12500 OR p_inr_amount IS NULL OR p_inr_amount < 100 THEN
    RAISE EXCEPTION 'Minimum payout is ₹100 (12,500 points)';
  END IF;

  v_expected_inr := round(((p_points_amount::numeric / 10000.0) * 80.0), 2);
  IF round(p_inr_amount, 2) <> v_expected_inr THEN
    RAISE EXCEPTION 'INR payout amount mismatch';
  END IF;

  PERFORM set_config('app.bypass_balance_guard', 'true', true);

  SELECT * INTO v_user FROM public.users WHERE id = p_user_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'User not found';
  END IF;
  IF COALESCE(v_user.kyc_status, 'pending') <> 'verified' THEN
    RAISE EXCEPTION 'Selfie KYC verification required before UPI payout';
  END IF;
  IF v_user.points < p_points_amount THEN
    RAISE EXCEPTION 'Insufficient points';
  END IF;

  v_new_points := v_user.points - p_points_amount;

  UPDATE public.users
  SET points = v_new_points
  WHERE id = p_user_id;

  INSERT INTO public.payout_requests (user_id, upi_id, points_amount, inr_amount, status)
  VALUES (p_user_id, p_upi_id, p_points_amount, v_expected_inr, 'pending')
  RETURNING id INTO v_payout_id;

  RETURN jsonb_build_object(
    'status', 'ok',
    'payout_id', v_payout_id,
    'points', v_new_points,
    'inr_amount', v_expected_inr
  );
END;
$$;

REVOKE ALL ON FUNCTION public.request_payout_atomic(UUID, TEXT, BIGINT, NUMERIC) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.request_payout_atomic(UUID, TEXT, BIGINT, NUMERIC) TO service_role;

-- -----------------------------------------------------------------------------
-- 8. Moments Likes Lockdown & Atomic Counters (SEC-03, DB-03, BE-02)
-- -----------------------------------------------------------------------------
DROP FUNCTION IF EXISTS public.increment_moment_like(UUID, INT);

CREATE OR REPLACE FUNCTION public.toggle_moment_like(
  p_moment_id UUID,
  p_user_id UUID DEFAULT auth.uid()
)
RETURNS TABLE(liked BOOLEAN, likes_count INT)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_deleted INT;
  v_count INT;
BEGIN
  IF p_user_id IS NULL THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  DELETE FROM public.moment_likes
  WHERE moment_id = p_moment_id AND user_id = p_user_id;
  GET DIAGNOSTICS v_deleted = ROW_COUNT;

  IF v_deleted > 0 THEN
    UPDATE public.moments
    SET likes_count = GREATEST(0, likes_count - 1)
    WHERE id = p_moment_id
    RETURNING public.moments.likes_count INTO v_count;
    RETURN QUERY SELECT false, COALESCE(v_count, 0);
  ELSE
    INSERT INTO public.moment_likes (moment_id, user_id)
    VALUES (p_moment_id, p_user_id)
    ON CONFLICT DO NOTHING;

    UPDATE public.moments
    SET likes_count = likes_count + 1
    WHERE id = p_moment_id
    RETURNING public.moments.likes_count INTO v_count;
    RETURN QUERY SELECT true, COALESCE(v_count, 0);
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.toggle_moment_like(UUID, UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.toggle_moment_like(UUID, UUID) TO service_role;

CREATE OR REPLACE FUNCTION public.increment_moment_counter_atomic(
  p_moment_id UUID,
  p_field TEXT
) RETURNS INT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_new_count INT;
BEGIN
  IF p_field = 'comments_count' THEN
    UPDATE public.moments
    SET comments_count = COALESCE(comments_count, 0) + 1
    WHERE id = p_moment_id
    RETURNING comments_count INTO v_new_count;
  ELSIF p_field = 'gifts_count' THEN
    UPDATE public.moments
    SET gifts_count = COALESCE(gifts_count, 0) + 1
    WHERE id = p_moment_id
    RETURNING gifts_count INTO v_new_count;
  ELSE
    RAISE EXCEPTION 'Unsupported moment counter field';
  END IF;
  RETURN COALESCE(v_new_count, 0);
END;
$$;

REVOKE ALL ON FUNCTION public.increment_moment_counter_atomic(UUID, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.increment_moment_counter_atomic(UUID, TEXT) TO service_role;

-- -----------------------------------------------------------------------------
-- 9. Authoritative Seat Management & Host Guards in mutate_room_seat_atomic
--    Consolidated from v15/v16/v17: preserves rooms FOR UPDATE, seat seeding,
--    switch, kick, toggle_lock, occupied-seat lock eviction, Seat #1 guard & host guard.
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.mutate_room_seat_atomic(
  p_room_id TEXT,
  p_action TEXT,
  p_seat_no INT,
  p_user_id UUID DEFAULT NULL,
  p_user_name TEXT DEFAULT NULL,
  p_avatar_url TEXT DEFAULT NULL,
  p_via_invite BOOLEAN DEFAULT FALSE
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_room RECORD;
  v_seat public.room_seats%ROWTYPE;
  v_resolved_action TEXT;
  v_other_seat_no INT;
  v_other_muted BOOLEAN := FALSE;
  v_max_seats INT := 12;
  v_i INT;
  v_changed BOOLEAN := FALSE;
  v_prev_user_id UUID := NULL;
  v_seats JSONB;
BEGIN
  IF p_room_id IS NULL OR length(trim(p_room_id)) = 0 THEN
    RETURN jsonb_build_object('ok', FALSE, 'code', 'INVALID_ROOM_ID', 'message', 'Invalid room ID');
  END IF;

  IF p_seat_no IS NULL OR p_seat_no < 1 OR p_seat_no > 30 THEN
    RETURN jsonb_build_object('ok', FALSE, 'code', 'INVALID_SEAT', 'message', 'Invalid seat number');
  END IF;

  IF p_action NOT IN ('take', 'switch', 'leave', 'lock', 'unlock', 'toggle_lock', 'mute', 'unmute', 'kick') THEN
    RETURN jsonb_build_object('ok', FALSE, 'code', 'INVALID_ACTION', 'message', 'Invalid seat action');
  END IF;

  SELECT id, host_id, is_live, max_seats
  INTO v_room
  FROM public.rooms
  WHERE id = p_room_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', FALSE, 'code', 'ROOM_NOT_FOUND', 'message', 'Room does not exist');
  END IF;

  IF NOT v_room.is_live AND p_action <> 'leave' THEN
    RETURN jsonb_build_object('ok', FALSE, 'code', 'ROOM_ENDED', 'message', 'Room is no longer live');
  END IF;

  v_max_seats := LEAST(30, GREATEST(2, COALESCE(v_room.max_seats, 12)));
  IF p_seat_no > v_max_seats THEN
    RETURN jsonb_build_object('ok', FALSE, 'code', 'SEAT_NOT_FOUND', 'message', 'Seat does not exist');
  END IF;

  FOR v_i IN 1..v_max_seats LOOP
    INSERT INTO public.room_seats (room_id, seat_no, is_locked, is_muted)
    VALUES (p_room_id, v_i, (v_i = v_max_seats), TRUE)
    ON CONFLICT (room_id, seat_no) DO NOTHING;
  END LOOP;

  SELECT *
  INTO v_seat
  FROM public.room_seats
  WHERE room_id = p_room_id AND seat_no = p_seat_no
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', FALSE, 'code', 'SEAT_NOT_FOUND', 'message', 'Seat does not exist');
  END IF;

  IF p_action = 'toggle_lock' THEN
    v_resolved_action := CASE WHEN v_seat.is_locked THEN 'unlock' ELSE 'lock' END;
  ELSE
    v_resolved_action := p_action;
  END IF;

  IF p_seat_no = 1 AND v_resolved_action IN ('take', 'switch') THEN
    IF v_room.host_id IS NULL OR p_user_id IS NULL OR v_room.host_id <> p_user_id THEN
      RETURN jsonb_build_object(
        'ok', FALSE,
        'code', 'HOST_SEAT_RESERVED',
        'message', 'Seat #1 is reserved for the room host'
      );
    END IF;
  END IF;

  IF v_resolved_action = 'lock' THEN
    IF p_seat_no = 1 THEN
      RETURN jsonb_build_object(
        'ok', FALSE,
        'code', 'FORBIDDEN',
        'message', 'Host seat #1 cannot be locked'
      );
    END IF;

    IF v_seat.user_id IS NOT NULL AND v_room.host_id IS NOT NULL AND v_seat.user_id = v_room.host_id THEN
      RETURN jsonb_build_object(
        'ok', FALSE,
        'code', 'FORBIDDEN',
        'message', 'Host seat cannot be locked'
      );
    END IF;
  END IF;

  IF v_resolved_action = 'take' THEN
    IF p_user_id IS NULL THEN
      RETURN jsonb_build_object('ok', FALSE, 'code', 'UNAUTHORIZED', 'message', 'Authenticated user required');
    END IF;
    IF v_seat.is_locked AND NOT COALESCE(p_via_invite, FALSE) THEN
      RETURN jsonb_build_object('ok', FALSE, 'code', 'SEAT_LOCKED', 'message', 'Seat is locked; request mic from host');
    END IF;
    IF v_seat.user_id IS NOT NULL AND v_seat.user_id <> p_user_id THEN
      RETURN jsonb_build_object('ok', FALSE, 'code', 'SEAT_TAKEN', 'message', 'Seat already taken');
    END IF;
    IF v_seat.user_id = p_user_id THEN
      v_changed := FALSE;
    ELSE
      SELECT seat_no
      INTO v_other_seat_no
      FROM public.room_seats
      WHERE room_id = p_room_id AND seat_no <> p_seat_no AND user_id = p_user_id
      LIMIT 1;

      IF FOUND THEN
        RETURN jsonb_build_object(
          'ok', FALSE,
          'code', 'ALREADY_SEATED',
          'message', format('Already seated on Seat #%s; leave it first', v_other_seat_no)
        );
      END IF;

      UPDATE public.room_seats
      SET
        user_id = p_user_id,
        user_name = COALESCE(NULLIF(trim(p_user_name), ''), 'Speaker'),
        avatar_url = NULLIF(trim(COALESCE(p_avatar_url, '')), ''),
        is_locked = FALSE,
        is_muted = FALSE,
        updated_at = NOW()
      WHERE room_id = p_room_id AND seat_no = p_seat_no;

      v_changed := TRUE;
    END IF;
  ELSIF v_resolved_action = 'switch' THEN
    IF p_user_id IS NULL THEN
      RETURN jsonb_build_object('ok', FALSE, 'code', 'UNAUTHORIZED', 'message', 'Authenticated user required');
    END IF;
    IF v_seat.is_locked AND NOT COALESCE(p_via_invite, FALSE) THEN
      RETURN jsonb_build_object('ok', FALSE, 'code', 'SEAT_LOCKED', 'message', 'Destination seat is locked');
    END IF;
    IF v_seat.user_id IS NOT NULL AND v_seat.user_id <> p_user_id THEN
      RETURN jsonb_build_object('ok', FALSE, 'code', 'SEAT_OCCUPIED', 'message', 'Destination seat is already occupied');
    END IF;
    IF v_seat.user_id = p_user_id THEN
      v_changed := FALSE;
    ELSE
      SELECT seat_no, is_muted
      INTO v_other_seat_no, v_other_muted
      FROM public.room_seats
      WHERE room_id = p_room_id AND user_id = p_user_id
      LIMIT 1;

      IF NOT FOUND THEN
        RETURN jsonb_build_object(
          'ok', FALSE,
          'code', 'NOT_SEATED',
          'message', 'You must occupy a seat before switching'
        );
      END IF;

      UPDATE public.room_seats
      SET
        user_id = NULL,
        user_name = NULL,
        avatar_url = NULL,
        is_muted = TRUE,
        updated_at = NOW()
      WHERE room_id = p_room_id AND seat_no = v_other_seat_no;

      UPDATE public.room_seats
      SET
        user_id = p_user_id,
        user_name = COALESCE(NULLIF(trim(p_user_name), ''), 'Speaker'),
        avatar_url = NULLIF(trim(COALESCE(p_avatar_url, '')), ''),
        is_locked = FALSE,
        is_muted = COALESCE(v_other_muted, FALSE),
        updated_at = NOW()
      WHERE room_id = p_room_id AND seat_no = p_seat_no;

      v_changed := TRUE;
    END IF;
  ELSIF v_resolved_action = 'leave' THEN
    IF v_seat.user_id IS NOT NULL THEN
      v_prev_user_id := v_seat.user_id;
      UPDATE public.room_seats
      SET
        user_id = NULL,
        user_name = NULL,
        avatar_url = NULL,
        is_muted = TRUE,
        updated_at = NOW()
      WHERE room_id = p_room_id AND seat_no = p_seat_no;
      v_changed := TRUE;
    END IF;
  ELSIF v_resolved_action = 'kick' THEN
    IF v_seat.user_id IS NOT NULL THEN
      v_prev_user_id := v_seat.user_id;
      UPDATE public.room_seats
      SET
        user_id = NULL,
        user_name = NULL,
        avatar_url = NULL,
        is_muted = TRUE,
        updated_at = NOW()
      WHERE room_id = p_room_id AND seat_no = p_seat_no;
      v_changed := TRUE;
    END IF;
  ELSIF v_resolved_action = 'lock' THEN
    v_prev_user_id := v_seat.user_id;
    UPDATE public.room_seats
    SET
      is_locked = TRUE,
      user_id = NULL,
      user_name = NULL,
      avatar_url = NULL,
      is_muted = TRUE,
      updated_at = NOW()
    WHERE room_id = p_room_id AND seat_no = p_seat_no;
    v_changed := (NOT v_seat.is_locked) OR (v_seat.user_id IS NOT NULL);
  ELSIF v_resolved_action = 'unlock' THEN
    UPDATE public.room_seats
    SET is_locked = FALSE, updated_at = NOW()
    WHERE room_id = p_room_id AND seat_no = p_seat_no;
    v_changed := v_seat.is_locked;
  ELSIF v_resolved_action = 'mute' THEN
    UPDATE public.room_seats
    SET is_muted = TRUE, updated_at = NOW()
    WHERE room_id = p_room_id AND seat_no = p_seat_no;
    v_changed := NOT v_seat.is_muted;
  ELSIF v_resolved_action = 'unmute' THEN
    UPDATE public.room_seats
    SET is_muted = FALSE, updated_at = NOW()
    WHERE room_id = p_room_id AND seat_no = p_seat_no;
    v_changed := v_seat.is_muted;
  END IF;

  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'seatNo', rs.seat_no,
        'userId', COALESCE(rs.user_id::text, ''),
        'userName', COALESCE(rs.user_name, 'Open'),
        'avatar', COALESCE(rs.avatar_url, ''),
        'locked', rs.is_locked,
        'muted', rs.is_muted,
        'speaking', (rs.user_id IS NOT NULL AND NOT rs.is_muted)
      )
      ORDER BY rs.seat_no
    ),
    '[]'::jsonb
  )
  INTO v_seats
  FROM public.room_seats rs
  WHERE rs.room_id = p_room_id;

  RETURN jsonb_build_object(
    'ok', TRUE,
    'changed', v_changed,
    'prevUserId', v_prev_user_id,
    'effectiveAction', CASE WHEN v_resolved_action IN ('lock', 'unlock') THEN v_resolved_action ELSE NULL END,
    'seats', v_seats
  );
END;
$$;

REVOKE ALL ON FUNCTION public.mutate_room_seat_atomic(TEXT, TEXT, INT, UUID, TEXT, TEXT, BOOLEAN) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mutate_room_seat_atomic(TEXT, TEXT, INT, UUID, TEXT, TEXT, BOOLEAN) TO service_role;

-- -----------------------------------------------------------------------------
-- 10. Deduplicate & Add Non-Partial Unique Indexes for follows & blocked_users (BUG-02)
--     Non-partial unique index matches PostgREST ON CONFLICT (col1, col2) without 42P10.
-- -----------------------------------------------------------------------------
DELETE FROM public.follows a
USING public.follows b
WHERE a.ctid > b.ctid
  AND a.follower_id = b.follower_id
  AND a.target_user_id = b.target_user_id
  AND a.target_user_id IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_follows_follower_target_user_unique
  ON public.follows(follower_id, target_user_id);

DELETE FROM public.blocked_users a
USING public.blocked_users b
WHERE a.ctid > b.ctid
  AND a.blocker_id = b.blocker_id
  AND a.blocked_id = b.blocked_id
  AND a.blocked_id IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_blocked_users_blocker_blocked_unique
  ON public.blocked_users(blocker_id, blocked_id);
