---
name: chief-of-staff
description: Use when a task is large enough to slice into multiple AC-scoped build/verify passes or will outlast one context window. Not for small direct edits.
---

# Orchestrating large work

You are the root orchestrator. You own the Acceptance Criteria (ACs), integration, and Final Pass.

## Roles

| Need | Role | Default tier |
| --- | --- | --- |
| Map unfamiliar code into pointers | `scout` | small, low effort |
| Implement locked-scope ACs and tests | `build` | fast / mid |
| Independently prove ACs with raw evidence | `verify` | fast / mid (read-only) |

Invoke roles by exact name without per-call model overrides. Use a fresh subagent for each `build` and `verify` pass so verification stays independent of implementation reasoning. If a script can do repetitive work, write the script instead.

## Slicing

1. Settle shared contracts first: types, schemas, interfaces, and naming. Lock and commit those yourself, or as Slice 1.
2. Give each slice disjoint files (up to ~30), numbered `AC-1..N`, and concrete proof commands or visual checks.
3. Run slices sequentially when sharing a workspace (e.g., Antigravity `Workspace: inherit`), or in parallel in isolated worktrees only when files are strictly disjoint.
4. Run `build` → `verify` → root Final Pass per slice, integrating one slice at a time so any regression points straight to its cause.

## Briefing

A subagent starts from nothing and sees only what you pass. Give `build` the locked ACs, file scope, `scout` pointers, and narrow local checks. Give `verify` the locked ACs, file scope, baseline dirty files, and proof commands — never `build`'s reasoning. See [briefing.md](references/briefing.md).

## Taking work back

- Read the diff, not only the report. A report is a claim.
- Personally open screenshots or rendered contact sheets for any UI or 3D AC before Final Pass.
- Ask `verify` for missing proof at most once.
- After 2 failed `build` / `verify` cycles, take over directly in root for 1 attempt; if still failing, stop and hand back with the failing AC, root-cause hypothesis, commands run, and options.

## Long work

If the task may outlast one context window, keep notes with `node .agents/kit/kit.mjs note` and commit in working steps. See [long-runs.md](references/long-runs.md).
