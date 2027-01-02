import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { checklist } from './checklist.ts';

const page = readFileSync(new URL('./index.html', import.meta.url));

export function reviewServer(broken, onReview = () => {}) {
  return createServer(async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    if (req.method === 'GET' && req.url === '/') {
      res.writeHead(200, {
        'Content-Type': 'text/html; charset=utf-8',
        'Content-Security-Policy': "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; frame-ancestors 'none'",
      }).end(page);
      return;
    }
    if (req.method !== 'POST' || req.url !== '/review') return res.writeHead(404).end();
    let project = '';
    req.setEncoding('utf8');
    try {
      for await (const chunk of req) {
        project += chunk;
        if (project.length > 96) return res.writeHead(413).end();
      }
    } catch { return res.writeHead(400).end(); }
    if (!project.trim()) return res.writeHead(400).end();
    onReview(project);
    const item = checklist().review();
    // The injected defect affects only the response. The service succeeds.
    const response = broken() ? { ...item, state: 'pending' } : item;
    res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify(response));
  });
}

if (import.meta.main) {
  const broken = process.argv.includes('--broken');
  const server = reviewServer(() => broken);
  server.listen(4177, '127.0.0.1', () => {
    console.log('Open http://127.0.0.1:4177/ (' + (broken ? 'broken' : 'fixed') + ')');
  });
}
