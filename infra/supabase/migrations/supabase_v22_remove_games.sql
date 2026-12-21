-- Migration v22: Remove standalone game-only database objects (Greedy, Dice, Ludo, External Game Provider)
--
-- Scope:
--   - Drops only game-only RPCs, RLS policies, and tables.
--   - Does NOT modify or drop any PK Battle objects (`public.pk_sessions`).
--   - Does NOT modify or drop any coin/economy objects (`users`, `wallet_ledger`, `coin_orders`,
--     `webhook_events`, `gifts`, `gift_inventory`, `gift_transactions`, `user_daily_activity`).
--   - Intentionally PRESERVES `public.users.host_live_seconds` (originally added in
--     `infra/supabase_game_provider.sql`, unrelated to games).
--
-- Apply to dev/staging after review. Do NOT run blindly on production without backup.

BEGIN;

-- 1. Drop game-only atomic settlement RPCs
DROP FUNCTION IF EXISTS public.play_greedy_game_atomic(UUID, INT, INT, TEXT);
DROP FUNCTION IF EXISTS public.play_room_game_atomic(UUID, INT, INT, TEXT);
DROP FUNCTION IF EXISTS public.settle_game_provider_tx_atomic(
  TEXT, TEXT, UUID, UUID, TEXT, TEXT, TEXT, BIGINT, JSONB
);

-- 2. Drop RLS policies safely if tables exist
DO $$
BEGIN
  IF to_regclass('public.greedy_game_ledger') IS NOT NULL THEN
    EXECUTE 'DROP POLICY IF EXISTS "greedy_ledger_select_own" ON public.greedy_game_ledger';
  END IF;

  IF to_regclass('public.game_provider_transactions') IS NOT NULL THEN
    EXECUTE 'DROP POLICY IF EXISTS "game_provider_tx_select_own" ON public.game_provider_transactions';
  END IF;

  IF to_regclass('public.game_provider_sessions') IS NOT NULL THEN
    EXECUTE 'DROP POLICY IF EXISTS "game_provider_sessions_select_own" ON public.game_provider_sessions';
  END IF;
END;
$$;

-- 3. Drop game-only tables (child table before parent)
DROP TABLE IF EXISTS public.greedy_game_ledger;
DROP TABLE IF EXISTS public.game_provider_transactions;
DROP TABLE IF EXISTS public.game_provider_sessions;

COMMIT;
