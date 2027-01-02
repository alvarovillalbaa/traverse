// Opt-in Linux integration. Use a disposable Xvfb display with xdotool, Playwright
// Chromium and Vitest installed. No extension state or recording APIs are mocked.
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { once } from 'node:events';
import { copyFile, mkdir, mkdtemp, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { chromium } from 'playwright';
import { reviewServer } from '../demo/server.mjs';

const exec = promisify(execFile);
const root = resolve(import.meta.dirname, '../..');
const extension = join(root, 'recorder/extension');
const packageDir = name => dirname(fileURLToPath(import.meta.resolve(name + '/package.json')));
const vitest = join(packageDir('vitest'), 'vitest.mjs');
const recorded = 'recording-only-canary', synthetic = 'synthetic-project';
let mode = 'capture';
const submissions = [];
const pageTitle = 'Traverse Recorder fixture';
const server = reviewServer(() => mode !== 'fixed', project => submissions.push(project));

async function until(read, message) {
  const end = Date.now() + 10_000;
  while (Date.now() < end) {
    const result = await read();
    if (result) return result;
    await sleep(50);
  }
  throw new Error(message);
}

// Fresh Chromium profiles may leave the suggested shortcut unassigned.
async function setupShortcut(context, worker, id) {
  const assigned = () => worker.evaluate(async () => (await chrome.commands.getAll())
    .some(c => c.name === '_execute_action' && c.shortcut?.replaceAll(' ', '') === 'Alt+Shift+R'));
  if (await assigned()) return;
  const manager = await context.newPage();
  await manager.goto('chrome://extensions/shortcuts');
  const entry = manager.locator(`.command-entry:has(select[data-extension-id="${id}"][data-command-name="_execute_action"])`);
  const control = entry.locator('cr-shortcut-input');
  const input = control.locator('cr-input#input input');
  await control.hover();
  if (!await input.isEditable()) await control.locator('cr-icon-button#edit').click();
  await until(() => input.isEditable(), 'Cannot edit the action shortcut');
  await input.press('Alt+Shift+R');
  await until(assigned, 'Chromium did not confirm the action shortcut');
  await manager.close();
}

// The toolbar popup isn't always a Playwright Page. Attach only to this
// extension's own popup, inspect the visible Start button and use real input.
async function startRecording(context, fixture, id) {
  await fixture.bringToFront();
  const xdo = (...args) => exec('xdotool', args, { timeout: 5000 });
  const window = (await xdo('search', '--sync', '--onlyvisible', '--name', '^' + pageTitle)).stdout.trim();
  assert.match(window, /^\d+$/, 'Expected exactly one fixture window');
  await xdo('windowfocus', '--sync', window);
  const cdp = await context.browser().newBrowserCDPSession();
  await xdo('key', '--clearmodifiers', 'alt+shift+r');
  const { targetId } = await until(async () => (await cdp.send('Target.getTargets')).targetInfos
    .find(target => target.url === `chrome-extension://${id}/popup.html`), 'No Recorder popup opened');
  const { sessionId } = await cdp.send('Target.attachToTarget', { targetId, flatten: false });
  let sequence = 0;
  async function send(method, params) {
    const id = ++sequence;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => finish(new Error('Popup timeout: ' + method)), 5000);
      function finish(error, result) {
        clearTimeout(timer);
        cdp.off('Target.receivedMessageFromTarget', receive);
        if (error) reject(error);
        else resolve(result);
      }
      function receive(event) {
        if (event.sessionId !== sessionId) return;
        const reply = JSON.parse(event.message);
        if (reply.id === id) finish(reply.error && new Error(reply.error.message), reply.result);
      }
      cdp.on('Target.receivedMessageFromTarget', receive);
      cdp.send('Target.sendMessageToTarget', { sessionId, message: JSON.stringify({ id, method, params }) })
        .catch(error => finish(error));
    });
  }
  const point = await until(async () => {
    const { result } = await send('Runtime.evaluate', { returnByValue: true, expression: `(() => {
      const button = document.querySelector('#start');
      if (!button || button.disabled || document.querySelector('#current-site').textContent !== ${JSON.stringify(fixture.url())}) return;
      button.scrollIntoView({block:'center'});
      const box = button.getBoundingClientRect();
      const x = box.left + box.width / 2, y = box.top + box.height / 2;
      return button.contains(document.elementFromPoint(x, y)) && {x, y};
    })()` });
    return result.value;
  }, 'Start control unavailable on the authored page');
  for (const type of ['mousePressed', 'mouseReleased']) {
    await send('Input.dispatchMouseEvent', { type, ...point, button: 'left', clickCount: 1 });
  }
  await cdp.detach();
}

