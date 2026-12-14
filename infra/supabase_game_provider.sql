-- Real game provider integration (generic launch + signed callback settlement)

ALTER TABLE public.users
  ADD COLUMN IF NOT EXISTS host_live_seconds INTEGER NOT NULL DEFAULT 0;

CREATE TABLE IF NOT EXISTS public.game_provider_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  provider TEXT NOT NULL,
  external_session_id TEXT,
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  room_id TEXT,
  game_code TEXT NOT NULL,
  mode TEXT NOT NULL DEFAULT 'real' CHECK (mode IN ('real', 'demo')),
  currency TEXT NOT NULL DEFAULT 'COINS',
  status TEXT NOT NULL DEFAULT 'created' CHECK (status IN ('created', 'launched', 'closed', 'error')),
  launch_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_callback_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_game_provider_sessions_user_created
  ON public.game_provider_sessions(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_game_provider_sessions_room
  ON public.game_provider_sessions(room_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.game_provider_transactions (
  id BIGSERIAL PRIMARY KEY,
  provider TEXT NOT NULL,
  provider_tx_id TEXT NOT NULL,
  session_id UUID REFERENCES public.game_provider_sessions(id) ON DELETE SET NULL,
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  room_id TEXT,
  game_code TEXT,
  tx_type TEXT NOT NULL CHECK (tx_type IN ('debit', 'credit', 'rollback')),
  amount BIGINT NOT NULL CHECK (amount >= 0),
  coins_delta BIGINT NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'applied' CHECK (status IN ('applied', 'duplicate', 'rejected')),
  raw_payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(provider, provider_tx_id)
);

CREATE INDEX IF NOT EXISTS idx_game_provider_tx_user_created
  ON public.game_provider_transactions(user_id, created_at DESC);

-- Atomic wallet settlement for provider callbacks (idempotent by provider+tx id)
CREATE OR REPLACE FUNCTION settle_game_provider_tx_atomic(
  p_provider TEXT,
  p_provider_tx_id TEXT,
  p_user_id UUID,
  p_session_id UUID,
  p_room_id TEXT,
  p_game_code TEXT,
  p_tx_type TEXT,
  p_amount BIGINT,
  p_raw_payload JSONB DEFAULT '{}'::jsonb
) RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_user public.users%ROWTYPE;
  v_existing public.game_provider_transactions%ROWTYPE;
  v_delta BIGINT := 0;
BEGIN
  IF p_amount IS NULL OR p_amount < 0 THEN
    RAISE EXCEPTION 'Invalid amount';
  END IF;
  IF p_tx_type NOT IN ('debit', 'credit', 'rollback') THEN
    RAISE EXCEPTION 'Invalid tx type';
  END IF;

  SELECT * INTO v_existing
  FROM public.game_provider_transactions
  WHERE provider = p_provider AND provider_tx_id = p_provider_tx_id;

  IF FOUND THEN
    SELECT * INTO v_user FROM public.users WHERE id = p_user_id;
    RETURN jsonb_build_object(
      'status', 'duplicate',
      'coins', COALESCE(v_user.coins, 0),
      'delta', v_existing.coins_delta,
      'tx_id', v_existing.id
    );
  END IF;

  SELECT * INTO v_user FROM public.users WHERE id = p_user_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'User not found';
  END IF;

  IF p_tx_type = 'debit' THEN
    v_delta := -p_amount;
    IF v_user.coins < p_amount THEN
      INSERT INTO public.game_provider_transactions(
        provider, provider_tx_id, session_id, user_id, room_id, game_code,
        tx_type, amount, coins_delta, status, raw_payload
      ) VALUES (
        p_provider, p_provider_tx_id, p_session_id, p_user_id, p_room_id, p_game_code,
        p_tx_type, p_amount, 0, 'rejected', COALESCE(p_raw_payload, '{}'::jsonb)
      );
      RETURN jsonb_build_object('status', 'rejected', 'reason', 'insufficient_coins', 'coins', v_user.coins, 'delta', 0);
    END IF;
    UPDATE public.users SET coins = coins - p_amount WHERE id = p_user_id;
  ELSIF p_tx_type = 'credit' THEN
    v_delta := p_amount;
    UPDATE public.users SET coins = coins + p_amount WHERE id = p_user_id;
  ELSE
    v_delta := p_amount; -- rollback refunds coins
    UPDATE public.users SET coins = coins + p_amount WHERE id = p_user_id;
  END IF;

  SELECT * INTO v_user FROM public.users WHERE id = p_user_id;

  INSERT INTO public.game_provider_transactions(
    provider, provider_tx_id, session_id, user_id, room_id, game_code,
    tx_type, amount, coins_delta, status, raw_payload
  ) VALUES (
    p_provider, p_provider_tx_id, p_session_id, p_user_id, p_room_id, p_game_code,
    p_tx_type, p_amount, v_delta, 'applied', COALESCE(p_raw_payload, '{}'::jsonb)
  );

  IF p_session_id IS NOT NULL THEN
    UPDATE public.game_provider_sessions
      SET status = 'launched', last_callback_at = NOW(), updated_at = NOW()
      WHERE id = p_session_id;
  END IF;

  RETURN jsonb_build_object('status', 'applied', 'coins', v_user.coins, 'delta', v_delta);
END;
$$;
