# Master Prompt for Kilo Code (React Native MVP + Backend)

Copy and paste the prompt below directly into **Kilo Code** inside this workspace (`c:\Users\thaku\OneDrive\Desktop\Lush Software Development\App Development`):

---

```text
You are building the Phase 1 MVP of a cross-platform (Android & iOS) Social Voice Party, Live PK, and Casual Gaming app in this workspace.

### Existing Workspace Structure (Already Scaffolded)
- `mobile/` -> React Native (Expo SDK 52, New Architecture enabled, TypeScript, Zustand, React Navigation, FlashList, LiveKit WebRTC, Lottie/SVGA).
- `backend/` -> Node.js + Express + Socket.io + LiveKit Server SDK + Supabase client.
- `infra/` -> `docker-compose.yml` (LiveKit + Redis), `livekit.yaml`, and `supabase_schema.sql` (ACID `send_gift_atomic` RPC with 75% Fair Host Split).

### Design Reference (Google Stitch)
Use the visual design, layout, dark-mode luxury color palette, typography, and screen structure from our Google Stitch project:
https://stitch.google.com/projects/16631543796738575459
(Note: Export/paste the Stitch HTML/Tailwind or screenshots into `mobile/stitch_exports/` if Stitch requires your login, and match every screen pixel-for-pixel in `mobile/src/screens/`.)

### Core MVP Requirements to Implement End-to-End
1. **Auth & Regional Languages:** Supabase Phone OTP / Google Sign-In + 8 Indian language pills (Hindi, Telugu, Tamil, Punjabi, Marathi, Bengali, etc.) + unique numeric UID (plus Vanity VIP ID badge support like `7777`).
2. **Explore / Party Home (`ExploreScreen.tsx`):** Use `@shopify/flash-list` for 60fps room cards, language filter pills, "1-Tap Quick Match" button, and live listener counts.
3. **Live Voice Party Room (`VoiceRoomScreen.tsx`):**
   - Connect real audio using `@livekit/react-native` (`/api/livekit/token` from `backend/`).
   - Enable LiveKit noise suppression & Opus DTX (low-battery/thermal safe).
   - Support 15–30 circular mic seats with speaking glow rings, lock/mute seat controls, and real-time floating room chat via `socket.io-client`.
4. **Gift Tray, Priority Animation Queue & Lucky Multiplier Gifts:**
   - Build `GiftTrayModal.tsx` with tabs: `Popular`, `Lucky 2x-50x`, `Luxury`, `VIP`.
   - Implement a Priority Animation Queue (max 1 full-screen Lottie/SVGA at a time; small gifts batched into a side combo toast `1x -> 10x -> 99x`) + Global Mega-Gift marquee.
   - Wire `gift:send` -> backend calls Supabase `send_gift_atomic` RPC (75% Host Points split + Lucky bonus coins) -> broadcasts `gift:received` to room.
5. **Live 1v1 PK Battles:**
   - Server-authoritative 3-minute countdown timer, real-time Red vs Blue score bar in Redis, last-30s 2x buff, and Fun Penalty Wheel overlay when timer hits `00:00`.
6. **Wallet, 75% Host Earnings & Instant UPI (`WalletScreen.tsx`):**
   - Coins balance + "+ Recharge via UPI (10% Bonus)" web/Razorpay flow.
   - Host Points balance + "Instant UPI Withdraw (Min ₹100)" + Admin Selfie KYC status.
7. **Levels, 30-Day VIP & 1 Fair Coin-Only Mini-Game:**
   - Wealth & Charm XP progress bars, 30-day VIP perks (visitor history, entry frame), 1 fair RNG coin-only game (`Greedy` or `Dice`), and 3-Strike keyword profanity filter (NO unfair device locks).

### Verification Rules
- Run `npm run typecheck` in `mobile/` and `npm run build` in `backend/` after your edits.
- Keep secrets in `.env` (never hardcode keys; use `.env.example` as template).
```
