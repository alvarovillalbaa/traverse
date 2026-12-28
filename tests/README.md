# Traverse check boundaries

The [source preview](../docs/cross-layer.md#verification) adds separate
contract, HTTP, workflow and report suites. Its authored host and driver
callbacks exercise adapter boundaries. A real Vitest run, real Playwright
run and strict typecheck remain distinct scopes. The counts below refer
to the historical web profile.

The 45 `unit/` cases use authored T2 drivers and host callbacks. Their separate
approval scope is [local-checks.md](../docs/proposals/local-checks.md).

The proposed installed consumer selects only two `integration/` suites and one
`e2e/` suite: 3 positive real-Vitest lifecycle cases, 6 ordinary intentional host
failures, and 8 real-Chromium journeys. Support code stays in `fixtures/` and
operational tools in `scripts/`; neither folder is collected as a suite. The
positive type fixture is compiled, not run.

All input is authored. The lifecycle seam uses a T2 independent app driver.
The browser seam uses the actual SDK, actual Playwright and the actual local
example app with fresh context-owned state; only the optional external model
boundary uses scripted input. There is no persistence engine or replica to
classify as a database tier, and no production/staging target or data access.
The exact exception to a database-oriented E2E tier profile is explicit in the
[consumer proposal](../docs/proposals/consumer-checks.md).

Historical 45/17 results are recorded in [acceptance](../docs/acceptance.md).
The optional OpenAI profile's separate
[26-unit/two-browser scope](../docs/proposals/openai-checks.md) also
[passed](../docs/results/2026/11-12/openai-checks.md). Its browser fixture uses
a real loopback HTTP transport and Chromium with authored decisions, without
live model calls. The old suites were not selected again. No default CI remains;
the temporary workflow was disabled and its QA ref and consumer directory retired.
