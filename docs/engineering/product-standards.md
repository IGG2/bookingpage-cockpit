# Bookingpage product and infrastructure standard

## Canonical naming (new resources)
Repository `bookingpage-<product>-core`; Vercel customer deployment `bp-<product>-<customer-slug>`; preview/demo `bp-demo-<product>-<customer-slug>`; platform database environment `bp-platform-production` and `bp-platform-staging` (only when capacity and isolation allow). Lowercase kebab-case, unique stable slugs. Existing names/domains are legacy aliases: do not rename, remove or repoint without dependency review and approval. Repository-to-deployment mapping belongs in the private owner inventory, not this public repo.

## Shared stack
Next.js App Router + TypeScript, Tailwind and reusable UI; PostgreSQL/Supabase; server-side validation and auth; GitHub and Vercel; monitoring/error capture as enabled. Prefer existing code and compatible versions over forced upgrades. Track provider quotas, actual costs, ownership, classification (production/demo/internal/archive/unconfirmed) and migration status privately.

## Product contracts
| Core | Responsibilities | Mandatory tests |
|---|---|---|
| Booking | business config, services, scheduling, bookings, cancellation | overlap, tenant isolation, date/time and mobile |
| Webshop | catalog, products/variants, cart/order, delivery, stock, promotions | totals, stock conservation, auth and checkout |
| Quotation | intake, pricing rules, review, quotation and acceptance | validation, price bounds, acceptance/idempotency |
| Admin | account/roles, settings, reporting, media and audit | role and tenant boundaries, upload validation |
| Automation | provider adapters, outbox, consent/opt-out, retries and observability | dry-run, no duplicate outbound, failure behavior |

Business branding and pricing live in per-tenant configuration, not duplicated application code. Do not claim a fully functional template until tests pass. Extract shared contracts before changing existing customer deployments. Future product repos use the same quality gate and release checklist; keep production data segregated, use RLS, service-role credentials server-side only, approved staging and tested backup.

## Project registration (private owner inventory)
Record slug, customer/account owner, product, environment, status, repository, deployment, stable domain, database/schema, monitoring, dependency map, backup/rollback owner, billing and last health check. Never add business-sensitive inventory to this public repository. No automatic customer provisioning before end-to-end test and owner approval.
