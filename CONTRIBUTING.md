# Contributing

There are two kinds of change here: to the agent kit, which other repositories install, and to the catalogue, which only links.

## Changing the kit

1. Start from a failure that happened, not from an idea that sounds sensible. Say which one in the pull request.
2. Choose the strongest form that fits: a check in the gate or a hook first, then a skill, and the always-on block last. Remove something when you add something.
3. Change the source in `kit/`. For runtime code, write the failing test first. For hooks, also try a real session (see `.agents/project.md`).
4. Update `docs/design.md` if the reasoning changed, and `docs/research.md` if the evidence did.
5. Release: `node scripts/release.mjs patch` for wording and fixes, `minor` for new behaviour, `major` when a repository has to change something by hand. Then `node kit/runtime/kit.mjs sync --to .` and add to `CHANGELOG.md`.
6. Run `node .agents/kit/gate.mjs full`.

Merging to `main` publishes the version: `kit.mjs update` installs from there.

### Adding a third-party skill

Prefer a catalogue card. Vendor a skill into its own pack only when several repositories need it offline, its licence allows it, and it is copied unchanged with its licence and a line in the pack's `NOTICE.md`. Read it first as untrusted text.

## Adding an external resource

External resources belong under `catalog/` and remain **pointer-only**.

Before adding one:

1. Verify the canonical upstream repository or skill path exists.
2. Confirm it is actually a reusable skill, skill library, rule/helper collection, standard, or discovery tool — not just a search-result coincidence.
3. Prefer the original upstream over forks, mirrors, reposts, and downstream copies.
4. Read enough of the upstream README/content to classify it accurately.
5. Check the upstream licence before recommending copying/installing it.

Do not copy third-party `SKILL.md` bodies, scripts, datasets, reference folders, rules, or licence files into `catalog/`.

### Individual skill card

Use a functional folder when a specific skill is useful enough to bookmark directly. Keep the card short:

```md
# skill-name

**What it does:** one practical summary.

**Source:** canonical upstream GitHub path.

**Get the latest:** current upstream install/fetch guidance when known.

**Notes:** optional upstream-only detail.
```

### Source repository card

Use `catalog/sources/` for larger libraries, standards, specialist collections, harnesses, or discovery indexes:

```md
# owner/repository

**Kind:** library / specialist collection / standard / harness / discovery index / helper.

**What it offers:** one or two concise sentences.

**Source:** canonical GitHub repository.

**Use it for:** why somebody should open this source.
```

Do **not** put star counts, fork counts, or other mutable popularity numbers in individual cards.

## Refreshing ecosystem research

`catalog/sources/README.md` is the single home for dated ecosystem research.

When refreshing it:

- update the snapshot date;
- use live GitHub metadata rather than remembered numbers;
- treat stars/forks/activity as adoption signals, not installation counts;
- distinguish official vendor sources, high-adoption libraries, specialist collections, standards, harnesses, and discovery indexes;
- remove archived/dead sources and fix renamed repositories;
- avoid claiming the list is exhaustive or a definitive usage leaderboard.

A source can be worth including without being highly starred when it is an official/canonical implementation or a strong specialist resource.

## Before opening a PR

Run the [`catalog-review`](bespoke/catalog-review/README.md) process against the actual diff. At minimum verify:

- repository boundaries still hold;
- every external link points to canonical upstream;
- current/research claims were checked live;
- third-party material has not been copied accidentally;
- README/index links resolve;
- the kit installs into a clean repository and `kit.mjs check` passes;
- a new reader can tell what changed and where to start.
