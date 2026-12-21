-- =============================================================================
-- INDIGO — Forward Migration v24: Security Definer RPC Lockdown
-- =============================================================================
-- Status: DRAFT ONLY (NOT EXECUTED — requires explicit approval before apply)
-- Target: Supabase project fkljswfprvwuojbgqhfl
--
-- Findings addressed (from Supabase Security Advisors 2026-12-21):
--   1. public.toggle_moment_like(uuid, uuid)
--      - Currently executable by `anon` and `authenticated` as SECURITY DEFINER.
--      - Accepts arbitrary `p_user_id` without checking `auth.uid()`.
--      - Only caller in codebase: backend/src/routes/moments.ts (uses service_role).
--      - Fix: Revoke EXECUTE from PUBLIC/anon/authenticated, grant to service_role only,
--        and harden search_path to `public, pg_temp`.
--   2. public.increment_moment_like(uuid, integer)
--      - Currently executable by `authenticated` as SECURITY DEFINER.
--      - No callers in backend or mobile; lets any signed-in user mutate likes_count.
--      - Fix: Revoke EXECUTE from PUBLIC/anon/authenticated, grant to service_role only.
--
-- Rollback reference:
--   Re-granting EXECUTE to authenticated (not recommended) would be:
--     GRANT EXECUTE ON FUNCTION public.toggle_moment_like(uuid, uuid) TO anon, authenticated;
--     GRANT EXECUTE ON FUNCTION public.increment_moment_like(uuid, integer) TO authenticated;
-- =============================================================================

BEGIN;

ALTER FUNCTION public.toggle_moment_like(uuid, uuid)
  SET search_path = public, pg_temp;

REVOKE EXECUTE ON FUNCTION public.toggle_moment_like(uuid, uuid)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.toggle_moment_like(uuid, uuid)
  TO service_role;

REVOKE EXECUTE ON FUNCTION public.increment_moment_like(uuid, integer)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.increment_moment_like(uuid, integer)
  TO service_role;

COMMIT;
