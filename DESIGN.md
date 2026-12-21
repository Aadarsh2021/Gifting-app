# Indigo — Royal Luxury Design System (`DESIGN.md`)

**Status:** Phase 1 Complete (Foundation, Tokens, Reusable Primitives, Representative Screen `RankingsScreen.tsx`)  
**Identity:** Midnight Black + Royal Indigo + Champagne Gold (**"Quiet Luxury"**)

> *"An exclusive world of luxury social entertainment."* — Refined, confident, editorial dark surfaces with disciplined Champagne Gold accents. Never flashy, cluttered, or overly neon.

---

## 1. Existing UI/UX Audit Summary

- **Hardcoded colors found outside `tokens.ts`:** **761** 6-digit hex occurrences across `mobile/src/` (including 138 SVG artwork hexes in `Gift3DArtwork.tsx`; ~623 UI hexes across screens/components).
- **Top UI files with fragmented styling:** `UserProfileModal.tsx` (57), `WalletScreen.tsx` (55), `GiftAnimationOverlay.tsx` (50), `ChatScreen.tsx` (37), `GoLiveModal.tsx` (32), `GiftTrayModal.tsx` (29), `MomentsScreen.tsx` (28), `VoiceRoomScreen.tsx` (26), `RootNavigator.tsx` (25).
- **Background mismatch:** `App.tsx` used `#0B0F19`, `RootNavigator.tsx` used `#05050A` / `#07060D` / `#131622`, `AppDialog.tsx` used `#11131D`.
- **Missing system layers (now added):** `TYPOGRAPHY`, `SIZES`, `ELEVATION`, `MOTION`, and reusable primitives (`LuxuryButton`, `LuxuryCard`, `LuxuryBadge`, `LuxuryScreenHeader`, `LuxurySegmentedControl`, `LuxuryEmptyState`, `LuxuryErrorState`, `LuxuryListSkeleton`).
- **Official brand assets preserved untouched:** `mobile/assets/icon.png`, `splash-icon.png`, `android-icon-foreground.png`, `android-icon-background.png`, `android-icon-monochrome.png`, `favicon.png`, `lottie/gift.json`.
- **Icon library:** `lucide-react-native` (`^0.469.0`) — single consistent vector stroke family.

---

## 2. Colour Palette & Verified Contrast Ratios

Proportion rule: **~72% Obsidian/Midnight surfaces**, **~20% Royal Indigo/Imperial Purple**, **~8% Champagne Gold**.

| Role | Token | Hex | Contrast Verified |
|------|-------|-----|-------------------|
| Obsidian Black | `COLORS.bgPrimary` | `#09090D` | Base canvas |
| Deep Midnight | `COLORS.bgObsidian` | `#0E0D13` | Secondary canvas |
| Midnight Surface | `COLORS.bgCard` | `#14131B` | Default card surface |
| Elevated Surface | `COLORS.bgCardElevated` | `#1D1A25` | Raised cards/modals |
| Secondary Surface | `COLORS.bgSurfaceSecondary` | `#24202E` | Pills/inputs |
| Royal Indigo | `COLORS.brandIndigo` | `#34245F` | `11.72:1` w/ `#F4EFE5` (AAA) |
| Imperial Purple | `COLORS.brandPurple` | `#6846A5` | `6.09:1` w/ `#F4EFE5` (AA) |
| Champagne Gold | `COLORS.gold` | `#D8B875` | `10.44:1` on `#09090D` (AAA) |
| Soft Gold | `COLORS.goldBright` | `#E8D6A8` | `11.91:1` on `#1D1A25` (AAA) |
| Deep Gold | `COLORS.goldDeep` | `#AA8746` | `5.93:1` on `#09090D` (AA) |
| Primary Text | `COLORS.textPrimary` | `#F4EFE5` | `17.34:1` on `#09090D` (AAA) |
| Secondary Text | `COLORS.textSecondary` | `#A6A1AD` | `7.88:1` on `#09090D` (AAA) |
| Muted Text (disabled/decor) | `COLORS.textMuted` | `#77717F` | `3.91:1` on `#14131B` *(non-body only)* |
| Muted Accessible (captions) | `COLORS.textMutedAccessible` | `#8A8494` | `5.10:1` on `#14131B` (AA fix) |
| Text on Gold Button | `COLORS.textOnGold` | `#09090D` | `10.44:1` on `#D8B875` (AAA) |
| Success | `COLORS.success` | `#34D399` | `9.59:1` on `#14131B` (AAA) |
| Warning | `COLORS.warning` | `#FBBF24` | `11.05:1` on `#14131B` (AAA) |
| Error | `COLORS.error` | `#F87171` | `6.67:1` on `#14131B` (AA) |
| Live | `COLORS.live` | `#EF4444` | Clear live indicator |
| Offline | `COLORS.offline` | `#77717F` | Muted neutral |

> **Adjustment documented:** `#77717F` fell below WCAG AA (`4.5:1`) on `#14131B` (`3.91:1`). It is preserved for disabled/decorative icons and borders, while `COLORS.textMutedAccessible` (`#8A8494`, `5.10:1`) is used for readable captions, timestamps, and UIDs.

---

## 3. Design Tokens (`mobile/src/theme/tokens.ts`)

