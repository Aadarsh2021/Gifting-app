# Modular Patterns & Code Size Guidelines

## Soft Size Limits (Signals to Split)

| Unit | Target | Split Trigger |
| :--- | :--- | :--- |
| File | 50–150 lines | > 200 lines or > 1 responsibility |
| Function / Method | 10–35 lines | > 50 lines or > 3 nesting levels |
| UI Component | 20–80 lines | > 100 lines JSX or multiple sections |
| API Route Handler | 15–40 lines | Business logic inside route handler |

> Treat these as practical guardrails, not excuses to split a 10-line helper into 3 files. Keep each module meaningful and cohesive.

---

## Standard Modular Folder Layouts

### 1. Web / Frontend (React, Next.js, Vite, Vue)

```text
src/
├── app/ or pages/        # Thin route shells (compose features, minimal logic)
├── components/           # Shared, reusable UI primitives (Button, Modal, Footer)
├── features/
│   └── <feature>/        # Domain slice (e.g., auth, checkout, cookie-consent)
│       ├── components/   # Feature-specific UI pieces
│       ├── hooks/        # State & side-effect hooks (useFeature.ts)
│       ├── services/     # API calls & data adapters
│       ├── types.ts      # Feature TypeScript types/schemas
│       └── index.ts      # Clean public exports
├── lib/                  # Pure utilities (formatters, validators, constants)
└── styles/               # Global tokens & base styles
```

### 2. Backend / API (Node, Express, Fastify, Python)

```text
src/
├── routes/               # Thin HTTP layer: parse input, call service, send response
├── middleware/           # Auth, validation, rate-limit, error handler
├── services/             # Core business logic (framework-agnostic)
├── repositories/ or db/  # Database queries & ORM models
├── utils/                # Pure helpers (crypto, date, formatting)
└── config/               # Env parsing & constants
```

### 3. Mobile / Cross-Platform App (React Native, Flutter, Android)

```text
src/
├── screens/              # Thin screen containers
├── components/           # Shared UI widgets
├── features/             # Domain modules (widgets, state, services, models)
├── navigation/           # Route/navigator definitions
├── services/             # Storage, API client, notifications
└── theme/                # Colors, typography, spacing tokens
```

---

## Practical Short-Code Rules

- **Thin Pages & Screens**: A page/screen file should mostly compose smaller section components and pass props/hooks—never embed 300 lines of inline JSX or raw `fetch` chains.
- **Data-Driven Rendering**: Replace repetitive JSX/HTML blocks (pricing tiers, FAQ items, feature cards, nav links) with a small typed array + `.map()`.
- **Early Returns**: Validate inputs and edge cases at the top of functions and return early instead of wrapping the body in nested `if/else` blocks.
- **Extract Handlers & Effects**: Move complex `onSubmit` or `useEffect` logic into a custom hook (`useContactForm.ts`) or service function so the component stays declarative.
- **Delete Dead Code**: Remove unused imports, variables, and commented-out blocks immediately.
