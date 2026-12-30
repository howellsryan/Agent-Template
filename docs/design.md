# Design

Why the kit is built this way. The evidence is in [research.md](research.md).

## Root orchestrator, isolated build and verify

Small, clear edits and read-only questions run directly in root with no ceremony. Non-trivial work runs through a bounded AC-driven loop:

- **Root orchestrator** (strongest model: Gemini Neon / Claude Opus) owns triage, numbered testable Acceptance Criteria (`AC-1..N`), exact file scope, domain-level architectural or art decisions, and **Final Pass**.
- **`scout`** (small, read-only) maps unfamiliar areas into `file:line` pointers without filling root context.
- **`build`** (fast/mid tier: `flash` in Antigravity, `sonnet` in Claude Code) implements strictly within locked scope, runs `gate.mjs fast` and targeted tests, and hands back without committing.
- **`verify`** (fresh isolated read-only subagent on `flash` / `sonnet`, zero `build` trace) proves every AC on the built or running product and returns raw command output, quotes, screenshots, and before/after `git status --short`.

Separating `build` and `verify` keeps proof independent without adding a redundant `reviewer` or `advisor` role — the root orchestrator owns the final audit and visual sign-off directly.

## Put rules where they hold

Instructions are followed most of the time. Where "most" is not enough, the rule is code — enforced in both Claude Code (`.claude/settings.json`) and Antigravity (`.agents/hooks.json`):

| Rule | Held by |
| --- | --- |
| Do not merge, deploy or push to the default branch alone | command hook |
| Do not lose uncommitted work or skip hooks | command hook |
| Open a pull request only from a version that passed | receipt keyed to the exact committed tree |
| Do not silence checks or drop tests | change guard in the gate |
| Do not repeat what keeps failing | failure hook, then approval; round limit in the gate |
| Do not start subagents without end | approval at every twelfth for one request, turn limits per role |
| Do not edit the shared workflow in one repository | lock file and offline check |

Refusals say what to do instead, because the agent reads them at the moment it needs them. A hook that breaks lets work continue. It should never be the reason nothing can get done.

## Loops that end

| Loop | Limit | Then |
| --- | --- | --- |
| Same command, same error | 3 | Told to question the shared assumption |
| | 6 | Needs the user's approval |
| `SCOPE_REQUEST` updates | 2 free | 3rd counts as a loop failure |
| `build` / `verify` failure cycles | 2 | Root takes over directly for 1 attempt, then Hard Stop |
| Missing proof in `verify` | 1 follow-up | Ask once for the missing item only |
| Full gate failing in a row | 3 | Must state a different approach, twice at most, then hand back |
| One subagent | 30 to 75 turns by role | It stops and the root orchestrator decides |

Limits lead to a different approach or a person, not to a quiet failure.

## Learning from sessions

| Choice | Why |
| --- | --- |
| Post a record of each session to GitHub | The evidence in `.git/agent-kit/` was lost with the clone, and a passing gate reset the failure count |
| Scripts and hooks do the counting | Agents rate themselves kindly; they report only what nothing else can see |
| Ask for a lesson only when something went wrong | A lesson from a clean session is noise |
| A comment, not a committed file | A commit would change the tree and invalidate the gate's receipt |

A session never edits its own standing guidance from a lesson. A person reads the records and decides which become a test, a lint rule or a change to the kit.

## Spending less

- **Little in every session.** The block stays under 4.5 KB, and skills load only when they apply with descriptions under 200 characters.
- **No duplicate runs.** The gate remembers a pass by tree content, so switching agents or opening a PR on the committed tree does not trigger a rerun.
- **Short output.** Passing checks print one line. Failing ones print the lines that matter and a path to the log.
- **The right model.** `scout` uses the smallest tier (`flash_lite` / `haiku`), `build` and `verify` use the fast/mid tier (`flash` / `sonnet`) rather than inheriting the expensive root model, and the root orchestrator owns planning, hard domain calls, and Final Pass.

## Installed files, not a plugin

Skills and roles must work in a fresh cloud clone, offline, in several tools. Plugins could not carry the always-on guidance, and hosted sessions do not add marketplaces that a repository declares. An installer that runs at session start needs the network and leaves the clone incomplete until it has run.

Committing the generated files costs some duplication. In return every clone works, reviewers see each change, and the lock file makes drift visible. One source, many verified copies.

## Keeping it honest

Each part of the kit assumes that agents get something wrong without it. Those assumptions expire. When a new model generation arrives, or every few months:

1. Take five to ten recent tasks of mixed size and note cost, time, rounds of fixes and defects found after merging.
2. Remove one part and repeat. Keep the part only if the results get worse without it.
3. Look at which hook messages and gate failures actually fired. One that never fires is dead weight. One that fires often should become a better default or a lint rule.

Add a rule after a real failure, not because it sounds sensible.
