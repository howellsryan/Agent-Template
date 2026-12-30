# Briefing `build` and `verify`

```text
ACs:       numbered, testable AC-1..N with exact expected outcomes
Context:   decisions already made, scout pointers (path:line), relevant rules
Scope:     exact files owned; everything else is read-only
Avoid:     what not to change or decide
Proof:     exact commands, live flows, or visual captures required
Return:    exact required output format
```

Leave a line out when it adds nothing.

## Too thin

> Add rate limiting to the API.

`build` has to guess the limit, scope, and storage, and `verify` has no concrete criteria to test.

## Too tight

> Open `limits.ts`, add a Map on line 14, then loop over…

You have already done the work in prose. If you know every line, make a small edit directly in root.

## About right (`build`)

> **ACs:** AC-1: >60 requests/min to `/api/search` returns HTTP 429 with `Retry-After`. AC-2: other routes are unaffected.
> **Context:** middleware pattern at `src/middleware/auth.ts:12`. Per-token limits in existing cache binding.
> **Scope:** `src/middleware/rate-limit.ts`, its test, and registration in `src/router.ts`.
> **Checks:** `npx vitest run tests/rate-limit.test.ts` and `node .agents/kit/gate.mjs fast`.
> **Return:** `READY_FOR_VERIFY` / `SCOPE_REQUEST` / `BLOCKED`, changed files, check exit codes.

## Common mistakes

- Passing `build`'s reasoning or claims into `verify`. Keep `verify` isolated so it proves the ACs from scratch.
- Letting two writers touch the same file, or running `verify` before `build` finishes.
- Accepting "looks good" or "verified" without raw command output, `file:line` quotes, or screenshots.
- Asking for "a full report" instead of the structured AC evidence table.
