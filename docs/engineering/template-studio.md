# Template Studio — preview-first v0.1.0

Open **Uitvoering → Templates** in Cockpit. The catalog contains versioned development plans for Booking, Webshop and Quotation, with opt-in Admin Core and Automation Core work items. Each plan defines intake material, planned modules, acceptance tests, proposed new resource names and gated release steps. This is an initial planning and scenario layer, not three production-ready apps or live provider provisioning.

## Use
1. Register a project with the existing project form (choose a compatible service type; quotation maps to Website/Bestelpage until a future approved schema revision).
2. Choose a product template, enter display name, unique proposed slug, currency and planned add-ons. Timezone is America/Paramaribo. Demo/project name proposals are not availability checks.
3. Try the isolated browser example: booking conflicts, shop totals/stock and pending-payment status, or quotation estimate. All prices are illustrative in the selected currency; not live prices or exchange conversions. No persistent customer data, bookings, payment or outbound messages in these examples.
4. Download the JSON manifest (schema version 1, template version 0.1.0). The manifest is private project material; do not commit client details to a public repo.
5. Choose an existing compatible project and explicitly confirm adding missing tasks. Server recalculates the plan from validated inputs. New tasks use a stable key per project and task; the database upsert ignores conflicts. Changing options adds only new tasks; it never removes, resets or marks existing tasks complete. The general task import reserves the `tpl/` namespace. No project stage, URL or live configuration is changed.

## Safety and future stages
- Existing authenticated workspace repository and composite workspace/project foreign key plus RLS enforce isolation. Task batch insertion is one upsert; no database migration.
- No automatic GitHub repository creation, deployments, database provisioning, real automation or external messages. No Claude configuration.
- Prototype Booking does not yet include real staff calendars, cancellation or persistence; Webshop does not implement real checkout, hold expiry, payment provider or cancellation; Quotation does not issue or accept real quotes. Admin/Automation are plan add-ons, not operational services.
- Next acceptance: extract real shared product implementations from owner-verified source, separately test tenant/auth/storage/payment and data lifecycle; then generate isolated Vercel previews with approval and traceable release evidence. For provider provisioning require collision/usage checks, idempotency and rollback. Do not modify or migrate existing client endpoints without owner approval and verified recoverable backups where applicable.
