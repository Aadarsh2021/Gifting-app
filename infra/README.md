# Indigo Infrastructure (`infra/`)

## Folder Structure
- `docker-compose.yml` — Local Redis + LiveKit compose stack (`cd infra && docker compose up -d`).
- `livekit.yaml` — Local development LiveKit config only (`devkey` / `secret` are blocked by backend startup in staging/production).
- `livekit/livekit.prod.example.yaml` — Externalized production/staging LiveKit template (`use_external_ip: true`, secret placeholders).
- `supabase/` — Organized Supabase schema, ordered additive migrations (`v1`–`v16`), and read-only `pg_catalog` verification checks:
  - `supabase/schema/supabase_schema.sql` — Base schema
  - `supabase/migrations/supabase_v1_*.sql` … `supabase_v16_security_and_ledger.sql` — Ordered incremental SQL migrations
  - `supabase/checks/preflight_verify.sql` — Read-only `pg_catalog` verification script
- `supabase_game_provider.sql` — Legacy mini-game schema (intentionally isolated and excluded from non-gaming changes).
