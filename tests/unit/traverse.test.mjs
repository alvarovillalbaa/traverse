import assert from 'node:assert/strict';
import test from 'node:test';
import { contract, traverse, TraverseError } from '@alvarovillalbaa/traverse';
import { formatTrace, renderReport } from '@alvarovillalbaa/traverse/report';
import { defineBehavior } from '@alvarovillalbaa/traverse/vitest';
import { authoredApp, deferred, turn } from '../helpers/authored-app.mjs';

const code = expected => error => error instanceof TraverseError && error.code === expected;
const api = { baseURL: 'https://fixture.invalid/', fetch: () => Response.json({ count: 1, token: 'PRIVATE' }) };
const never = () => new Promise(() => {});

test('ordinary code passes typed values across layers without initializing a UI or a provider', async () => {
  let setups = 0, delivered;
  const count = contract({ count: Number });
  const trace = await traverse('Increment', async t => {
    const next = await t.unit('Add one', () => count.check({ count: 1, token: 'PRIVATE' }));
    const stored = await t.integration('Save', async signal => {
      assert.equal(signal.aborted, false);
      return new Map([[1, next]]).get(1);
    });
    await t.api('Read back', async request => {
      const response = await request('/PRIVATE');
      response.expectStatus(200);
      assert.deepEqual(count.check(response.json()), stored);
    });
  }, { api, ui: { createDriver() { setups++; } }, onTrace(trace) { delivered = trace; } });
  assert.equal(setups, 0);
  assert.equal(trace, delivered);
  assert.equal(trace.status, 'passed');
  assert.deepEqual(trace.steps.map(s => s.layer), ['unit', 'integration', 'api']);
  assert.ok([trace, trace.steps, ...trace.steps].every(Object.isFrozen));
  assert.doesNotMatch(JSON.stringify(trace) + renderReport(trace) + formatTrace(trace), /PRIVATE/);
});

test('UI steps have fresh isolated sessions with nested, redacted operation evidence', async () => {
  const apps = [];
  const trace = await traverse('Count', async t => {
    await t.ui('Increment', async ui => {
      await ui.screen.getByRole('button', { name: 'Increment' }).click();
      await ui.check(ui.screen.getByTestId('counter')).hasText('1');
      await ui.screen.getByLabel('Name').fill('PRIVATE');
    });
    await t.ui('Fresh context', ui => ui.check(ui.screen.getByTestId('counter')).hasText('0'));
  }, { ui: { createDriver() { const app = authoredApp(); apps.push(app); return app.driver; } } });
  assert.deepEqual(apps.map(app => app.calls.close.length), [1, 1]);
  assert.deepEqual(trace.steps.map(s => s.session.lifecycle), ['closed', 'closed']);
  assert.deepEqual(trace.steps[0].session.steps.map(s => s.type), ['click', 'check', 'fill', 'close']);
  assert.doesNotMatch(JSON.stringify(trace) + renderReport(trace), /PRIVATE/);
});

test('an optional executor can act inside UI but cannot make a failing exact check pass', async () => {
  const app = authoredApp();
  let evidence;
  await assert.rejects(traverse('Count', async t => {
    await t.ui('Verify', async ui => {
      await ui.agent.act('PRIVATE_GOAL');
      await ui.check(ui.screen.getByTestId('counter')).hasText('1');
    });
  }, {
    ui: { createDriver: () => app.driver, executor: () => ({ status: 'done' }) },
    onTrace(trace) { evidence = trace; },
  }), code('assertion_failed'));
  assert.equal(evidence.steps[0].session.agentSteps, 1);
  assert.equal(evidence.steps[0].session.lifecycle, 'failed');
  assert.equal(evidence.steps[0].code, 'assertion_failed');
  assert.doesNotMatch(renderReport(evidence), /PRIVATE/);
});

test('a caught failure stays terminal and the runner retains its original assertion', async () => {
  const error = new Error('PRIVATE_ASSERTION');
  error.path = 'PRIVATE_FILENAME';
  let evidence, ran = false;
  await assert.rejects(traverse('Cart', async t => {
    await assert.rejects(t.unit('Total', () => { throw error; }), e => e === error);
    await assert.rejects(t.integration('Save', () => { ran = true; }), e => e === error);
  }, { onTrace(trace) { evidence = trace; } }), e => e === error);
  assert.equal(ran, false);
  assert.equal(evidence.steps.length, 1);
  assert.equal(evidence.code, 'step_failed');
  assert.doesNotMatch(JSON.stringify(evidence), /PRIVATE/);
});

test('body, cleanup and evidence failures stay visible without raw driver or sink errors', async () => {
  const app = authoredApp(), original = new Error('host assertion');
  app.hooks.close = () => { throw new Error('PRIVATE_DRIVER'); };
  await assert.rejects(traverse('Cart', async t => {
    await t.ui('Check', () => { throw original; });
  }, {
    ui: { createDriver: () => app.driver },
    onTrace() { throw new Error('PRIVATE_SINK'); },
  }), error => {
    assert.ok(error instanceof AggregateError);
    assert.equal(error.errors[0], original);
    assert.deepEqual(error.errors.slice(1).map(e => e.code), ['cleanup_failed', 'evidence_failed']);
    return true;
  });
  assert.equal(app.calls.close.length, 1);
});

