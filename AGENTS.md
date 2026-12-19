# Bookingpage.sr — engineering instructions

These rules apply to humans and any coding agent working in this repository. Project owner decisions and current task scope take precedence. This is the single shared source of engineering rules; do not duplicate it in tool-specific configurations.

## Workflow
1. Read the current code and relevant tests; identify affected flows and acceptance criteria before editing.
2. Start from current `main` on a feature/fix/docs/chore branch. Keep one scoped change per PR. Never force-push, bypass protection, silently merge or deploy production.
3. Preserve existing customer URLs, public API contracts, access controls and user workflows unless a change is explicitly agreed. No unrelated refactors.
4. Use `npm ci`, `npm run check`, `npm run test:e2e` and a demo build. Report actual results, skipped tests and any known defects. Do not present a green build as proof of all functional tests.
5. Open a PR with acceptance criteria, screenshots if UI changed, test evidence, risk notes and a rollback plan. Independent review for high-risk changes; explicit owner approval before production publication.
6. After production release verify commit, alias, app health and relevant critical paths. If a regression appears, document/triage and use approved rollback procedures.

## Technical standards
- Next.js App Router + strict TypeScript; use existing data repository and UI components. Pure business logic belongs in `src/lib` and tests belong in `tests/`.
- Use server-side validation for all writes. Money uses integer minor units plus currency; timestamps follow existing Paramaribo business-date rules. Avoid unnecessary dependencies.
- UI: mobile-first, accessible labels, keyboard support, clear empty/loading/error states; retain current design language. Test desktop and mobile widths before release.
- All customer and workspace data must be isolated by enforceable database authorization (RLS plus explicit ownership checks). Never trust browser-provided tenant IDs or UI-only restrictions.
- No secrets, customer records, production IDs, access links, logs with personal data or credentials in this public repository, PRs, fixtures or CI outputs. Use synthetic data and restricted server-side configuration.
- Production databases and storage must not be changed before a verified recoverable backup, migration plan, staging restore/test and owner approval. Use versioned forward migrations; no destructive/manual SQL without explicit review.
- Use only demo/isolated test systems in automated tests. Never send real customer messages, incur unapproved AI charges, mutate production databases or trigger live webhooks from tests.

Read `docs/engineering/development-process.md`, `docs/engineering/quality-security.md`, `docs/engineering/product-standards.md` and `docs/engineering/implementation-roadmap.md` for detailed procedures.
