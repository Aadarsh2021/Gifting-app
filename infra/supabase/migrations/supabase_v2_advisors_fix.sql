-- Indigo V2 Security & Performance Advisors Fix
-- Run via Supabase MCP migration `security_and_performance_advisors_fix`

-- 1. Replace SECURITY DEFINER view public.public_profiles with an authenticated-only RPC
DROP VIEW IF EXISTS public.public_profiles;

CREATE OR REPLACE FUNCTION public.list_public_profiles(p_limit integer DEFAULT 20)
RETURNS TABLE (
  id uuid,
  name text,
  avatar_url text,
  language text
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT u.id, u.name, u.avatar_url, u.language
  FROM public.users u
  WHERE u.id <> (SELECT auth.uid())
  ORDER BY u.created_at DESC NULLS LAST
  LIMIT GREATEST(1, LEAST(COALESCE(p_limit, 20), 50));
$$;

REVOKE ALL ON FUNCTION public.list_public_profiles(integer) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.list_public_profiles(integer) FROM anon;
GRANT EXECUTE ON FUNCTION public.list_public_profiles(integer) TO authenticated;

-- 2. Fix mutable search_path on all 8 public functions without altering their bodies
ALTER FUNCTION public.handle_new_user() SET search_path = public, pg_temp;
ALTER FUNCTION public.protect_user_sensitive_fields() SET search_path = public, pg_temp;
ALTER FUNCTION public.increment_moment_like(uuid, integer) SET search_path = public, pg_temp;
ALTER FUNCTION public.send_gift_atomic(text, uuid, uuid, text, integer, integer, integer) SET search_path = public, pg_temp;
ALTER FUNCTION public.play_greedy_game_atomic(uuid, integer, integer, text) SET search_path = public, pg_temp;
ALTER FUNCTION public.play_room_game_atomic(uuid, integer, integer, text) SET search_path = public, pg_temp;
ALTER FUNCTION public.credit_coin_order_atomic(uuid, text, text) SET search_path = public, pg_temp;
ALTER FUNCTION public.request_payout_atomic(uuid, text, bigint, numeric) SET search_path = public, pg_temp;

-- 3. Restrict SECURITY DEFINER function execution from anon/authenticated where not needed
REVOKE ALL ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.rls_auto_enable() FROM PUBLIC, anon, authenticated;

REVOKE ALL ON FUNCTION public.increment_moment_like(uuid, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.increment_moment_like(uuid, integer) TO authenticated;

REVOKE ALL ON FUNCTION public.send_gift_atomic(text, uuid, uuid, text, integer, integer, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.send_gift_atomic(text, uuid, uuid, text, integer, integer, integer) TO service_role;

REVOKE ALL ON FUNCTION public.play_greedy_game_atomic(uuid, integer, integer, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.play_greedy_game_atomic(uuid, integer, integer, text) TO service_role;

REVOKE ALL ON FUNCTION public.play_room_game_atomic(uuid, integer, integer, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.play_room_game_atomic(uuid, integer, integer, text) TO service_role;

REVOKE ALL ON FUNCTION public.credit_coin_order_atomic(uuid, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.credit_coin_order_atomic(uuid, text, text) TO service_role;

REVOKE ALL ON FUNCTION public.request_payout_atomic(uuid, text, bigint, numeric) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.request_payout_atomic(uuid, text, bigint, numeric) TO service_role;

-- 4. Add missing foreign key indexes
CREATE INDEX IF NOT EXISTS idx_gift_transactions_gift_id ON public.gift_transactions(gift_id);
CREATE INDEX IF NOT EXISTS idx_reports_target_user_id ON public.reports(target_user_id);

-- 5. Fix auth_rls_initplan by wrapping auth.uid() in (select auth.uid())
DROP POLICY IF EXISTS blocked_delete_own ON public.blocked_users;
CREATE POLICY blocked_delete_own ON public.blocked_users FOR DELETE USING ((select auth.uid()) = blocker_id);

DROP POLICY IF EXISTS blocked_insert_own ON public.blocked_users;
CREATE POLICY blocked_insert_own ON public.blocked_users FOR INSERT WITH CHECK ((select auth.uid()) = blocker_id);

DROP POLICY IF EXISTS blocked_select_own ON public.blocked_users;
CREATE POLICY blocked_select_own ON public.blocked_users FOR SELECT USING ((select auth.uid()) = blocker_id);

DROP POLICY IF EXISTS coin_orders_select_own ON public.coin_orders;
CREATE POLICY coin_orders_select_own ON public.coin_orders FOR SELECT USING ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS dm_delete_sender ON public.dm_messages;
CREATE POLICY dm_delete_sender ON public.dm_messages FOR DELETE USING ((select auth.uid()) = sender_id);

DROP POLICY IF EXISTS dm_insert_sender ON public.dm_messages;
CREATE POLICY dm_insert_sender ON public.dm_messages FOR INSERT WITH CHECK ((select auth.uid()) = sender_id);

DROP POLICY IF EXISTS dm_select_participants ON public.dm_messages;
CREATE POLICY dm_select_participants ON public.dm_messages FOR SELECT USING (((select auth.uid()) = sender_id) OR ((select auth.uid()) = receiver_id));

DROP POLICY IF EXISTS follows_delete_own ON public.follows;
CREATE POLICY follows_delete_own ON public.follows FOR DELETE USING ((select auth.uid()) = follower_id);

DROP POLICY IF EXISTS follows_insert_own ON public.follows;
CREATE POLICY follows_insert_own ON public.follows FOR INSERT WITH CHECK ((select auth.uid()) = follower_id);

DROP POLICY IF EXISTS follows_select_own ON public.follows;
CREATE POLICY follows_select_own ON public.follows FOR SELECT USING (((select auth.uid()) = follower_id) OR ((select auth.uid()) = target_user_id));

DROP POLICY IF EXISTS gift_tx_select_involved ON public.gift_transactions;
CREATE POLICY gift_tx_select_involved ON public.gift_transactions FOR SELECT USING (((select auth.uid()) = sender_id) OR ((select auth.uid()) = receiver_id));

DROP POLICY IF EXISTS greedy_ledger_select_own ON public.greedy_game_ledger;
CREATE POLICY greedy_ledger_select_own ON public.greedy_game_ledger FOR SELECT USING ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS moments_delete_own ON public.moments;
CREATE POLICY moments_delete_own ON public.moments FOR DELETE USING ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS moments_insert_own ON public.moments;
CREATE POLICY moments_insert_own ON public.moments FOR INSERT WITH CHECK ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS moments_update_own ON public.moments;
CREATE POLICY moments_update_own ON public.moments FOR UPDATE USING ((select auth.uid()) = user_id) WITH CHECK ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS payout_requests_select_own ON public.payout_requests;
CREATE POLICY payout_requests_select_own ON public.payout_requests FOR SELECT USING ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS reports_insert_own ON public.reports;
CREATE POLICY reports_insert_own ON public.reports FOR INSERT WITH CHECK ((select auth.uid()) = reporter_id);

DROP POLICY IF EXISTS reports_select_own ON public.reports;
CREATE POLICY reports_select_own ON public.reports FOR SELECT USING ((select auth.uid()) = reporter_id);

DROP POLICY IF EXISTS room_seats_delete_host ON public.room_seats;
CREATE POLICY room_seats_delete_host ON public.room_seats FOR DELETE USING (
  EXISTS (SELECT 1 FROM public.rooms r WHERE r.id = room_seats.room_id AND r.host_id = (select auth.uid()))
);

DROP POLICY IF EXISTS room_seats_insert_auth ON public.room_seats;
CREATE POLICY room_seats_insert_auth ON public.room_seats FOR INSERT WITH CHECK (
  ((select auth.uid()) IS NOT NULL) AND (
    ((select auth.uid()) = user_id) OR
    EXISTS (SELECT 1 FROM public.rooms r WHERE r.id = room_seats.room_id AND r.host_id = (select auth.uid()))
  )
);

DROP POLICY IF EXISTS room_seats_update_host_or_occupant ON public.room_seats;
CREATE POLICY room_seats_update_host_or_occupant ON public.room_seats FOR UPDATE USING (
  ((select auth.uid()) = user_id)
  OR ((user_id IS NULL) AND (is_locked = false) AND ((select auth.uid()) IS NOT NULL))
  OR EXISTS (SELECT 1 FROM public.rooms r WHERE r.id = room_seats.room_id AND r.host_id = (select auth.uid()))
) WITH CHECK (
  ((select auth.uid()) = user_id)
  OR (user_id IS NULL)
  OR EXISTS (SELECT 1 FROM public.rooms r WHERE r.id = room_seats.room_id AND r.host_id = (select auth.uid()))
);

DROP POLICY IF EXISTS rooms_delete_host ON public.rooms;
CREATE POLICY rooms_delete_host ON public.rooms FOR DELETE USING ((select auth.uid()) = host_id);

DROP POLICY IF EXISTS rooms_insert_host ON public.rooms;
CREATE POLICY rooms_insert_host ON public.rooms FOR INSERT WITH CHECK ((select auth.uid()) = host_id);

DROP POLICY IF EXISTS rooms_select_live_or_host ON public.rooms;
CREATE POLICY rooms_select_live_or_host ON public.rooms FOR SELECT USING ((is_live = true) OR ((select auth.uid()) = host_id));

DROP POLICY IF EXISTS rooms_update_host ON public.rooms;
CREATE POLICY rooms_update_host ON public.rooms FOR UPDATE USING ((select auth.uid()) = host_id) WITH CHECK ((select auth.uid()) = host_id);

DROP POLICY IF EXISTS users_select_own ON public.users;
CREATE POLICY users_select_own ON public.users FOR SELECT USING ((select auth.uid()) = id);

DROP POLICY IF EXISTS users_update_own ON public.users;
CREATE POLICY users_update_own ON public.users FOR UPDATE USING ((select auth.uid()) = id) WITH CHECK ((select auth.uid()) = id);
