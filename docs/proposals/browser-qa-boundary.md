# Where should Traverse fit in browser QA?

**Open question · 21 December 2026.** The current published candidate and standalone Vitest integration remain unchanged. No move, merge, archive or release is approved by this note.

## Proposed experiment

Keep the session library independent. Compare the existing consumer example in [the usage guide](../../README.md) with the same deterministic flow driven by the [Open Evals browser QA proposal](https://github.com/alvarovillalbaa/open-evals/pull/2). Reuse only the minimum session evidence needed for comparison.

1. Run the existing consumer fixture against a local test page with the supplied Playwright browser. Use an authored executor and a fresh context. Keep Vitest responsible for test outcomes.
2. Repeat a successful interaction with replay, then change the target so the locator assertion fails. A failed replay must not silently rerun live. Include an ambiguous target and a cancellation case.
3. Compare locator assertions, action counts, session cleanup, failure attribution and redaction. Avoid exporting page snapshots, goals, form values or raw driver errors. Never infer the final Vitest verdict from a teardown callback.

## Decision criteria

| Result | Candidate direction |
| --- | --- |
| The host can consume evidence without owning the browser or changing session semantics | Keep a standalone companion and add a small adapter in the consumer |
| Evidence loses failure context or the adapter changes replay or cleanup behavior | Keep the tools independent and record the missing contract |
| Both paths duplicate the same runner responsibilities | Review maintenance cost and compatibility before considering consolidation |

Record the comparison separately from the [existing acceptance evidence](../acceptance.md). The experiment has not run. No dependency, service, live model or package publication is required to review this proposal.
