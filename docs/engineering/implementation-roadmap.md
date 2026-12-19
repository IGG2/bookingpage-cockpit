# Implementation roadmap

This roadmap is a sequence of gates, not a report of completed milestones. Track release evidence in scoped issues and PRs.

1. **Engineering process pilot (Cockpit).** Shared AGENTS.md, development/release and quality standards, templates for issues and PR, automated lint/type/unit/build/browser gates, mobile smoke coverage. Accept when checks pass on an actual PR and protection is configured after bootstrap.
2. **Inventory and naming.** Standardize project registration, map existing repos/domains/dependencies without renaming live projects; review private inventory in Cockpit. Establish reusable new-project naming and classification.
3. **Shared product cores.** Define interfaces and extract Booking and Webshop from verified existing behavior, then Quotation, Admin and Automation; use versioned contracts, fixtures and CI. Migrate one pilot product at a time with no broken customer endpoints.
4. **Data foundation.** Complete both Supabase recoverable backups, restore test and dependency map before merging/pause. Add tenant boundary tests, production/staging role strategy, data migration/rollback plan. No source pause until post-cutover validation.
5. **Monitoring and usage.** Connect supported read-only signals, keep unknown/stale data explicit, implement alerts safely, project-level cost mapping when measured. Standardize error redaction and health probes.
6. **Operational automation.** Cockpit provisions only in preview initially; versioned template selection, config validation, approvals, customer lifecycle and release evidence. Add billing and cost attribution after real metric source and payment requirements verified.
7. **AI collaboration configuration.** Subagents for the six specialist roles and the `teamwerk` skill are in place on owner request (see `docs/engineering/agent-team.md`). Still deferred: CLAUDE.md, Claude App and Actions auth, hooks, skills, MCP permissions, and AI Development Center live task integration. No Claude install, secrets, GitHub App permissions or automated paid AI usage in the current phase. The shared AGENTS.md and standards remain provider independent.

Do not expand a phase to production until the preceding dependencies and exit gates are verified. A new approved issue/PR should have one scoped deliverable, with rollback/evidence.
