---
name: bookingpage-plan
description: Define an isolated, scoped engineering task and its measurable acceptance criteria.
disable-model-invocation: true
---
Plan the task: $ARGUMENTS

1. Read AGENTS.md, the shared engineering process, relevant code and tests.
2. Identify repository, base SHA, existing PRs and owner; do not edit or switch another worker's branch.
3. Specify business outcome, affected users, requirements, explicitly excluded changes, dependencies, acceptance tests, risks and rollback.
4. Identify product core reuse, authorization and migration implications. Use synthetic fixtures only. State blockers and whether independent review is required.
5. Return the proposed plan and stop before implementation.
