-- =============================================================================
-- Indigo Migration v19: Wallet Ledger, Gift Inventory & Atomic Gift Store RPCs
-- =============================================================================
-- Ensures public.wallet_ledger (with full entry_type CHECK & immutability),
-- public.gift_inventory, public.user_daily_activity, and the atomic RPCs:
--   - public.purchase_store_gift_atomic
--   - public.send_gift_from_inventory_atomic
--   - public.send_all_seats_gift_atomic
-- All SECURITY DEFINER functions pin search_path and grant EXECUTE only to
-- service_role.
-- =============================================================================

-- 1. Immutable Wallet Ledger
CREATE TABLE IF NOT EXISTS public.wallet_ledger (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  entry_type TEXT NOT NULL CHECK (
    entry_type IN (
      'recharge',
      'gift_sent',
      'gift_received',
      'gift_store_purchase',
      'lucky_bonus',
      'payout',
      'vip_purchase',
      'vanity_claim',
      'wardrobe_unlock',
      'cp_bond',
      'referral_bonus',
      'reward',
      'refund'
    )
  ),
  amount_coins BIGINT NOT NULL,
  balance_after BIGINT,
  reference_id TEXT,
  idempotency_key TEXT,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Expand CHECK constraint if wallet_ledger already existed with an older subset.
ALTER TABLE public.wallet_ledger
  DROP CONSTRAINT IF EXISTS wallet_ledger_entry_type_check;
ALTER TABLE public.wallet_ledger
  ADD CONSTRAINT wallet_ledger_entry_type_check CHECK (
    entry_type IN (
      'recharge',
      'gift_sent',
      'gift_received',
      'gift_store_purchase',
      'lucky_bonus',
      'payout',
      'vip_purchase',
      'vanity_claim',
      'wardrobe_unlock',
      'cp_bond',
      'referral_bonus',
      'reward',
      'refund'
    )
  );

CREATE INDEX IF NOT EXISTS idx_wallet_ledger_user_created
  ON public.wallet_ledger(user_id, created_at DESC);

CREATE UNIQUE INDEX IF NOT EXISTS idx_wallet_ledger_user_idempotency
  ON public.wallet_ledger(user_id, idempotency_key)
  WHERE idempotency_key IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_coin_orders_gateway_payment_id
  ON public.coin_orders(gateway_payment_id)
  WHERE gateway_payment_id IS NOT NULL;

ALTER TABLE public.wallet_ledger ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "wallet_ledger_select_own" ON public.wallet_ledger;
CREATE POLICY "wallet_ledger_select_own"
  ON public.wallet_ledger
  FOR SELECT
  TO authenticated
  USING ((select auth.uid()) = user_id);

REVOKE UPDATE, DELETE, TRUNCATE ON public.wallet_ledger FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.prevent_wallet_ledger_mutation()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  RAISE EXCEPTION 'wallet_ledger is immutable; % is not permitted', TG_OP;
END;
$$;

DROP TRIGGER IF EXISTS trg_wallet_ledger_immutable ON public.wallet_ledger;
CREATE TRIGGER trg_wallet_ledger_immutable
  BEFORE UPDATE OR DELETE ON public.wallet_ledger
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_wallet_ledger_mutation();

-- 2. Gift Inventory (Gift Bag)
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
  ON public.gift_inventory
  FOR SELECT
  TO authenticated
  USING ((select auth.uid()) = user_id);

REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.gift_inventory FROM PUBLIC, anon, authenticated;

-- 3. Daily Activity (updated atomically on gift sends)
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
  ON public.user_daily_activity
  FOR SELECT
  TO authenticated
  USING ((select auth.uid()) = user_id);

REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.user_daily_activity FROM PUBLIC, anon, authenticated;

-- 4. Atomic Store Gift Purchase (derives/verifies authoritative cost from public.gifts)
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
  v_unit_cost BIGINT;
  v_expected_cost BIGINT;
  v_new_coins BIGINT;
  v_existing RECORD;
  v_new_qty INT := 0;
  v_clean_key TEXT := NULLIF(trim(p_idempotency_key), '');
BEGIN
  IF p_quantity IS NULL OR p_quantity < 1 OR p_quantity > 99 THEN
    RAISE EXCEPTION 'Invalid gift quantity';
  END IF;
  IF v_clean_key IS NULL THEN
    RAISE EXCEPTION 'Idempotency key required';
  END IF;

  SELECT coin_cost INTO v_unit_cost
  FROM public.gifts
  WHERE id = p_gift_id::smallint;

  IF NOT FOUND OR v_unit_cost IS NULL OR v_unit_cost <= 0 THEN
    RAISE EXCEPTION 'Invalid gift selected';
  END IF;

  v_expected_cost := v_unit_cost * p_quantity;
  IF p_total_cost IS NULL OR p_total_cost <> v_expected_cost THEN
    RAISE EXCEPTION 'Invalid gift cost';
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
    WHERE user_id = p_user_id AND gift_id = p_gift_id::smallint;

    RETURN jsonb_build_object(
      'status', 'duplicate',
      'coins', COALESCE(v_user.coins, 0),
      'balance_after', COALESCE(v_existing.balance_after, v_user.coins, 0),
      'gift_id', p_gift_id,
      'quantity', p_quantity,
      'total_cost', v_expected_cost,
      'inventory_quantity', COALESCE(v_new_qty, 0)
    );
  END IF;

  IF COALESCE(v_user.coins, 0) < v_expected_cost THEN
    RAISE EXCEPTION 'Insufficient coin balance';
  END IF;

  UPDATE public.users
  SET coins = coins - v_expected_cost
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
    -v_expected_cost,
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
    'total_cost', v_expected_cost,
    'inventory_quantity', v_new_qty
  );
