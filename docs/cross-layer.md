# Find the smallest failing check

**Source preview · 26 December 2026.** The 0.2.0 candidate predates these
exports. Use this checkout with Node 24+. The [original web session](architecture.md)
continues to work independently.

A reviewer clicks **Mark reviewed** and the app still says “Awaiting review”.
Which test should a developer run first? Start with a literal expectation such
as `{ id: 1, state: 'reviewed' }` and check it at independent boundaries.

| Layer | A useful question | What to exercise |
| --- | --- | --- |
| Unit | Does the state transition work? | The pure function with a pending item |
| Integration | Does a retry create duplicate events? | The service with a fresh store and outbox |
| API | Does HTTP 200 carry the new state? | A Fetch handler or a running server |
| UI | Can a person see the change? | An exact check in a fresh browser context |

Use the cheapest check that can reproduce the symptom. Passing the first two
and failing the third narrows the next investigation to the handler and the
code it calls. It does not prove which line caused the bug. A missing layer
is unobserved, never a pass.

## Independent checks in Vitest

[The Vitest example](../examples/behavior.test.ts) registers one ordinary
test per supplied key via `defineBehavior(test, name, checks, options)`.
Name them with a stable, public behavior label. Vitest can filter, retry,
schedule and report the tests separately. Its signal reaches each operation.
Supply fresh data in each check so order and concurrency do not matter.
The only common state in the example is an array of trace snapshots.

With the project's existing Vitest executable, select just the API check
using `vitest run examples/behavior.test.ts -t '\[api\]$'`. Add an
`integration(signal)` callback or a `ui(session, signal)` callback to the
checks object as needed. Only a UI check needs `options.ui.createDriver`.
To use ordinary extended Vitest fixtures, call `traverse` inside your test
and pass the test's `signal` explicitly.

## One workflow with dependent steps

For a single workflow, await the steps in order. Each returns its callback's
value, which stays out of the report. One UI step owns one fresh session.
Keep related browser interactions in that step.

```ts
import { contract, traverse } from '@alvarovillalbaa/traverse';
import { createPlaywrightDriver } from '@alvarovillalbaa/traverse/playwright';
import { formatTrace } from '@alvarovillalbaa/traverse/report';

// The consumer supplies browser, baseURL and signal for its own test app.
const item = contract({ id: Number, state: 'pending' });
await traverse('Review a new checklist', async t => {
  const pending = await t.api('Create a checklist', async request => {
    const response = await request('/checklists', { method: 'POST', json: {} });
    response.expectStatus(201);
    return item.check(response.json());
  });

  await t.ui('Mark reviewed', async ui => {
    await ui.app.open(`/checklists/${pending.id}`);
    await ui.screen.getByRole('button', { name: 'Mark reviewed' }).click();
    await ui.check(ui.screen.getByRole('status', { name: '' })).hasText('Ready for review');
  });

  await t.api('Check persisted state', async request => {
    const response = await request(`/checklists/${pending.id}`);
    response.expectStatus(200);
    contract({ id: pending.id, state: 'reviewed' }).check(response.json());
  });
}, {
  signal,
  api: { baseURL, fetch },
  ui: { createDriver: ({ signal }) => createPlaywrightDriver(browser, { baseURL, signal }) },
  onTrace(trace) { console.log(formatTrace(trace)); },
});
```

These illustrative routes require a consumer app with shared test data.
API requests and the UI have separate cookies and no automatic authentication.
The consumer owns test data cleanup and the browser. Closing the session
releases its context. No HTTP side effect is rolled back.
For a local, socket-free alternative see [review.mjs](../examples/review.mjs).

## Reusable contracts

```ts
const receipt = contract({ paid: true, lines: [{ sku: String, units: Number }] });
const value = receipt.check({ paid: true, lines: [{ sku: 'A', units: 2 }], extra: 7 });
// value contains only paid and lines. A string quantity fails at $.lines[0].units.
```

Use strings, finite numbers, booleans and null for exact values. Use
`String`, `Number` and `Boolean` for the corresponding primitive types.
Objects require every declared field as an own enumerable data property.
Extra fields are ignored. A one-element shape like `[Number]` checks every
item and accepts an empty list. Use a host assertion for length, ranges,
cross-field invariants or custom semantics. A return value of `false` is data.
Throw or use an assertion to signal failure.

