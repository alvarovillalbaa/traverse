# Traverse · find the smallest test that reproduces a bug

**Product and engineering proposal · 26 December 2026**

For review against [Traverse at b0e2567](https://github.com/alvarovillalbaa/traverse/tree/b0e2567e20bb0fbf94e89b7a98ce2a645843c313).
The [current contract](../../spec.md), [web API](../../architecture.md) and
[candidate](../../results/2026/11-13/package-delivery.md) still apply. The
[parallel source preview](delivery.md#t01-integration-checklist) already covers
parts of this plan. Reuse those pieces where they qualify. The roadmap and
measurements below describe intended outcomes.

**Give an existing Vitest suite a map of the product behaviors it checks.**
A developer can follow a failed browser journey down to a fast, reproducible
contract test. A tester can start with a manual investigation and leave behind
a regression another person can run from a clean checkout. Both can work
without a model, provider account, hosted service or new test runner.

| Start here | What you can decide |
| --- | --- |
| [See a broken checklist and its report](walkthrough.md) | Would the information change which test you run next? |
| [Review the API and runtime design](design.md) | Can the implementation preserve the existing guarantees? |
| [Build in dependency order](delivery.md) | What belongs in each PR, how much work is involved and where to stop? |
| [Evaluate the result](qualification.md) | Which failures must be caught and what would justify a 10× claim? |

## The first demo

Change a response serializer so a successful review still returns `pending`.
The UI shows the wrong state. Open one report and see the following **illustrative**
results for the same authored example, at the same revision.

| Rule | In-process service | HTTP response | Mounted component | Browser |
| --- | --- | --- | --- | --- |
| Pass | Pass | **Fail · state** | Pass with a reviewed fixture | **Fail · status** |

Use the HTTP check ID to preview a focused rerun locally. A single Vitest
test starts a disposable loopback server, catches the mismatch and exits.
Fix the serializer, rerun that test,
then verify the entire set including the browser. The report tells you where
the behavior diverges. It cannot infer the cause from a row of green and red cells.

**Build the three-column version first.** Link a rule, an HTTP contract and
an existing-style browser check. If developers cannot use it to pick a better
reproduction than they can with named Vitest tests, fix the report or stop.
An adapter catalogue would be a poor substitute for that result.

## Roadmap at a glance

| Milestone | What a user can do | Exit decision |
| --- | --- | --- |
| [A · Pilot](delivery.md#reproduce-one-failure-faster) | Link three native tests, diagnose two seeded failures and rerun one check | Continue at ≥5 correct selections in 6 tasks, ≥4 successful pairs and ≥2× median gain |
| [B · Coverage](delivery.md#cover-more-ways-software-fails) | Test a backend, a mounted view and a mixed workflow independently | Keep each adapter only if it reveals a distinct defect or improves reproduction |
| [C · Handoff](delivery.md#make-results-useful-to-a-team) | Turn a guided manual session into a regression and review it offline | Validate a clean rerun, safe exports and missing-result handling |
| [D · Qualification](delivery.md#qualify-and-release) | Adopt a verified, compatible package in a fresh project | Require correct verdicts and scoped proof. Report actual speed and uncertainty. |

The [10× target](qualification.md#experiment) concerns median time
from opening a failing result to reproducing the right defect in isolation.
Both arms get the same tests. A reduction in suite coverage earns no credit.

## Who gets value

| Person | First useful action | Reason to keep it |
| --- | --- | --- |
| Developer with a Vitest suite | Annotate two existing checks with the same case ID and run them normally | See a narrower failing boundary and rerun it in watch mode |
| Backend or library maintainer | Exercise a rule, handler or HTTP contract in a project with no Playwright | Reuse authored cases and failure reports as more clients adopt the API |
| QA engineer or product tester | Walk a local test fixture, inspect controls, choose an outcome and preview a regression | Hand off a reproducible defect, including which steps still need a person |
| Reviewer or release owner | Open an offline report for the exact revision | Distinguish a broken behavior, a flaky retry, a cleanup error and missing coverage |
| Automation author | Invoke the same typed operations from a script or explicitly configured assistant | Turn a useful discovery into exact, reviewable checks with bounded effects |

Keep ordinary Vitest tests for isolated assertions that gain nothing from a
shared case. The adoption unit is **one behavior**. A repository migration,
custom file extension and domain-specific language are unnecessary.

## How coverage grows

Separate three choices. **What** is under test is independent of **who**
operates it and **how** the outcome is established.

| Scope | Deterministic evidence | What it leaves open |
| --- | --- | --- |
| Function or unit | Input table, exact output, error and boundary conditions | Serialization, I/O, rendering |
| Service integration | Real collaborators in process, state changes, captured domain events | Network, real persistence if a fake store was used |
| API and contract | Real loopback requests, status, headers, schema and business values | Consumer rendering or production connectivity |
| Component | Caller-mounted DOM, accessible interactions and state | Pixel layout, native browser behavior, backend wiring |
| Browser journey | Exact interactions and visible outcome through a real app | Hidden side effects unless checked explicitly |
| Mixed workflow | Seed via API, act in UI, query effects through a read-only check | Independent proof for each individual layer |
| Exploratory review | Human notes, action draft and an explicit observed outcome | Automated proof until a regression is written and rerun |

Developers supply deterministic code. People can also drive the session directly.
An opt-in agent can explore a supported surface. A human observation, a model's
judgment and an executed exact assertion remain different kinds of evidence.
An ordinary app, service or library is a complete use case in its own right.

## What to learn from e2e

The [original reference](https://github.com/e2e-inc/e2e/commit/a29edcbdf500468a6421066fcef8b1620f351bae)
has evolved. The comparison below uses [e2e-inc/e2e at 7544198](https://github.com/e2e-inc/e2e/tree/7544198e0ed4e180fe2d71d16f683b2d973070e1).
These are source and documentation observations. No performance comparison has been run.

| Reference behavior | Decision for Traverse |
| --- | --- |
| [Direct automation](https://github.com/e2e-inc/e2e/blob/7544198e0ed4e180fe2d71d16f683b2d973070e1/docs/core.mdx) and a [separate runner](https://github.com/e2e-inc/e2e/blob/7544198e0ed4e180fe2d71d16f683b2d973070e1/docs/reference/runner.mdx) | Keep the direct API. Let Vitest collect, filter, watch, retry, schedule and decide results. |
| [API checks, including a browserless empty engine](https://github.com/e2e-inc/e2e/blob/7544198e0ed4e180fe2d71d16f683b2d973070e1/docs/api-testing.mdx#L116-L149) and a [UI-oriented target](https://github.com/e2e-inc/e2e/blob/7544198e0ed4e180fe2d71d16f683b2d973070e1/packages/core/src/engine/surface.ts#L229-L267) | Make a function or HTTP check work with zero UI setup. Share expectations across independently collected tests. |
| [Session commands](https://github.com/e2e-inc/e2e/blob/7544198e0ed4e180fe2d71d16f683b2d973070e1/packages/e2e/src/cli/session-command.ts#L35-L54) and [action-to-code drafts with gaps](https://github.com/e2e-inc/e2e/blob/7544198e0ed4e180fe2d71d16f683b2d973070e1/packages/e2e/src/session-tools/test-lines.ts#L169-L205) | Give people an inspect, act, check and export flow first. Expose that bounded vocabulary to tools later. |
| [Verified action replay](https://github.com/e2e-inc/e2e/blob/7544198e0ed4e180fe2d71d16f683b2d973070e1/docs/cache.mdx) and [strict miss handling](https://github.com/e2e-inc/e2e/blob/7544198e0ed4e180fe2d71d16f683b2d973070e1/packages/core/src/agent/step-cache.ts#L345-L395) | Keep stricter existing qualification and no live fallback after dispatch. Enforce zero inference for every Traverse operation in the default path. |
| [Offline HTML](https://github.com/e2e-inc/e2e/blob/7544198e0ed4e180fe2d71d16f683b2d973070e1/docs/html-report.mdx) and [shard reconciliation](https://github.com/e2e-inc/e2e/blob/7544198e0ed4e180fe2d71d16f683b2d973070e1/packages/e2e/src/report/merge.ts#L64-L103) | Group by behavior, case and environment. Show missing results and first failed assertion without capturing screens by default. |
| [Change filters](https://github.com/e2e-inc/e2e/blob/7544198e0ed4e180fe2d71d16f683b2d973070e1/docs/filters.mdx) and [visual checks](https://github.com/e2e-inc/e2e/blob/7544198e0ed4e180fe2d71d16f683b2d973070e1/docs/visual-testing.mdx) | Start with explicit case selection and a full release suite. Evaluate advisory impact hints and opt-in visual baselines separately. |

Preserve original implementation and examples. No upstream code, assets, prompts,
recording formats or service dependencies are needed for this proposal.

## Scope decisions

1. **Ship a useful report before building more engines.** A stable ID, linked
   native tests, one exact negative control and a reliable way to rerun them
   establish value. Users may keep their own fixtures, matchers and HTTP clients.
2. **Make the cheapest faithful check easy to find.** Suggest only observed
   reproducible failures with a relevant assertion. Keep browser-only failures
   at the browser. Treat missing checks as gaps. Never trade away full release
   coverage for a shorter feedback loop.
3. **Invest in authoring for people.** Provide a guided local session, safe
   test data slots, explicit assertions, a reviewable diff and a clean rerun.
   The standard path never asks for a model.
4. **Keep the core small.** Node 24+, dependency-free ESM, structural adapters,
   no automatic downloads, credential discovery, telemetry or services.
   Broader browser support, native apps, arbitrary processes, hosted dashboards,
   an autonomous repair loop and a provider marketplace are outside the first
   stable scope. [Expansion criteria](delivery.md#after-the-first-stable-scope)
   keep the options open.

The [open browser QA comparison](https://github.com/alvarovillalbaa/traverse/pull/1)
can use the report contract independently. Keep Traverse usable alone. That
experiment has no bearing on whether a Node-only consumer can adopt the first slice.
