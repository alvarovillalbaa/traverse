# One behavior from report to regression

[Plan](README.md) · [Design](design.md) · [Delivery](delivery.md) · [Qualification](qualification.md)

This is a proposed user experience. The snippets illustrate contracts for
review and the tables use synthetic outcomes. They are not commands or exports
of the delivered package.

## A developer follows a failure

The existing [checklist app](../../../examples/app/index.html) changes a text
label entirely in the page. Leave it intact. Build a **second** example with a
pure state transition, service, loopback HTTP handler, independently mountable
view and browser client. Start every test with its own pending checklist.

**Behavior** — marking a pending checklist reviewed returns a reviewed checklist
and displays “Ready for review”. A repeated request must emit only one review
event in total. These are two different expectations.

| Case ID | Independent input | Expected observations | Required checks |
| --- | --- | --- | --- |
| `review.first` | Pending, one review | State `reviewed`, HTTP 200, visible “Ready for review” | Unit, HTTP and browser initially. Add service and component when available. |
| `review.repeat` | Pending, two explicit reviews | Same state, exactly one event in a test-owned outbox | Service and mixed workflow. An unchanged label proves nothing about event count. |
| `review.missing` | Nonexistent checklist | HTTP 404 with `not_found`, empty outbox | HTTP and service. No UI required. |

Store literal expectations in reviewed test data. Never derive them by calling
the production reducer or reusing its serializer. A layer checks its own
observable result. The contract binds those observations without pretending
they all use the same interactions.

### Start with one ordinary test

Proposed adoption path using plain Vitest and a pure title helper. The
consumer imports its own reducer and the shared fixture. `caseName` formats
only the reviewed identifiers, for example `[trv/review.first/v1/unit/state]`.

```ts
import { expect, test } from 'vitest'
import { caseName } from '@alvarovillalbaa/traverse/vitest'
import { review } from './domain'

const first = {
  id: 'review.first', version: 1,
  initial: 'pending', state: 'reviewed', label: 'Ready for review'
} as const

test(caseName(first, 'unit', 'state'), () => {
  expect(review(first.initial)).toBe(first.state)
})
```

In a single file the author can stop here. No server, schema library, model,
browser or reporter is required. Existing `test.extend` fixtures, assertions and
hooks stay in the host. A linked test without a reporter still fails normally.
Only the reviewed ID, version, layer and check key are eligible for export.

### Add independent HTTP and browser tests

The following examples use **project fixtures**. `apiTest` supplies an explicit
request client and private loopback server. `webTest` supplies a separate
server and the existing [UI fixture](../../../src/vitest.js) backed by the
consumer's browser. Keep each in a separate test module so the API project
never imports browser setup.

The optional fixture `assertAt` records a reviewed assertion ID and its
outcome against the current attempt, then rethrows the original failure.
It distinguishes a broken request, a wrong status and a wrong state. In
this example both fixtures supply it. Plain tests still work without it.

```ts
// review.api.test.ts
apiTest(caseName(first, 'api', 'state'), async ({ request, assertAt }) => {
  const response = await request('/checklists/1/review', { method: 'POST' })
  await assertAt('http-status', () => expect(response.status).toBe(200))
  const body = await response.json()
  await assertAt('state', () => expect(body).toMatchObject({ state: first.state }))
})

// review.ui.test.ts
webTest(caseName(first, 'ui', 'status'), async ({ ui, settled, assertAt }) => {
  await ui.app.open('/')
  await ui.screen.getByRole('button', { name: 'Mark reviewed' }).click()
  await settled()
  const status = ui.screen.getByRole('status', { name: '' })
  await assertAt('label', () => ui.check(status).hasText(first.label))
})
```

The fixture tracks pending work before the click. `settled()` waits for
dispatched work and rendering within a deadline. An unwired button leaves
the fixture idle with the old label. A stalled request produces a separate
timeout. Never click again to wait for an effect.

For code bases with no shared data model, supply just `{ id, version }`. An
already written callback can remain unchanged. An optional manifest lists
required checks and environments in CI. Without it, display “observed checks”
and make no completeness claim.

### Read the result

