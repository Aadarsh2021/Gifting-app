-- =============================================================================
-- Indigo Migration v18: Host Heartbeat RPC & Stale-Session Timestamp
-- =============================================================================
-- Ensures public.users.last_host_heartbeat_at exists and is protected from
-- direct client edits, and creates the atomic SECURITY DEFINER RPCs:
--   - public.record_host_heartbeat_atomic (canonical implementation)
--   - public.host_heartbeat_atomic (alias delegating to canonical RPC)
-- =============================================================================

ALTER TABLE public.users
  ADD COLUMN IF NOT EXISTS last_host_heartbeat_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS idx_rooms_is_live_host_id
  ON public.rooms (host_id)
  WHERE is_live = true;

-- Guard last_host_heartbeat_at alongside existing protected user fields.
CREATE OR REPLACE FUNCTION public.protect_user_sensitive_fields()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public', 'pg_temp'
AS $function$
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
     OR NEW.vanities_claimed IS DISTINCT FROM OLD.vanities_claimed
     OR NEW.last_host_heartbeat_at IS DISTINCT FROM OLD.last_host_heartbeat_at THEN
    RAISE EXCEPTION 'Protected user fields cannot be modified directly by client';
  END IF;

  RETURN NEW;
END;
$function$;

-- Canonical atomic host heartbeat RPC.
-- Validates that p_user_id is the actual host of an active live room, locks
-- the user row, enforces cooldown throttling, and safely updates both
-- host_live_seconds and last_host_heartbeat_at.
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
  v_now TIMESTAMPTZ := NOW();
BEGIN
  IF p_room_id IS NULL OR btrim(p_room_id) = '' THEN
    RAISE EXCEPTION 'roomId is required';
  END IF;

  IF p_user_id IS NULL THEN
    RAISE EXCEPTION 'Active hosted live room required for heartbeat';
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
     AND v_now - v_user.last_host_heartbeat_at < make_interval(secs => GREATEST(COALESCE(p_cooldown_seconds, 25), 5)) THEN
    RETURN jsonb_build_object(
      'throttled', true,
      'host_live_seconds', COALESCE(v_user.host_live_seconds, 0),
      'last_host_heartbeat_at', v_user.last_host_heartbeat_at
    );
  END IF;

  v_next_seconds := COALESCE(v_user.host_live_seconds, 0) + GREATEST(LEAST(COALESCE(p_increment_seconds, 30), 60), 1);

  UPDATE public.users
  SET host_live_seconds = v_next_seconds,
      last_host_heartbeat_at = v_now
  WHERE id = p_user_id;

  RETURN jsonb_build_object(
    'throttled', false,
    'host_live_seconds', v_next_seconds,
    'last_host_heartbeat_at', v_now
  );
END;
$$;

REVOKE ALL ON FUNCTION public.record_host_heartbeat_atomic(UUID, TEXT, INT, INT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.record_host_heartbeat_atomic(UUID, TEXT, INT, INT) TO service_role;

-- Alias RPC delegating directly to the canonical implementation.
CREATE OR REPLACE FUNCTION public.host_heartbeat_atomic(
  p_user_id UUID,
  p_room_id TEXT,
  p_cooldown_seconds INT DEFAULT 25,
  p_increment_seconds INT DEFAULT 30
) RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  RETURN public.record_host_heartbeat_atomic(
    p_user_id,
    p_room_id,
    p_cooldown_seconds,
    p_increment_seconds
  );
END;
$$;

REVOKE ALL ON FUNCTION public.host_heartbeat_atomic(UUID, TEXT, INT, INT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.host_heartbeat_atomic(UUID, TEXT, INT, INT) TO service_role;
