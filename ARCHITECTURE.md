# Indigo Architecture

Indigo is a social voice-party, live PK, and casual social monorepo with a Node.js/Express/Socket.IO backend and an Expo/React Native mobile client.

## Repository Layout

```
.
├── backend/
│   ├── src/
│   │   ├── config/          # Centralized environment parsing & defaults (env.ts)
│   │   ├── lib/             # Shared infra: errors.ts, logger.ts, env.ts, state.ts, supabase.ts
│   │   ├── middleware/      # Auth, rate limiting, moderation, errorHandler.ts (asyncHandler, AppError boundary)
│   │   ├── routes/          # Feature routers + unified API mount (index.ts -> /api/v1 & /api)
│   │   ├── services/        # Business logic; rooms/ split into types, roomLock, roomAccess, roomSeats, roomCleanup
│   │   └── sockets/         # Socket.IO handlers; room/ split into context, lifecycleHandlers, seatHandlers, mediaHandlers
│   └── tests/               # Node test runner (`tsx --test`) integration & unit suites
├── mobile/
│   ├── src/
│   │   ├── config/          # Validated mobile ENV (env.ts, envValidation.js) & feature flags (features.ts)
│   │   ├── components/      # Shared UI components, error boundaries, and modals
│   │   ├── navigation/      # React Navigation stacks & tabs
│   │   ├── screens/         # Feature screens with co-located components/, hooks/, and styles.ts
│   │   ├── services/        # api/ (client.ts with ApiError + domain APIs), socket.ts, livekit.ts, supabase.ts
│   │   ├── store/           # Zustand stores; useAppStore composed from domain slices in store/slices/
│   │   ├── theme/           # Design tokens & app themes
│   │   ├── types/           # Shared TypeScript domain interfaces
│   │   └── utils/           # Pure formatting & helper utilities (format.ts)
├── infra/                   # Docker Compose (LiveKit + Redis), livekit.yaml, Supabase SQL migrations
└── docs/                    # Product & technical reference docs
```

## Key Architectural Conventions

1. **Environment & Config Separation**:
   - Backend reads `process.env` through `backend/src/config/env.ts` and deployment guards in `backend/src/lib/env.ts`.
   - Mobile reads `EXPO_PUBLIC_*` through `mobile/src/config/env.ts` with startup validation in `envValidation.js`.
2. **Consistent Error Handling**:
   - Backend routes use `AppError` subclasses (`BadRequestError`, `UnauthorizedError`, `ForbiddenError`, `NotFoundError`, `ConflictError`, `ServiceUnavailableError`), `asyncHandler`, `notFoundHandler`, and the global `errorHandler`.
   - Mobile API calls go through `apiJson` in `mobile/src/services/api/client.ts`, which normalizes HTTP and timeout errors into `ApiError`.
   - Mobile screens and modals are wrapped by `AppErrorBoundary` and `FeatureErrorBoundary`.
3. **Scalable API & State**:
   - Backend mounts all feature routers in `backend/src/routes/index.ts` under both `/api/v1` and `/api`.
   - Mobile state is organized into domain Zustand slices (`createCallsUiSlice`, `createRoomsSlice`, `createSocialSlice`, `createEconomySlice`, `createProfileAuthSlice`) composed in `useAppStore.ts`.

## Verification

- **Backend build & tests**:
  ```bash
  cd backend && npm run build && npm test
  ```
- **Mobile typecheck**:
  ```bash
  cd mobile && npm run typecheck
  ```
