# Skills, roles and sources

Everything in this repository that an agent or a person can use. First-party material lives in `kit/` and `bespoke/`; outside skills stay with their authors and are linked from `catalog/`.

## The agent kit

Installed together by [the kit](docs/adopting.md).

### Core skills

| Skill | Use it when |
| --- | --- |
| [`chief-of-staff`](kit/packs/core/skills/chief-of-staff/SKILL.md) | You may delegate, or the work is large or long |
| [`plan-gate`](kit/packs/core/skills/plan-gate/SKILL.md) | The change is high-risk or new to the codebase |
| [`systematic-debugging`](kit/packs/core/skills/systematic-debugging/SKILL.md) | Something fails and the cause is unknown |
| [`verification-before-completion`](kit/packs/core/skills/verification-before-completion/SKILL.md) | You are about to say it works |
| [`no-comments`](kit/packs/core/skills/no-comments/SKILL.md) | A comment or a suppression seems necessary |
| [`memory-hygiene`](kit/packs/core/skills/memory-hygiene/SKILL.md) | You are changing standing guidance for agents |
| [`ruthless-editor`](kit/packs/core/skills/ruthless-editor/SKILL.md) | You have drafted prose that others will keep |

### Design skills

| Skill | Use it when |
| --- | --- |
| [`frontend-design`](kit/packs/design/skills/frontend-design/SKILL.md), by Anthropic | You are designing an interface |
| [`web-design-guidelines`](kit/packs/design/skills/web-design-guidelines/SKILL.md), by Vercel | You are reviewing an interface |

### Roles

| Role | Job |
| --- | --- |
| [`scout`](kit/agents/scout.md) | Finds things without filling the main context |
| [`builder`](kit/agents/builder.md) | Builds one separate slice |
| [`reviewer`](kit/agents/reviewer.md) | Reviews a risky change with a clean context |
| [`verifier`](kit/agents/verifier.md) | Proves a change in the running product |
| [`advisor`](kit/agents/advisor.md) | Gives a second opinion on a hard decision |

## For this repository

- [`catalog-review`](bespoke/catalog-review/README.md): the review for changes to the catalogue and other open-source material.

## Individual external skills

### Workflow & hygiene

- [`systematic-debugging`](catalog/workflow-hygiene/systematic-debugging.md) — root-cause-first debugging from `obra/superpowers`.
- [`verification-before-completion`](catalog/workflow-hygiene/verification-before-completion.md) — fresh evidence before completion claims from `obra/superpowers`.

### UI / UX

- [`frontend-design`](catalog/ui-ux/frontend-design.md) — distinctive production-grade interface design from Anthropic.
- [`ui-ux-pro-max`](catalog/ui-ux/ui-ux-pro-max.md) — design-system, palette, typography, UX, motion and chart guidance.
- [`web-design-guidelines`](catalog/ui-ux/web-design-guidelines.md) — Vercel interface/accessibility review guidance.

### Frontend engineering

- [`vercel-composition-patterns`](catalog/frontend-engineering/vercel-composition-patterns.md) — scalable React composition patterns.
- [`vercel-react-best-practices`](catalog/frontend-engineering/vercel-react-best-practices.md) — React/Next.js performance guidance.

### Three.js

- [`threejs-fundamentals`](catalog/threejs/threejs-fundamentals.md)
- [`threejs-geometry`](catalog/threejs/threejs-geometry.md)
- [`threejs-materials`](catalog/threejs/threejs-materials.md)
- [`threejs-lighting`](catalog/threejs/threejs-lighting.md)
- [`threejs-textures`](catalog/threejs/threejs-textures.md)
- [`threejs-animation`](catalog/threejs/threejs-animation.md)
- [`threejs-loaders`](catalog/threejs/threejs-loaders.md)
- [`threejs-shaders`](catalog/threejs/threejs-shaders.md)
- [`threejs-postprocessing`](catalog/threejs/threejs-postprocessing.md)
- [`threejs-interaction`](catalog/threejs/threejs-interaction.md)

## Prominent upstream repositories

The dated selection method and grouping live in [`catalog/sources/README.md`](catalog/sources/README.md). This inventory links the cards without duplicating mutable popularity metrics.

### Engineering / general-purpose

- [`obra/superpowers`](catalog/sources/general-engineering/obra-superpowers.md)
- [`mattpocock/skills`](catalog/sources/general-engineering/mattpocock-skills.md)
- [`anthropics/skills`](catalog/sources/general-engineering/anthropics-skills.md)
- [`addyosmani/agent-skills`](catalog/sources/general-engineering/addyosmani-agent-skills.md)
- [`openai/skills`](catalog/sources/general-engineering/openai-skills.md)
- [`vercel-labs/agent-skills`](catalog/sources/general-engineering/vercel-agent-skills.md)
- [`google/skills`](catalog/sources/general-engineering/google-skills.md)
- [`huggingface/skills`](catalog/sources/general-engineering/huggingface-skills.md)
- [`github/awesome-copilot`](catalog/sources/general-engineering/github-awesome-copilot.md)
- [`alirezarezvani/claude-skills`](catalog/sources/general-engineering/alirezarezvani-claude-skills.md)
- [`Jeffallan/claude-skills`](catalog/sources/general-engineering/jeffallan-claude-skills.md)
- [`muratcankoylan/Agent-Skills-for-Context-Engineering`](catalog/sources/general-engineering/context-engineering-skills.md)

### Specialist / behavioural

- [`multica-ai/andrej-karpathy-skills`](catalog/sources/specialist/andrej-karpathy-skills.md)
- [`nextlevelbuilder/ui-ux-pro-max-skill`](catalog/sources/specialist/ui-ux-pro-max-skill.md)
- [`kepano/obsidian-skills`](catalog/sources/specialist/obsidian-skills.md)
- [`K-Dense-AI/scientific-agent-skills`](catalog/sources/specialist/scientific-agent-skills.md)
- [`JuliusBrussee/caveman`](catalog/sources/specialist/caveman.md)

### Standards / discovery / harnesses

- [`agentskills/agentskills`](catalog/sources/standards-and-discovery/agentskills-standard.md)
- [`sickn33/agentic-awesome-skills`](catalog/sources/standards-and-discovery/agentic-awesome-skills.md)
- [`ComposioHQ/awesome-claude-skills`](catalog/sources/standards-and-discovery/awesome-claude-skills.md)
- [`affaan-m/ECC`](catalog/sources/standards-and-discovery/ecc.md)

## Maintainer docs

- [`CONTRIBUTING.md`](CONTRIBUTING.md) — how to change the kit or the catalogue.
- [`catalog/README.md`](catalog/README.md) — external-card conventions.
- [`bespoke/catalog-review/checklist.md`](bespoke/catalog-review/checklist.md) — pre-publication review gate.
