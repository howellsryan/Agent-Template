# Design

Why the kit is built this way. The evidence is in [research.md](research.md).

## Fixed guardrails, free route

The earlier workflow sent every task through the same stages: scout, acceptance criteria, builder, comment audit, gate, verifier. That gives consistent results on large work and wastes most of its cost on everything else. Published experience points the same way: extra agents help in particular situations, hand-offs between planner, builder and tester lose context, and a fixed step that once made up for a weakness turns into overhead as models improve.

So the kit fixes only what must be true at the end, and leaves the route to the agent that can see the task.

| Decided by the agent | Not up for decision |
| --- | --- |
| Do it, plan it or delegate it | Claims need evidence from the current version |
| Which roles, how many, which model | Loops have limits |
| How much proof the risk deserves | Checks are not loosened to pass |
| Order of work | Hard-to-undo actions need the user |

## Put rules where they hold

Instructions are followed most of the time. Where "most" is not enough, the rule is code:

| Rule | Held by |
| --- | --- |
| Do not merge, deploy or push to the default branch alone | command hook |
| Do not lose uncommitted work or skip hooks | command hook |
| Open a pull request only from a version that passed | receipt keyed to the exact content |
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
| Full gate failing in a row | 3 | Must state a different approach, twice at most, then hand back |
| Review fixes, remote CI fixes | 2 rounds each | Hand back |
| Advisor | 2 per task | Hand back |
| One subagent | 15 to 80 turns by role | It stops and the main agent decides |

Limits lead to a different approach or a person, not to a quiet failure.

## Spending less

- **Little in every session.** The block is about 800 tokens, and a test keeps it under 4.5 KB. Skills load when they apply, and their descriptions stay under 200 characters because every session pays for them, once per repository it has open.
- **No duplicate runs.** The gate remembers a pass by content, so committing or switching agents does not trigger it again.
- **Short output.** Passing checks print one line. Failing ones print the lines that matter and a path to the log.
- **The right model.** Small models search, mid-size ones build and review, and the strongest one leads and advises. The main agent can override any of these.
- **Fewer agents.** Delegation needs a reason: noise, independence or separation.

## Independent judgement, used where it pays

An agent judging its own work is generous. A reviewer with a clean context finds real defects, but a reviewer told to find problems always finds some, so it reports only what it can demonstrate. It runs for high-risk and large changes, not for every change.

## Installed files, not a plugin

Skills and roles must work in a fresh cloud clone, offline, in several tools. Plugins could not carry the always-on guidance, and hosted sessions do not add marketplaces that a repository declares. An installer that runs at session start needs the network and leaves the clone incomplete until it has run.

Committing the generated files costs some duplication. In return every clone works, reviewers see each change, and the lock file makes drift visible. One source, many verified copies.

## Keeping it honest

Each part of the kit assumes that agents get something wrong without it. Those assumptions expire. When a new model generation arrives, or every few months:

1. Take five to ten recent tasks of mixed size and note cost, time, rounds of fixes and defects found after merging.
2. Remove one part and repeat. Keep the part only if the results get worse without it.
3. Look at which hook messages and gate failures actually fired. One that never fires is dead weight. One that fires often should become a better default or a lint rule.

Add a rule after a real failure, not because it sounds sensible.
