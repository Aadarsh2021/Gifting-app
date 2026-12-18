-- Phase 2: Immutable Wallet Ledger, Atomic Coin Credit & Atomic Store Gift Purchase
-- Run in Supabase SQL Editor after v1..v13 migrations.

CREATE TABLE IF NOT EXISTS public.wallet_ledger (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  entry_type TEXT NOT NULL CHECK (
    entry_type IN (
      'recharge',
      'gift_sent',
      'gift_received',
      'gift_store_purchase',
      'payout',
      'vip_purchase',
      'vanity_claim',
      'wardrobe_unlock',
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

-- Enforce append-only immutability on wallet_ledger (even for service_role)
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

-- Atomic Coin Order Verification Credit (writes immutable recharge ledger entry)
CREATE OR REPLACE FUNCTION public.credit_coin_order_atomic(
  p_user_id UUID,
  p_gateway_order_id TEXT,
  p_gateway_payment_id TEXT
) RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_order public.coin_orders%ROWTYPE;
  v_user public.users%ROWTYPE;
  v_new_coins BIGINT;
  v_clean_payment_id TEXT := NULLIF(trim(p_gateway_payment_id), '');
BEGIN
  IF v_clean_payment_id IS NULL THEN
    RAISE EXCEPTION 'Gateway payment ID required';
  END IF;

  PERFORM set_config('app.bypass_balance_guard', 'true', true);

  SELECT * INTO v_order
  FROM public.coin_orders
  WHERE gateway_order_id = p_gateway_order_id AND user_id = p_user_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Order not found';
  END IF;

  SELECT * INTO v_user
  FROM public.users
  WHERE id = p_user_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'User not found';
  END IF;

  IF v_order.status = 'paid' THEN
    RETURN jsonb_build_object(
      'status', 'duplicate',
      'coins', COALESCE(v_user.coins, 0),
      'coins_credited', 0,
      'inr_amount', v_order.inr_amount
    );
  END IF;

  IF v_order.status IN ('expired', 'cancelled') THEN
    RAISE EXCEPTION 'Order is % and cannot be credited', v_order.status;
  END IF;

  UPDATE public.coin_orders
  SET status = 'paid', gateway_payment_id = v_clean_payment_id
  WHERE id = v_order.id;

  UPDATE public.users
  SET coins = coins + v_order.coins
  WHERE id = p_user_id
  RETURNING coins INTO v_new_coins;

  INSERT INTO public.wallet_ledger (
    user_id,
    entry_type,
    amount_coins,
    balance_after,
    reference_id,
    idempotency_key,
    metadata
  ) VALUES (
    p_user_id,
    'recharge',
    v_order.coins,
    v_new_coins,
    v_clean_payment_id,
    'recharge:' || p_gateway_order_id,
    jsonb_build_object(
      'pack_id', v_order.pack_id,
      'inr_amount', v_order.inr_amount,
      'gateway_order_id', p_gateway_order_id,
      'gateway_payment_id', v_clean_payment_id
    )
  );

  RETURN jsonb_build_object(
    'status', 'ok',
    'coins_credited', v_order.coins,
    'inr_amount', v_order.inr_amount,
    'coins', v_new_coins
  );
END;
$$;

REVOKE ALL ON FUNCTION public.credit_coin_order_atomic(UUID, TEXT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.credit_coin_order_atomic(UUID, TEXT, TEXT) TO service_role;

-- Atomic Store Gift Purchase with Idempotency & Row Lock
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
    RETURN jsonb_build_object(
      'status', 'duplicate',
      'coins', COALESCE(v_user.coins, 0),
      'balance_after', COALESCE(v_existing.balance_after, v_user.coins, 0),
      'gift_id', p_gift_id,
      'quantity', p_quantity,
      'total_cost', p_total_cost
    );
  END IF;

  IF COALESCE(v_user.coins, 0) < p_total_cost THEN
    RAISE EXCEPTION 'Insufficient coin balance';
  END IF;

  UPDATE public.users
  SET coins = coins - p_total_cost
  WHERE id = p_user_id
  RETURNING coins INTO v_new_coins;

  INSERT INTO public.wallet_ledger (
    user_id,
    entry_type,
    amount_coins,
    balance_after,
    reference_id,
    idempotency_key,
    metadata
  ) VALUES (
    p_user_id,
    'gift_store_purchase',
    -p_total_cost,
    v_new_coins,
    p_gift_id::text,
    v_clean_key,
    jsonb_build_object('gift_id', p_gift_id, 'quantity', p_quantity)
  );

  RETURN jsonb_build_object(
    'status', 'ok',
    'coins', v_new_coins,
    'gift_id', p_gift_id,
    'quantity', p_quantity,
    'total_cost', p_total_cost
  );
END;
$$;

REVOKE ALL ON FUNCTION public.purchase_store_gift_atomic(UUID, INTEGER, INTEGER, BIGINT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.purchase_store_gift_atomic(UUID, INTEGER, INTEGER, BIGINT, TEXT) TO service_role;

-- Wallet Reconciliation Function (compares users.coins vs wallet_ledger sum)
CREATE OR REPLACE FUNCTION public.reconcile_user_wallet(p_user_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_coins BIGINT;
  v_ledger_sum BIGINT;
  v_entry_count BIGINT;
BEGIN
  SELECT coins INTO v_coins FROM public.users WHERE id = p_user_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'User not found';
  END IF;

  SELECT COALESCE(SUM(amount_coins), 0), COUNT(*)
  INTO v_ledger_sum, v_entry_count
  FROM public.wallet_ledger
  WHERE user_id = p_user_id;

  RETURN jsonb_build_object(
    'user_id', p_user_id,
    'current_coins', COALESCE(v_coins, 0),
    'ledger_net_coins', v_ledger_sum,
    'ledger_entries_count', v_entry_count,
    'discrepancy', COALESCE(v_coins, 0) - v_ledger_sum,
    'is_reconciled', (COALESCE(v_coins, 0) = v_ledger_sum)
  );
END;
$$;

REVOKE ALL ON FUNCTION public.reconcile_user_wallet(UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reconcile_user_wallet(UUID) TO service_role;
