---
name: indian-website-legal-compliance
description: >-
  Pre-launch legal, data-privacy, consumer-protection, and Razorpay readiness
  compliance audit and implementation skill for Indian business websites. Use when
  the user is preparing a website for launch in India, wants a legal/DPDP/CCPA
  compliance check, needs policy pages (Privacy, Terms, Refund), cookie/form
  consent, dark-pattern removal, or Razorpay payment gateway approval pages.
---

# Indian Website Legal & Launch Compliance

Run a structured pre-launch compliance review and implementation pass for an Indian business website. This covers basic statutory hygiene (DPDP Act 2023, IT Act 2000 / SPDI Rules 2011, Consumer Protection Act 2019 / E-Commerce Rules 2020, CCPA Guidelines, Copyright Act 1957, WCAG alt text) and Razorpay activation requirements.

> **Disclaimer**: This workflow covers technical and content basics. It is not legal advice. Always recommend a qualified lawyer review policies before launch, especially for payment-enabled or data-collecting sites.

## Core Rules

1. **Never invent facts**: Never fabricate business names, addresses, phone numbers, emails, grievance officer details, pricing, refund terms, or customer reviews/testimonials. Use explicit `[PLACEHOLDER: ...]` markers wherever user input is missing.
2. **Two-phase approval gate**: Always complete **Phase 1 (Audit & Plan)** and present the full list of planned changes to the user before editing any files in **Phase 2**.
3. **Simple English**: Write all user-facing policy pages and consent notices in clear, plain English.
4. **Re-run trigger**: Remind the user to re-run this skill whenever a new form, payment integration, or third-party tracking script is added.

---

## Workflow

### Step 1: Collect Required Business Details

Before auditing or writing policies, check if the user has provided all six required details. If any are missing, ask for them (or mark them as `[PLACEHOLDER: ...]` in the audit plan if the user wants to fill them in later):

1. **Legal business name**
2. **Full business address**
3. **Support email and phone number**
4. **Grievance officer details** (name, designation, email, and phone number)
5. **What is sold and how customers pay** (products/services, payment methods/gateways)
6. **Real refund and cancellation terms**

### Step 2: Phase 1 — Read-Only Audit & Change Plan

Inspect the codebase thoroughly against the 16-point checklist in [legal-checklist.md](./references/legal-checklist.md) and the page/implementation specs in [policy-and-page-requirements.md](./references/policy-and-page-requirements.md).

Present a structured report to the user covering:

1. **Planned Changes List**: Every file to create or modify, grouped by category (Policy Pages, Data & Consent, Footer & Grievance Officer, Claims & Dark Patterns, Content & Accessibility, Razorpay Pages).
2. **Inventories**:
   - **Forms & Fields**: Every form found, its fields, and any unnecessary fields recommended for removal (DPDP data minimization).
   - **Cookies & Third-Party Scripts**: Every analytics tool, pixel, chat widget, embed, and third-party script, plus what data each sends out.
   - **Media & Assets**: Every image, video, icon set, and font, flagging any whose commercial license/copyright is unverified, plus images missing meaningful `alt` text.
   - **Suspicious Claims & Dark Patterns**: Unverified superlatives ("No. 1", "best", "100%", "guaranteed"), placeholder/AI-written reviews, fake countdown timers, fake scarcity ("only 2 left"), and drip pricing/hidden fees.
3. **Other Legal Risks**: Any industry-specific or Indian statutory risks spotted in the codebase.

**Stop and ask the user for approval before making edits.**

### Step 3: Phase 2 — Implement Approved Changes

After the user approves, implement the agreed changes following [policy-and-page-requirements.md](./references/policy-and-page-requirements.md):

1. Create/update **Privacy Policy**, **Terms and Conditions**, and **Refund and Cancellation Policy** pages.
2. Create/update **About Us**, **Contact Us**, and **Pricing** pages if missing (Razorpay requirement).
3. Implement **Cookie Consent Banner** with explicit **Accept** and **Reject** buttons, gating all non-essential trackers/analytics/pixels until after **Accept**.
4. Add an **unticked consent checkbox** on every form linking to the Privacy Policy, stating the purpose, and blocking submission unless ticked. Remove unnecessary form fields.
5. Add **legal business name**, **full address**, and links to all policy pages in the **site-wide footer**.
6. Add **Grievance Officer** details (name, designation, email, phone) to both the **Contact** page and **Privacy Policy**.
7. Remove fake/placeholder reviews, unsubstantiated claims, fake urgency timers/stock counters, and hidden charges; ensure full price (with taxes and fees) is visible before checkout.
8. Add meaningful `alt` text to images where missing, and flag/replace unlicensed media.

### Step 4: Verify & Deliver Final Checklist

1. Run the project's build/lint/type-check to ensure no broken routes, links, or syntax errors were introduced.
2. Output a final **16-item status table** marking every item from [legal-checklist.md](./references/legal-checklist.md) as one of:
   - `done`
   - `needs my input` (list exact `[PLACEHOLDER]` items remaining)
   - `needs a lawyer` (list items requiring legal sign-off)
