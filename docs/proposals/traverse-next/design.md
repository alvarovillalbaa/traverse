# Design · link independent tests and trace mixed workflows

[Plan](README.md) · [Walkthrough](walkthrough.md) · [Delivery](delivery.md) · [Qualification](qualification.md)

**Proposed, additive design.** Use two independent entry points into the same
report. Link existing host tests by identity. Opt into a scoped trace only when
step detail or resource management helps. A row in the report is an association
between tests, never a sequence the runner must execute.

## What exists at the baseline

| Source | Consequence |
| --- | --- |
| [Package and exports](../../../package.json) | Preserve the root, Playwright, Vitest and OpenAI imports, dependency-free ESM and structural declarations. No default side effects. |
| [Session](../../../src/session.js) and [types](../../../types/index.d.ts) | Setup eagerly requires a five-method UI driver. Operations resolve without a payload. Value-returning operations need their own scope. |
| [Vitest fixture](../../../src/vitest.js) | Finalization observes a provisional task state. Failed setup may yield no session. The reporter must handle both. |
| [Playwright](../../../src/playwright.js) | A new context belongs to Traverse. The consumer owns the browser. URL checks can detect a foreign navigation after it happens. |
| [Replay](../../../src/replay.js) and [protocol](../../../src/protocol.js) | Hashes bind identity, but the record can contain literal targets and expected text. Evidence and reusable recordings need separate treatment. |
| [Existing verification](../../acceptance.md) | Historical evidence applies to its exact profile. Additional modules need fresh consumer and failure evidence. |

## Data flow

```mermaid
flowchart TD
  F["Reviewed case fixtures"] --> V["Independent Vitest tests"]
  V --> H["Host results at run end"]
  V --> S["Optional scoped steps"]
  D["Direct Node script"] --> S
  S --> T["Redacted attempt traces"]
  H --> J["Match tests and attempts"]
  T --> J
  M["Expected checks by profile"] --> J
  J --> R["Local report"]
  J --> C["Completeness check"]
  R --> P["Preview a focused Vitest run"]
```

### Case identity and selection

Use the reviewed key `(caseId, caseVersion, layer, checkId)`. A case is one
behavior and input variant. Assign a new version when inputs, expected outcomes
or observables change. Give parameterized cases explicit variant IDs. Keep
mutable data, generated IDs and test ordering out of the key.

* `caseName(spec, layer, check)` returns a reserved prefix followed by an
  optional user-authored title. It leaves callback identity, fixture destructuring,
  nested suites, host options and native assertion diffs intact. An equivalent
  helper can prefix existing titles. Document effects on name filters and
  snapshots. Allow a local mapping for tests that cannot change names.
* Parse an anchored prefix from the individual host test name. Allow reviewed
  lowercase IDs matching `^[a-z][a-z0-9._-]{0,63}$`, a positive bounded version,
  and a closed layer enum. Reject malformed reserved names and conflicting
  mappings. Ignore unrelated tests in the matrix while retaining overall host
  failure. Never export the free-text suffix.
* A release manifest names required keys per project and fixture profile. Each
  row declares its observation group and boundary order, for example
  `state` across unit, service, API and UI. A component using a supplied state
  is a sibling. Missing prerequisites are visible, with no universal assumption
  that a passing component precedes the browser. Validate unique keys and
  acyclic relationships before matching.
* Resolve a local rerun from trusted project configuration and current collection.
  Preview the exact project, relative file and escaped name filter as arguments.
  Reject stale revision or configuration, traversal, missing or multiple matches.
  Never execute a shell string, path or command from an imported report. Recheck
  selected IDs and count after execution. Vitest owns the run.

### Join rules and failure attribution