async function download(page, selector) {
  const [file] = await Promise.all([page.waitForEvent('download'), page.locator(selector).click()]);
  assert.equal(await file.failure(), null);
  return readFile(await file.path(), 'utf8');
}

async function capture(context, origin) {
  const errors = [];
  context.on('weberror', event => errors.push(event.error().message));
  const worker = context.serviceWorkers()[0] ?? await context.waitForEvent('serviceworker');
  const id = new URL(worker.url()).hostname;
  await setupShortcut(context, worker, id);
  const fixture = context.pages()[0] ?? await context.newPage();
  await fixture.goto(origin);
  await startRecording(context, fixture, id);
  const stop = fixture.locator('html > div'); // closed shadow root on the recording indicator
  await stop.waitFor({ state: 'visible' });
  await fixture.getByLabel('Project').click();
  await fixture.keyboard.type(recorded, { delay: 20 });
  await fixture.getByRole('button', { name: 'Review' }).click();
  await fixture.getByText('pending', { exact: true }).waitFor();
  assert.deepEqual(submissions, [recorded]);
  await stop.click();
  const review = await until(() => context.pages().find(p => p.url().startsWith(`chrome-extension://${id}/workspace.html?`)),
    'No workspace opened after recording');
  await review.locator('#video').waitFor({ state: 'visible' });
  await review.waitForFunction(() => {
    const video = document.querySelector('video');
    return !video.error && video.videoWidth > 0 && video.videoHeight > 0;
  });
  const json = await download(review, '#export-json');
  assert(!json.includes(recorded));
  const workflow = JSON.parse(json);
  assert.equal(workflow.format, 'tracelet');
  assert.equal(workflow.version, 1);
  assert.deepEqual(workflow.steps.map(s => s.kind), ['field', 'click']);
  await review.locator('#session-title').fill('Review from capture');
  assert(await review.locator('#create-regression').isDisabled());
  await review.locator('#save').click();
  await review.getByText('Changes saved on this device.', { exact: true }).waitFor();
  await review.reload();
  await review.getByRole('heading', { name: 'Review from capture', exact: true }).waitFor();
  await review.locator('#create-regression').click();
  assert.equal(await review.locator('#action-1-value').inputValue(), 'Project');
  assert.equal(await review.locator('#action-2-value').inputValue(), 'Review');
  await review.locator('#preview-regression').click();
  await review.locator('#regression-error').waitFor({ state: 'visible' });
  assert(await review.locator('#download-regression').isDisabled());
  await review.locator('#assertion-value').fill('state');
  await review.locator('#assertion-expected').fill('reviewed');
  await review.locator('#preview-regression').click();
  const approve = review.locator('#approve-regression');
  const save = review.locator('#download-regression');
  assert(await save.isDisabled());
  await approve.check();
  await review.locator('#regression-name').fill('Review the project');
  assert(await save.isDisabled(), 'Editing the draft must revoke approval');
  await review.locator('#preview-regression').click();
  await approve.check();
  const source = await download(review, '#download-regression');
  assert.equal(source, await review.locator('#regression-source').textContent());
  for (const privateText of [recorded, synthetic, origin, pageTitle, 'Review from capture']) assert(!source.includes(privateText));
  assert.match(source, /TRAVERSE_FIELD_1\b/);
  await review.locator('#close-regression').click();
  // Importing the v1 JSON restores authoring without executing any steps.
  await review.locator('#import-file').setInputFiles({
    name: 'legacy.tracelet.json', mimeType: 'application/json', buffer: Buffer.from(json),
  });
  await review.getByText('IMPORTED WORKFLOW', { exact: true }).waitFor();
  await review.locator('#create-regression').click();
  await review.locator('#regression-name').fill('Review the project');
  await review.locator('#assertion-value').fill('state');
  await review.locator('#assertion-expected').fill('reviewed');
  await review.locator('#preview-regression').click();
  assert.equal(await review.locator('#regression-source').textContent(), source);
  assert(!await approve.isChecked(), 'Approval leaked across workflows');
  await approve.check();
  const second = await context.newPage();
  await second.goto(review.url());
  await second.locator('#session-title').fill('Changed in another window');
  await second.locator('#save').click();
  await second.getByText('Changes saved on this device.', { exact: true }).waitFor();
  await second.close();
  await save.click();
  await review.getByText(/saved steps changed in another window/).waitFor();
  assert(await save.isDisabled(), 'The older editor must not export a stale test');
  assert.deepEqual(submissions, [recorded]);
  assert.deepEqual(errors, []);
  console.log('Verified video, saved steps, review, approval reset, download, v1 import and stale revision rejection');
  return source;
}

