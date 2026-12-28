# Qualification · prove the improvement

[Plan](README.md) · [Walkthrough](walkthrough.md) · [Design](design.md) · [Delivery](delivery.md)

**Everything below is proposed.** Historical [runtime results](../../acceptance.md)
and [candidate delivery](../../results/2026/11-13/package-delivery.md) establish
the starting point. They contain no measurements of this proposal.

## What 10× would mean

**Primary target** — reduce median time from opening a failing run to a
correct, independently reproduced failing check by a factor of ten. For example,
ten minutes down to one minute would meet the goal. Neither time is a baseline.

Start the clock when the failing summary is visible. Stop when a fresh isolated
run fails at the predeclared relevant assertion and the participant identifies
the affected boundary. Include reading, selecting, command preparation, setup
and execution. A fast failure at setup, an unrelated assertion or the wrong
boundary does not count. Browser-only bugs require a real browser reproduction.

### Experiment

1. **Freeze the comparison before building the report.** Prepare two synthetic
   apps, the review checklist and a cart with discount and rounding rules.
   Author equivalent fault pairs at rule, service, wire and browser boundaries.
   Keep expected check IDs and affected boundaries hidden from participants.
   Include a flaky control and a setup failure in a separate classification task.
2. **Use a strong control.** Give both arms the same named tests, fixtures,
   failures, hardware, local warm dependencies and normal Vitest filters.
   The control uses ordinary Vitest output, existing Playwright tooling and
   the original Traverse web API where applicable. The treatment adds the
   linked report and focused rerun. Neither arm gets live inference. Compare
   on new consumer examples, outside the historical acceptance suites.
3. **Pilot early.** With three developers or testers, observe six paired
   tasks on the checklist. Require five correct treatment selections, at least
   four pairs with successful reproductions in both arms and a 2× ratio of
   medians on those pairs. If any condition fails, inspect errors, simplify the
   workflow and repeat before expanding scope. This is a product decision,
   never a public performance result.
4. **Validate independently.** Target eight participants, each with four
   matched pairs, one per boundary. Counterbalance tool and app order, use
   distinct equivalent faults and alternate cold and warm process starts
   evenly between arms. Keep both arms' attempt logs, including abandoned
   tasks. Cap each trial at 15 minutes. Track wrong or timed-out trials as
   unsuccessful. No swapping fixtures after observing results.
5. **Publish the denominator.** For pairs where both arms succeeded, divide
   median control seconds by median treatment seconds. Require at least 26 of
   32 such pairs and six per boundary. Report p90, per-boundary and paired
   ratios, success rates over all assignments, and a 95% bootstrap interval
   resampling participants with all their pairs. Report a secondary penalized
   score assigning unsuccessful trials 15 minutes. Never count that penalty
   as observed speed. Publish anonymized timings with consent, frozen tasks,
   versions and machine conditions. Claim 10× only for this benchmark if the
   lower bound reaches 10× and the guardrails pass. Otherwise report the
   estimate, uncertainty and missing pairs.

Track machine time separately with 30 interleaved repetitions per variant,
identical work and retries disabled. Report wall time, process starts and
browser launches. Comparing an isolated reducer with an entire browser suite
answers a different question from the primary benchmark.

| Guardrail | Proposed target | Response to a miss |
| --- | --- | --- |
| Correct reproduction | At least 90% treatment success and no reduction vs control | Withhold speed claim and fix selection |
| Fault sensitivity | All seeded failures detected in full mode, zero false greens including incomplete runs | Block candidate |
| Zero setup tax for non-UI tests | Zero browser launches, model calls, credential lookups or implicit downloads | Block affected profile |
| Native test overhead | For 1,000 trivial linked checks, median added elapsed time ≤ max(50 ms, 10% of control) with reporting off | Profile binding, remove per-test I/O and repeat |
| Stability | 30 repeated clean and faulty fixture runs per profile with the same expected outcomes and no leaked owned resources | Isolate nondeterminism, withhold profile |
| Ease of adoption | Four of five first-time users link two checks and locate a seeded failure within ten minutes in a prepared project | Simplify example and guide before adding onboarding features |
| Human handoff | Four of five testers produce a reviewed, runnable regression from a supported local flow without an API key | Inspect dropped steps, unclear checks and data-slot UX |
| Privacy | Zero seeded sensitive strings in any shared output or generated default draft | Stop export and fix projection |

## Fixed fault oracle

