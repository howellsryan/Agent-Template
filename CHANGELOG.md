# Changelog

Versions of the agent kit in `kit/`.

## 3.0.0

AC-driven root orchestrator workflow and full Antigravity hooks parity.

- Simplified to three roles: `scout`, `build`, and `verify` (removed `reviewer`, `advisor`, `builder`, `verifier`).
- Root orchestrator owns Acceptance Criteria (`AC-1..N`), file scope, domain-level decisions, and Final Pass, driving a bounded `build` ↔ `verify` loop (with direct fast-path for small edits and Q&A).
- Antigravity subagents pin `build` and `verify` to `flash` (and `scout` to `flash_lite`) instead of inheriting the root orchestrator model; Claude Code pins `build` and `verify` to `sonnet` (and `scout` to `haiku`).
- Full Antigravity lifecycle hooks parity: `kit.mjs` installs and checks `.agents/hooks.json`, and `hook.mjs` speaks both Claude Code and Antigravity hook schemas.
- Clarified `gate.mjs full` on the committed tree before PR creation so the `HEAD^{tree}` receipt always matches.

## 2.1.0

- Installed copies are marked as generated in `.gitattributes`, so GitHub collapses them in a review. The lock file stays visible.
- `kit.mjs update --force` restores a damaged install even when the version is current.

## 2.0.0

A new way of working and a new way to install it.

- The main agent is a chief of staff that chooses its own route, within fixed guardrails. The fixed delivery loop is gone.
- Five roles with models and turn limits: `scout`, `builder`, `reviewer`, `verifier`, `advisor`.
- New skill: `chief-of-staff`. Rewritten: `plan-gate`, `memory-hygiene`. Now first-party: `systematic-debugging`, `verification-before-completion`, `no-comments`, `ruthless-editor`. Removed: `delivery-loop`, `scope-fence`.
- A gate that remembers what passed, reads the diff for loosened checks, and ends failing loops.
- Claude Code hooks for hard-to-undo commands, repeated failures and unverified finishes.
- Files are committed to each repository with a lock and an offline check. The plugin marketplaces and the pinned installer are gone.