END;
$$;

REVOKE ALL ON FUNCTION public.purchase_store_gift_atomic(UUID, INTEGER, INTEGER, BIGINT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.purchase_store_gift_atomic(UUID, INTEGER, INTEGER, BIGINT, TEXT) TO service_role;

-- 5. Atomic Gift Send From Inventory (Gift Bag)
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
    SELECT COALESCE(quantity, 0) INTO v_inv_qty FROM public.gift_inventory WHERE user_id = p_sender_id AND gift_id = p_gift_id::smallint;
    RETURN jsonb_build_object(
      'status', 'duplicate',
      'sender_coins', COALESCE(v_sender_coins, 0),
      'inventory_quantity', COALESCE(v_inv_qty, 0)
    );
  END IF;

  PERFORM set_config('app.bypass_balance_guard', 'true', true);

  SELECT quantity INTO v_inv_qty
  FROM public.gift_inventory
  WHERE user_id = p_sender_id AND gift_id = p_gift_id::smallint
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
  WHERE user_id = p_sender_id AND gift_id = p_gift_id::smallint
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
    v_clean_key, p_sender_id, p_receiver_id, p_room_id, p_gift_id::smallint, v_total_coins, v_host_points, p_lucky_bonus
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

-- 6. Atomic All-Seats Batch Gifting (wallet or Gift Bag)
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
    SELECT COALESCE(quantity, 0) INTO v_inv_qty FROM public.gift_inventory WHERE user_id = p_sender_id AND gift_id = p_gift_id::smallint;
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
    WHERE user_id = p_sender_id AND gift_id = p_gift_id::smallint
    FOR UPDATE;
    IF NOT FOUND OR v_inv_qty < v_total_units THEN
      RAISE EXCEPTION 'Insufficient gift inventory in backpack for all seats';
    END IF;
    UPDATE public.gift_inventory
    SET quantity = quantity - v_total_units,
        updated_at = NOW()
    WHERE user_id = p_sender_id AND gift_id = p_gift_id::smallint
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
      p_gift_id::smallint,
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
      'all_seats_lucky:' || v_clean_key,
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
    'sender_coins', v_sender_coins,
    'inventory_quantity', COALESCE(v_inv_qty, 0),
    'host_points_each', v_host_points_each,
    'total_coins', v_total_coins,
    'recipient_count', v_receiver_count,
    'lucky_bonus', p_lucky_bonus
  );
END;
$$;

REVOKE ALL ON FUNCTION public.send_all_seats_gift_atomic(TEXT, UUID, UUID[], TEXT, INT, INT, INT, BOOLEAN, INT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.send_all_seats_gift_atomic(TEXT, UUID, UUID[], TEXT, INT, INT, INT, BOOLEAN, INT) TO service_role;
