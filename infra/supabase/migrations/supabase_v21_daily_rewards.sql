-- =============================================================================
-- Indigo Migration v21: Atomic Daily Check-in & Daily Tasks RPCs
-- =============================================================================
-- Uses UTC day boundaries consistently with backend/src/routes/rewards.ts.
-- Credits coins atomically into public.users.coins and appends an immutable
-- 'reward' entry with a deterministic idempotency_key into public.wallet_ledger.
-- =============================================================================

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
    'coins', v_new_coins,
    'date', v_today::text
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

  -- Server-side DB proof of task completion today (UTC)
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
    'coins', v_new_coins,
    'date', v_today_text
  );
END;
$$;

REVOKE ALL ON FUNCTION public.claim_daily_task_atomic(UUID, TEXT, INT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_daily_task_atomic(UUID, TEXT, INT) TO service_role;
