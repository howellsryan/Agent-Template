# Changelog

Versions of the agent kit in `kit/`.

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
