import { afterAll, expect, test } from 'vitest';
import { contract, type Trace } from '@alvarovillalbaa/traverse';
import { formatTrace } from '@alvarovillalbaa/traverse/report';
import { defineBehavior } from '@alvarovillalbaa/traverse/vitest';

// Each test starts from its own input. Replace the functions with your application imports.
const review = (id: number) => ({ id, state: 'reviewed' });
const handler = (request: Request) => request.method === 'POST'
  ? Response.json(review(1))
  : new Response(null, { status: 405 });

const reviewed = contract({ id: Number, state: 'reviewed' });
const traces: Trace[] = [];

defineBehavior(test, 'Review a pending checklist', {
  unit() {
    const item = reviewed.check(review(1));
    expect(item.id).toBe(1);
  },
  async api(request) {
    const response = await request('/review/1', { method: 'POST' });
    response.expectStatus(200);
    const item = reviewed.check(response.json());
    expect(item.id).toBe(1);
  },
}, {
  api: { baseURL: 'https://checklist.invalid/', fetch: handler },
  onTrace(trace) { traces.push(trace); },
});

afterAll(() => {
  for (const trace of traces) console.log(formatTrace(trace));
});
