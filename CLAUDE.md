# Claude Code — Bookingpage.sr

@AGENTS.md

Use the shared engineering instructions above as the single source of truth. For role allocation, release gates and evidence format, see `docs/engineering/claude-collaboration.md`.

Claude-specific workflow:
- Use a standalone one-repository Claude Code session, not a multi-repository project thread, for code work; project coordination is planning/handoff only. Confirm the isolated environment, task owner, base/head and acceptance criteria before edits. Start in plan mode; wait for approval to implement when the task or tools require it.
- For one task use one owned branch. Do not edit another worker's branch or merge/deploy. Stop if the task needs real customer data, production access or an integration with secrets.
- Use the explicit commands `/bookingpage-plan`, `/bookingpage-build`, `/bookingpage-review`, and `/bookingpage-handoff`. `/teamwerk` is opt-in for explicitly authorized specialist delegation only (see `docs/engineering/agent-team.md`). For an independent review, start a new session at the exact proposed revision; the optional bookingpage-reviewer agent is limited to static inspection.
- Prefer Sonnet for routine development; choose Opus for complex architecture or sensitive reviews. Summarize decisions and evidence in Dutch. Do not mistake tool permissions or demo mode for an infrastructure security boundary. Cockpit sessions are code-only: no MCP connectors, even if listed in account UI. Verify effective permission mode and tool availability before implementing; if the client is running in auto/bypass or exposes live connectors despite the repository rules, stop before development.
