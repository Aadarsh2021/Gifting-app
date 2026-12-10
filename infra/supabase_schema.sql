-- Indigo — Supabase PostgreSQL Schema & ACID Gift Ledger

-- 1. Users Table (Optimized & Linked to Supabase Auth)
CREATE TABLE IF NOT EXISTS public.users (
  -- id sidha Supabase Auth table se link hoga
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  -- 6 digit se start hone wala unique number
  uid BIGSERIAL UNIQUE NOT NULL,
  name TEXT NOT NULL,
  avatar_url TEXT,
  language TEXT DEFAULT 'Hindi',
  coins BIGINT NOT NULL DEFAULT 0 CHECK (coins >= 0),
  points BIGINT NOT NULL DEFAULT 0 CHECK (points >= 0),
  wealth_xp BIGINT NOT NULL DEFAULT 1,
  charm_xp BIGINT NOT NULL DEFAULT 0,
  vip_expires_at TIMESTAMPTZ,
  is_vanity_id BOOLEAN DEFAULT FALSE,
  kyc_status TEXT DEFAULT 'pending',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Starting sequence for UID so it looks professional (e.g., 100000)
ALTER SEQUENCE users_uid_seq RESTART WITH 100000;

-- 2. Auth Trigger (Automatically creates user profile on Sign Up)
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger AS $$
BEGIN
  INSERT INTO public.users (id, name, avatar_url)
  VALUES (
    new.id,
    COALESCE(new.raw_user_meta_data->>'full_name', 'Guest_' || substr(md5(random()::text), 1, 5)),
    new.raw_user_meta_data->>'avatar_url'
  );
  RETURN new;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE PROCEDURE public.handle_new_user();

-- 3. Gifts Table (Optimized Size)
CREATE TABLE IF NOT EXISTS public.gifts (
  id SMALLSERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  coin_cost INT NOT NULL,
  is_lucky BOOLEAN DEFAULT FALSE,
  max_multiplier SMALLINT DEFAULT 1,
  svga_url TEXT
);

-- 4. Gift Transactions Ledger (Heavy traffic table, optimized for space)
CREATE TABLE IF NOT EXISTS public.gift_transactions (
  id BIGSERIAL PRIMARY KEY,
  idempotency_key TEXT UNIQUE NOT NULL,
  sender_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
  receiver_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
  room_id TEXT NOT NULL,
  gift_id SMALLINT REFERENCES public.gifts(id),
  coins_spent INT NOT NULL,
  points_credited INT NOT NULL,
  lucky_bonus_coins INT DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 5. CRITICAL INDEXES (To prevent 100% CPU usage on leaderboards/history)
CREATE INDEX idx_gift_tx_sender ON public.gift_transactions(sender_id);
CREATE INDEX idx_gift_tx_receiver ON public.gift_transactions(receiver_id);
CREATE INDEX idx_gift_tx_room_time ON public.gift_transactions(room_id, created_at DESC);

-- 6. Atomic 75% Fair Host Split + Lucky Multiplier Transfer RPC
CREATE OR REPLACE FUNCTION send_gift_atomic(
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
  -- Prevent double spending
  IF EXISTS (SELECT 1 FROM gift_transactions WHERE idempotency_key = p_idempotency_key) THEN
    RETURN jsonb_build_object('status', 'duplicate');
  END IF;

  -- Lock sender's row to prevent race conditions (Simultaneous multi-taps)
  SELECT coins INTO v_sender_coins FROM users WHERE id = p_sender_id FOR UPDATE;
  IF v_sender_coins IS NULL OR v_sender_coins < p_coins THEN
    RAISE EXCEPTION 'Insufficient coins';
  END IF;

  v_host_points := (p_coins * 75) / 100; -- 75% Fair Host Split

  -- Deduct from sender & add XP
  UPDATE users
  SET coins = coins - p_coins + p_lucky_bonus, wealth_xp = wealth_xp + p_coins
  WHERE id = p_sender_id;

  -- Credit to receiver (Host) & add XP
  UPDATE users
  SET points = points + v_host_points, charm_xp = charm_xp + v_host_points
  WHERE id = p_receiver_id;

  -- Log transaction
  INSERT INTO gift_transactions(idempotency_key, sender_id, receiver_id, room_id, gift_id, coins_spent, points_credited, lucky_bonus_coins)
  VALUES (p_idempotency_key, p_sender_id, p_receiver_id, p_room_id, p_gift_id, p_coins, v_host_points, p_lucky_bonus);

  RETURN jsonb_build_object('status', 'ok', 'host_points', v_host_points, 'lucky_bonus', p_lucky_bonus);
END;
$$;