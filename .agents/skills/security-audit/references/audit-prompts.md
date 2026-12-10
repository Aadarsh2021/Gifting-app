# 30 Individual Security Audit Prompts

Reference for Phase 2 detection across all 30 vulnerability categories.

## 01. Broken Access Control
- **Risk**: Users may access restricted pages, APIs or administrative features without sufficient permissions.
- **Recommended Fix**: Server-side authorization
- **AI Audit Prompt**: Audit my entire application for broken access control. Review frontend routes, backend endpoints, middleware and administrative functionality. Ensure that authentication and authorization are enforced server-side. Implement deny-by-default access control and add regression tests for unauthorized requests.

## 02. IDOR / BOLA
- **Risk**: Users may access resources belonging to other accounts by modifying resource identifiers.
- **Recommended Fix**: Resource ownership validation
- **AI Audit Prompt**: Review all endpoints that accept user IDs, order IDs, document IDs or other resource identifiers. Ensure that every request validates resource ownership and access permissions. Implement object-level authorization and add cross-account isolation tests.

## 03. Exposed API Keys
- **Risk**: Secret API keys may be exposed through frontend code, browser bundles or network requests.
- **Recommended Fix**: Backend secret management
- **AI Audit Prompt**: Scan my frontend, backend, configuration files and production build for exposed API keys and credentials. Distinguish public configuration keys from confidential secrets. Move confidential credentials to secure backend services, recommend rotation of exposed keys and prevent future leakage.

## 04. Price Manipulation
- **Risk**: Client-controlled prices may allow unauthorized changes to product prices or checkout totals.
- **Recommended Fix**: Server-side price calculation
- **AI Audit Prompt**: Audit the complete checkout and pricing workflow. Ensure that product prices, taxes, discounts and final totals are calculated using trusted server-side data. Reject unauthorized pricing changes and add automated tests for transaction integrity.

## 05. Negative Quantity Exploit
- **Risk**: Invalid quantities may manipulate inventory, order totals or refunds.
- **Recommended Fix**: Strict input validation
- **AI Audit Prompt**: Review all cart, checkout, inventory and refund endpoints. Implement strict server-side validation for quantities, ensuring that purchase quantities are positive integers within permitted limits. Add appropriate database constraints and boundary-value tests.

## 06. Fake Payment
- **Risk**: An application may mark orders as paid without receiving verified payment.
- **Recommended Fix**: Server-side payment verification
- **AI Audit Prompt**: Audit my payment integration. Ensure that payment status is verified directly with the payment provider on the backend. Validate webhook signatures, transaction amounts, currencies and order identifiers. Implement idempotency and prevent order fulfillment until payment is confirmed.

## 07. Coupon & Reward Abuse
- **Risk**: Users may redeem coupons, referral bonuses or rewards beyond their intended limits.
- **Recommended Fix**: Atomic redemption and usage limits
- **AI Audit Prompt**: Review coupon, referral, loyalty and reward redemption workflows. Implement atomic database transactions, redemption limits, expiration checks and uniqueness constraints. Ensure concurrent requests cannot cause duplicate redemptions.

## 08. Privilege Escalation
- **Risk**: Ordinary users may obtain administrative privileges through insecure role management.
- **Recommended Fix**: Server-controlled role assignment
- **AI Audit Prompt**: Audit registration, profile updates, role management and administrative endpoints. Ensure roles and permissions are assigned exclusively through trusted server-side logic. Prevent unauthorized modification of privileged fields and implement role-based authorization tests.

## 09. Authentication & OTP Bypass
- **Risk**: Weak authentication controls may allow unauthorized account access.
- **Recommended Fix**: Rate limits and single-use OTPs
- **AI Audit Prompt**: Review login, registration, OTP verification, two-factor authentication and account recovery. Implement secure attempt limits, short OTP expiration, single-use verification, secure session handling and replay protection. Add authentication regression tests.

## 10. Prompt Injection
- **Risk**: An AI-powered application may be manipulated into exposing information or performing unauthorized actions.
- **Recommended Fix**: Restricted AI tool permissions
- **AI Audit Prompt**: Audit all AI integrations, system instructions, retrieved documents, tool calls and user inputs. Treat external content as untrusted data. Enforce least-privilege tool permissions, independent authorization, structured output validation and explicit confirmation for sensitive operations.

