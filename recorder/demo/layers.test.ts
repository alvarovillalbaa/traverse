import { expect, test } from 'vitest';
import { contract } from '@alvarovillalbaa/traverse';
import { formatTrace } from '@alvarovillalbaa/traverse/report';
import { defineBehavior } from '@alvarovillalbaa/traverse/vitest';
import { checklist, markReviewed } from './checklist.ts';

// The developer supplies these checks. A recording alone cannot infer them.
const baseURL = process.env.TRAVERSE_BASE_URL ?? 'http://127.0.0.1:4177';
if (!/^http:\/\/127\.0\.0\.1:\d{1,5}$/.test(baseURL)) throw new Error('Use the local demo server');
const reviewed = contract({ state: 'reviewed' });
defineBehavior(test, 'Review the project', {
  unit: () => reviewed.check(markReviewed()),
  integration() {
    const service = checklist();
    reviewed.check(service.review());
    reviewed.check(service.review());
    expect(service.events).toEqual(['reviewed']);
  },
  async api(request) {
    const response = await request('/review', { method: 'POST', json: 'demo' });
    response.expectStatus(200);
    reviewed.check(response.json());
  },
}, {
  api: { baseURL, fetch },
  onTrace(trace) { console.log(formatTrace(trace)); },
});
