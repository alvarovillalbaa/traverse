import assert from 'node:assert/strict';
import { contract, traverse } from '@alvarovillalbaa/traverse';
import { formatTrace, renderReport } from '@alvarovillalbaa/traverse/report';

// An isolated rule, a service with an outbox, and a Fetch handler. No sockets.
function markReviewed(item) {
  return { ...item, state: 'reviewed' };
}

function checklist() {
  let item = { id: 1, state: 'pending' };
  const events = [];
  return {
    events,
    review() {
      if (item.state === 'pending') events.push({ type: 'reviewed', id: item.id });
      item = markReviewed(item);
      return item;
    },
  };
}

const broken = process.argv.includes('--broken');
const api = {
  baseURL: 'https://checklist.invalid/',
  fetch(request) {
    if (new URL(request.url).pathname !== '/review/1') return Response.json({ error: 'missing' }, { status: 404 });
    if (request.method !== 'POST') return new Response(null, { status: 405 });
    const item = checklist().review();
    return Response.json(broken ? { ...item, state: 'pending' } : item);
  },
};

const reviewed = contract({ id: 1, state: 'reviewed' });
const traces = [];
const options = { api, onTrace(trace) { traces.push(trace); } };
const behavior = 'Review a pending checklist';

// Separate traces let the report show which independent checks still pass.
await traverse(behavior, async t => {
  await t.unit('Change the state', () => reviewed.check(markReviewed({ id: 1, state: 'pending' })));
}, options);

await traverse(behavior, async t => {
  await t.integration('Emit one event across two requests', () => {
    const service = checklist();
    reviewed.check(service.review());
    reviewed.check(service.review());
    assert.deepEqual(service.events, [{ type: 'reviewed', id: 1 }]);
  });
}, options);

try {
  await traverse(behavior, async t => {
    await t.api('Return the reviewed state', async request => {
      const response = await request('/review/1', { method: 'POST' });
      response.expectStatus(200);
      reviewed.check(response.json());
    });
  }, options);
} catch (error) {
  if (!broken || error.code !== 'assertion_failed' || error.path !== '$.state') throw error;
  console.error('Injected serializer regression at $.state');
  process.exitCode = 1;
}

if (process.argv.includes('--html')) console.log(renderReport(traces));
else if (process.argv.includes('--json')) console.log(JSON.stringify(traces, null, 2));
else console.log(traces.map(formatTrace).join('\n\n'));
