# Booking Core v0.1.0 — reusable domain layer

Scope: extract reusable scheduling decisions into `src/lib/product-cores/booking.ts`, using conventions observed in existing owned booking deployments (local business date, confirmed/completed blocking time, separate cancelled/no-show statuses, configurable service buffer). Source access from deployment inspection was limited to excerpts; this is a new generic implementation of the verified rules, not a byte-for-byte extraction or a certification of parity with every demo. Avoid customer identifiers, pricing, branding, URLs and provider credentials in this repository.

## Contract
- Services: stable ID, positive duration, configurable preparation/cleanup **after** service, authoritative integer minor-unit amount and currency (SRD/USD/JMD/EUR).
- Calendars: one business, resource and local business date; multiple non-overlapping windows, blocks/breaks, configurable slot increment. Paramaribo and Jamaica time zones are currently supported; do not silently accept DST zones. Overnight windows must be split by a future adapter and cross-midnight services are not supported.
- Availability: half-open ranges, including buffer. Confirmed and completed bookings occupy time; cancelled and no-show do not. A booking on another day or resource does not block this one. Unexpected foreign business records fail closed.
- Creation: pure decision with a validated request key, authoritative service price/duration and timezone snapshot. Identical request retry returns the existing booking, including its original price and current status. A changed request with the same key fails. ID uniqueness and slot availability checked within provided snapshot.
- Lifecycle: confirmed → completed/cancelled/no-show; repeat of identical terminal status is safe, reopening/other terminal transition rejected. Rescheduling is not yet implemented.
- Cockpit Template Studio calls the same lower-level availability algorithm, with its original fictitious zero-buffer example and unchanged visual layout.

## Persistence boundary — mandatory before a real pilot
This module accepts a **trusted** tenant-scoped calendar, service and booking snapshot. Browser input must be validated again server-side; a client-supplied business ID is not authorization. A future adapter must establish tenant membership/access, resolve resource/service from that tenant, enforce business rules (lead time, future only, service eligibility and booking limits), verify local wall time and atomically read/decide/write. Add DB-enforced unique (business, request key), resource/calendar collision exclusion with buffer, tenant-scoped foreign keys, RLS, terminal-status conditional update, and transactional idempotency for concurrent requests. Snapshot unit tests are not evidence of database-level concurrency or RLS. Persistence and any public booking submission remain disabled by design. No migration or production changes in this PR.

## Acceptance tests
Run `npm run check` and existing desktop/mobile browser regressions. Targeted suite covers availability across windows/blocks/buffers, resource/date separation, trusted price snapshot, idempotency and collision, cancellation/no-show/completion, malformed inputs and tenant mismatch, Paramaribo/Jamaica date boundaries. A production candidate also needs isolated adapter and concurrent DB integration tests, reschedule semantics, real mobile booking UI, tenant RLS/auth negative tests, provider and rollback gates.

## Next cores
Webshop: extract server-trusted variant price snapshots, inventory and fulfillment/payment state transitions from reviewed existing webshop behavior; then validate atomic inventory updates with DB adapter. Quotation: independent price rules and acceptance lifecycle. Admin and Automation follow, with explicit authorization, consent and dry-run gates. No live customer pilot until owner approval and all release gates.
