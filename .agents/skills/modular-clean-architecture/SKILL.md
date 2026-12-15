---
name: modular-clean-architecture
description: >-
  Enforces a modular folder structure and short, single-responsibility code
  files when building or refactoring any website or application. Use whenever
  scaffolding a new website/app, adding features, creating components/routes, or
  refactoring large monolithic files into small, reusable modules.
---

# Modular & Short-Code Architecture

Keep every website and application cleanly organized into small, focused, single-purpose modules with concise, readable code. Avoid monolithic files, deep nesting, and tangled UI/business/API logic.

## Core Principles

1. **One file, one job**: A file should do one clear thing (one component, one route group, one service, one hook, or one utility).
2. **Short files & functions**:
   - Aim for **<= 150–200 lines per file** (split when a file grows beyond ~200 lines or mixes responsibilities).
   - Keep functions/components **<= 30–50 lines**; extract sub-components, hooks, or helpers early.
   - Use **early returns** to keep nesting shallow (<= 2–3 levels).
3. **Strict separation of concerns**:
   - **UI / Views**: Render markup and handle local display state only. No raw `fetch`/SQL/business math inside UI components.
   - **Hooks / State**: Encapsulate stateful logic, side effects, and form state.
   - **Services / API**: Handle network requests, SDK calls, and data mapping.
   - **Lib / Utils**: Pure, stateless helper functions (formatting, validation, calculations).
   - **Types / Constants**: Shared interfaces, schemas, and config constants.
4. **Feature-based modularity**: Group related code by feature/domain (e.g., `features/auth/`, `features/checkout/`) rather than dumping 50 unrelated files into a single `components/` or `utils/` folder.
5. **No speculative bloat**: Write only what is needed now. Extract a shared helper only when logic is actually repeated or a module is clearly distinct—never over-abstract single-use code.

## Workflow When Building or Editing

1. **Plan the module tree first**: Before writing code for a new feature/app, outline the small files to create (e.g., page shell, sub-components, hook/service, types) instead of putting everything in one file.
2. **Scaffold small modules**: Create focused files with clear names (`PricingCard.tsx`, `useCheckout.ts`, `paymentService.ts`) and clean barrel/named exports where appropriate.
3. **Split before it grows**: If an existing file being edited is already large or will cross ~200 lines, extract the new piece into its own module/component/helper rather than appending to the monolith.
4. **Verify**: Check imports, types, and build/lint after splitting or adding modules.

For concrete folder layouts, line-count thresholds, and refactoring patterns across Web, Backend, and Mobile apps, see [patterns-and-limits.md](./references/patterns-and-limits.md).
