# Research

Read in December 2026. These are the findings that shaped the kit, with what each one changed. Vendor numbers are the vendors' own and come from their own tasks. Ideas are summarised here; no text or code was copied into the core pack.

## Who decides the route

| Finding | Source | Effect on the kit |
| --- | --- | --- |
| Multi-agent setups cost several times the tokens and help in three cases: protecting context, parallel work and specialised tools. Splitting by role (planner, implementer, tester, reviewer) spent more on coordination than on work | Anthropic, [When to use multi-agent systems](https://claude.com/blog/building-multi-agent-systems-when-and-how-to-use-them) | Delegation needs one of three reasons. No role pipeline |
| Every part of a harness assumes something the model cannot do alone, and those assumptions go stale. Remove parts one at a time | Anthropic, [Harness design for long-running apps](https://www.anthropic.com/engineering/harness-design-long-running-apps) | "Keeping it honest" in the design |
| Keep writing single-threaded and let other agents add judgement. Managers over-prescribe and forget that workers do not share their context | Cognition, [Multi-agents: what's working](https://cognition.com/blog/multi-agents-working) | One writer per file; the briefing guide |
| Route each task to a playbook, act without asking on reversible work, own every subagent's result | Lauren Tan, [pstack](https://github.com/cursor/plugins/tree/main/pstack) | The approach table and "Decide" |
| Describe the end state rather than the steps, and give the agent few tools | Spotify, [Background coding agents, part 2](https://engineering.atspotify.com/2025/11/context-engineering-background-coding-agents-part-2) | Briefs state goal, limits and proof |

## Proof and review

| Finding | Source | Effect on the kit |
| --- | --- | --- |
| Put deterministic checks behind one command, return only the relevant errors, and run it before a pull request. A change that passes CI and is still wrong is the worst outcome | Spotify, [Background coding agents, part 3](https://engineering.atspotify.com/2025/12/feedback-loops-background-coding-agents-part-3) | The gate; "green checks do not prove behaviour" |
| Agents rate their own work too kindly. A separate evaluator helps most beyond what the model does reliably alone | Anthropic, [Harness design](https://www.anthropic.com/engineering/harness-design-long-running-apps) | Review for high-risk and large changes only |
| A reviewer with a clean context finds real bugs the author missed | Cognition, [Multi-agents: what's working](https://cognition.com/blog/multi-agents-working) | `reviewer` does not see the author's reasoning |
| Reviewers asked for problems will always report some | Anthropic, [Claude Code best practices](https://code.claude.com/docs/en/best-practices) | Findings must be demonstrated; style is out |
| A finding survives only if a run proves it | Lauren Tan, [pstack](https://github.com/cursor/plugins/tree/main/pstack) | Same |
| Giving the agent a way to verify its work is among the highest-value habits | Anthropic, [Claude Code best practices](https://code.claude.com/docs/en/best-practices); Boris Cherny, via [InfoQ](https://www.infoq.com/news/2026/01/claude-code-creator-workflow/) | The Proof section of the project profile |

## Limits

| Finding | Source | Effect on the kit |
| --- | --- | --- |
| At most two CI rounds, then a person. Fixed steps such as lint and push are plain code, not model calls | Stripe, [Minions, part 2](https://stripe.dev/blog/minions-stripes-one-shot-end-to-end-coding-agents-part-2) | Two remote CI rounds; the gate is a script |
| Limit turns per session and retries per task | Spotify, [part 2](https://engineering.atspotify.com/2025/11/context-engineering-background-coding-agents-part-2) and [part 3](https://engineering.atspotify.com/2025/12/feedback-loops-background-coding-agents-part-3) | Turn limits and gate rounds |
| When several fixes share an assumption and fail, attack the assumption | Lauren Tan, [pstack](https://github.com/cursor/plugins/tree/main/pstack) | `--new-approach`; the debugging skill |
| A rule that cannot bend belongs in a hook | Anthropic, [Claude Code best practices](https://code.claude.com/docs/en/best-practices) | `hook.mjs` |
| Enforce invariants, not implementations, and write lint messages that say how to fix the problem | OpenAI, [Harness engineering](https://openai.com/index/harness-engineering/) | Refusals carry the remedy |

## Context and cost

| Finding | Source | Effect on the kit |
| --- | --- | --- |
| Repository context files raised cost by more than 20% without a general gain in success. Only non-obvious instructions help | [arXiv 2602.11988](https://arxiv.org/abs/2602.11988) | A small block; the project profile asks for what the code does not show |
| Curated skills raised success by 16.2 points; two or three focused ones beat broad sets, and skills written by the model itself did not help | [arXiv 2602.12670](https://arxiv.org/abs/2602.12670) | Seven short skills, edited by a person |
| Treat the main guide as a map of about 100 lines | OpenAI, [Harness engineering](https://openai.com/index/harness-engineering/) | The same |
| Load detail when needed, and return short summaries from subagents | Anthropic, [Context engineering](https://www.anthropic.com/engineering/effective-context-engineering-for-ai-agents) | Skills, path rules and limits on role reports |
| A strong planner with cheaper workers reached similar quality for about an eighth of the cost of one frontier model throughout. Separate judge and integrator agents were removed | Cursor, [Agent swarms and model economics](https://cursor.com/blog/agent-swarm-model-economics) | Model per role; no integrator role |
| Keep progress in files and commits, one feature at a time | Anthropic, [Effective harnesses for long-running agents](https://www.anthropic.com/engineering/effective-harnesses-for-long-running-agents) | `kit.mjs note`; the long-run guide |

## Sharing it between repositories

| Finding | Source | Effect on the kit |
| --- | --- | --- |
| Cloud sessions carry what is committed to the clone. Marketplaces that a repository declares are not added there | Anthropic, [Claude Code on the web](https://code.claude.com/docs/en/claude-code-on-the-web) | Committed files instead of a plugin |
| Package agent files with a manifest, a lock with a hash for each file, and an offline audit | Microsoft, [APM](https://github.com/microsoft/apm); Sentry, [dotagents](https://github.com/getsentry/dotagents) | `kit.lock.json` and `kit.mjs check` |
| Curate shared agent instructions and give them owners | Thoughtworks, [Technology Radar](https://www.thoughtworks.com/radar/techniques/agent-plugin-marketplace) | One template with releases |
| Descriptions decide whether a skill loads. Record traps and leave room for judgement | Anthropic, [How we use skills](https://claude.com/blog/lessons-from-building-claude-code-how-we-use-skills) | Descriptions say when, and when not |

## Checked by running it

Hook payloads and outcomes were tested against Claude Code 2.1 with real sessions, not only from the documentation. Three results changed the code: the free-text description of a command varies between identical calls, so failures are counted by command; and asking the session to stop from a failure hook had no effect, so the limit is enforced before the next call instead. The reminder to post a session record did reach the agent, which then counted a failed gate as a failed verify round, so the reminder and the usage text now say what counts.
