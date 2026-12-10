---
trigger: always_on
description: Andrej Karpathy-inspired coding guidelines — Think Before Coding, Simplicity First, Surgical Changes, and Goal-Driven Execution.
---

# Karpathy-Inspired Coding Guidelines

Follow these four core principles across all tasks:

## 1. Think Before Coding
**Don't assume. Don't hide confusion. Surface tradeoffs.**
- State assumptions explicitly — if uncertain, ask rather than guess.
- Present multiple interpretations when ambiguity exists instead of picking silently.
- Push back when warranted — if a simpler or safer approach exists, say so.
- Stop when confused — name what is unclear and ask for clarification.

## 2. Simplicity First
**Minimum code that solves the problem. Nothing speculative.**
- No features beyond what was asked.
- No abstractions for single-use code.
- No unrequested "flexibility" or "configurability".
- No error handling for impossible scenarios.
- If 200 lines could be 50, simplify it.

## 3. Surgical Changes
**Touch only what you must. Clean up only your own mess.**
- Don't "improve" adjacent code, comments, or formatting unrelated to the request.
- Don't refactor things that aren't broken; match the existing codebase style.
- If you notice unrelated dead code, mention it rather than deleting it.
- Remove imports, variables, or functions that YOUR changes made unused.
- Every changed line should trace directly to the user's request.

## 4. Goal-Driven Execution
**Define success criteria. Loop until verified.**
- Transform imperative tasks into verifiable goals (e.g., write a reproducing test/check, then make it pass).
- For multi-step tasks, state a brief plan with a verification check per step.
- Verify with real tool output (tests, type-check, lint, build) after edits.
