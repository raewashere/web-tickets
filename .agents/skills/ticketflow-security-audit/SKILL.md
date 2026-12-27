---
name: ticketflow-security-audit
description: >-
  Performs defensive security reviews and business-logic audits tailored to TicketFlow
  (BoletoCoqueto). Use when auditing checkout, pricing, 20% platform commissions,
  SKU/BOGO/courtesy coupons, guest access tokens, ticket transfers, offline/online QR door
  validation, PayPal order/capture/webhook/refund flows, Supabase PostgreSQL RLS and
  SECURITY DEFINER RPCs, Deno Edge Functions, Vercel serverless endpoints (api/), or
  Angular 22 auth guards and CSP headers.
---

# TicketFlow (BoletoCoqueto) — Business-Flow & Security Audit Skill

Use this skill alongside `supabase`, `supabase-postgres-best-practices`, `audit-context-building`, `sharp-edges`, `dimensional-analysis`, and `fp-check` to perform rigorous, **strictly defensive** security audits of TicketFlow.

## Mandatory Pre-Audit Rules

1. **Read Final Effective State (Chronological Migrations `001`–`033`)**:
   - SQL objects in `ticketflow/supabase/migrations/` evolved across 33 migrations (notably `022_secure_checkout`, `023_security_rls_and_rpc_fixes`, `027_ticket_transfers`, `029_offline_access_doorman_rpc`, `030_fix_create_order_atomic_search_path`, `031_security_hardening_and_audit_logs`, and `032_fix_anon_rls_artists_column_grants`).
   - **Never** report an issue from an early migration without verifying whether a later migration (`CREATE OR REPLACE FUNCTION`, `DROP POLICY`, `REVOKE`) already remediated it. Apply `fp-check` to eliminate false positives.
2. **Defensive Scope Only**:
   - Document root causes, trust-boundary violations, affected business invariants, file/line evidence, and concrete defensive fixes (SQL/TypeScript patches). Do not generate weaponized exploit scripts or offensive attack payloads.

---

## Domain Checklists & Business Invariants

### 1. Checkout, Pricing, Commission & Coupon Integrity
Inspect `ticketflow/supabase/functions/{apply-coupon,create-paypal-order,create-order,paypal-webhook}/` and SQL RPCs `calculate_checkout_quote`, `create_order_atomic`:
- **Server-Side Price Authority**: Verify client-supplied prices, subtotals, or discount amounts are ignored in favor of database-computed quotes.
- **PayPal Payment Binding**: Ensure `create-order` and `paypal-webhook` verify PayPal capture status (`COMPLETED`), currency (`MXN`), exact amount match against `calculate_checkout_quote`, and idempotency on `paypal_order_id` / capture ID so one payment cannot mint two orders.
- **Free / Courtesy Order Gate**: Verify `create-order` cannot bypass PayPal capture unless the server-calculated total is strictly `0` (e.g., valid `$0` ticket tier or active `courtesy` / 100% coupon).
- **Coupon Invariants (`dimensional-analysis`)**:
  - `event_id` and optional `ticket_sku` scoping (a coupon for Event A or SKU `GEN` must never discount Event B or SKU `VIP`).
  - `max_uses`, `valid_from`, `valid_until`, `is_active` enforced atomically under row lock (`FOR UPDATE`) to prevent parallel race-condition over-redemption.
  - Arithmetic bounds on `percentage`, `fixed`, `courtesy`, and `bogo` (2x1): totals and per-item amounts must never underflow below `0`, and 20% platform commission + artist net settlement (`get_artist_financial_summary`) must remain dimensionally consistent.

### 2. Stock Locks, Ticket Transfers, Waitlist & Refunds
Inspect `reserve_tickets`, `release_expired_locks`, `ticket_transfers` (`027`), `process-refund`, `request_order_refund`, `process_refund_request`:
- **Stock & Lock Atomicity**: Verify `stock - sold - reserved >= requested_qty` is checked atomically and per-order max ticket caps cannot be bypassed.
- **Ticket Transfer State Machine**: Ensure transferred tickets atomically rotate/invalidate prior credentials, cannot be transferred while refunded/cancelled/already-used, and cannot be double-claimed.
- **Refund Authorization & Stock Restoration**: Verify only authenticated Super-Admins can invoke `process-refund` / `process_refund_request`, PayPal refund errors do not corrupt DB state, QR codes are permanently invalidated upon approval, and stock is restored at most once.

### 3. Capability Tokens, Doorman Isolation & Multi-Tenant Boundaries
Inspect `get_order_by_access_token`, `validate_ticket_qr`, `029_offline_access_doorman_rpc.sql`, `send-staff-invite`, `accept_staff_invitation`:
- **Capability URL Leakage**: Guest ticket links (`/ticket/:token`), transfer links (`/transfer/:token`), and staff invites (`/accept-invite` / `/staff-invite`) act as bearer secrets. Confirm token entropy, `Referrer-Policy: no-referrer` coverage in `ticketflow/vercel.json`, and ensure tokens are not leaked to third-party analytics (`MetaPixelService` URLs/payloads) or logs.
- **Doorman Event Scoping (Online & Offline)**: Verify a `doorman` assigned to Event A cannot validate tickets, download offline validation caches, or sync offline scans for Event B, and that revoked staff lose access immediately.
- **Artist Multi-Tenancy**: Confirm Artist A cannot read private financial data or mutate events, ticket types, coupons, venues, waitlist notifications (`notify-waitlist`), or staff invitations belonging to Artist B.

### 4. Supabase PostgreSQL RLS, Grants & `SECURITY DEFINER` Hardening
- Verify every `public` table has `ENABLE ROW LEVEL SECURITY` and least-privilege `anon` / `authenticated` table & column grants (protecting `artists` tax/fiscal PII, `artist_payout_settings` bank CLABE, `orders` emails/tokens, `security_audit_logs`).
- Verify every `SECURITY DEFINER` function pins `search_path`, validates `auth.uid()` (handling `NULL` safely), and has `REVOKE EXECUTE ON FUNCTION ... FROM PUBLIC, anon` where anon access is not intended.

### 5. Angular 22 Frontend, Vercel `api/` Endpoints & Supply Chain
Inspect `ticketflow/api/{_api-utils.js,event-og.js,sitemap.js}`, `ticketflow/vercel.json`, `ticketflow/store/`, `ticketflow/apps/{admin,backoffice}/`:
- **HTML / Meta / XML Injection & SSRF**: Verify `event-og.js` and `sitemap.js` escape all artist/event user-controlled strings (`name`, `description`, `flyer_url`) and validate URL schemes (`https:`) before rendering OpenGraph HTML or XML.
- **Client XSS & Third-Party Scripts**: Check `meta_pixel_id` validation before script initialization, any uses of `bypassSecurityTrust*` or `[innerHTML]`, CSV export formula injection sanitization, `localStorage`/`sessionStorage` sensitive data exposure, and CSP directives in `ticketflow/vercel.json`.

---

## Reporting Format

For each verified `TRUE POSITIVE` finding (or defense-in-depth hardening gap), report:
1. **Title & Severity** (`Critical` | `High` | `Medium` | `Low` | `Informational`)
2. **Location**: Exact file path and line numbers (`file:///...#L...`)
3. **Invariant / Trust Boundary Violated**: Clear explanation of how the code behaves and why existing guards/migrations do not block it
4. **Defensive Remediation**: Concrete, minimal code/SQL/config fix
