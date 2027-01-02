import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import vm from 'node:vm';
import { safeSource, toWorkflow, validateStep } from '../extension/lib/workflow.mjs';

const page = new URL('http://127.0.0.1/');
const source = safeSource(page.href);
const read = file => readFile(new URL('../extension/' + file, import.meta.url), 'utf8');

test('a standalone default button records and replays only while it stays safe', async () => {
  let listen, onClick, clicks = 0;
  const steps = [];
  class Button {
    id = 'review'; tagName = 'BUTTON'; type = 'submit'; isConnected = true;
    attributes = { 'aria-label': 'Review' };
    hasAttribute(key) { return Object.hasOwn(this.attributes, key); }
    getAttribute(key) { return this.attributes[key] ?? null; }
    closest(selector) { return selector.startsWith('button,') ? this : this.form; }
    matches() { return false; }
    getClientRects() { return [{}]; }
    getBoundingClientRect() { return { left: 0, right: 12, top: 0, bottom: 12 }; }
    click() { clicks++; }
  }
  const button = new Button();
  const window = { addEventListener() {} };
  window.top = window;
  const document = {
    addEventListener(name, fn) { if (name === 'click') onClick = fn; },
    createElement() { return { style: {}, remove() {}, contains: () => false, addEventListener() {}, attachShadow: () => ({ append() {} }) }; },
    documentElement: { append() {} }, querySelectorAll: () => [button], elementFromPoint: () => button,
  };
  vm.runInNewContext(await read('content.js'), {
    window, document, location: page, URL, crypto, CSS: { escape: id => id }, Element: Button, HTMLButtonElement: Button,
    innerWidth: 100, innerHeight: 100, getComputedStyle: () => ({ opacity: '1' }),
    chrome: { runtime: { id: 'test', onMessage: { addListener(fn) { listen = fn; } },
      async sendMessage(message) { steps.push(structuredClone(message.step)); return { ok: true }; } } },
  });
  const request = type => new Promise(resolve => listen({ target: 'content', type, source, step: steps[0],
    sessionId: 'session', startedAt: Date.now() }, { id: 'test' }, resolve));
  assert.ok((await request('start')).ok);
  const click = () => onClick({ isTrusted: true, target: button });
  click();
  assert.equal(validateStep(steps[0]).target.type, '');
  for (const attr of [{ type: 'submit' }, { form: 'external' }, { name: 'password' }]) {
    Object.assign(button.attributes, attr);
    click();
    delete button.attributes[Object.keys(attr)[0]];
  }
  button.form = {};
  click();
  button.form = null;
  assert.equal(steps.length, 1);
  await request('stop');
  assert.ok((await request('execute')).ok);
  button.form = {};
  assert.equal((await request('execute')).ok, false);
  button.form = null;
  button.attributes.type = 'submit';
  assert.equal((await request('execute')).ok, false);
  assert.equal(clicks, 1);
});

test('captured tab titles stay valid for workflow review at the UTF-16 boundary', async () => {
  let listen, title, saved;
  const idle = { addListener() {} };
  const chrome = {
    runtime: { id: 'test', getURL: path => 'chrome-extension://test/' + path, getContexts: () => [{}],
      onMessage: { addListener(fn) { listen = fn; } }, onStartup: idle, sendMessage: async () => ({ ok: true }) },
    tabs: { onUpdated: idle, onRemoved: idle, get: () => ({ title, active: true, url: page.href }), sendMessage: () => ({ ok: true }) },
    scripting: { executeScript: () => [{ frameId: 0, documentId: 'doc' }] },
    action: { setBadgeText() {}, setBadgeBackgroundColor() {} }, storage: { session: { get: () => ({}), set() {} } },
    tabCapture: { getMediaStreamId: () => 'stream' },
  };
  const context = vm.createContext({ chrome, crypto });
  const worker = new vm.SourceTextModule(await read('worker.mjs'), { context });
  const mocks = {
    './lib/db.mjs': { listSessions: () => [], createSession(row) { saved = structuredClone(row); }, getSession() {}, updateSession() {} },
    './lib/workflow.mjs': { safeSource, validateStep },
  };
  await worker.link(path => new vm.SyntheticModule(Object.keys(mocks[path]), function () {
    for (const [key, fn] of Object.entries(mocks[path])) this.setExport(key, fn);
  }, { context }));
  await worker.evaluate();
  for (const [raw, expected] of [[' \n ', 'Untitled recording'], ['A\u0000B', 'A B'],
    ['a'.repeat(119) + '🚀', 'a'.repeat(119)], ['a'.repeat(118) + '🚀', 'a'.repeat(118) + '🚀']]) {
    title = raw;
    const reply = await new Promise(resolve => listen({ type: 'start', target: 'worker', tabId: 1 },
      { id: 'test', url: chrome.runtime.getURL('popup.html') }, resolve));
    assert.ok(reply.ok, reply.error);
    assert.equal(toWorkflow(saved).title, expected);
  }
});