Inject a serializer that returns `pending` after the service commits `reviewed`.
The browser renders the response. A separately mounted component gets a known
good input. In the complete example a report could show the following.

**review.first · v1 · local fixture A · failed · 5 of 5 required results received**

| Check | Runner result | Observation | Next action |
| --- | --- | --- | --- |
| Unit / state | Passed | Rule returned the expected state | Inspect check |
| Service / state | Passed | Repository returned the expected state | Inspect check |
| HTTP / state | **Failed** | Exact value assertion failed | **Reproduce HTTP** using `review.first/v1/api/state` |
| Component / status | Passed | Rendered the supplied fixture | Inspect fixture |
| Browser / status | **Failed** | Expected status missing | Reproduce browser |

The initial three-check version simply omits the service and component from
the requirements. Local Vitest output can show its original assertion diff.
The portable report uses check keys and finite failure categories. It includes
no payloads or dynamic test names.

1. Copy the HTTP key from the offline report into the local selector.
   Preview a Vitest file and exact test filter resolved against the trusted
   checkout. The offline report contains no executable commands.
2. Confirm one matching check in the same fixture profile. Run it in isolation
   from a new seed. Mark it **reproduced** only if the same check fails
   at the same assertion ID and phase.
3. Inspect the response mapping between the last passing service check and
   the failed HTTP check. Fix the fixture bug. Keep the narrow regression.
4. Rerun the HTTP test, then all required checks on the fixed revision. The
   focused run remains partial. The original failure stays in the history.

If only the browser fails because a click handler was removed, recommend the
browser test. If the sole HTTP failure is a server startup error, surface setup
and withhold the behavior diagnosis. Independent failures may have separate causes.

## A tester turns a manual finding into code

The tester starts a local session against an explicitly supplied test harness.
The harness owns the browser launch, target origin, seed and reset. The first
interface can be an interactive terminal with numbered choices and a headed
fixture. A workbench can reuse it later.

| User choice | Session response | Durable output |
| --- | --- | --- |
| Select “Review checklist” and reset | Show fixture identity, starting state and allowed actions | Nothing |
| Inspect controls and choose “Mark reviewed” | Preview the exact locator, act once, refresh controls | In-memory draft line |
| Choose “Check status” and specify the expected label | Show mismatch and the exact assertion, even if it fails | A proposed check, never an inferred expected value |
| Encounter a private field or unsupported gesture | Ask for a named data slot or flag a gap | Placeholder only. No raw value, incomplete drafts cannot qualify. |
| Review and export | Show generated TypeScript and destination diff, require explicit local write | New test file in the user's project. No overwrite by default. |
| Reproduce on a fresh fixture | Confirm the expected failure, then pass on a known fix | Linked regression and separate before/after results |

The tester may instead finish with **observed**, **blocked** or **needs review**.
Keep that private note distinct from automatic checks. An interrupted or
unsupported action stays visible. Never convert “the tester clicked through”
into a passing automated result.

For `review.repeat`, the tester cannot see the event count. A developer supplies
a test-only read of the outbox and an explicit `count === 1` check. The mixed
test starts with a fresh seed, performs two deliberate actions and reads the
outbox once. The service test is a candidate for a faster reproduction.
A browser screenshot would miss the extra event.

## A team adopts it incrementally

| Stage | Change | How to back out |
| --- | --- | --- |
| Discover | Use a read-only guide and configuration check. Preview project-local examples. | Discard preview |
| Link | Annotate one high-friction behavior in an existing suite. Keep all other tests unchanged. | Restore the previous title and retain the original test callback |
| Observe | Enable local terminal output, then explicitly save a JSON or offline HTML report. | Disable reporting and delete generated artifacts |
| Require | Review a small manifest and run its completeness check after the full Vitest invocation. | Restore the previous host-only gate |
| Extend | Add scoped resources, a component check or a guided session as needed. | Remove the optional fixture, keep exact regressions |

For a direct Node script, run the same scoped operations and inspect its trace.
There is no host verdict or coverage claim. For an assisted discovery session,
choose an executor explicitly and review the same draft. The exact exported
test runs with that executor removed.
