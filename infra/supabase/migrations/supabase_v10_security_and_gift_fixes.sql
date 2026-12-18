-- Phase 0 & Phase 1: Additive, non-destructive security & gifting integrity fixes
-- Review carefully before executing in Supabase SQL Editor.

-- 1. Enable RLS on game provider tables (resolves P0 public PostgREST exposure)
ALTER TABLE public.game_provider_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.game_provider_transactions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "game_provider_sessions_select_own" ON public.game_provider_sessions;
CREATE POLICY "game_provider_sessions_select_own"
  ON public.game_provider_sessions
  FOR SELECT
  TO authenticated
  USING ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS "game_provider_tx_select_own" ON public.game_provider_transactions;
CREATE POLICY "game_provider_tx_select_own"
  ON public.game_provider_transactions
  FOR SELECT
  TO authenticated
  USING ((select auth.uid()) = user_id);

-- 2. Lock down settle_game_provider_tx_atomic and set explicit search_path
ALTER FUNCTION public.settle_game_provider_tx_atomic(
  TEXT, TEXT, UUID, UUID, TEXT, TEXT, TEXT, BIGINT, JSONB
) SET search_path = public, pg_temp;

REVOKE ALL ON FUNCTION public.settle_game_provider_tx_atomic(
  TEXT, TEXT, UUID, UUID, TEXT, TEXT, TEXT, BIGINT, JSONB
) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.settle_game_provider_tx_atomic(
  TEXT, TEXT, UUID, UUID, TEXT, TEXT, TEXT, BIGINT, JSONB
) TO service_role;

-- 3. Restore explicit search_path on protect_user_sensitive_fields trigger function
ALTER FUNCTION public.protect_user_sensitive_fields() SET search_path = public, pg_temp;

-- 4. Harden send_gift_atomic: reject blank idempotency keys, self-gifting, and missing recipients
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
BEGIN
  IF p_idempotency_key IS NULL OR length(trim(p_idempotency_key)) = 0 THEN
    RAISE EXCEPTION 'Idempotency key required';
  END IF;

  IF p_coins IS NULL OR p_coins <= 0 OR p_lucky_bonus IS NULL OR p_lucky_bonus < 0 THEN
    RAISE EXCEPTION 'Invalid gift amount';
  END IF;

  IF p_sender_id = p_receiver_id THEN
    RAISE EXCEPTION 'Cannot send gift to yourself';
  END IF;

  IF EXISTS (SELECT 1 FROM public.gift_transactions WHERE idempotency_key = p_idempotency_key) THEN
    RETURN jsonb_build_object('status', 'duplicate');
  END IF;

  PERFORM set_config('app.bypass_balance_guard', 'true', true);

  -- Lock sender and receiver in deterministic UUID order to prevent deadlocks
  PERFORM 1 FROM public.users WHERE id IN (p_sender_id, p_receiver_id) ORDER BY id FOR UPDATE;

  SELECT coins INTO v_sender_coins FROM public.users WHERE id = p_sender_id;
  IF v_sender_coins IS NULL OR v_sender_coins < p_coins THEN
    RAISE EXCEPTION 'Insufficient coins';
  END IF;

  v_host_points := (p_coins * 75) / 100;

  BEGIN
    UPDATE public.users
    SET coins = coins - p_coins + p_lucky_bonus, wealth_xp = wealth_xp + p_coins
    WHERE id = p_sender_id;

    UPDATE public.users
    SET points = points + v_host_points, charm_xp = charm_xp + v_host_points
    WHERE id = p_receiver_id;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Recipient not found';
    END IF;

    INSERT INTO public.gift_transactions(idempotency_key, sender_id, receiver_id, room_id, gift_id, coins_spent, points_credited, lucky_bonus_coins)
    VALUES (p_idempotency_key, p_sender_id, p_receiver_id, p_room_id, p_gift_id, p_coins, v_host_points, p_lucky_bonus);
  EXCEPTION
    WHEN unique_violation THEN
      RETURN jsonb_build_object('status', 'duplicate');
  END;

  RETURN jsonb_build_object('status', 'ok', 'host_points', v_host_points, 'lucky_bonus', p_lucky_bonus);
END;
$$;

REVOKE ALL ON FUNCTION public.send_gift_atomic(TEXT, UUID, UUID, TEXT, INT, INT, INT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.send_gift_atomic(TEXT, UUID, UUID, TEXT, INT, INT, INT) TO service_role;