async function runGenerated(cwd, origin, variant) {
  mode = variant;
  submissions.length = 0;
  const broken = mode !== 'fixed';
  const focused = mode === 'api-only';
  const report = join(cwd, variant + '.json');
  const files = focused ? ['layers.test.ts', '-t', '\\[api\\]$'] : ['layers.test.ts', 'recorded.test.ts'];
  const args = [vitest, 'run', ...files, '--reporter=json', '--outputFile=' + report];
  try {
    await exec(process.execPath, args, { cwd, timeout: 60_000,
      env: { ...process.env, TRAVERSE_BASE_URL: origin, TRAVERSE_FIELD_1: synthetic } });
    assert(!broken, 'Broken fixture passed');
  } catch (error) {
    if (!broken || error.code !== 1) throw error;
  }
  const result = JSON.parse(await readFile(report, 'utf8'));
  const executed = result.testResults.flatMap(file => file.assertionResults)
    .filter(test => test.status === 'passed' || test.status === 'failed');
  const layers = focused ? ['api'] : ['unit', 'integration', 'api', 'ui'];
  assert.equal(executed.length, layers.length, JSON.stringify(result.testResults));
  for (const layer of layers) {
    const test = executed.find(item => item.title === 'Review the project [' + layer + ']');
    assert(test, 'Missing ' + layer);
    const fails = broken && ['api', 'ui'].includes(layer);
    assert.equal(test.status, fails ? 'failed' : 'passed', JSON.stringify(test));
    if (fails) assert.match(test.failureMessages.join(' '), /\bassertion_failed\b/);
    console.log(variant + ' [' + layer + '] ' + (fails ? 'assertion_failed (expected)' : 'passed'));
  }
  // The exact field typed during capture must never be reused by the test.
  assert.deepEqual(submissions.sort(), focused ? ['"demo"'] : ['"demo"', synthetic]);
}

assert(process.platform === 'linux' && process.env.DISPLAY, 'Use an isolated Linux Xvfb display');
const scratch = await mkdtemp(join(tmpdir(), 'traverse-recorder-'));
try {
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const origin = 'http://127.0.0.1:' + server.address().port;
  const context = await chromium.launchPersistentContext(join(scratch, 'profile'), {
    channel: 'chromium', headless: false, acceptDownloads: true,
    args: ['--disable-extensions-except=' + extension, '--load-extension=' + extension],
  });
  context.setDefaultTimeout(10_000);
  let source;
  try {
    console.log('Recording in Chromium ' + context.browser().version());
    source = await capture(context, origin);
  } finally { await context.close(); }
  // The downloaded test must run without the extension, profile or authoring tool.
  const cwd = join(scratch, 'consumer');
  const modules = join(cwd, 'node_modules');
  await mkdir(join(modules, '@alvarovillalbaa'), { recursive: true });
  for (const pkg of ['vitest', 'playwright']) await symlink(packageDir(pkg), join(modules, pkg));
  await symlink(root, join(modules, '@alvarovillalbaa/traverse'));
  await writeFile(join(cwd, 'package.json'), '{"type":"module","private":true}');
  await writeFile(join(cwd, 'recorded.test.ts'), source);
  for (const file of ['checklist.ts', 'layers.test.ts']) {
    await copyFile(join(root, 'recorder/demo', file), join(cwd, file));
  }
  await runGenerated(cwd, origin, 'broken');
  await runGenerated(cwd, origin, 'api-only');
  await runGenerated(cwd, origin, 'fixed');
} finally {
  server.close();
  server.closeAllConnections();
  await rm(scratch, { recursive: true, force: true });
}
