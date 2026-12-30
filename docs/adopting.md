# Adopting the kit

## First time

```bash
node Agent-Template/kit/runtime/kit.mjs init --to path/to/repo
```

`init` adds two files that belong to the repository, then installs the rest:

| File | Owner | Purpose |
| --- | --- | --- |
| `.agents/project.md` | repository | Commands, proof, high-risk areas, where things live, delivery |
| `.agents/kit.json` | repository | Packs, checks and exceptions |
| `AGENTS.md` | repository | Its own rules, plus the block between the `agent-kit` markers, which the kit owns |
| `CLAUDE.md` | repository | One line, `@AGENTS.md`, so that every tool reads the same guide |
| `.agents/kit/`, `.agents/kit.lock.json` | kit | Runtime and hashes |
| `.agents/agents/`, `.claude/agents/` | shared | The kit's three roles (`scout`, `build`, `verify`), beside any of your own |
| `.agents/skills/`, `.claude/skills/` | shared | The kit's skills, beside any of your own; the second links to the first |
| `.agents/hooks.json` | shared | Antigravity lifecycle hooks (`agent-kit` entry merged in; custom hooks kept) |
| `.claude/settings.json` | shared | Claude Code kit hooks are merged in; everything else stays as it was |
| `.gitattributes` | shared | The block between the `agent-kit` markers tells GitHub to collapse the installed copies in a review |

Everything is committed, so a fresh clone works offline. In a pull request GitHub collapses the installed copies, which leaves the repository's own changes and the lock file, where every changed copy shows as a new hash.

Then:

1. Fill in `.agents/project.md`. Write what a capable newcomer would get wrong, not what the code already shows.
2. List the checks in `.agents/kit.json`.
3. Move other always-on instructions out of the way. Delete any older workflow; two sets of instructions are worse than either.
4. Run `node .agents/kit/kit.mjs check`, then `node .agents/kit/gate.mjs full`.

If the repository has only a `CLAUDE.md`, rename it to `AGENTS.md` before `init`.

## Checks

```json
{
  "packs": ["core", "design"],
  "checks": {
    "fast": ["npm run lint", "npm run typecheck"],
    "full": [
      {"name": "ci", "run": "npm run ci", "minutes": 20},
      {"name": "worker", "run": "npm test", "cwd": "worker", "paths": ["worker/**"]}
    ]
  }
}
```

- **`fast`** should finish in about a minute, because agents run it often. **`full`** is what must pass before a pull request, normally the same command as CI. It should include whatever `fast` runs.
- A check is a command, or an object with `run` and optionally `name`, `cwd`, `minutes` (default 30) and `paths`. A check with `paths` is skipped when nothing it covers has changed since the base branch.
- `base` sets the comparison point if it is not the remote's default branch.
- `limits` overrides `sameFailure` (3), `gateRounds` (3), `newApproaches` (2), `spawns` (12) and `minutes` (30). Change one only when the evidence says so.

## The change guard

The gate also reads the diff and fails on new lint or type suppressions, skipped or focused tests, deleted test files, conflict markers and credentials. It lists added comment lines without failing.

When an exception is right, record it where a reviewer will see it:

```json
"guard": {
  "allow": [{"rule": "deleted-test", "path": "tests/legacy-*.test.js", "reason": "The legacy importer was removed"}],
  "ignore": ["vendor/**"],
  "ask": ["^npm run seed\\b"]
}
```

Rules: `suppression`, `skipped-test`, `deleted-test`, `conflict-marker`, `secret`. `ask` holds patterns for commands that should need approval in this repository.

## When the gate says stop

| It says | Do this |
| --- | --- |
| This exact version already failed | Change something. Use `--force` only if you can say why the result would differ |
| Several full runs in a row have failed | Name the assumption your fixes share, then `gate.mjs full --new-approach "…"` |
| Hand back to the user | Report it. After the user decides, `gate.mjs reset --reason "…"` |
| A check cannot run here | `gate.mjs waive --reason "…"`, and say so in the pull request |

Results live in `.git/agent-kit/` and are never committed.

## Packs

| Pack | Skills |
| --- | --- |
| `core` | `chief-of-staff`, `plan-gate`, `systematic-debugging`, `verification-before-completion`, `no-comments`, `memory-hygiene`, `ruthless-editor` |
| `design` | `frontend-design`, `web-design-guidelines` |

Skills that only one repository needs stay in that repository, under any name the kit does not use.

## Updating and undoing

```bash
node .agents/kit/kit.mjs update --check   # is there a newer version?
node .agents/kit/kit.mjs update           # install it, then review and commit
node .agents/kit/kit.mjs update --ref v2.1.0
```

An update replaces only files the kit installed. If one was edited locally it stops and lists it: move the edit into the template or a project file, then use `--force`, which also restores a damaged copy of the current version. To undo an update, revert its commit.

Run `node .agents/kit/kit.mjs check` in CI if the repository has any. It is offline, takes well under a second and fails when an installed file was edited or removed. `gate.mjs` runs it too.

## What runs where

| | Guidance, skills, gate | Roles | Hooks |
| --- | --- | --- | --- |
| Claude Code, local or a cloud session with one repository | yes | yes, from `.claude/agents/` | yes, via `.claude/settings.json` |
| Claude Code cloud session with several repositories | yes | yes | no: project settings are not loaded |
| Antigravity | yes | yes, from `.agents/agents/` | yes, via `.agents/hooks.json` |
| Codex and others that read `AGENTS.md` | yes | no | no |

Where hooks do not run, the same limits still apply through the guidance and the gate, but nothing stops an agent that ignores them. Branch protection on the default branch is the backstop that always works.

The command hook prevents accidents. It is not a security boundary: someone determined can get round a text match, so keep real credentials and permissions out of reach.

## Moving from version 1

Version 1 shipped a plugin marketplace and an installer that fetched pinned skills. Both are gone. Remove `.agents/skills.lock.json`, `tools/agent-skills.py`, the installed `delivery-loop` and `scope-fence` skills, their `.gitignore` entries and any CI step that ran the installer, then run `init`. `kit.mjs check` names leftovers.
