# Agent Template

One way of working for coding agents, kept here and installed into every repository that wants it.

The main agent acts as a **chief of staff**: it owns the outcome and chooses the route. It may answer, make the change itself, plan first, or delegate. A small set of guardrails does not bend: evidence before claims, loops that end, checks that cannot be loosened, and a stop before anything hard to undo.

## Start here

| I want to… | Go to |
| --- | --- |
| See what an agent is told in every session | [`kit/block.md`](kit/block.md) |
| Add the kit to a repository, or update it | [Adopting the kit](docs/adopting.md) |
| Understand why it works this way | [Design](docs/design.md) and [research](docs/research.md) |
| Browse the skills and roles, and outside resources | [`SKILLS.md`](SKILLS.md) |
| Change the kit or the catalogue | [`CONTRIBUTING.md`](CONTRIBUTING.md) |

## Add it to a repository

```bash
git clone --depth 1 https://github.com/howellsryan/Agent-Template.git
node Agent-Template/kit/runtime/kit.mjs init --to path/to/repo
```

Then fill in `.agents/project.md` and the checks in `.agents/kit.json`, and commit. It needs Git and Node 18 or later, and has no dependencies. Later updates run from inside the repository: `node .agents/kit/kit.mjs update`.

## What you get

| Part | What it does |
| --- | --- |
| Guidance block in `AGENTS.md` | About 800 tokens in every session: how to choose an approach, and the guardrails |
| Seven skills | Loaded only when they apply: delegation, planning, debugging, proof, comments, standing guidance, prose |
| Five roles | `scout`, `builder`, `reviewer`, `verifier`, `advisor`, each with a model and a turn limit |
| Gate | One command for the repository's checks. Prints only what matters, never reruns a version that already passed, and stops after repeated failures |
| Hooks | Ask before merges, deploys and pushes to the default branch; refuse lost work and skipped checks; break repeated failures |
| Lock file | Shows when an installed copy has drifted, without a network connection |

Claude Code runs all of it. Antigravity, Codex and other tools that read `AGENTS.md` and `.agents/` get the guidance, skills and gate, without the hooks.

## Layout

```text
kit/        what gets installed: guidance block, roles, skill packs, runtime, starter files
docs/       adopting, design, research
catalog/    short cards that link to other people's skills; nothing is copied
bespoke/    the review checklist for changes to this repository
scripts/    release tool
tests/      tests for the runtime and the guidance
```

## Licence

First-party material is under the [MIT License](LICENSE). The `design` pack contains skills by Anthropic (Apache-2.0) and Vercel (MIT); each carries its licence, and [`kit/packs/design/NOTICE.md`](kit/packs/design/NOTICE.md) records where it came from. Catalogue entries are links only, under their authors' terms.
