-- Indigo V1 Production Migration (Idempotent)
-- Extends existing public.users, public.gifts, public.gift_transactions without dropping or recreating them.

-- 1. Extend public.users with push_token, city, gender (safe idempotent alters)
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS push_token TEXT;
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS city TEXT DEFAULT 'Mumbai, IN';
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS gender TEXT;

-- Protect sensitive financial/KYC columns on public.users from direct PostgREST client tampering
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
     OR NEW.vip_expires_at IS DISTINCT FROM OLD.vip_expires_at THEN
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

-- Enable RLS on existing tables safely
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.gifts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.gift_transactions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "users_select_public" ON public.users;
CREATE POLICY "users_select_public" ON public.users
  FOR SELECT USING (true);

DROP POLICY IF EXISTS "users_update_own" ON public.users;
CREATE POLICY "users_update_own" ON public.users
  FOR UPDATE USING (auth.uid() = id)
  WITH CHECK (auth.uid() = id);

DROP POLICY IF EXISTS "gifts_select_all" ON public.gifts;
CREATE POLICY "gifts_select_all" ON public.gifts
  FOR SELECT USING (true);

DROP POLICY IF EXISTS "gift_tx_select_involved" ON public.gift_transactions;
CREATE POLICY "gift_tx_select_involved" ON public.gift_transactions
  FOR SELECT USING (auth.uid() = sender_id OR auth.uid() = receiver_id);