The future fixture records expected case, check, failure phase and host result
before execution. Each fault is introduced alone. Compare with a clean build
and a fixed build using separate run IDs. Do not mix observations across them.

| Deliberate change | Required observation | A misleading result to reject |
| --- | --- | --- |
| Break the transition rule | `review.first` fails at unit state and downstream checks that depend on the rule | Browser is the only suggested reproduction |
| Drop a service write after computing the response | Persisted-state check fails on fresh read | Correct response interpreted as persistence proof |
| Serialize `pending` after a successful review | HTTP state and browser status fail. Rule, service and independently seeded component pass. | Choosing an unrelated passing unit test |
| Break the component's label mapping | Mounted view and browser fail. HTTP still passes. | Blaming the API |
| Disconnect the page's click wiring | Browser fails. Independently wired component passes. | Claiming a cheaper reproduction |
| Emit a second review event | Service and mixed checks fail at event count | Visible label accepted as proof of idempotence |
| Unknown checklist | Expected 404 and no event pass. A 200 or event fails. | Treating every non-2xx as an infrastructure failure |
| Seed server fails to start | Show setup error despite missing session | Product regression or empty green report |
| Host retries a failure successfully | Host pass with retry warning and preserved evidence where available | Clean first-pass label |
| Fail cleanup and report delivery after a failed body | Host failure, all available phases retained | Last failure erases the first |
| Omit a shard, interrupt, or focus a subset | Incomplete, never release-complete | Green from received rows only |

## Test packets for future implementation

| Packet | Required evidence before promotion |
| --- | --- |
| Q1 · Identity | Positive and negative declaration fixtures. Exact selector escaping, nested suites, variants, duplicate keys, mixed projects, unrelated host failures, stale mappings and snapshot compatibility. |
| Q2 · Host | Fresh installed Vitest consumer. Ordinary positive and intentional negative runs with expected exits, counts, task outcomes, late failures and unhandled errors checked independently. Include concurrent workers, retries, repeats, watch reruns and missing finalization. |
| Q3 · Scope | Direct Node with no UI peers. Typed return values, aborted setup, late completion, overlapping calls, ignored promises, cleanup order, signal disposal, writer rejection and state isolation across concurrent attempts. |
| Q4 · HTTP and service | Separate injected-handler and real loopback profiles. Check method, origin, redirect, body limit, malformed JSON, cancellation mid-read, schema and business failures, delayed write and exactly one dispatch. Check reset and outbox isolation. |
| Q5 · UI and component | Supplied browser with two independent contexts, duplicate controls in separate mounts, exact absence and ambiguity, unmount and teardown, render deadline, real review flow and API readback. Prove declared UI-free paths launch no browser. |
| Q6 · Reporting | Golden outcomes from the fault table. Unknown, malformed, oversized and malicious artifacts. Verify HTML, terminal and JSON agree. Keyboard navigation, text plus color, no remote requests and no automatic writes. |
| Q7 · Human and assisted | Manual draft, missing assertion, unsupported action, secret slot, rejected export, clean rerun, scripted executor, verified hit, miss, stale and partial replay, live assertion denial and zero-call counters. Any real model quality study is separate. |
| Q8 · Delivery | Independent installed package with pinned consumer lock, file allowlist, hashes, type tests, old/new exports, opt-in imports and migration/backout examples. Fresh run receipts include source, environment, commands, actual counts, failures and limitations. |

Inject sentinel values into headers, bodies, query strings, control names, goals,
DOM text, task titles, assertion diffs, schema paths, thrown messages and nested
objects. Inspect every exported byte including escaped forms. A clean screenshot
does not validate machine-readable artifacts. Verify denied capabilities cause
no dispatch.

## Promotion and recovery

Follow [repository execution boundaries](../../../AGENTS.md). Propose each new
packet with a fixed case list, allowed inputs, environment, resource limits,
cleanup and expected exits before executing it. No old acceptance workflow,
sealed fixture or release tag is reused as an execution target. Keep the new
receipts under a separate dated results path. Do not count simulations as a
real server, device, model or installed consumer.

Roll out per consumer in report-only mode. Compare against host outcomes before
requiring completeness. On a reporter regression, disable the new reporter and
keep the full host suite running. On an adapter regression, revert the affected
fixture or pin the prior dependency. Preserve failed receipts, publish limitations
and repair with a fresh candidate. Never rewrite a released package.
