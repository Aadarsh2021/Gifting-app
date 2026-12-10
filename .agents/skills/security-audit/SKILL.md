---
name: security-audit
description: >-
  Perform a comprehensive 30-point defensive security audit, remediation plan,
  and 15-point pre-deployment security checklist on any codebase (Next.js,
  React, Node.js, MERN, Python, Supabase, PostgreSQL, Firebase, MongoDB).
  Use when the user asks for a security audit, vulnerability scan, pre-deploy
  security check, or mentions the 30 security audit categories.
---

# 30-Point Security Audit Workflow

Use this structured 6-phase workflow whenever auditing an authorized codebase. Do not modify code or deploy changes until the user approves the remediation plan.

## Core Rules
- Do not fabricate vulnerabilities or claim untested features are secure.
- Mark irrelevant checks as `Not Applicable` and unchecked items as `Unverified`.
- Never expose real credential or secret values in reports or responses.
- Never run destructive or load tests against production.
- Preserve existing UI, UX, and business logic unless security requires a change.

---

## 6-Phase Audit Procedure

### Phase 1: Architecture Analysis
- Map the frontend, backend/API routes, middleware, database/RLS, auth/sessions, payment flows, file uploads, AI integrations, environment handling, dependencies, and deployment config.
- Identify all trust boundaries (untrusted client input, authenticated user, admin, webhook/external provider, internal service).

### Phase 2: Vulnerability Detection
Audit all **30 security categories** (see [references/audit-prompts.md](./references/audit-prompts.md) for the exact per-category risk and audit prompt):
1. Broken Access Control · 2. IDOR / BOLA · 3. Exposed API Keys · 4. Price Manipulation · 5. Negative Quantity Exploit · 6. Fake Payment · 7. Coupon & Reward Abuse · 8. Privilege Escalation · 9. Authentication & OTP Bypass · 10. Prompt Injection · 11. Cross-Site Scripting (XSS) · 12. Malicious File Upload · 13. Environment Variable Exposure · 14. SQL / NoSQL Injection · 15. JWT Vulnerabilities · 16. Rate Limit Bypass & DoS · 17. Row-Level Security (RLS) Bypass · 18. Predictable Security Tokens · 19. Cross-Site Request Forgery (CSRF) · 20. CORS Misconfiguration · 21. Server-Side Request Forgery (SSRF) · 22. Insecure Session Management · 23. OAuth / SSO Vulnerabilities · 24. Prototype Pollution · 25. Regular Expression DoS (ReDoS) · 26. WebSocket Hijacking · 27. Server-Side Template Injection (SSTI) · 28. Dependency Vulnerabilities · 29. Mass Assignment · 30. Security Misconfiguration.

Document every finding using the **Report Format** below.

### Phase 3: Remediation Planning
- Present the prioritized remediation plan (`Critical` → `High` → `Medium` → `Low`) to the user **before** editing code, and wait for approval.

### Phase 4: Security Implementation
- After approval, implement clean, minimal fixes without hardcoding secrets, weakening auth, or breaking existing UI/UX.

### Phase 5: Security Testing
- Run typechecks, unit/regression tests, and dependency checks (`npm audit` / test suite) in a local or staging environment only.

### Phase 6: Final Security Report
- Deliver the complete report with findings, fixes, modified files, test results, remaining risks, deployment recommendations, and the completed **15-Point Pre-Deployment Checklist**.

---

## Security Audit Report Format

For each finding, include these 9 fields:

| Field | Required Information |
| :--- | :--- |
| **Vulnerability** | Name of the identified security issue |
| **Severity** | `Critical`, `High`, `Medium`, or `Low` |
| **Affected File** | Exact file path and line number(s) |
| **Description** | Explanation of the vulnerability |
| **Evidence** | Code or configuration supporting the finding |
| **Impact** | Potential consequences |
| **Recommended Fix** | Proposed security solution |
| **Test Result** | Verification and regression test results |
| **Status** | `Fixed`, `Pending`, `Not Applicable`, or `Unverified` |

---

## 15-Point Pre-Deployment Security Checklist

Verify and score (`X of 15 completed`) before production release:
1. All API endpoints have appropriate authorization.
2. Resource ownership is validated.
3. No confidential API keys are exposed.
4. Prices and payments are verified server-side.
5. Authentication and OTP systems are secured.
6. User inputs are validated on the backend.
7. Database queries are protected against injection.
8. File uploads are securely handled.
9. JWT and session security is implemented.
10. Rate limiting and resource protection are enabled.
11. Database access policies (RLS/RBAC) are verified.
12. AI tools have restricted permissions.
13. Dependencies are scanned for vulnerabilities.
14. Production configurations are hardened.
15. Security regression tests have passed.
