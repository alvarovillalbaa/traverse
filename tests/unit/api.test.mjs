import test from 'node:test';
import assert from 'node:assert/strict';
import { createApi } from '../../src/api.js';
import { TraverseError } from '../../src/protocol.js';
import { deferred, turn } from '../helpers/authored-app.mjs';

const baseURL = 'https://fixture.invalid/v1/';
const api = (fetch, options) => createApi({ baseURL, fetch, ...options });
const code = expected => error => error instanceof TraverseError && error.code === expected
  && error.message === expected && !('cause' in error);

test('a Request handler receives an explicit JSON request and yields a detached response', async () => {
  let request;
  let payload;
  const response = Response.json({ id: 7 }, { status: 201, headers: { 'X-Version': '1' } });
  const send = api(async input => {
    request = input;
    payload = await request.json();
    return response;
  });
  assert.equal(request, undefined);
  const result = await send('items?add=1', { method: 'POST', json: { quantity: 2 }, headers: { 'X-Test': 'yes' } });
  assert.equal(request.url, baseURL + 'items?add=1');
  assert.equal(request.method, 'POST');
  assert.equal(request.headers.get('x-test'), 'yes');
  assert.equal(request.headers.get('Content-Type'), 'application/json');
  assert.deepEqual(payload, { quantity: 2 });
  response.headers.set('X-Version', '2');
  assert.ok(Object.isFrozen(result));
  assert.equal(result.header('x-version'), '1');
  assert.equal(result.header('missing'), null);
  result.expectStatus(201);
  assert.throws(() => result.expectStatus(200), code('unexpected_status'));
  assert.throws(() => result.expectStatus('201'), code('invalid_assertion'));
  result.json().id = 8;
  assert.deepEqual(result.json(), { id: 7 });
  assert.equal(result.text(), '{"id":7}');
});

test('empty bodies, redirect responses and HTTP errors are directly testable without retries', async () => {
  const requests = [];
  const send = api(request => {
    requests.push(request);
    if (requests.length === 1) return new Response(null, { status: 204 });
    if (requests.length === 2) return Response.redirect('https://elsewhere.invalid/');
    return new Response('private', { status: 403 });
  });
  const empty = await send('/');
  empty.expectStatus(204);
  assert.equal(empty.text(), '');
  (await send('/old')).expectStatus(302);
  const denied = await send('/denied');
  denied.expectStatus(403);
  assert.throws(() => denied.json(), code('invalid_json'));
  assert.equal(requests.length, 3);
  assert.ok(requests.every(r => r.method === 'GET' && r.redirect === 'manual' && r.credentials === 'omit'));
});

test('invalid configuration and unauthorized origins never reach the handler', async () => {
  let calls = 0;
  const handler = () => { calls++; };
  for (const options of [{ timeoutMs: 0 }, { timeoutMs: 30_001 }, { signal: {} }, { fetch: null }, { extra: true }]) {
    assert.throws(() => api(handler, options), code('invalid_options'));
  }
  for (const baseURL of ['file:///tmp/', 'https://user@fixture.invalid/', 'https://fixture.invalid/?private=1']) {
    assert.throws(() => api(handler, { baseURL }), code('origin_denied'));
  }
  for (const path of ['//elsewhere.invalid', 'http://fixture.invalid/', 'https://user:key@fixture.invalid/', '#token']) {
    await assert.rejects(api(handler)(path), code('origin_denied'));
  }
  assert.equal(calls, 0);
});

test('invalid request options and oversized UTF-8 JSON are rejected before dispatch', async () => {
  let calls = 0;
  const send = api(() => { calls++; });
  for (const init of [{ method: 'CONNECT' }, { json: 1 }, { method: 'POST', json: 1n },
    { headers: { host: 'elsewhere.invalid' } }, { redirect: 'follow' }, { method: 'PUT', json: 'é'.repeat(32_768) }]) {
    await assert.rejects(send('/', init), code('invalid_options'));
  }
  assert.equal(calls, 0);
});

test('a followed redirect or foreign response is rejected even with a custom transport', async () => {
  for (const [key, value] of [['redirected', true], ['url', 'https://elsewhere.invalid/private']]) {
    const response = Object.defineProperty(new Response('private'), key, { value });
    await assert.rejects(api(() => response)('/'), code('origin_denied'));
  }
});

test('transport exceptions, invalid responses and invalid UTF-8 cannot leak through errors', async () => {
  for (const handler of [() => { throw new Error('private'); }, () => null, () => Response.error(),
    () => new Response(new Uint8Array([0xff]))]) {
    await assert.rejects(api(handler)('/'), code('api_failed'));
  }
});

test('declared and streamed oversized bodies are cancelled and exact limits are allowed', async () => {
  for (const headers of [{ 'content-length': '65537' }, {}]) {
    let cancelled = false;
    const stream = new ReadableStream({
      pull(controller) { controller.enqueue(new Uint8Array(32_769)); },
      cancel() { cancelled = true; },
    });
    await assert.rejects(api(() => new Response(stream, { headers }))('/'), code('response_too_large'));
    assert.ok(cancelled);
  }
  const result = await api(() => new Response('x'.repeat(65_536)))('/');
  assert.equal(result.text().length, 65_536);
});

test('a cancelled client fences dispatch and cancels an outstanding response reader', async () => {
  const controller = new AbortController();
  const started = deferred();
  let cancelled = false;
  let calls = 0;
  const send = api(() => {
    calls++;
    return new Response(new ReadableStream({
      pull() { started.resolve(); }, cancel() { cancelled = true; },
    }, { highWaterMark: 0 }));
  }, { signal: controller.signal });
  const pending = send('/');
  await started.promise;
  controller.abort(new Error('private'));
  await assert.rejects(pending, code('session_cancelled'));
  await assert.rejects(send('/'), code('session_cancelled'));
  assert.ok(cancelled);
  assert.equal(calls, 1);
});

test('a timed-out transport receives abort and a late response is cancelled', async () => {
  const late = deferred();
  let signal;
  let cancelled = false;
  const send = api(request => { signal = request.signal; return late.promise; }, { timeoutMs: 50 });
  await assert.rejects(send('/'), code('step_timeout'));
  assert.equal(signal.aborted, true);
  late.resolve(new Response(new ReadableStream({ cancel() { cancelled = true; } })));
  await turn();
  assert.ok(cancelled);
});
