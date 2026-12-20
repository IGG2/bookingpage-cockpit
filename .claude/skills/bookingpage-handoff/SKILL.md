---
name: bookingpage-handoff
description: Summarize a task for the other coding partner without sharing secrets or customer data.
disable-model-invocation: true
---
Prepare a Dutch handoff: $ARGUMENTS

Use this format:
- Goal and acceptance criteria
- Repository, branch, base SHA, head SHA, PR link/status
- Owner, work completed and changed paths
- Exact tests/CI results (distinguish run, not run and failed)
- Findings, risks and remaining gates
- Rollback plan and next responsible person/agent

Do not invent results, expose credentials or customer information, change PR state, merge or release.