- **Typography (`TYPOGRAPHY`):** `displayLarge` (32/38), `displayMedium` (26/32), `h1` (22/28), `h2` (18/24), `h3` (16/22), `subheading` (14/20), `bodyLarge` (15/22), `bodyMedium` (14/20), `bodySmall` (12.5/18), `caption` (11.5/16), `overline` (10.5/14 uppercase), `button` (14/18), `numeric` (`tabular-nums`), `walletBalance` (28/34 `tabular-nums`). Uses platform system sans (`System` / `sans-serif`) — zero extra font assets or licensing risk.
- **Spacing (`SPACING`):** `xxs` (2), `xs` (4), `sm` (8), `md` (12), `lg` (16), `xl` (24), `xxl` (32), `screenX` (16), `screenXTablet` (24), `cardPad` (16), `cardPadCompact` (12), `modalPad` (22).
- **Radius (`RADIUS`):** `xs` (6), `sm` (10), `md` (16), `lg` (22), `xl` (28), `full` (9999).
- **Sizes (`SIZES`):** `touchTargetMin` (44), `headerHeight` (56), `tabBarHeight` (58), `buttonSm` (38), `buttonMd` (46), `buttonLg` (52), `contentMaxWidth` (680).
- **Elevation (`ELEVATION`):** `none`, `card`, `floating`, `goldGlow`.
- **Motion (`MOTION`):** `pressMs` (110), `tabSwitchMs` (180), `fadeMs` (220), `modalMs` (240), `sheetMs` (280), `skeletonMs` (800), `pressScale` (0.97). Restrained, low-end Android friendly.

---

## 4. Component Inventory

### New Reusable Luxury Primitives (`mobile/src/components/ui/`)
| Component | Variants / Props | Purpose |
|-----------|------------------|---------|
| `LuxuryButton` | `primaryGold`, `secondary`, `outline`, `ghost`, `danger`; sizes `sm`/`md`/`lg`; `loading`, `disabled`, `icon`, `fullWidth` | Accessible CTAs with 44pt+ touch targets on `md`/`lg`. |
| `LuxuryCard` | `base`, `elevated`, `royal`, `goldAccent`; `compact` | Unified Midnight/Indigo card containers. |
| `LuxuryBadge` | `gold`, `indigo`, `live`, `success`, `warning`, `danger`, `offline`, `neutral`; `dot`, `icon` | Status, VIP, TOP rank, and Live pills. |
| `LuxuryScreenHeader` | `title`, `subtitle`, `onBack`, `titleIcon`, `rightAction` | Centered royal header with aligned 44pt side slots. |
| `LuxurySegmentedControl` | `bar`, `pills`; `accessibilityRole="tab"` | Category tabs & period toggles. |
| `LuxuryEmptyState` / `LuxuryErrorState` / `LuxuryListSkeleton` | `title`, `description`, `onRetry` / `rows` | Standardized feedback states using `SkeletonBox`. |

### Existing Shared Components (Preserved)
`AppBackground`, `AppDialog`, `AppErrorBoundary`, `BootSplash`, `CachedImage`, `CoinRechargeModal`, `FeatureErrorBoundary`, `Gift3DArtwork`, `GiftAnimationOverlay`, `GiftMediaPlayer`, `GiftTrayModal`, `GoLiveModal`, `LinearGradient`, `ReportModal`, `RoyalAvatarFrame`, `SkeletonBox`, `UserProfileModal`, `VipPerksModal`.

---

## 5. Screen Inventory & Navigation Map

- **Auth Stack:** `AuthScreen` (`indigo://auth`)
- **Main Tabs (`RootNavigator.tsx`):**
  1. `Party` → `ExploreScreen`
  2. `Moments` → `MomentsScreen`
  3. `GoLive` → `GoLiveLauncher` (center FAB)
  4. `Chat` → `ChatScreen` (badge from `unreadDmCount`)
  5. `Me` → `WalletScreen`
- **Stack Screens:** `VoiceRoom` (`indigo://room/:roomId`), **`Rankings` (Phase 1 representative screen — migrated)**, `WalletRecharge`, `GiftsStore`, `Settings`, `NotFound` (`*`).

---

## 6. Feature Visual Direction (Phase 2 Blueprint)

- **Explore / Party:** Midnight surfaces, refined live badges, consistent card aspect ratios, clean category pills.
- **VoiceRoom & VideoRoom:** Quiet-luxury lounge stage, clear host Seat #1 hierarchy, unobscured controls with strict safe-area docking.
- **PK Battles:** Royal indigo/burgundy vs. gold competitive arena; high-contrast timer and scores; zero clutter over gift layer.
- **Moments:** Editorial dark feed, crisp media framing, accessible caption/metadata contrast.
- **Chat & Calls:** Elevated midnight bubbles, subtle gold accents for primary actions, clean incoming call card.
- **Profile, Wallet, Gifts, VIP, Settings:** Consistent `LuxuryScreenHeader`, `LuxuryCard`, `tabular-nums` coin balances, Champagne Gold strictly for primary CTAs and VIP highlights.

---

## 7. Phase 2 Recommended Implementation Sequence

1. **Global Chrome & Modals:** `App.tsx`, `RootNavigator.tsx` (tab bar, DM banner, incoming call card), `AppDialog.tsx`, `ReportModal.tsx`, `UserProfileModal.tsx`.
2. **Core Discovery & Utility:** `SettingsScreen.tsx`, `ExploreScreen.tsx`, `GoLiveModal.tsx`.
3. **Economy:** `WalletScreen.tsx`, `WalletRechargeScreen.tsx`, `CoinRechargeModal.tsx`, `GiftsStoreScreen.tsx`, `GiftTrayModal.tsx`, `VipPerksModal.tsx`.
4. **Social:** `MomentsScreen.tsx`, `ChatScreen.tsx`, `AuthScreen.tsx`.
5. **Live Rooms (highest layout sensitivity — test on real Android devices):** `VoiceRoomScreen.tsx`, `SeatGrid`, `PKBar`, `VideoStage`, `BottomDock`.
