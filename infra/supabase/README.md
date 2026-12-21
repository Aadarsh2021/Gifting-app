# Indigo Supabase SQL Runbook

Apply SQL files in strict numerical order in the Supabase SQL Editor (skip any version already verified in `checks/preflight_verify.sql`):

1. `schema/supabase_schema.sql`
2. `migrations/supabase_v1_migration.sql`
3. `migrations/supabase_v1_security_patch.sql`
4. `migrations/supabase_v2_advisors_fix.sql`
5. `migrations/supabase_v3_realtime.sql`
6. `migrations/supabase_v4_features.sql`
7. `migrations/supabase_v5_gifts_seed.sql`
8. `migrations/supabase_v6_economy.sql`
9. `migrations/supabase_v7_pk_persistence.sql`
10. `migrations/supabase_v8_constraints.sql`
11. `migrations/supabase_v9_social_constraints.sql`
12. `migrations/supabase_v10_security_and_gift_fixes.sql`
13. `migrations/supabase_v11_room_seat_hardening.sql`
14. `migrations/supabase_v12_chat_calls_social.sql`
15. `migrations/supabase_v13_moments_media.sql`
16. `migrations/supabase_v14_wallet_ledger.sql`
17. `migrations/supabase_v15_atomic_seat_switch.sql`
18. `migrations/supabase_v16_security_and_ledger.sql` — Security, immutable ledger expansion, `gift_inventory`, All-Seats batch gifting, Seat #1 guard, verified rewards/heartbeat, KYC audit fields, and `follows`/`blocked_users` unique indexes.

Run `checks/preflight_verify.sql` (read-only) before and after applying `v16`.
