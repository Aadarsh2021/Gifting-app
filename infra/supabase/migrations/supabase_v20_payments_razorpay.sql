-- =============================================================================
-- Indigo Migration v20: Razorpay Payments, Webhook Idempotency & Recharge Ledger
-- =============================================================================
-- Ensures:
--   1. public.webhook_events exists for durable Razorpay webhook deduplication.
--   2. public.coin_orders.status CHECK allows created/paid/failed/cancelled/expired.
--   3. public.credit_coin_order_atomic atomically credits users.coins AND writes
--      an immutable 'recharge' entry into public.wallet_ledger exactly once.
--   4. public.reconcile_user_wallet reports balance vs ledger sum integrity.
-- All SECURITY DEFINER functions pin search_path and grant EXECUTE only to
-- service_role.
-- =============================================================================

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
REVOKE ALL ON TABLE public.webhook_events FROM PUBLIC, anon, authenticated;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.coin_orders'::regclass
      AND conname = 'coin_orders_status_check'
  ) THEN
    ALTER TABLE public.coin_orders
      ADD CONSTRAINT coin_orders_status_check
      CHECK (status IN ('created', 'paid', 'failed', 'cancelled', 'expired'));
  END IF;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS idx_coin_orders_gateway_payment_id
  ON public.coin_orders(gateway_payment_id)
  WHERE gateway_payment_id IS NOT NULL;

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
  v_new_coins BIGINT;
  v_clean_order_id TEXT := NULLIF(trim(p_gateway_order_id), '');
  v_clean_payment_id TEXT := NULLIF(trim(p_gateway_payment_id), '');
BEGIN
  IF v_clean_order_id IS NULL OR v_clean_payment_id IS NULL THEN
    RAISE EXCEPTION 'Order ID and payment ID are required';
  END IF;

  PERFORM set_config('app.bypass_balance_guard', 'true', true);

  SELECT * INTO v_order
  FROM public.coin_orders
  WHERE gateway_order_id = v_clean_order_id AND user_id = p_user_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Order not found';
  END IF;

  IF v_order.status = 'paid' THEN
    SELECT coins INTO v_new_coins FROM public.users WHERE id = p_user_id;
    RETURN jsonb_build_object(
      'status', 'duplicate',
      'coins', COALESCE(v_new_coins, 0),
      'coins_credited', 0,
      'inr_amount', v_order.inr_amount
    );
  END IF;

  UPDATE public.coin_orders
  SET status = 'paid',
      gateway_payment_id = v_clean_payment_id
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
    v_clean_order_id,
    'recharge:' || v_clean_order_id,
    jsonb_build_object(
      'gateway_order_id', v_clean_order_id,
      'gateway_payment_id', v_clean_payment_id,
      'pack_id', v_order.pack_id,
      'inr_amount', v_order.inr_amount
    )
  )
  ON CONFLICT (user_id, idempotency_key) DO NOTHING;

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

CREATE OR REPLACE FUNCTION public.reconcile_user_wallet(p_user_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_user_coins BIGINT;
  v_ledger_sum BIGINT;
  v_entry_count BIGINT;
BEGIN
  SELECT COALESCE(coins, 0) INTO v_user_coins
  FROM public.users
  WHERE id = p_user_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'User not found';
  END IF;

  SELECT COALESCE(SUM(amount_coins), 0), COUNT(*)
  INTO v_ledger_sum, v_entry_count
  FROM public.wallet_ledger
  WHERE user_id = p_user_id;

  RETURN jsonb_build_object(
    'user_id', p_user_id,
    'user_coins', v_user_coins,
    'ledger_sum', v_ledger_sum,
    'entry_count', v_entry_count,
    'delta', v_user_coins - v_ledger_sum,
    'balanced', (v_user_coins = v_ledger_sum)
  );
END;
$$;

REVOKE ALL ON FUNCTION public.reconcile_user_wallet(UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reconcile_user_wallet(UUID) TO service_role;
