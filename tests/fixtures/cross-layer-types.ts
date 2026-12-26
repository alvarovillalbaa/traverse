import {
  contract, createApi, traverse, type Trace, type SessionOptions, type ApiOptions,
} from '@alvarovillalbaa/traverse';
import { renderReport, formatTrace } from '@alvarovillalbaa/traverse/report';

// Compile only. Exercise consumer imports without a browser, provider or test framework.
export async function inspectOrder(ui: Omit<SessionOptions, 'signal'>, signal: AbortSignal) {
  const rule = contract({ id: String, paid: true, lines: [{ sku: String, quantity: Number }] });
  const api: ApiOptions = { baseURL: 'http://127.0.0.1:4177/', fetch };
  const request = createApi({ ...api, signal });
  const response = await request('/order');
  const order = rule.check(response.json());
  const paid: true = order.paid;
  const quantities: number[] = order.lines.map(item => item.quantity);
  const traces: Trace[] = [];
  const trace = await traverse('Paid order', async t => {
    const id: string = await t.unit('Project order', () => order.id);
    const path = await t.integration('Store identifier', async () => '/order/' + encodeURIComponent(id));
    await t.api('Read order', async send => {
      const current = await send(path);
      current.expectStatus(200);
      rule.check(current.json());
    });
    await t.ui('Display receipt', async page => {
      await page.app.open(path);
      await page.check(page.screen.getByText('Paid')).isVisible();
    });
  }, { api, ui, signal, onTrace(snapshot) { traces.push(snapshot); } });
  return { paid, quantities, text: formatTrace(trace), html: renderReport(traces) };
}
