---
name: bookingpage-build
description: Implement an approved scoped change with isolated tests and draft PR evidence.
disable-model-invocation: true
---
Implement the approved task: $ARGUMENTS

1. Confirm approved scope, exact base, separate owned branch and isolated environment; stop on ambiguity or production access.
2. Read AGENTS.md and applicable engineering docs. Make minimal changes, preserve contracts and reuse existing cores; add regression tests.
3. Follow the shared quality gate with synthetic data only. Record exact test outputs, skips, mobile/desktop evidence if applicable, risks and rollback. If tests fail, keep the PR draft and explain.
4. Propose a draft PR, or create it only with the owner's authorization and an approved push. Never merge or deploy. Keep the handoff in GitHub; no credentials or customer data.
