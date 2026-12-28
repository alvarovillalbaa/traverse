import test from 'node:test';
import assert from 'node:assert/strict';
import { formatTrace, renderReport } from '../../src/report.js';

const passed = { status: 'passed', code: null, durationMs: 2 };
const failure = { status: 'failed', code: 'assertion_failed', durationMs: 5 };
const unit = { sequence: 1, layer: 'unit', name: 'Compute tax', ...passed };
const trace = { schemaVersion: 1, name: 'Cart', ...passed, steps: [unit] };
const invalid = { name: 'TraverseError', code: 'invalid_options', message: 'invalid_options' };

test('offline report links to the first failing step and separates trace counts from layer totals', () => {
  const api = { sequence: 2, layer: 'api', name: 'Check total', ...failure };
  const failed = { ...trace, ...failure, name: 'Checkout', durationMs: 7, steps: [unit, api] };
  const html = renderReport([trace, failed]);
  assert.match(html, /2 traces.*9 ms cumulative/);
  assert.match(html, /1 passed.*1 failed.*0 cancelled/);
  assert.match(html, /unit<\/small><strong>4 ms<\/strong>\s+2 of 2 steps passed/);
  assert.match(html, /href="#trace-2-2"[\s\S]*First failure[\s\S]*Checkout[\s\S]*Check total/);
  assert.match(html, /id="trace-2" open>[\s\S]*id="trace-2-2"/);
  assert.doesNotMatch(html, /<script|<iframe|<link|(?:src|href)="(?!#)|url\(/i);
  assert.doesNotMatch(renderReport(trace), /First failure/);
});

test('cancellation before the first step links to the affected trace', () => {
  const cancelled = { ...trace, status: 'cancelled', code: 'session_cancelled', steps: [] };
  assert.match(renderReport(cancelled), /href="#trace-1"[\s\S]*First cancellation[\s\S]*session_cancelled/);
  assert.match(formatTrace(cancelled), /^CANCELLED +Cart +2 ms +session_cancelled$/);
});

test('matrix groups matching names and prioritizes the first failure over cancellations and passes', () => {
  const cancelled = { status: 'cancelled', code: 'session_cancelled', durationMs: 1 };
  const report = renderReport([passed, cancelled, failure, failure].map(result => ({
    ...trace, ...result, name: 'Pay <order>', steps: [{ ...unit, ...result }, { ...unit, sequence: 2, layer: 'api' }],
  })));
  const matrix = report.match(/<table[\s\S]*?<\/table>/)[0];
  assert.equal(matrix.match(/scope="row"/g).length, 1);
  assert.match(matrix, /Pay &lt;order&gt;/);
  assert.match(matrix, /class="failed" href="#trace-3-1"><span>1 passed<\/span><span>2 failed<\/span><span>1 cancelled/);
  assert.match(matrix, /class="passed" href="#trace-1-2"><span>4 passed/);
  assert.equal(matrix.match(/—/g).length, 2);
  assert.doesNotMatch(renderReport(trace), /<table/);
});

test('nested UI operations show lifecycle and finite errors without serializing extra fields', () => {
  const session = {
    schemaVersion: 1, lifecycle: 'failed', actions: 0, agentSteps: 0,
    steps: [{ sequence: 1, type: 'check', ...failure, target: 'PRIVATE_TARGET' }],
    get raw() { throw new Error('PRIVATE_RAW'); },
  };
  const ui = { ...unit, layer: 'ui', name: 'Invoice & <script>', ...failure, session, goal: 'PRIVATE_GOAL' };
  const input = { ...trace, ...failure, name: '</b><img src=x>', steps: [ui], error: 'PRIVATE_ERROR' };
  const html = renderReport(input), text = formatTrace(input);
  assert.match(html, /&lt;\/b&gt;&lt;img src=x&gt;/);
  assert.match(html, /Invoice &amp; &lt;script&gt;/);
  assert.doesNotMatch(html, /<img|<script/);
  assert.match(text, /1\. \[ui\] Invoice & <script> +5 ms +assertion_failed/);
  for (const result of [html, text]) {
    assert.match(result, /Session failed[\s\S]*check[\s\S]*assertion_failed/);
    assert.doesNotMatch(result, /PRIVATE/);
  }
});

test('reports reject malformed evidence, control characters and unsafe codes without reading getters', () => {
  let called = false;
  for (const input of [
    { ...trace, get name() { called = true; return 'PRIVATE'; } },
    { ...trace, name: 'Cart\u001b[0m' },
    { ...trace, ...failure, code: 'PRIVATE' },
    { ...trace, steps: [{ ...unit, layer: 'PRIVATE' }] },
    { ...trace, ...failure, steps: [{ ...unit, ...failure, path: '$.<script>' }] },
    { ...trace, steps: [{ ...unit, sequence: 0 }] },
    { ...trace, durationMs: NaN },
    { ...trace, schemaVersion: 2 },
    new Proxy(trace, { getOwnPropertyDescriptor() { throw new Error('PRIVATE'); } }),
  ]) {
    for (const format of [renderReport, formatTrace]) assert.throws(() => format(input), invalid);
  }
  assert.equal(called, false);
});

test('report limits include nested operations across traces and reject sparse inputs', () => {
  const operations = Array.from({ length: 1_000 }, (_, i) => ({ sequence: i + 1, type: 'check', ...passed }));
  const session = { schemaVersion: 1, lifecycle: 'closed', actions: 0, agentSteps: 0, steps: operations };
  const input = { ...trace, steps: [{ ...unit, layer: 'ui', session }] };
  for (const list of [[], Array(2), Array(501).fill(trace), Array(10).fill(input)]) {
    assert.throws(() => renderReport(list), invalid);
  }
});
