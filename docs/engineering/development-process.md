# Standard development process

## A. Intake and design
Every task begins with a GitHub issue or explicit brief: business goal, affected user, inputs/outputs, existing functionality that must remain, acceptance criteria, risk, and evidence required. For a customer deployment keep client data in the approved private system, not in this public repository.

## B. Branch and implementation
- Start from the latest reviewed main; use `feature/<scope>`, `fix/<scope>`, `docs/<scope>`, or `chore/<scope>`. Avoid two agents editing the same branch. Use isolated worktrees for parallel work.
- Commit convention: `feat(scope): ...`, `fix(scope): ...`, `test(scope): ...`, `docs(scope): ...`, `chore(scope): ...`. One logical change; no secrets or customer records in code.
- Use the repository's existing architecture and build commands. Add acceptance tests for changed behavior. Update documentation and example env names (no values).
- Release convention: semantic versioning after a baseline release is agreed; do not rename existing deployments or change public URLs. Record compatibility changes and screenshots/fixtures where relevant.

## C. Quality gate
`npm ci` -> `npm run check` (lint, types, unit/database/integration tests) -> demo build -> `npm run test:e2e` (desktop + mobile smoke).
CI runs with read-only repository token and synthetic demo configuration. No production credentials. GitHub Actions has two distinct jobs, Engineering quality and Browser regression. Both must pass before merge; review required for security, billing, tenant, migration, customer workflow, authentication and production configuration changes.

A PR is not ready if tests fail or weren't run without a documented, approved exception. The first CI installation is a bootstrap: verify both jobs, then configure branch protection to require their exact check names, disallow force pushes/deletion, and require pull requests. Do not enforce checks that have not yet reported; do not bypass failing checks. No app/Claude setup in this phase.

## D. Preview and review
Use an isolated Vercel preview with fake data. Review desktop/mobility and functional flows. If a preview is protected, use the authorized access path rather than modifying protection. Verify that production configuration and existing domains are unaffected. Review changed code independently where possible. If CI can't be performed, the PR remains draft or unmerged.

## E. Production release
1. Confirm all required CI jobs pass on the exact PR head and record review/owner approval.
2. For data changes, complete tested backup/restore and migration/cutover gates before deployment.
3. Squash merge approved branch into main (except where an alternative history is explicitly needed).
4. Create/verify Vercel production deployment matches the merged SHA; preserve existing domain.
5. Smoke: login gate, critical views and affected workflows; verify monitoring/errors, never submit real orders or external messages as a test.
6. Record release time, commit, target, checks, defects, and known-good rollback deployment. Roll back only approved scope; do not revert DB schema as a substitute for data recovery.

## Definition of done
- Acceptance criteria demonstrated; regression tests pass and evidence recorded.
- No new secret exposure, cross-tenant access, breaking URLs or unintended feature loss.
- Test and production environments isolated; relevant docs updated.
- Review/approval and rollback plan present; production health separately verified.
