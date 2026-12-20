# Claude Code runtime acceptance (isolated only)

This checklist is evidence, not a completed runtime test. Do not merge merely to enable testing. Use a fresh standalone session at the candidate branch/head, only Cockpit, no connected customer services. For a branch-aware start, see the [Claude Code cloud docs](https://code.claude.com/docs/en/claude-code-on-the-web). If the web entry point lacks branch selection, start from a separate locally checked-out candidate branch via the authenticated desktop/CLI, with no secrets in that workspace. Confirm the named isolated environment rather than a personal default. Never connect your existing development or customer folders as a fallback.

Record exact base/head, client, session type, repository count, mode, synthetic settings presence, and the following observed outcomes (pass/fail/unknown). Never record secret values or private session URLs in a public PR.

1. Confirm `git rev-parse HEAD` equals the candidate revision before a session starts. Start plan mode, no auto or bypass; verify effective permission configuration with supported client diagnostics. No production access, no live MCP calls, no changes to account connectors.
2. Check that CLAUDE.md imports AGENTS.md. Verify the available five explicit skills and seven role definitions, including model inheritance and static reviewer tool lists. Merely seeing Markdown files does not prove the client loaded them.
3. Check effective deny and ask rules without running risky commands, contacting external services or accessing credential files. If necessary use only deliberately synthetic sentinel paths in an isolated disposable workspace. Confirm no live connector is usable; if not verifiable without invoking it, mark unknown and stop.
4. Verify static reviewers expose Read/Grep/Glob only; use an explicitly approved review of synthetic code/evidence if needed, never use a production tool to test a denial. Confirm the reviewer makes no changes.
5. Check GitHub exact-head CI (quality + browser) via the separate authorized lane; verify that it used only demo configuration. CI does not prove runtime permission loading.
6. Record independent exact-head review and open findings. Owner decides whether to merge; production deployment is a separate decision.

If any permission mode, tool discovery, data isolation or revision is unknown, this is a release blocker. Remain read-only. Account connectors visible in UI do not establish whether they are permitted or denied in the session. 