## 11. Cross-Site Scripting (XSS)
- **Risk**: Untrusted content may execute malicious JavaScript in another user's browser.
- **Recommended Fix**: Output encoding and CSP
- **AI Audit Prompt**: Review all user-generated content, HTML rendering, DOM operations and dynamic templates for reflected, stored and DOM-based XSS risks. Implement context-aware output encoding, safe rendering, appropriate HTML sanitization and a restrictive Content Security Policy.

## 12. Malicious File Upload
- **Risk**: Unsafe uploads may expose users or servers to malicious content.
- **Recommended Fix**: File validation and isolated storage
- **AI Audit Prompt**: Audit all file upload and download functionality. Validate file signatures, allowed formats, file sizes and filenames on the server. Store uploads in isolated, non-executable storage. Implement access controls and malware scanning where appropriate.

## 13. Environment Variable Exposure
- **Risk**: Sensitive credentials may be exposed through Git repositories, logs or build artifacts.
- **Recommended Fix**: Secret scanning and rotation
- **AI Audit Prompt**: Review environment files, Git history, configuration files, CI/CD pipelines, logs and deployment artifacts for exposed secrets. Configure secret scanning and secure environment management. Recommend immediate rotation of any compromised credentials without displaying their values.

## 14. SQL / NoSQL Injection
- **Risk**: Unsafe database queries may allow unauthorized access or modification of records.
- **Recommended Fix**: Parameterized queries
- **AI Audit Prompt**: Audit all database queries, ORM operations, filters and user-controlled search parameters. Replace unsafe query construction with parameterized queries or safe ORM methods. Enforce strict input schemas, restrict database privileges and add injection-prevention regression tests.

## 15. JWT Vulnerabilities
- **Risk**: Improper token verification may allow unauthorized authentication.
- **Recommended Fix**: Signature and claims verification
- **AI Audit Prompt**: Review JWT generation, signing, verification, expiration and refresh workflows. Enforce an explicit allowlist of trusted signing algorithms. Validate signatures, issuer, audience, expiration and token purpose. Implement secure key management and refresh-token rotation where appropriate.

## 16. Rate Limit Bypass & Denial of Service
- **Risk**: Excessive requests may exhaust application resources and cause downtime.
- **Recommended Fix**: Distributed rate limiting
- **AI Audit Prompt**: Audit API rate limiting, reverse proxy configuration, request processing and resource consumption. Implement distributed rate limits, trusted proxy configuration, request size restrictions, timeouts and concurrency limits. Review HTTP/2 infrastructure and ensure relevant security patches are installed.

## 17. Row-Level Security (RLS) Bypass
- **Risk**: Incorrect database policies may expose private records belonging to other users.
- **Recommended Fix**: Secure RLS policies
- **AI Audit Prompt**: Review database RLS policies, views, functions, storage permissions and privileged service accounts. Ensure users can access only authorized records. Verify that views and database functions preserve intended access restrictions. Add cross-user and cross-tenant isolation tests.

## 18. Predictable Security Tokens
- **Risk**: Insecure random number generation may produce predictable authentication or recovery tokens.
- **Recommended Fix**: Secure random generators
- **AI Audit Prompt**: Audit all session identifiers, password reset tokens, verification codes and security-sensitive random values. Replace non-cryptographic random generators with cryptographically secure alternatives. Enforce sufficient entropy, expiration, secure storage and single-use behavior where required.

## 19. Cross-Site Request Forgery (CSRF)
- **Risk**: A malicious website may trigger unauthorized actions using an authenticated user's session.
- **Recommended Fix**: CSRF protection
- **AI Audit Prompt**: Audit all state-changing endpoints for CSRF vulnerabilities. Implement appropriate CSRF tokens, secure SameSite cookie settings and origin validation. Ensure GET requests do not perform sensitive state-changing operations.

## 20. CORS Misconfiguration
- **Risk**: Untrusted websites may gain unauthorized access to application responses.
- **Recommended Fix**: Trusted origin allowlist
- **AI Audit Prompt**: Review CORS configuration across all APIs and environments. Replace unnecessarily permissive policies with explicit trusted-origin allowlists. Restrict allowed methods, headers and credentialed requests according to application requirements.

