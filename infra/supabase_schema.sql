-- Lush Voice Party MVP — Supabase PostgreSQL Schema & ACID Gift Ledger
CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  uid BIGINT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  language TEXT DEFAULT 'Hindi',
  coins BIGINT NOT NULL DEFAULT 0 CHECK (coins >= 0),
  points BIGINT NOT NULL DEFAULT 0 CHECK (points >= 0),
  wealth_xp BIGINT NOT NULL DEFAULT 0,
  charm_xp BIGINT NOT NULL DEFAULT 0,
  vip_expires_at TIMESTAMPTZ,
  is_vanity_id BOOLEAN DEFAULT FALSE,
  kyc_status TEXT DEFAULT 'pending',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS gifts (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  coin_cost BIGINT NOT NULL,
  is_lucky BOOLEAN DEFAULT FALSE,
  max_multiplier INT DEFAULT 1,
  svga_url TEXT
);

CREATE TABLE IF NOT EXISTS gift_transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  idempotency_key TEXT UNIQUE NOT NULL,
  sender_id UUID REFERENCES users(id),
  receiver_id UUID REFERENCES users(id),
  room_id TEXT NOT NULL,
  gift_id INT REFERENCES gifts(id),
  coins_spent BIGINT NOT NULL,
  points_credited BIGINT NOT NULL,
  lucky_bonus_coins BIGINT DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Atomic 75% Fair Host Split + Lucky Multiplier Transfer
CREATE OR REPLACE FUNCTION send_gift_atomic(
  p_idempotency_key TEXT,
  p_sender_id UUID,
  p_receiver_id UUID,
  p_room_id TEXT,
  p_gift_id INT,
  p_coins BIGINT,
  p_lucky_bonus BIGINT DEFAULT 0
) RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_host_points BIGINT;
  v_sender_coins BIGINT;
BEGIN
  IF EXISTS (SELECT 1 FROM gift_transactions WHERE idempotency_key = p_idempotency_key) THEN
    RETURN jsonb_build_object('status', 'duplicate');
  END IF;

  SELECT coins INTO v_sender_coins FROM users WHERE id = p_sender_id FOR UPDATE;
  IF v_sender_coins IS NULL OR v_sender_coins < p_coins THEN
    RAISE EXCEPTION 'Insufficient coins';
  END IF;

  v_host_points := (p_coins * 75) / 100; -- 75% Fair Host Split

  UPDATE users SET coins = coins - p_coins + p_lucky_bonus, wealth_xp = wealth_xp + p_coins WHERE id = p_sender_id;
  UPDATE users SET points = points + v_host_points, charm_xp = charm_xp + v_host_points WHERE id = p_receiver_id;

  INSERT INTO gift_transactions(idempotency_key, sender_id, receiver_id, room_id, gift_id, coins_spent, points_credited, lucky_bonus_coins)
  VALUES (p_idempotency_key, p_sender_id, p_receiver_id, p_room_id, p_gift_id, p_coins, v_host_points, p_lucky_bonus);

  RETURN jsonb_build_object('status', 'ok', 'host_points', v_host_points, 'lucky_bonus', p_lucky_bonus);
END;
$$;
