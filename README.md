# Traverse

<!-- project-family:start -->
> **Project family:** [Developer Tools & Extensions](https://github.com/alvarovillalbaa#developer-tools-and-extensions) · **Area:** Testing
<!-- project-family:end -->

**Test one behavior at several layers and see where it breaks.** Run a rule in
memory, check a service or HTTP response, or drive a browser. Use ordinary
assertions and one shared contract. Vitest owns the tests. The same operations
also work in a Node script, with no model or browser required for non-UI checks.

**HTTP 200. Still pending?** Follow a regression from the review rule to the response serializer.

[![Three independent checks show a passing rule and service, an API mismatch at $.state and an unobserved UI](docs/launch/preview.png)](docs/launch/index.html)

**[Open the offline demo](docs/launch/index.html)** · [Watch the 30-second walkthrough](docs/launch/demo.mp4) · [Five use cases](docs/launch/use-cases.md) · [Contributing](CONTRIBUTING.md) · [MIT](LICENSE)

On GitHub, use **Download raw file** on the demo and open the saved HTML in a browser. No sign-in, API key or server required. Select each check, then switch to **Correct API**. The file illustrates the source example with synthetic data. It does not launch Vitest or Playwright.

**Run the actual cross-layer example** from the source checkout with Node.js 24+. No install required. See the [browser candidate](#use-the-browser-candidate-in-an-existing-project) for the earlier, separately versioned package.

```sh
node examples/review.mjs
```

---

## Try a regression in under a minute

From this source checkout with Node.js 24+, run the [checklist demo](examples/review.mjs).
It needs no install, network, browser or keys.

```sh
node examples/review.mjs
node examples/review.mjs --broken --html > review.html
```

The second command is designed to exit with **1**. Open `review.html` locally.
The injected bug leaves HTTP status 200 intact while the serializer returns
`pending`. The report links the failing API step to the `$.state` mismatch.

| Expected demo result | Unit | Integration | API | UI |
| --- | --- | --- | --- | --- |
| Review a pending checklist | Pass | Pass | Fail at `$.state` | Unobserved |

## One behavior, independent Vitest tests

```ts
import { test } from 'vitest';
import { contract } from '@alvarovillalbaa/traverse';
import { defineBehavior } from '@alvarovillalbaa/traverse/vitest';
import { review, handler } from './app';

const reviewed = contract({ id: 1, state: 'reviewed' });

defineBehavior(test, 'Review a pending checklist', {
  unit: () => reviewed.check(review(1)),
  async api(request) {
    const response = await request('/review/1', { method: 'POST' });
    response.expectStatus(200);
    reviewed.check(response.json());
  },
}, { api: { baseURL: 'https://checklist.invalid/', fetch: handler } });
```

Each layer gets its own test. Use `-t '\[api\]$'` with Vitest to isolate API checks.
Use [the self-contained Vitest example](examples/behavior.test.ts) or
[combine steps in one workflow](docs/cross-layer.md) when a later operation
needs an earlier result. The guide covers typed contracts, explicit HTTP
transport, cancellation, optional UI sessions, JSON and offline HTML reports.

**Source preview.** These additions are available in this checkout only.
The existing GitHub candidate below covers the earlier browser API.

## Browser package and verification history

**Verified core web profile.** Traverse has [45 passing core checks](docs/results/2026/10-31/local-checks.md)
and [17 accepted installed-consumer contracts](docs/results/2026/10-31/consumer-checks.md),
including eight real Chromium journeys. The [0.2.0 candidate package](https://github.com/alvarovillalbaa/traverse/releases/tag/v0.2.0-candidate.1)
is downloadable, with [verified anonymous installation](docs/results/2026/11-13/package-delivery.md).
The [owning contract](docs/spec.md) preserves the complete delivery
requirements and proof boundaries.

The optional 0.2.0 OpenAI executor also has [26 unit passes, two real Chromium
passes and a scoped installed type check](docs/results/2026/11-12/openai-checks.md),
using authored Responses decisions without live model calls.

The web adapter uses your existing Vitest and Playwright installations. It creates one
fresh browser context per session, bounds operations and cleans up that context.
Vitest keeps collection, retries, test verdicts and reporting. No model, account,
browser launch, package installation, telemetry or cloud service is discovered
or started by the library.

### Use the browser candidate in an existing project

Node.js 24+; consumer-supplied Vitest 4 and Playwright 1.57 APIs are the inspected
integration profile. Install the source package into your existing test project
only after reviewing your dependency changes. Traverse has no runtime dependencies.
Browser binaries and third-party tools are not included or downloaded.

```sh
npm install --ignore-scripts https://github.com/alvarovillalbaa/traverse/releases/download/v0.2.0-candidate.1/alvarovillalbaa-traverse-0.2.0.tgz
```

This installs the GitHub candidate; this delivery does not publish to npm. The
archive preserves its qualified documentation snapshot. Current linked receipts
record later acceptance without rebuilding the archive.

```ts
import { test as base } from 'vitest';
import type { Session } from '@alvarovillalbaa/traverse';
import { createPlaywrightDriver } from '@alvarovillalbaa/traverse/playwright';
import { createUiFixture } from '@alvarovillalbaa/traverse/vitest';

// browser is your explicitly created Playwright Browser.
const test = base.extend<{ ui: Session }>({
  ui: createUiFixture({
    createDriver: ({ signal }) => createPlaywrightDriver(browser, {
      baseURL: 'http://127.0.0.1:4177/', signal,
    }),
  }),
});

test('marks a checklist reviewed', async ({ ui }) => {
  await ui.app.open('/');
  await ui.screen.getByRole('button', { name: 'Mark reviewed' }).click();
  await ui.check(ui.screen.getByRole('status', { name: '' }))
    .hasText('Ready for review');
});
```

The complete [example](examples/journeys.test.ts) owns its browser launch/close
explicitly and uses an [authored local app](examples/app/index.html). Its separate
`node examples/server.mjs` command serves only that app on loopback. Nothing in
the example is run by importing Traverse. Actual execution still needs its
reviewed browser/runner environment; a source example is not acceptance proof.

## Exact interaction and checks

Select by role and exact accessible name, label, text, or test ID. Locators expose
`click()`, `fill(value)` and supported `press(key)` actions. Actions and text/value
checks require one matching control. `check(locator)` supports `isVisible()`,
`hasText(text)`, `hasValue(value)` and `count(number)`. Text/value comparisons use
the exact returned values; lookup whitespace semantics belong to Playwright.
Count checks can assert an absent control.

The initial defaults are a 30-second session, five-second steps, three-second
cleanup, 20 actions and ten agent steps. Operations on the same session must be
awaited sequentially. Different tests receive isolated contexts. A timeout or
abort fences subsequent work; it does not undo actions already performed.
Failed sessions remain failed: closing cleans the owned context and then rejects
with the terminal reason. This exposes idle cancellation/timeouts and failed
steps even when a body forgot to await them. Use passing negative checks such
as `count(0)` for an expected absence. Blocking synchronous user code cannot be
preempted; elapsed-time checks reject its late return.

Explicit navigation must use the configured HTTP(S) origin. The adapter checks
the current URL around operations and stops without returning foreign UI data
when navigation leaves it. This check detects attempted navigation; it does not
prevent every outgoing request or redirect. There is no network sandbox.

## Bring an executor deliberately

An optional executor receives `{mode,goal,observation,signal,act}`. The observation
is bounded URL/ARIA content. `act(action)` is runtime-owned, validates the target,
counts actions and returns fresh bounded UI data. In `act` mode the executor
returns `{status:'done'}` or `{status:'blocked'}`. Assertion mode cannot mutate
the app and must return `passed`, `failed` or `blocked` explicitly.

```ts
import { openSession } from '@alvarovillalbaa/traverse';

const ui = await openSession({
  createDriver,
  executor: yourExplicitExecutor,
});
try {
  await ui.app.open('/');
  await ui.agent.act('Mark this checklist reviewed');
  await ui.check(ui.screen.getByRole('status', { name: '' }))
    .hasText('Ready for review');
} finally {
  await ui.close();
}
```

Import `openSession` from the main package for direct sessions. No executor is
configured by default. Your executor owns any provider, credentials, redaction
and inference spending; runtime action limits do not meter opaque model calls.
Treat observations as untrusted app data. Late results cannot relax the runtime's
limits or continue dispatching actions after the step ended.

### Optional OpenAI transport (0.2.0)

```ts
import { createOpenAIExecutor } from '@alvarovillalbaa/traverse/openai';

const executor = createOpenAIExecutor({
  apiKey: yourExplicitKey,
  model: yourExplicitStructuredOutputsModel,
  maxRequests: 6,
  maxOutputTokens: 512,
});
// Pass executor to openSession or createUiFixture, alongside createDriver.
```

This opt-in adapter uses the Responses REST API through the host's `fetch`.
Importing or constructing it performs no I/O. It discovers no key, model or
account. Each request sends the goal and current bounded URL/ARIA observation
to the selected provider; choose an app/data scope suitable for that transfer.
Observations remain untrusted data. Versioned instructions reduce ambiguity
but do not establish prompt-injection resistance or model quality.

The defaults are six requests per executor invocation and 512 output tokens per
request (including any reasoning tokens); configurable maxima are 20 and 4096.
There are no retries, hidden history or provider tools. Exhaustion returns
`blocked`; runtime step/action/session limits still apply. These are request
and output bounds, **not a dollar spending guarantee**. A model that needs more
output budget may return incomplete; that fails rather than passing a step.

Requests use `store:false` and `stream:false`; this does not promise zero
provider retention. Strict structured decisions are revalidated locally.
Responses over 64 KiB, refusals, incomplete results, ambiguous output, redirects,
HTTP failures and malformed decisions fail with finite errors. Cancellation is
passed to transport and fences late actions. A provider's `done` verdict still
needs your deterministic check to verify the app outcome and qualify replay.
Semantic assertions propose no actions and always execute live.

`endpoint` optionally selects a caller-owned HTTPS Responses-compatible URL;
credentials, queries and fragments in that URL are rejected. Redirects are not
followed. `allowLocalHTTP:true` permits HTTP only to 127.0.0.1 or [::1] for
authored fixtures. An explicit `fetch` override is available for controlled
transports. Its [focused new checks passed](docs/results/2026/11-12/openai-checks.md);
no real model execution or inference quality is claimed.

## Replay after verification

Pass `replay:{scope,store:createMemoryReplayStore()}` to opt in. Choose a scope
that identifies your app version and test. The exact goal and initial UI
fingerprint further bind each lookup. A completed agent action remains pending
until a later deterministic locator visibility/text/count check passes and the
observed URL/ARIA state has changed. An already-true check with unchanged UI
does not create a recording; test authors still own whether their check verifies
the stated goal. A
passing Vitest test, arbitrary value assertion or model verdict does not qualify
the recording. Intervening manual actions invalidate pending actions.

Only click/press sequences are replayable in this profile. Fill values, value
checks and model verdicts are not cached. Recordings remain in explicit local
memory; there is no automatic disk, server or cross-test persistence. On a later
hit, Traverse rechecks the context, targets, qualifying check and exact final UI
fingerprint. Divergence
after replay begins fails; it does not blindly repeat actions through a live
executor. Semantic assertions always execute live.

The second example labels its executor as scripted and verifies a record/replay
journey. That demonstrates the executor seam; it is not an AI quality claim.

## Evidence and verification

`ui.evidence()` returns detached bounded lifecycle/step records with finite
status/error codes and timings. It excludes goals, raw ARIA observations, targets,
fill values and raw driver errors. Lifecycle is distinct from the Vitest verdict.
An optional fixture `onEvidence` callback is explicit; no report is written or
uploaded automatically. Its `testState` context is the runner state observed
during teardown, before any later fixture/report failure changes the final
verdict. Cleanup and evidence callback failures remain visible to Vitest.

```sh
node scripts/check.mjs
git diff --check
```

The source checker parses JavaScript, package metadata and local references
without importing product/test modules. Declaration/example syntax and exact
authored check scopes are recorded in [acceptance](docs/acceptance.md). No test,
browser, model, install, CI or hosted result is implied by a static check.

The installed profile used Node 24.21.0, Vitest 4.0.16, Playwright 1.57.0 and
TypeScript 5.9.3. Its seventeen contracts comprise three lifecycle passes, six
validated intentional failures and eight browser passes. Reproduce it using
the receipt's immutable source `6364d80c6bd8ba14c0afdc4c2e87769e993e7b09`;
the consumer controller verifies that revision's frozen fingerprints and lock.
The 0.2.0 optional adapter has its own focused scope. Historical evidence applies to
the recorded revisions. See [the source preview checks](docs/cross-layer.md#verification)
for the distinct scope here.

## Files and provenance

- `src/traverse.js` orchestrates steps. `src/contract.js` and `src/api.js` also work independently.
- `src/report.js` renders trace data locally.
- `src/session.js` and `src/replay.js` handle browser sessions and verified replay.
- `src/playwright.js` and `src/vitest.js` integrate with consumer tools.
- `types/`, `examples/` and `tests/unit/` contain declarations, examples and contract tests.

The design draws on [e2e-inc/e2e](https://github.com/e2e-inc/e2e)
and the [Vitest and Playwright contracts](docs/references.md).
Implementation and examples are original. MIT licensed.
