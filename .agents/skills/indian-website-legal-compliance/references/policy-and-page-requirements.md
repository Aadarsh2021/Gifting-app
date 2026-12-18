# Policy & Implementation Specifications

Use these specifications when drafting or updating pages and UI components in Phase 2. Write all copy in **simple, clear English** and use `[PLACEHOLDER: ...]` for any missing business input.

---

## 1. Privacy Policy Page

Must include these sections:

1. **Who We Are**: Legal business name, full address, support email and phone.
2. **Data We Collect**: List only the fields actually collected across forms, orders, and cookies/trackers.
3. **Why We Collect It**: Specific purpose for each category (e.g., fulfilling orders, answering inquiries, improving site performance).
4. **Who We Share It With**: Exact third-party services discovered in the codebase (e.g., Razorpay/payment processors, hosting, analytics, chat widgets, embedded maps/videos) and what data each receives.
5. **Cookies & Trackers**: Table or list of essential vs. non-essential cookies/scripts, stating that non-essential trackers only run after consent.
6. **Data Retention**: How long data is kept (use `[PLACEHOLDER: Retention period, e.g., X years or as required by tax/accounting law]` if not provided).
7. **Your Rights (DPDP Act 2023)**: How users can request access, correction, updating, or deletion/erasure of their personal data, or withdraw consent, by contacting the support email or Grievance Officer.
8. **Grievance Officer**: Name, designation, email, and phone number, with acknowledgement within 48 hours and resolution within 1 month.
9. **Last Updated Date**.

---

## 2. Terms and Conditions Page

Must include:

1. **Acceptance of Terms**: Legal business name and website URL.
2. **Products / Services**: Accurate description of what is sold (from user's details).
3. **Pricing & Payments**: Currency, GST/taxes disclosure, and supported payment methods (e.g., Razorpay).
4. **User Obligations**: Acceptable use, accurate information, prohibited misuse.
5. **Intellectual Property**: Ownership of site content/trademarks.
6. **Limitation of Liability**: Standard plain-English liability limits (mark for lawyer review).
7. **Governing Law & Jurisdiction**: Laws of India; courts of `[PLACEHOLDER: City, State]` (mark for lawyer review).
8. **Contact Details**: Support email, phone, and address.

---

## 3. Refund and Cancellation Policy Page

Must reflect the **user's actual terms** (never copy generic templates that contradict operations):

1. **Cancellation Window & Process**: When and how a customer can cancel an order/service.
2. **Refund Eligibility**: Exact conditions under which refunds are issued (or clearly state if non-refundable, e.g., digital/custom services, if true).
3. **Refund Timeline & Method**: How many business days it takes to process and credit back to the original payment method.
4. **Contact for Refunds**: Support email and phone number.

---

## 4. Razorpay Must-Have Pages

Ensure all six pages are live, accessible from navigation/footer, and consistent:

- **About Us**: What the business does, who runs it (legal business name), and mission — using only verified facts.
- **Contact Us**: Legal business name, full address, support email, support phone, contact form (with unticked consent checkbox), and **Grievance Officer** block (name, designation, email, phone).
- **Pricing**: Clear pricing for products/services, including taxes/GST and any fees upfront (no hidden checkout charges).
- **Terms and Conditions**
- **Privacy Policy**
- **Refund and Cancellation Policy**

---

## 5. Cookie Consent Banner Implementation

- **Buttons**: Display equally clear **Accept** and **Reject** buttons on first visit (no dark-pattern pre-selection or buried reject link).
- **Script Gating**:
  - Store choice in `localStorage` or a strictly necessary consent cookie.
  - Only inject/initialize analytics (GA4, Meta Pixel, Hotjar, Clarity, etc.) **after** the user explicitly clicks **Accept**.
  - On **Reject** (or before any choice), do not load non-essential scripts or fire tracking events.
- **Manage Preference**: Provide a footer link (e.g., "Cookie Settings") so users can withdraw or change consent later.

---

## 6. Form Consent & Data Minimization

- **Unticked Checkbox**:
  - Default state: `checked={false}` (never pre-ticked).
  - Label: e.g., *"I agree to the [Privacy Policy](/privacy-policy) and consent to [Business Name] using my details to [specific purpose, e.g., respond to my inquiry]."*
  - Validation: `required` + JS/form-handler guard preventing submission unless checked.
- **Field Audit**:
  - Keep only fields strictly required for that form's purpose.
  - Remove speculative fields (e.g., date of birth, company size, alternate phone, or address on a simple contact/newsletter form).

---

## 7. Site-Wide Footer

Every page must render a footer containing:

- **Legal Business Name**
- **Full Business Address**
- **Support Email & Phone**
- **Links**: About Us, Contact Us, Pricing, Privacy Policy, Terms & Conditions, Refund & Cancellation Policy (and Cookie Settings if applicable).