The shape is captured once. Successful checks return a frozen projection,
including nested arrays and objects. Both shape and checked projection are
bounded to 10,000 nodes with a maximum shape depth of 32. Direct mismatches
throw `TraverseError` with code `assertion_failed` and an authored field path.
Non-identifier or long keys appear as numbered fields.

## HTTP without a browser

`createApi({ baseURL, fetch, signal?, timeoutMs? })` works independently.
Inside `t.api`, the runtime supplies the signal. Pass native `fetch` explicitly
to reach an HTTP(S) server, or supply a local `(request: Request) => Response`
handler, synchronous or async. The local handler exercises request and
response code in process. DNS, TLS and server routing remain untested.

- Use `await request(path, { method, headers, json })`. The default is GET.
  HEAD, POST, PUT, PATCH, DELETE and OPTIONS are supported. GET and HEAD
  have no body. JSON is UTF-8 with a 64 KiB limit.
- Resolve paths relative to the configured base URL. A leading slash starts
  at the origin root. Foreign origins, embedded credentials and fragments
  are rejected. Use a base without a query string. Redirect handling is
  manual, so 3xx statuses are testable. A custom transport is trusted code.
- Call `response.expectStatus(200)` or assert the numeric `response.status`.
  HTTP errors are testable results. `header(name)`, `text()` and `json()`
  are synchronous after the response is buffered. Responses must be UTF-8,
  at most 64 KiB. The request deadline includes reading the body.

## Reports and limits

`traverse` resolves to an immutable trace on success and rejects on failure.
Use `onTrace` to collect both outcomes. Format one with `formatTrace(trace)`,
serialize using `JSON.stringify`, or write `renderReport(traces)` from
`@alvarovillalbaa/traverse/report` to a caller-chosen HTML file. The renderer
uses native disclosure controls and internal links, with no scripts or network.
Pass 1–500 traces with at most 10,000 steps including UI operations. Group
only comparable traces. Repeated names share a row, retries remain separate
observations and cumulative duration sums traces even if they ran in parallel.

Trace names, step labels and contract keys are public report content. Use
static labels (1–96 characters) and keep secrets and personal data out of them.
Trace fields omit callback results, HTTP metadata and payloads, locators, UI
content, goals, form values and raw errors. The test runner still receives
original host assertion errors, which can include application data.

| Limit | Default | Maximum |
| --- | ---: | ---: |
| Workflow `timeoutMs` | 30 s | 300 s |
| Outer `stepTimeoutMs`, including a whole UI callback | 5 s | 30 s |
| API `timeoutMs` per request | 5 s | 30 s |
| Steps per workflow | 100 | 100 |
| Trace callback after the workflow | 3 s | 3 s |

The earliest applicable deadline wins. Browser setup, operations and cleanup
retain their [session limits](architecture.md). Allow time for cleanup and
trace delivery in the host timeout. Await all steps and requests sequentially.
Empty bodies and unfinished work fail. A failed operation stays failed even
if caught. Opaque callbacks can outlive cancellation, so honor the supplied
signal in service code. Traverse cannot interrupt synchronous JavaScript.
Trace delivery errors reject the call and leave the recorded operation outcome
intact. Vitest owns the final verdict.

An optional UI executor can still act or assert inside a UI step. A subsequent
eligible UI assertion remains necessary for memory replay. A passing API,
unit or integration check can never validate a recording.

## Verification

The following is the focused Node 24 check scope for this source preview.
It uses in-memory handlers, an authored UI driver, host callbacks and timers.
It requires no dependency installation, production data or live model.

```sh
node --test --test-concurrency=1 --test-timeout=10000 \
  tests/unit/contract.test.mjs tests/unit/api.test.mjs \
  tests/unit/traverse.test.mjs tests/unit/report.test.mjs
node examples/review.mjs --json
node examples/review.mjs --broken --html > review.html
```

Expected outcomes are a passing suite, three passing traces, then an intentional
exit 1 with an API mismatch at `$.state`. [The type consumer](../tests/fixtures/cross-layer-types.ts)
is for strict compilation only. See [acceptance](acceptance.md) for what has
actually been verified. No speedup, installed-consumer compatibility, real
browser result or new release follows from authoring these checks.