test('an API step fences escaped work, concurrent calls and unawaited requests', async () => {
  let late, sent = 0;
  const options = { api: { ...api, fetch() { sent++; return never(); } } };
  await assert.rejects(traverse('Read', async t => {
    await t.api('Fetch', async request => {
      late = request;
      void request('/first');
      await assert.rejects(request('/second'), code('operation_in_progress'));
    });
  }, options), code('operation_in_progress'));
  await assert.rejects(late('/late'), code('step_inactive'));
  assert.equal(sent, 1);
  await assert.rejects(traverse('Read', t => t.api('Detached', request => {
    void request('/');
  }), options), code('incomplete_work'));
});

test('steps reject overlap, late calls and empty or unfinished bodies', async () => {
  let late;
  await assert.rejects(traverse('One at a time', async t => {
    late = t.unit;
    const gate = deferred();
    const pending = t.unit('First', () => gate.promise);
    await assert.rejects(t.unit('Overlap', () => {}), code('operation_in_progress'));
    gate.resolve();
    await pending;
  }), code('operation_in_progress'));
  await assert.rejects(late('Late', () => {}), code('step_inactive'));
  await assert.rejects(traverse('Empty', () => {}), code('incomplete_work'));
  await assert.rejects(traverse('Detached', t => { void t.integration('Work', never); }), code('incomplete_work'));
});

test('an aborted callback cannot start another step or hold an owned context open', async () => {
  const controller = new AbortController(), app = authoredApp(), gate = deferred(), entered = deferred();
  let evidence;
  const pending = traverse('Cart', async t => {
    await t.ui('Hold', async () => { entered.resolve(); await gate.promise; });
  }, { signal: controller.signal, ui: { createDriver: () => app.driver }, onTrace(trace) { evidence = trace; } });
  await entered.promise;
  controller.abort(new Error('PRIVATE'));
  await assert.rejects(pending, code('session_cancelled'));
  assert.equal(evidence.status, 'cancelled');
  assert.equal(evidence.steps[0].session.lifecycle, 'cancelled');
  gate.resolve();
  await turn();
  assert.equal(app.calls.close.length, 1);
});

test('deadlines bound both hung callbacks and late synchronous returns', async () => {
  await assert.rejects(traverse('Slow', t => t.integration('Wait', never), { stepTimeoutMs: 20 }), code('step_timeout'));
  await assert.rejects(traverse('Idle', never, { timeoutMs: 20 }), code('session_timeout'));
  let dispatched = false;
  await assert.rejects(traverse('Blocked', async t => {
    const queued = t.unit('Queued', () => { dispatched = true; });
    const end = performance.now() + 30;
    while (performance.now() < end) { /* simulate synchronous application code */ }
    await queued;
  }, { timeoutMs: 10 }), code('session_timeout'));
  assert.equal(dispatched, false);
});

test('a late synchronous UI callback cannot dispatch a click after its step budget', async () => {
  const app = authoredApp();
  await assert.rejects(traverse('Blocked', t => t.ui('Act', async ui => {
    const end = performance.now() + 40;
    while (performance.now() < end) { /* block the timer queue */ }
    await ui.screen.getByRole('button', { name: 'Increment' }).click();
  }), { stepTimeoutMs: 20, ui: { createDriver: () => app.driver } }), code('step_timeout'));
  assert.equal(app.calls.perform.length, 0);
  assert.equal(app.calls.close.length, 1);
});

test('invalid labels, configuration, calls and step counts are rejected', async () => {
  for (const name of ['', ' ', 'a'.repeat(97), 'a\r', 'x\u202e', 'x\ud800']) {
    await assert.rejects(traverse(name, () => {}), code('invalid_options'));
  }
  for (const options of [{ timeoutMs: 0 }, { stepTimeoutMs: Infinity }, { api: { ...api, signal: null } },
    { ui: { get createDriver() { throw new Error('PRIVATE'); } } }]) {
    await assert.rejects(traverse('Invalid', () => {}, options), code('invalid_options'));
  }
  for (const layer of ['api', 'ui']) {
    await assert.rejects(traverse('No adapter', t => t[layer]('Missing', () => {})), code('invalid_options'));
  }
  await assert.rejects(traverse('Bounded', async t => {
    for (let i = 0; i <= 100; i++) await t.unit('Step', () => 1);
  }), code('step_limit'));
});

test('a host registers independent tests for one behavior and reports the failing layer', async () => {
  const registrations = [], traces = [];
  const rule = contract({ count: 1 });
  defineBehavior((name, body) => registrations.push({ name, body }), 'Count', {
    unit: () => rule.check({ count: 1 }),
    api: async request => rule.check((await request('/')).json()),
  }, { api: { ...api, fetch: () => Response.json({ count: 0 }) }, onTrace(trace) { traces.push(trace); } });
  assert.deepEqual(registrations.map(item => item.name), ['Count [unit]', 'Count [api]']);
  assert.deepEqual(traces, []);
  const context = { signal: new AbortController().signal };
  await registrations[0].body(context);
  await assert.rejects(registrations[1].body(context), { code: 'assertion_failed', path: '$.count' });
  assert.deepEqual(traces.map(t => t.status), ['passed', 'failed']);
  assert.equal(traces[1].steps[0].path, '$.count');
  assert.match(formatTrace(traces[1]), /assertion_failed at \$\.count/);
  assert.match(renderReport(traces), /assertion_failed at \$\.count/);
  assert.match(renderReport(traces), /Behavior by layer/);
  assert.throws(() => defineBehavior(() => {}, 'Bad', {}), code('invalid_options'));
  assert.throws(() => defineBehavior(() => {}, 'Bad', { unit() {}, other() {} }), code('invalid_options'));
});
