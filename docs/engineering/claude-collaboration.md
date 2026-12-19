# Claude and ChatGPT/Codex collaboration

## Roles and ownership

| Role | Responsibility |
| --- | --- |
| Imardio | Product priorities, acceptance, authorizations and release decisions |
| ChatGPT/Codex | Implementation, integration, infrastructure coordination, verification or independent review |
| Claude Code | Implementation, design, difficult debugging or independent review |
| Claude chat | Requirements, proposals, planning, UX and business analysis; no autonomous production actions |

Either coding partner can build; the other can review in a separate session. A reviewer should not be the author. Assign one branch per builder and exchange only the exact PR/head, acceptance criteria and synthetic evidence in GitHub. AGENTS.md remains authoritative. Avoid simultaneous overlapping tasks; use separate worktrees when needed. 

## Claude Code setup

Open the Bookingpage engineering project with the authorized Cockpit repository. Start from a confirmed revision containing this configuration. The `CLAUDE.md` imports AGENTS.md; project skills and the optional restricted static reviewer are versioned alongside code. Invoke skills explicitly: `/bookingpage-plan`, `/bookingpage-build`, `/bookingpage-review`, `/bookingpage-handoff`. Use Sonnet for routine coding and Opus when architecture or a difficult review warrants it. Use `/memory`, `/doctor`, and `/permissions` where supported by the client to verify effective configuration; verify the chosen branch in the cloud UI. The static reviewer can read/search only and cannot execute tests. A separate isolated validation lane supplies test evidence.

Start in plan mode; do not enable bypass or unattended auto mode. Repo permission settings limit selected direct command/file accesses; they are not a comprehensive sandbox and may differ by client/settings scope. Do not rely on command matching to protect infrastructure. No live credentials, customer data, production MCP or deploy tokens in any Claude environment. No API keys, billing changes or scheduled agent workflows are required for this initial setup. Keep personal local settings out of Git.

### Safe environment baseline

Use a fresh isolated cloud environment with Cockpit only, limited network access for package dependencies, no network secrets, no real service integrations, and reviewed setup scripts. The following are synthetic settings, consistent with the GitHub quality gate:

```dotenv
CI=true
COCKPIT_DEMO=1
NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321
NEXT_PUBLIC_SUPABASE_ANON_KEY=demo
NEXT_TELEMETRY_DISABLED=1
```

Do not use an existing prospect-intake or customer environment as a substitute. Install dependencies per AGENTS.md only after inspecting manifests; verify no production credentials/integrations are present (names/presence only; never print secret values). Run the existing quality gate and browser suite in isolation. Stop on any network or permissions escalation. Cloud setup must be verified through an actual read-only session before using it for development.

## Handoff and gates

Use the shared development process and quality/security docs. For each task preserve goal, repository/base/head SHA, owner, changed paths, exact CI/test results, severity/findings, unresolved gates and rollback. The owner must approve the merge and separately authorize production. Existing draft PRs stay subject to their specific gates; this configuration does not authorize product-core migrations, WhatsApp activation or release.

## Efficiency

Use one short plan and one focused implementation session; keep durable decisions in GitHub rather than copying long chat histories. Review at the exact SHA before passing work back. Start a new thread for independent work. No automated billing/API/CI agent integration until explicitly approved, with scoped access and a budget.
