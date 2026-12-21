# Indigo (Android + iOS)

Clean monorepo setup for our next-gen social voice party, live PK, and casual gaming MVP.

## Folder Structure
- `mobile/` — React Native (Expo SDK 52, New Arch, TypeScript, LiveKit, FlashList, Zustand)
- `backend/` — Node.js + Express + Socket.io + LiveKit Server SDK + Supabase
- `infra/` — Docker Compose (LiveKit + Redis), `livekit/`, and `supabase/` (schema, ordered `v1`–`v16` migrations, and verification checks)
- `docs/` — Competitive Research, Coins & Gifts Sheet, Tech Stack, and VP Approval PRD PDFs
- `KILO_CODE_PROMPT.md` — Ready-to-use prompt for Kilo Code

## Quick Start
1. Copy `.env.example` to `.env` and fill in Supabase, LiveKit, and Razorpay keys.
2. Run `infra/supabase/schema/supabase_schema.sql` and ordered `infra/supabase/migrations/supabase_v*.sql` in your Supabase SQL Editor.
3. Start LiveKit + Redis: `cd infra && docker compose up -d`
4. Start Backend: `cd backend && npm install && npm run dev`
5. Start Mobile: `cd mobile && npm install && npm start`
