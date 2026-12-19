# Quality and security standard

## Required checks
| Gate | Evidence | Environment |
| --- | --- | --- |
| Deterministic dependencies | npm ci and tracked lock file | CI |
| Static quality | npm run lint and npm run typecheck | CI |
| Business logic, validation, integration contracts | npm test | synthetic fixtures |
| DB migration and workspace isolation | existing PGlite migration tests; add negative cases when changing authorization | isolated PostgreSQL-compatible test |
| Application build | npm run build (demo variables only) | CI |
| Desktop regression | npm run test:e2e -- --project=chromium | local demo |
| Mobile regression | npm run test:e2e -- --project=mobile-chromium | local demo |
| Actual production auth, provider config and monitoring | approved smoke checks, not automated with production keys | after release |

CI uses Node 26.x to match the existing Vercel project setting. Local development additionally supported on Node 24; verify exact versions in CI before declaring full parity. Install Chromium with `npx playwright install --with-deps chromium` in CI; on a desktop follow Playwright setup guidance. CI does not use a Vercel or Supabase production service role.

## Test matrix by product
- Booking: service selection, availability, duplicate/timezone checks, booking lifecycle, cancellations, tenant visibility.
- Commerce: catalog/variants, cart, checkout, stock conservation, order status, price/discount validation, payment-reference handling, admin rights.
- Quotation: intake, input bounds, price approval, acceptance, attachments, conversion and status transitions.
- Shared admin: signed-in/anonymous role boundaries, workspace isolation, audit events, safe uploads, responsive UI, keyboard navigation.
- Automation: dry-run, idempotency, duplicate/rate-limit behavior, failure/retry policy, opt-out and explicit outbound permissions.

## Data and access policy
- Separate testing from production with fictional datasets and no live provider credentials. In browser tests never contact live booking, WhatsApp, email, OpenAI or payment providers.
- All writes validated server-side; tenant/workspace membership enforced in server and database, not inferred from user-controlled input.
- Public/publishable keys only client-side; private keys, service roles, customer data and account metadata never in GitHub/CI output. Configure restricted server-side secrets and redact logs.
- Migrations reversible through tested recovery, explicit impact review and safe cutover. Backup and restore drills are a separate required control. The application-data checkpoint alone is not a full recovery backup.
- Monitoring starts with availability and sanitized error events; only approved test incidents. No automatic production fix, mass communication, customer data export or unapproved spend.

## Review severity
Critical (security/data integrity/regression) blocks release. High-impact findings block until fixed or explicitly accepted by the product owner with compensating control. Medium/low findings are tracked separately. AI review is advisory; repeatable tests and real evidence are decisive.