-- 2. Rooms Table
CREATE TABLE IF NOT EXISTS public.rooms (
  id TEXT PRIMARY KEY,
  host_id UUID REFERENCES public.users(id) ON DELETE CASCADE,
  host_name TEXT NOT NULL DEFAULT 'Host',
  host_avatar TEXT,
  title TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'Party',
  language TEXT NOT NULL DEFAULT 'Hindi',
  mode TEXT NOT NULL DEFAULT 'voice' CHECK (mode IN ('voice', 'video')),
  video_layout TEXT,
  max_seats INT NOT NULL DEFAULT 12 CHECK (max_seats > 0 AND max_seats <= 30),
  is_live BOOLEAN NOT NULL DEFAULT TRUE,
  is_family_only BOOLEAN NOT NULL DEFAULT FALSE,
  listeners_count INT NOT NULL DEFAULT 1,
  cover_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_rooms_live_listeners ON public.rooms(is_live, listeners_count DESC);
CREATE INDEX IF NOT EXISTS idx_rooms_category_lang ON public.rooms(category, language);
CREATE INDEX IF NOT EXISTS idx_rooms_host_id ON public.rooms(host_id);

ALTER TABLE public.rooms ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "rooms_select_live_or_host" ON public.rooms;
CREATE POLICY "rooms_select_live_or_host" ON public.rooms
  FOR SELECT USING (is_live = TRUE OR auth.uid() = host_id);

DROP POLICY IF EXISTS "rooms_insert_host" ON public.rooms;
CREATE POLICY "rooms_insert_host" ON public.rooms
  FOR INSERT WITH CHECK (auth.uid() = host_id);

DROP POLICY IF EXISTS "rooms_update_host" ON public.rooms;
CREATE POLICY "rooms_update_host" ON public.rooms
  FOR UPDATE USING (auth.uid() = host_id)
  WITH CHECK (auth.uid() = host_id);

DROP POLICY IF EXISTS "rooms_delete_host" ON public.rooms;
CREATE POLICY "rooms_delete_host" ON public.rooms
  FOR DELETE USING (auth.uid() = host_id);

-- 3. Room Seats Table
CREATE TABLE IF NOT EXISTS public.room_seats (
  room_id TEXT NOT NULL REFERENCES public.rooms(id) ON DELETE CASCADE,
  seat_no INT NOT NULL CHECK (seat_no > 0),
  user_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
  user_name TEXT,
  avatar_url TEXT,
  is_locked BOOLEAN NOT NULL DEFAULT FALSE,
  is_muted BOOLEAN NOT NULL DEFAULT TRUE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (room_id, seat_no)
);

CREATE INDEX IF NOT EXISTS idx_room_seats_room ON public.room_seats(room_id);
CREATE INDEX IF NOT EXISTS idx_room_seats_user ON public.room_seats(user_id);

ALTER TABLE public.room_seats ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "room_seats_select_all" ON public.room_seats;
CREATE POLICY "room_seats_select_all" ON public.room_seats
  FOR SELECT USING (true);

DROP POLICY IF EXISTS "room_seats_insert_auth" ON public.room_seats;
CREATE POLICY "room_seats_insert_auth" ON public.room_seats
  FOR INSERT WITH CHECK (
    auth.uid() IS NOT NULL AND (
      auth.uid() = user_id
      OR EXISTS (SELECT 1 FROM public.rooms r WHERE r.id = room_id AND r.host_id = auth.uid())
    )
  );

DROP POLICY IF EXISTS "room_seats_update_host_or_occupant" ON public.room_seats;
CREATE POLICY "room_seats_update_host_or_occupant" ON public.room_seats
  FOR UPDATE USING (
    auth.uid() = user_id
    OR (user_id IS NULL AND is_locked = FALSE AND auth.uid() IS NOT NULL)
    OR EXISTS (SELECT 1 FROM public.rooms r WHERE r.id = room_id AND r.host_id = auth.uid())
  );

DROP POLICY IF EXISTS "room_seats_delete_host" ON public.room_seats;
CREATE POLICY "room_seats_delete_host" ON public.room_seats
  FOR DELETE USING (
    EXISTS (SELECT 1 FROM public.rooms r WHERE r.id = room_id AND r.host_id = auth.uid())
  );

-- 4. Moments Table
CREATE TABLE IF NOT EXISTS public.moments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  author_name TEXT,
  author_avatar TEXT,
  content TEXT NOT NULL,
  media_url TEXT,
  audio_url TEXT,
  likes_count INT NOT NULL DEFAULT 0 CHECK (likes_count >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_moments_created_at ON public.moments(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_moments_user_created ON public.moments(user_id, created_at DESC);

ALTER TABLE public.moments ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "moments_select_all" ON public.moments;
CREATE POLICY "moments_select_all" ON public.moments
  FOR SELECT USING (true);

DROP POLICY IF EXISTS "moments_insert_own" ON public.moments;
CREATE POLICY "moments_insert_own" ON public.moments
  FOR INSERT WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "moments_update_own" ON public.moments;
CREATE POLICY "moments_update_own" ON public.moments
  FOR UPDATE USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "moments_delete_own" ON public.moments;
CREATE POLICY "moments_delete_own" ON public.moments
  FOR DELETE USING (auth.uid() = user_id);

-- Helper RPC so any authenticated user can like/unlike a moment safely
CREATE OR REPLACE FUNCTION public.increment_moment_like(p_moment_id UUID, p_delta INT)
RETURNS INT
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_likes INT;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;
  IF p_delta NOT IN (-1, 1) THEN
    RAISE EXCEPTION 'Invalid delta';
  END IF;
  UPDATE public.moments
  SET likes_count = GREATEST(0, likes_count + p_delta)
  WHERE id = p_moment_id
  RETURNING likes_count INTO v_likes;
  RETURN COALESCE(v_likes, 0);
END;
$$;

-- 5. Direct Messages Table
CREATE TABLE IF NOT EXISTS public.dm_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sender_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  receiver_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  text TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_dm_pair_time ON public.dm_messages(sender_id, receiver_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_dm_receiver_time ON public.dm_messages(receiver_id, created_at DESC);

ALTER TABLE public.dm_messages ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "dm_select_participants" ON public.dm_messages;
CREATE POLICY "dm_select_participants" ON public.dm_messages
  FOR SELECT USING (auth.uid() = sender_id OR auth.uid() = receiver_id);

DROP POLICY IF EXISTS "dm_insert_sender" ON public.dm_messages;
CREATE POLICY "dm_insert_sender" ON public.dm_messages
  FOR INSERT WITH CHECK (auth.uid() = sender_id);

DROP POLICY IF EXISTS "dm_delete_sender" ON public.dm_messages;
CREATE POLICY "dm_delete_sender" ON public.dm_messages
  FOR DELETE USING (auth.uid() = sender_id);

-- 6. Follows Table (supports Followed Host Live Push Notifications & persistent Following tab)
CREATE TABLE IF NOT EXISTS public.follows (
  follower_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  target_user_id UUID REFERENCES public.users(id) ON DELETE CASCADE,
  target_name TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (follower_id, target_name)
);

CREATE INDEX IF NOT EXISTS idx_follows_target_user ON public.follows(target_user_id);
CREATE INDEX IF NOT EXISTS idx_follows_target_name ON public.follows(target_name);

ALTER TABLE public.follows ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "follows_select_own" ON public.follows;
CREATE POLICY "follows_select_own" ON public.follows
  FOR SELECT USING (auth.uid() = follower_id OR auth.uid() = target_user_id);

DROP POLICY IF EXISTS "follows_insert_own" ON public.follows;
CREATE POLICY "follows_insert_own" ON public.follows
  FOR INSERT WITH CHECK (auth.uid() = follower_id);

DROP POLICY IF EXISTS "follows_delete_own" ON public.follows;
CREATE POLICY "follows_delete_own" ON public.follows
  FOR DELETE USING (auth.uid() = follower_id);

-- 7. Reports Table (Google Play UGC Safety)
CREATE TABLE IF NOT EXISTS public.reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  reporter_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  target_user_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
  target_name TEXT,
  room_id TEXT,
  reason TEXT NOT NULL,
  details TEXT,
  status TEXT NOT NULL DEFAULT 'open',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_reports_reporter ON public.reports(reporter_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_reports_status ON public.reports(status, created_at DESC);

ALTER TABLE public.reports ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "reports_select_own" ON public.reports;
CREATE POLICY "reports_select_own" ON public.reports
  FOR SELECT USING (auth.uid() = reporter_id);

DROP POLICY IF EXISTS "reports_insert_own" ON public.reports;
CREATE POLICY "reports_insert_own" ON public.reports
  FOR INSERT WITH CHECK (auth.uid() = reporter_id);

-- 8. Blocked Users Table (Google Play UGC Safety)
CREATE TABLE IF NOT EXISTS public.blocked_users (
  blocker_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  blocked_id UUID REFERENCES public.users(id) ON DELETE CASCADE,
  blocked_name TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (blocker_id, blocked_name)
);

CREATE INDEX IF NOT EXISTS idx_blocked_users_blocker ON public.blocked_users(blocker_id);
CREATE INDEX IF NOT EXISTS idx_blocked_users_blocked_id ON public.blocked_users(blocked_id);

ALTER TABLE public.blocked_users ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "blocked_select_own" ON public.blocked_users;
CREATE POLICY "blocked_select_own" ON public.blocked_users
  FOR SELECT USING (auth.uid() = blocker_id);

DROP POLICY IF EXISTS "blocked_insert_own" ON public.blocked_users;
CREATE POLICY "blocked_insert_own" ON public.blocked_users
  FOR INSERT WITH CHECK (auth.uid() = blocker_id);

DROP POLICY IF EXISTS "blocked_delete_own" ON public.blocked_users;
CREATE POLICY "blocked_delete_own" ON public.blocked_users
  FOR DELETE USING (auth.uid() = blocker_id);

-- 9. Payout Requests Table
CREATE TABLE IF NOT EXISTS public.payout_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  upi_id TEXT NOT NULL,
  points_amount BIGINT NOT NULL CHECK (points_amount > 0),
  inr_amount NUMERIC(10, 2) NOT NULL CHECK (inr_amount >= 100),
  status TEXT NOT NULL DEFAULT 'pending',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_payout_requests_user ON public.payout_requests(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_payout_requests_status ON public.payout_requests(status);

ALTER TABLE public.payout_requests ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "payout_requests_select_own" ON public.payout_requests;
CREATE POLICY "payout_requests_select_own" ON public.payout_requests
  FOR SELECT USING (auth.uid() = user_id);

-- 10. Coin Orders Table
CREATE TABLE IF NOT EXISTS public.coin_orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  pack_id TEXT NOT NULL,
  coins INT NOT NULL CHECK (coins > 0),
  inr_amount NUMERIC(10, 2) NOT NULL CHECK (inr_amount > 0),
  gateway_order_id TEXT UNIQUE NOT NULL,
  gateway_payment_id TEXT,
  status TEXT NOT NULL DEFAULT 'created',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_coin_orders_user ON public.coin_orders(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_coin_orders_gateway_id ON public.coin_orders(gateway_order_id);

ALTER TABLE public.coin_orders ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "coin_orders_select_own" ON public.coin_orders;
CREATE POLICY "coin_orders_select_own" ON public.coin_orders
  FOR SELECT USING (auth.uid() = user_id);

-- 11. Greedy Game Idempotency Ledger & Atomic RPC
CREATE TABLE IF NOT EXISTS public.greedy_game_ledger (
  id BIGSERIAL PRIMARY KEY,
  idempotency_key TEXT UNIQUE NOT NULL,
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  bet INT NOT NULL CHECK (bet > 0),
  multiplier INT NOT NULL CHECK (multiplier >= 0),
  payout INT NOT NULL CHECK (payout >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_greedy_ledger_user ON public.greedy_game_ledger(user_id, created_at DESC);

ALTER TABLE public.greedy_game_ledger ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "greedy_ledger_select_own" ON public.greedy_game_ledger;
CREATE POLICY "greedy_ledger_select_own" ON public.greedy_game_ledger
  FOR SELECT USING (auth.uid() = user_id);

-- Ensure send_gift_atomic also sets bypass config for trigger compatibility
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
AS $$
DECLARE
  v_host_points INT;
  v_sender_coins BIGINT;
BEGIN
  IF p_coins <= 0 OR p_lucky_bonus < 0 THEN
    RAISE EXCEPTION 'Invalid gift amount';
  END IF;

  IF EXISTS (SELECT 1 FROM public.gift_transactions WHERE idempotency_key = p_idempotency_key) THEN
    RETURN jsonb_build_object('status', 'duplicate');
  END IF;

  PERFORM set_config('app.bypass_balance_guard', 'true', true);

  SELECT coins INTO v_sender_coins FROM public.users WHERE id = p_sender_id FOR UPDATE;
  IF v_sender_coins IS NULL OR v_sender_coins < p_coins THEN
    RAISE EXCEPTION 'Insufficient coins';
  END IF;

  v_host_points := (p_coins * 75) / 100;

  UPDATE public.users
  SET coins = coins - p_coins + p_lucky_bonus, wealth_xp = wealth_xp + p_coins
  WHERE id = p_sender_id;

  UPDATE public.users
  SET points = points + v_host_points, charm_xp = charm_xp + v_host_points
  WHERE id = p_receiver_id;

  INSERT INTO public.gift_transactions(idempotency_key, sender_id, receiver_id, room_id, gift_id, coins_spent, points_credited, lucky_bonus_coins)
  VALUES (p_idempotency_key, p_sender_id, p_receiver_id, p_room_id, p_gift_id, p_coins, v_host_points, p_lucky_bonus);

  RETURN jsonb_build_object('status', 'ok', 'host_points', v_host_points, 'lucky_bonus', p_lucky_bonus);
END;
$$;

-- Required Atomic RPC: play_greedy_game_atomic
CREATE OR REPLACE FUNCTION public.play_greedy_game_atomic(
  p_user_id UUID,
  p_bet INT,
  p_multiplier INT,
  p_idempotency_key TEXT
) RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_coins BIGINT;
  v_payout INT;
  v_new_coins BIGINT;
BEGIN
  IF p_bet IS NULL OR p_bet <= 0 THEN
    RAISE EXCEPTION 'Invalid bet amount';
  END IF;
  IF p_multiplier IS NULL OR p_multiplier < 0 OR p_multiplier > 50 THEN
    RAISE EXCEPTION 'Invalid multiplier';
  END IF;
  IF p_idempotency_key IS NULL OR length(trim(p_idempotency_key)) = 0 THEN
    RAISE EXCEPTION 'Idempotency key required';
  END IF;

  IF EXISTS (SELECT 1 FROM public.greedy_game_ledger WHERE idempotency_key = p_idempotency_key) THEN
    SELECT coins INTO v_coins FROM public.users WHERE id = p_user_id;
    RETURN jsonb_build_object('status', 'duplicate', 'coins', COALESCE(v_coins, 0));
  END IF;

  PERFORM set_config('app.bypass_balance_guard', 'true', true);

  SELECT coins INTO v_coins FROM public.users WHERE id = p_user_id FOR UPDATE;
  IF v_coins IS NULL THEN
    RAISE EXCEPTION 'User not found';
  END IF;
  IF v_coins < p_bet THEN
    RAISE EXCEPTION 'Insufficient coins';
  END IF;

  v_payout := p_bet * p_multiplier;
  v_new_coins := v_coins - p_bet + v_payout;

  IF v_new_coins < 0 THEN
    RAISE EXCEPTION 'Coin balance cannot go negative';
  END IF;

  UPDATE public.users
  SET coins = v_new_coins
  WHERE id = p_user_id;

  INSERT INTO public.greedy_game_ledger (idempotency_key, user_id, bet, multiplier, payout)
  VALUES (p_idempotency_key, p_user_id, p_bet, p_multiplier, v_payout);

  RETURN jsonb_build_object(
    'status', 'ok',
    'bet', p_bet,
    'multiplier', p_multiplier,
    'payout', v_payout,
    'coins', v_new_coins
  );
END;
$$;

-- Atomic helper for Dice (1.9x) & Ludo (3.6x) exact integer payouts
CREATE OR REPLACE FUNCTION public.play_room_game_atomic(
  p_user_id UUID,
  p_bet INT,
  p_payout INT,
  p_idempotency_key TEXT
) RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_coins BIGINT;
  v_new_coins BIGINT;
BEGIN
  IF p_bet IS NULL OR p_bet < 0 THEN
    RAISE EXCEPTION 'Invalid bet';
  END IF;
  IF p_payout IS NULL OR p_payout < 0 THEN
    RAISE EXCEPTION 'Invalid payout';
  END IF;
  IF p_idempotency_key IS NULL OR length(trim(p_idempotency_key)) = 0 THEN
    RAISE EXCEPTION 'Idempotency key required';
  END IF;

  IF EXISTS (SELECT 1 FROM public.greedy_game_ledger WHERE idempotency_key = p_idempotency_key) THEN
    SELECT coins INTO v_coins FROM public.users WHERE id = p_user_id;
    RETURN jsonb_build_object('status', 'duplicate', 'coins', COALESCE(v_coins, 0));
  END IF;

  PERFORM set_config('app.bypass_balance_guard', 'true', true);

  SELECT coins INTO v_coins FROM public.users WHERE id = p_user_id FOR UPDATE;
  IF v_coins IS NULL THEN
    RAISE EXCEPTION 'User not found';
  END IF;
  IF v_coins < p_bet THEN
    RAISE EXCEPTION 'Insufficient coins';
  END IF;

  v_new_coins := v_coins - p_bet + p_payout;
  IF v_new_coins < 0 THEN
    RAISE EXCEPTION 'Coin balance cannot go negative';
  END IF;

  UPDATE public.users SET coins = v_new_coins WHERE id = p_user_id;

  INSERT INTO public.greedy_game_ledger (idempotency_key, user_id, bet, multiplier, payout)
  VALUES (p_idempotency_key, p_user_id, GREATEST(1, p_bet), CASE WHEN p_bet > 0 THEN p_payout / p_bet ELSE 0 END, p_payout);

  RETURN jsonb_build_object('status', 'ok', 'bet', p_bet, 'payout', p_payout, 'coins', v_new_coins);
END;
$$;

-- Atomic Coin Order Verification Credit
CREATE OR REPLACE FUNCTION public.credit_coin_order_atomic(
  p_user_id UUID,
  p_gateway_order_id TEXT,
  p_gateway_payment_id TEXT
) RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_order public.coin_orders%ROWTYPE;
  v_new_coins BIGINT;
BEGIN
  PERFORM set_config('app.bypass_balance_guard', 'true', true);

  SELECT * INTO v_order
  FROM public.coin_orders
  WHERE gateway_order_id = p_gateway_order_id AND user_id = p_user_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Order not found';
  END IF;

  IF v_order.status = 'paid' THEN
    SELECT coins INTO v_new_coins FROM public.users WHERE id = p_user_id;
    RETURN jsonb_build_object('status', 'duplicate', 'coins', COALESCE(v_new_coins, 0), 'coins_credited', 0);
  END IF;

  UPDATE public.coin_orders
  SET status = 'paid', gateway_payment_id = p_gateway_payment_id
  WHERE id = v_order.id;

  UPDATE public.users
  SET coins = coins + v_order.coins
  WHERE id = p_user_id
  RETURNING coins INTO v_new_coins;

  RETURN jsonb_build_object(
    'status', 'ok',
    'coins_credited', v_order.coins,
    'inr_amount', v_order.inr_amount,
    'coins', v_new_coins
  );
END;
$$;

-- Atomic Host UPI Payout Request
CREATE OR REPLACE FUNCTION public.request_payout_atomic(
  p_user_id UUID,
  p_upi_id TEXT,
  p_points_amount BIGINT,
  p_inr_amount NUMERIC
) RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_user public.users%ROWTYPE;
  v_new_points BIGINT;
  v_payout_id UUID;
BEGIN
  IF p_points_amount IS NULL OR p_points_amount < 12500 OR p_inr_amount IS NULL OR p_inr_amount < 100 THEN
    RAISE EXCEPTION 'Minimum payout is ₹100 (12,500 points)';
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
  VALUES (p_user_id, p_upi_id, p_points_amount, p_inr_amount, 'pending')
  RETURNING id INTO v_payout_id;

  RETURN jsonb_build_object(
    'status', 'ok',
    'payout_id', v_payout_id,
    'points', v_new_points,
    'inr_amount', p_inr_amount
  );
END;
$$;

-- Restrict financial/privileged RPCs strictly to service_role (never callable directly by anon/authenticated clients)
REVOKE ALL ON FUNCTION public.send_gift_atomic(TEXT, UUID, UUID, TEXT, INT, INT, INT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.send_gift_atomic(TEXT, UUID, UUID, TEXT, INT, INT, INT) TO service_role;

REVOKE ALL ON FUNCTION public.play_greedy_game_atomic(UUID, INT, INT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.play_greedy_game_atomic(UUID, INT, INT, TEXT) TO service_role;

REVOKE ALL ON FUNCTION public.play_room_game_atomic(UUID, INT, INT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.play_room_game_atomic(UUID, INT, INT, TEXT) TO service_role;

REVOKE ALL ON FUNCTION public.credit_coin_order_atomic(UUID, TEXT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.credit_coin_order_atomic(UUID, TEXT, TEXT) TO service_role;

REVOKE ALL ON FUNCTION public.request_payout_atomic(UUID, TEXT, BIGINT, NUMERIC) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.request_payout_atomic(UUID, TEXT, BIGINT, NUMERIC) TO service_role;

REVOKE ALL ON FUNCTION public.increment_moment_like(UUID, INT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.increment_moment_like(UUID, INT) TO authenticated, service_role;

