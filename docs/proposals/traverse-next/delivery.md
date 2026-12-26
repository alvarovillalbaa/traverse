# Delivery plan · from one linked behavior to a stable companion

[Plan](README.md) · [Walkthrough](walkthrough.md) · [Design](design.md) · [Qualification](qualification.md)

**Start with T01–T06.** The first decision is whether people reproduce the
right defect faster using tests they already have. Keep the remaining work
conditional on evidence from that slice.

The estimates below assume one engineer familiar with Vitest, access to a
reviewer for the API and test design, and fresh local synthetic fixtures.
They include implementation, docs and focused checks. Recruiting testers,
external approvals and release waiting time are excluded. The ranges total
**8–16 engineering days for the pilot and 34–67 for the proposed stable scope**
before credit for reusable work. Re-estimate after T01 and each exit decision.
These are planning ranges, with no release dates or version numbers reserved.

Each row is a proposed review unit with dependencies and a checkable exit.
Split large changes by contract and consumer proof. Use the existing issue or
PR for equivalent work when available. Q numbers refer to the
[qualification packets](qualification.md#test-packets-for-future-implementation).

### T01 integration checklist

The [parallel cross-layer preview at 5a64638](https://github.com/alvarovillalbaa/traverse/blob/5a646384e4d9d94984583ba830b84e7ac7a5bdc0/docs/cross-layer.md)
already has useful building blocks. Its [acceptance note](https://github.com/alvarovillalbaa/traverse/blob/5a646384e4d9d94984583ba830b84e7ac7a5bdc0/docs/acceptance.md)
records syntax and import checks, with 33 new cases awaiting execution at that
revision. Treat this as a source inventory. Check the latest integrated revision
and proof before costing the remaining work or relying on the new exports.

| Inspected preview | Reuse it for | Remaining work to evaluate |
| --- | --- | --- |
| [`defineBehavior`](https://github.com/alvarovillalbaa/traverse/blob/5a646384e4d9d94984583ba830b84e7ac7a5bdc0/src/vitest.js) | One native test per layer, including existing layer suffix filters | Associate the reviewed key by explicit mapping. Keep `caseName` optional for handwritten tests. Never register the same check twice. |
| [Typed workflows and traces](https://github.com/alvarovillalbaa/traverse/blob/5a646384e4d9d94984583ba830b84e7ac7a5bdc0/src/traverse.js) | T07 and T11 execution, limits, original errors and cleanup | Add attempt identity outside the existing trace. Prove cancellation and mixed workflows. Avoid a second scheduler. |
| [`createApi`](https://github.com/alvarovillalbaa/traverse/blob/5a646384e4d9d94984583ba830b84e7ac7a5bdc0/src/api.js) and [`contract`](https://github.com/alvarovillalbaa/traverse/blob/5a646384e4d9d94984583ba830b84e7ac7a5bdc0/src/contract.js) | T02 and T08 handler, status and response checks | Add loopback wire proof, independent expected results, negative cases and application invariants. |
| [Trace matrix and renderers](https://github.com/alvarovillalbaa/traverse/blob/5a646384e4d9d94984583ba830b84e7ac7a5bdc0/src/report.js#L138-L156) | T04 and T13 display and safe rendering | Keep the existing step counts. Add a separate view of final host verdicts by reviewed identity. A step count grouped by display name cannot establish coverage. |
| [Socket-free serializer fault](https://github.com/alvarovillalbaa/traverse/blob/5a646384e4d9d94984583ba830b84e7ac7a5bdc0/examples/review.mjs) and [Vitest example](https://github.com/alvarovillalbaa/traverse/blob/5a646384e4d9d94984583ba830b84e7ac7a5bdc0/examples/behavior.test.ts) | T02 control behavior and isolated input | Keep the existing reproduction. Extend the same fault to a real loopback server and browser. Add a disconnected-click control in the new consumer. |

If this preview is adopted, **the first new deliverable is the host-final
comparison for three independently registered checks**. Retain the current
trace report for step debugging. Run the pilot against both ordinary Vitest
and the trace report where available, reporting each comparison separately.

## Reproduce one failure faster

**A · Pilot · 8–16 days**

| ID | Depends on | Work and proposed location | Done when | Days |
| --- | --- | --- | --- | --- |
| T01 | — | Reconcile active PRs against the baseline. Inventory exports, existing traces, examples, reports and accepted tests. Freeze control tasks and observation keys in a new proposal. | Every planned capability is marked reuse, extend or missing with source and proof scope. A control run recipe and fault oracle exist. | 1–2 |
| T02 | T01 | Build a new consumer under `examples/behavior-map/` with rule, loopback serializer and browser view. Separate projects and disposable fixture state. | Clean, stale-response and disconnected-click variants have explicit expected outcomes. API runs without UI peers. Existing checklist bytes are unchanged. Q4/Q5. | 2–3 |
| T03 | T01 | Add the pure `caseName` formatter and parser beside the Vitest adapter with structural types and opt-in mapping. | Three native tests link by reviewed key. Original callbacks, filters and failures survive. Invalid and duplicate IDs are loud. Q1. | 1–2 |
| T04 | T02, T03 | Add `assertAt`, a fixed pilot manifest for Node and web, and a host-final reporter. Project a terminal matrix and local lookup by key. | Serializer fault produces rule pass, HTTP fail and UI fail at known assertions. Generic failures stay unclassified. Unobserved cells never pass. Q2/Q6. | 2–4 |
| T05 | T04 | Show a focused Vitest command preview and record its selected key. Keep execution with the host. | One failing API check can be rerun alone. A disconnected click selects only the browser. Reject stale, ambiguous or unsafe selectors. Q1/Q2. | 1–3 |
| T06 | T05 | Run the paired usability pilot and log anonymized errors, time and setup friction. | Make the continue, revise or stop decision using the predeclared [pilot thresholds](qualification.md#experiment). Publish the actual denominator. | 1–2 |

T02 and T03 can proceed in parallel. Do not wait for a new runtime, HTML
report, CLI, provider or replay store. If T04 cannot reliably identify host
results, resolve the integration before adding prioritization.

## Cover more ways software fails

**B · Coverage · 9–18 days**

| ID | Depends on | Work and proposed location | Done when | Days |
| --- | --- | --- | --- | --- |
| T07 | T06 | Reuse or add a typed scoped workflow and direct Node example. Centralize deadlines, attempt start and disposal where parity permits. | Values flow between steps without appearing in evidence. Concurrent independent scopes and cancellation work without a UI driver. Q3. | 2–4 |
| T08 | T07 | Complete HTTP and contract support using injected handlers and bounded fetch. Include a consumer schema adapter example and negative response cases. | Real loopback and in-process results remain distinguishable. A stalled body cancels, an expected 404 passes, a mismatched field fails and writes never repeat. Q4. | 2–4 |
| T09 | T07 | Add service fixtures, a test-owned outbox and table-driven edge cases. Keep clocks, seeds and data reset explicit. | Duplicate-event fault fails in isolation, dirty state cannot escape a retry and a fake store is labeled. Q3/Q4. | 1–3 |
| T10 | T07 | Expose a Node-hosted, caller-mounted component adapter with scoped queries and teardown. Supply one real renderer example in a separate consumer. | Two mounts with identical controls stay isolated. Label defect reproduces without browser launch. Q5. | 2–3 |
| T11 | T08, T09 | Join an API seed, exact web operations and API verification in one mixed workflow. Add bounded read-only waiting if needed. | Two intentional reviews cause one event. Regression variant causes two. No cross-step replay qualification and no extra independent coverage cells. Q4/Q5. | 2–4 |

T08, T09 and T10 share T07 and can proceed independently. **Exit B** when a
backend-only consumer, a component-only consumer and a mixed app each detect
their seeded failure with no provider. Defer any adapter that cannot show a
distinct defect or a better reproduction.

## Make results useful to a team

**C · Handoff · 9–19 days**

| ID | Depends on | Work and proposed location | Done when | Days |
| --- | --- | --- | --- | --- |
| T12 | T04, T07 | Define a versioned expected-check manifest, attempt joins and an independent completeness check. | Missing shards, retries, watch runs, skips, differing revisions and unknown final states have distinct outcomes. No false green. Q2/Q6. | 2–4 |
| T13 | T12 | Extend the existing report path if present. Add a validated portable projection, terminal summary and accessible offline HTML matrix. | All renderers agree. A reviewer can locate the first failure, coverage gaps and repro key without receiving app data. Q6. | 2–4 |
| T14 | T08, T10, T13 | Write short guides for existing Vitest, Node API-only and mixed projects. Add read-only configuration diagnostics and previewable example generation. | Setup has no provider prompt or implicit install. Verify first-time adoption target. Imports and unopened fixtures do nothing. Q1/Q8. | 1–3 |
| T15 | T11 | Provide a foreground guided session with inspect, choose, act, check, cancel and reset on an explicit local harness. | A tester reproduces the stale response without writing code. Manual outcomes stay distinct. Cleanup and cancellation are visible. Q7. | 2–4 |
| T16 | T15, T13 | Turn supported actions into a reviewed TypeScript draft. Add private data slots, gap tracking and a diff before saving. | Reproduce an intended failure on a clean seed, pass on the fix, reject incomplete drafts and retain an exact test without the authoring tool. Q7. | 2–4 |

T12 can start during B. T15 can run alongside reporting. **Exit C** when a
tester can hand off a reviewed regression and a reviewer can tell failure,
flake and missing evidence apart in the same report. Keep CI advisory until
the full fault oracle agrees with the actual runner.

## Qualify and release

**D · Qualification · 8–14 days**

| ID | Depends on | Work and proposed location | Done when | Days |
| --- | --- | --- | --- | --- |
| T17 | T07, T11 | Enforce deterministic, verified-only and explicitly assisted policies in the scoped API. Preserve the existing direct API. | Counting executor proves zero calls on all restricted paths, including semantic attempts. Stale and partial replay fail safely. Q7. | 2–3 |
| T18 | T10, T13, T16, T17 | Complete the second consumer, seeded fault suite, human study and repeatability measurements. | Publish successes, misses, overhead, cold/warm conditions and limitations. Hold any unsupported claims. Q1–Q7. | 3–5 |
| T19 | T14, T17 | Prepare a new candidate manifest and isolated installed-consumer matrix. Review additive exports, declarations, dependency graph and migration. | New package can be installed from its own artifact and passes scoped compatibility and negative checks. Existing candidate and historical receipts remain untouched. Q8. | 2–4 |
| T20 | T18, T19 | Review the release decision, limitations, migration, rollback and opt-in CI recipe. Plan publication separately. | Each advertised profile has an owner, evidence and fallback. Keep unqualified integrations experimental. No version, registry or service change follows automatically. | 1–2 |

**Exit D** requires correct runner behavior, reproducible examples, independent
consumer results and privacy guardrails. Missing the 10× target changes the
performance claim. A false green, leaked payload or replayed write blocks
promotion of the affected profile. Revalidate T19 if T18 changes product code.

## First implementation brief

Pick one vertical slice in a clean branch based on the latest integrated work.
Begin with T01 and record the actual gap before editing code. Use T02–T05 to
demonstrate the following in a fresh consumer.

- A developer selects one behavior without changing the project's test runner.
- The healthy fixture has three passing results. The stale serializer has two
  failures. The disconnected click has only one.
- An API-only rerun selects one check and launches zero browsers. The UI-only
  failure offers no invented API reproduction. An interrupted run stays incomplete.
- A new consumer with no executor or credentials follows the same path. Preserve
  native diagnostics, existing exports and the historical acceptance boundary.

Deliver the consumer, narrow API diff, exact test packet and report sample
together for review. Keep T07 onward outside that change. If a capability has
already landed, supply its missing proof or integration rather than a second API.

## After the first stable scope

Treat these as independent experiments. Promote a capability only after a
representative consumer demonstrates a distinct problem and reviewed fixtures
prove the solution. Keep extra dependencies in the opting-in consumer or adapter.

| Priority | Candidate | First experiment and decision |
| --- | --- | --- |
| Next | Property-based and mutation testing | Feed one consumer's seeded generator into a rule case. Reproduce a minimized counterexample as a fixed fixture. Compare killed mutants under an identical budget. |
| Next | Accessibility, visual and performance checks | Use caller-supplied audit results, synthetic fixed-viewport images or controlled timing samples. Require reviewed baselines, noise budgets and artifact privacy before gating. |
| Next | Events, database and command-line integration | Add a transactional store, a message consumer or a caller-owned process as separate fixtures. Demonstrate reset, bounded waits and resource cleanup for each. |
| Next | Change-aware test selection | Compare declared file-to-case links in shadow mode with full runs. Unknown changes select all. Keep full release coverage and measure missed failures before any pruning. |
| Conditional | Additional hosts, engines and devices | Prove demand for one host or platform. Verify lifecycle, cancellation, capability gaps and real-device or real-host behavior before declaring support. |
| Conditional | Stdio MCP and assisted exploration | Reuse the guided operations on synthetic targets. Measure independently reproduced discoveries, false positives and model calls. Require review before promoting tests. |
| Conditional | Browser QA interoperability | Use [PR #1](https://github.com/alvarovillalbaa/traverse/pull/1) to compare checked replay, divergence, cancellation and evidence. Keep any [Open Evals adapter](https://github.com/alvarovillalbaa/open-evals/pull/2) consumer-side. Do not import its trajectories as verified recordings. |
| Defer | Durable replay, hosted dashboards and provider catalogues | Revisit only with clear demand, ownership and a separate data-lifecycle review. Portable tests and local reports cover the initial handoff. |