## 21. Server-Side Request Forgery (SSRF)
- **Risk**: User-controlled URLs may cause servers to access unauthorized internal resources.
- **Recommended Fix**: Outbound request restrictions
- **AI Audit Prompt**: Review all URL fetching, webhook, image proxy, import and external integration functionality. Implement destination validation, outbound network restrictions and safe redirect handling. Prevent unauthorized access to internal services and cloud metadata endpoints.

## 22. Insecure Session Management
- **Risk**: Weak session handling may expose accounts to session theft or unauthorized reuse.
- **Recommended Fix**: Secure cookies and session rotation
- **AI Audit Prompt**: Audit session creation, storage, expiration, logout and invalidation. Implement Secure, HttpOnly and appropriate SameSite cookie attributes. Rotate session identifiers after authentication or privilege changes and invalidate sessions when required.

## 23. OAuth / SSO Vulnerabilities
- **Risk**: Improper third-party authentication validation may result in account takeover.
- **Recommended Fix**: Secure OAuth and SSO validation
- **AI Audit Prompt**: Review all Google, Microsoft, GitHub, OAuth, OpenID Connect and SAML integrations where applicable. Validate identity-provider responses, issuer, audience, redirect URIs, signatures, state and nonce. Implement PKCE where applicable and secure account-linking procedures.

## 24. Prototype Pollution
- **Risk**: Unsafe JavaScript object manipulation may modify application behavior or security controls.
- **Recommended Fix**: Safe object handling
- **AI Audit Prompt**: Audit object merging, recursive assignment, configuration parsing and user-controlled object properties. Implement strict object schemas, safe merge operations and protected property handling. Review dependencies for known prototype pollution vulnerabilities.

## 25. Regular Expression Denial of Service (ReDoS)
- **Risk**: Inefficient regular expressions may consume excessive processing resources.
- **Recommended Fix**: Safe regular expressions
- **AI Audit Prompt**: Review regular expressions used in validation, search, parsing and request processing. Identify potentially excessive computational complexity. Replace unsafe patterns with bounded alternatives and implement input-length restrictions and execution safeguards.

## 26. WebSocket Hijacking
- **Risk**: Unauthorized clients may access private real-time communication channels.
- **Recommended Fix**: Origin and session validation
- **AI Audit Prompt**: Audit WebSocket connections, authentication, subscriptions and message handlers. Validate trusted origins, authenticate connections and enforce authorization for individual channels and messages. Implement connection limits, message validation and session expiration.

## 27. Server-Side Template Injection (SSTI)
- **Risk**: Unsafe template rendering may expose sensitive information or allow unauthorized execution.
- **Recommended Fix**: Safe template rendering
- **AI Audit Prompt**: Review all server-side templates, dynamic rendering and email generation functionality. Ensure user-controlled content is treated as data rather than executable template expressions. Enable appropriate escaping and restrict template capabilities.

## 28. Dependency Vulnerabilities
- **Risk**: Outdated or compromised third-party packages may introduce security vulnerabilities.
- **Recommended Fix**: Dependency scanning and updates
- **AI Audit Prompt**: Audit all direct and transitive dependencies, package manifests and lockfiles. Identify known security vulnerabilities and unsupported packages. Recommend compatible patched versions, remove unnecessary dependencies and configure automated dependency security scanning.

## 29. Mass Assignment
- **Risk**: Users may modify protected fields that should only be controlled by the backend.
- **Recommended Fix**: Explicit field allowlists
- **AI Audit Prompt**: Review all create and update endpoints for unrestricted assignment of request data to database models. Implement explicit field allowlists and strict request schemas. Protect administrative roles, account balances, payment status, ownership and other sensitive fields.

## 30. Security Misconfiguration
- **Risk**: Incorrect production settings may expose sensitive information or internal functionality.
- **Recommended Fix**: Production security hardening
- **AI Audit Prompt**: Audit production configuration, HTTP security headers, debug settings, database permissions, cloud storage, administrative endpoints and error handling. Disable unnecessary services, enforce HTTPS, apply least-privilege permissions and prevent sensitive information from appearing in error responses.