The host adapter reads completed cases, run termination and unhandled errors.
Validate against the pinned [Vitest results API](https://github.com/vitest-dev/vitest/blob/v4.0.16/packages/vitest/src/node/reporters/reported-tasks.ts#L167-L222)
in a fresh consumer. The existing [receipt reporter](../../../tests/fixtures/vitest-receipt-reporter.ts)
is test infrastructure. Leave that reporter and its version lock untouched.

1. Partition by suite run ID, source revision, manifest digest and fixture
   profile. Within each project match every shard once. Bind the
   reviewed key to one host task, then match trace events using task, worker,
   attempt and sequence. Combine Node and web results only for explicitly
   compatible project owners declared in the same profile. A repeated test
   or watch cycle gets a distinct identity.
2. Record start before resource acquisition. Close the trace after cleanup.
   Store host final result separately. A direct script has `host = absent`.
   A linked native test can lack a trace. If detailed attempt joins are
   unavailable, report only final result and known retry count. Never synthesize
   attempt histories or silently substitute a teardown state.
3. Keep failures by phase — setup, operation, assertion, cleanup, evidence,
   host and interrupted. Preserve original assertion errors for the local host.
   The optional `assertAt` fixture awaits one assertion callback, records a
   stable assertion ID and failure phase, and rethrows unchanged. Classify
   known assertion failures only. Treat timeouts and driver failures separately.
   Report a generic host failure when finer attribution is unavailable.
   Retain failed attempts after a successful retry and label the result flaky.
4. Report required, observed, omitted by focus, skipped, missing and unsupported
   separately. Unknown schema, duplicate owners, absent final result, missing
   shard, mismatched build, corrupt artifact or truncated required data makes
   completeness indeterminate. A full green result requires the real host
   success, completed matching manifest, no unhandled errors and every required
   check passed. A separate policy may reject flakes. Never override a host failure.
5. In a failed observation group, offer the lowest-cost **candidate** among
   comparable, failed behavior checks. Use declared boundary order, then
   comparable median elapsed time and stable ID as tie-breakers. Show multiple
   independent candidates if needed. Exclude infrastructure errors and skipped
   tests. Confirm reproduction only on a matching case, check, assertion ID
   and failure phase in a fresh focused run at the same revision and profile.
   Generic host failures can be rerun but cannot confirm reproduction. A pass
   marks an inconsistent result. Neither establishes cause.

For example, the following is a proposed **portable projection of one result**.
The run envelope separately supplies revision, manifest digest, shard counts
and completion. Numbers are illustrative.

```json
{
  "schema": "traverse.result/1",
  "caseId": "review.first", "caseVersion": 1,
  "layer": "api", "checkId": "state",
  "profile": "local", "project": "node",
  "host": "failed", "retries": 0,
  "trace": "failed", "phase": "assertion", "assertionId": "state",
  "code": "assertion_failed", "durationMs": 18
}
```

## Scoped operations

Proposed surface for a workflow with several operations. Reconcile naming
with any landed work first. Keep a single implementation of each capability.

```ts
await traverse('review.repeat', async t => {
  const id = await t.api('seed', async request => seedPending(request))
  await t.ui('review-twice', async ui => reviewTwice(ui, id))
  const events = await t.api('read-events', request => readEvents(request, id))
  await t.unit('one-event', () => expect(events).toHaveLength(1))
}, { signal, api, ui, onTrace })
```

Here the **test** belongs to the mixed layer. Its API and unit **steps** never
fill independent coverage cells. The caller supplies options, helpers and a
fresh fixture namespace. Vitest or an explicit script owns the outer body.

| Module boundary | Contract to implement or reuse | Main failure cases |
| --- | --- | --- |
| Scope and deadlines | `unit<T>` and `integration<T>` accept a signal and return the awaited value. Resolve typed values only to the caller. | Prohibited overlap, late completion, unawaited work, throw, abort and blocked event loop |
| HTTP and contracts | Inject a Request handler or fetch. Require base origin and manual redirect handling. Bound JSON input, streamed response bytes and total time through body consumption. Check status and authored value/shape separately. | Foreign URL, credentials in URL, redirect, body stall, malformed JSON, over-limit stream, wrong field type, 4xx expected by the test |
| Service fixtures | Pass consumer collaborators into integration steps. Declare real, in-memory and stubbed dependencies in a reviewed profile. Reset test-owned resources per attempt. | Duplicate event, dirty state between retries, late resource acquisition, cleanup failure |
| Component | Start in Node with a consumer-provided mounted root, query functions, interaction helpers and unmount. Scope lookups to that root. | Duplicate labels, sibling root leak, rejected render, unsupported layout check, leaked handlers |
| UI | Open an isolated session lazily inside a UI step. Reuse exact locator semantics. Support bounded read-only polling through a new primitive before making a terminal assertion. | Ambiguity, foreign navigation, unresolved render, cancellation, attempted retries of writes |
| Reporting | Build text, JSON and self-contained HTML from the same validated projection. Supply an optional host reporter and manifest checker. | Missing verdict, duplicate ID, unsafe string, writer timeout, partial run |

**Runtime invariants**

* One monotonic scope deadline and shorter operation budgets. Pass the smaller
  remaining bound to child operations. Use one active scope step, with independent
  scopes for concurrent tests. A UI step calls the child session directly.
  Never reenter the parent lock. No automatic retries of writes.
* Register disposal immediately on acquisition. On stop, reject new work, abort
  pending operations and release only owned resources in reverse order, once,
  under a bounded cleanup budget. Dispose late resources on arrival. Preserve
  body, cleanup and evidence failures together. Cancellation cannot reverse an
  external side effect or preempt arbitrary synchronous user code.
* Each UI step closes before another layer runs. Pending replay cannot cross
  the boundary. Keep `openSession`, `createUiFixture` and v1 session evidence
  compatible. Do not implement polling by catching a failed sticky session.
* For HTTP, require an explicit origin and reject unsafe destinations before
  dispatch. A caller-supplied transport is trusted code. No network sandbox,
  shared browser cookies, automatic authentication or inferred endpoint.
* Keep Node-only imports out of any future browser bundle. Prove a second
  runtime with a separate import graph before advertising browser-native components.

## Three separate data lifetimes

| Data | Allowed use | Boundary |
| --- | --- | --- |
| Report | Review timings, approved IDs, finite codes, counts, result and completeness | In memory by default. Write only to an explicit destination. Validate imports, reject excess size/depth and unsupported schemas. Escape all renderers. |
| Authoring draft | Generate exact TypeScript from reviewed operations on a synthetic fixture | Temporary local buffer. Use typed placeholders for private values and reviewed locator aliases. Surface gaps. No automatic recording or export. |
| Verified replay | Repeat qualified UI click/press actions within an explicit scope | Local memory only. Never feed cached entries into a report, draft or shared artifact. |

Allow only manifest-approved public IDs in shared exports. Replace unmapped
names with run-local ordinals or block export if identity would be ambiguous.
Exclude raw URLs, headers, bodies, secrets, input data, model goals and answers,
DOM/ARIA, screen captures, arbitrary labels, paths, thrown messages and stacks.
Keep local host diagnostics separate. Proposed import ceilings are 1,000 nested
events per result, 10,000 result rows and 8 MiB per imported report. Preserve
any stricter producer and renderer limits. Reject oversize
inputs before rendering. HTML works offline without active content or remote assets.

## Optional automation

| New policy | Exact code | Agent action | Semantic assertion |
| --- | --- | --- | --- |
| Default deterministic | Enabled | Denied before executor or observation | Denied |
| Verified replay only | Enabled | Read-only checked hit or fail. No live fallback or store mutation. | Denied |
| Assisted, explicit executor | Enabled | Bounded live execution on allowed pre-dispatch miss, optional verified replay | Live, read-only and identified as semantic |

Enforce these policies on the new scoped interface without changing legacy
defaults. Missing, invalid or stale entries fail in replay-only mode. After any
dispatch, divergence always fails. Only changed UI plus a later successful exact
visibility, text or count check in the same session qualifies a recording. Fills,
value assertions, HTTP results, model verdicts and passing host tests cannot
qualify it. Test all paths with a counting executor. Zero inference applies
to Traverse-controlled operations. An arbitrary callback can still perform I/O.

The guided session and any future stdio tool adapter share a finite list of
capabilities — inspect, act, check, preview and close. Limit origin, duration,
steps and writable actions. Reject unsupported operations. No arbitrary code,
shell, automatic source edits or unattended promotion. Keep provider qualification
separate from deterministic release evidence.
