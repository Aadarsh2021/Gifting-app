-- Read-only pg_catalog preflight & verification queries for Supabase SQL Editor.
-- Safe to run against staging or production before and after applying migrations.

-- 1. Check RLS enabled on core & new tables
SELECT
  n.nspname AS schema_name,
  c.relname AS table_name,
  c.relrowsecurity AS rls_enabled
FROM pg_class c
JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public'
  AND c.relkind = 'r'
ORDER BY c.relname;

-- 2. Inspect SECURITY DEFINER functions, search_path, and privileges
SELECT
  p.proname,
  pg_get_function_identity_arguments(p.oid) AS args,
  p.prosecdef AS security_definer,
  p.proconfig,
  p.proacl
FROM pg_proc p
JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname = 'public'
  AND p.proname IN (
    'protect_user_sensitive_fields',
    'ensure_user_referral_code',
    'send_gift_atomic',
    'send_gift_from_inventory_atomic',
    'send_all_seats_gift_atomic',
    'purchase_store_gift_atomic',
    'credit_coin_order_atomic',
    'purchase_vip_atomic',
    'claim_vanity_id_atomic',
    'equip_wardrobe_item_atomic',
    'create_cp_bond_atomic',
    'redeem_referral_atomic',
    'claim_daily_checkin_atomic',
    'claim_daily_task_atomic',
    'record_host_heartbeat_atomic',
    'request_payout_atomic',
    'toggle_moment_like',
    'increment_moment_like',
    'increment_moment_counter_atomic',
    'mutate_room_seat_atomic',
    'reconcile_user_wallet'
  )
ORDER BY p.proname;

-- 3. Verify unique indexes needed for social upserts (BUG-02) & ledger/orders idempotency
SELECT
  tablename,
  indexname,
  indexdef
FROM pg_indexes
WHERE schemaname = 'public'
  AND tablename IN ('follows', 'blocked_users', 'wallet_ledger', 'coin_orders', 'gift_inventory', 'webhook_events')
ORDER BY tablename, indexname;

-- 4. Verify wallet_ledger entry_type constraint
SELECT
  c.conname,
  pg_get_constraintdef(c.oid) AS definition
FROM pg_constraint c
JOIN pg_class t ON c.conrelid = t.oid
JOIN pg_namespace n ON t.relnamespace = n.oid
WHERE n.nspname = 'public'
  AND t.relname = 'wallet_ledger'
  AND c.contype = 'c';
