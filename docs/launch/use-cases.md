# Five ways to narrow a regression

The first four workflows use the cross-layer [source preview](../cross-layer.md). The fifth uses the browser profile. The [interactive example](index.html) is self-contained and sends no requests.

## 1. Find a broken response that still returns 200

Choose **Broken API**, then **API**. The contract expects `reviewed`, yet `$.state` is `pending`. Inspect the unit and integration results before changing the rule. In the [real example](../../examples/review.mjs), compare what the checklist service returns with the object passed to `Response.json`.

## 2. Guard against duplicate events on a repeated request

In **Integration**, notice the two reviews and one event. For an idempotency regression, use an isolated service instance, review the same item twice and assert both the final state and the complete event list. A second event is a failure even if both responses say `reviewed`.

## 3. Add a fast check before opening a browser

Use the [Vitest example](../../examples/behavior.test.ts) to register a unit layer around the state transition. Project the expected fields with `contract({ id: 1, state: 'reviewed' })`. Verify that a pending item yields both fields. Share that same contract with the API layer so a renamed response key fails at the relevant boundary.

## 4. Share a reproducible report with a reviewer

From a Node.js 24+ checkout, the intentional failure example is:

```sh
node examples/review.mjs --broken --html > review.html
```

Expect exit code **1**. Open the saved file locally. Check that the mismatch identifies the API and `$.state`. Share the redacted trace with the exact source revision and reproduction command. Keep unrelated observations and field values out of the report.

## 5. Confirm the page reflects the successful API response

Choose **Correct API**, then **UI**. The first three layers pass, but the page is unobserved. In an approved consumer environment, follow the [browser example](../../examples/journeys.test.ts). Click **Mark reviewed** and assert the visible status text through an exact locator. A successful click alone cannot establish the displayed outcome.
