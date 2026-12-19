---
name: bookingpage-review
description: Perform an independent, read-only review of a specified PR and exact head.
disable-model-invocation: true
---
Review: $ARGUMENTS

Use a new session at the exact PR head, with base/head and a locally available diff or comparison artifacts. Do not modify files, branches, PR state or production. If evidence is missing, request it rather than guessing.

- Evaluate acceptance criteria, regressions, tenant authorization, inputs, errors, secrets, cost/side effects, dependency risk, migration and test gaps where applicable.
- If the owner requests the bookingpage-reviewer agent, use it for static inspection only; collect separate isolated CI/synthetic test evidence. Do not use the builder's conclusion as proof.
- Return severity, path/line, reproducible evidence, suggested fix and verified CI/test limits; conclude ready for human review or changes required. Never approve, merge or deploy automatically.
