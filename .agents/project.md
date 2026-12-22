# Project profile

This repository is public. It is the source of the agent kit and a catalogue of outside resources.

## Commands

- `node --test tests/*.test.mjs` runs everything in a few seconds.
- `node scripts/release.mjs <major|minor|patch>` after changing anything in `kit/`; a test fails until you do.
- `node kit/runtime/kit.mjs sync --to .` installs the kit here. This repository uses its own kit, so do this after every release.

## Proof

- Runtime changes: a test that failed first. For hooks, also a real session in a throwaway repository, because payloads differ from what the documentation suggests: `claude -p "…" --output-format stream-json --verbose --include-hook-events`.
- Guidance changes: read the text as an agent with no other context, and say which observed failure it addresses.
- Catalogue changes: open every link.

## High-risk areas

- `kit/runtime/hook.mjs` and `lib/guard.mjs` run on every command in every repository that uses the kit. A false refusal stops work everywhere.
- `kit/runtime/kit.mjs` writes into other repositories. It must never overwrite a file it did not install without `--force`.
- `kit/block.md` is paid for in every session everywhere.
- Anything private. Never name or describe the repositories that use the kit, and never copy material from them.

## Where things live

- `kit/` is the source. `.agents/kit/`, `.agents/agents/`, `.agents/skills/` and `.claude/` are installed copies: never edit them here.
- `docs/design.md` has the reasons, `docs/research.md` the evidence. Change them together with the kit.
- `bespoke/catalog-review/checklist.md` is the review for catalogue changes.

## Delivery

Work on a branch and open a pull request against `main`. Consumers update from `main`, so merging is a release: bump the version and add to `CHANGELOG.md` in the same pull request.
