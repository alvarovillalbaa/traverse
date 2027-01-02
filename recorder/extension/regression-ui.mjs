import { getSession } from './lib/db.mjs';
import { toWorkflow } from './lib/workflow.mjs';
import { generateRegression, suggestRegression } from './lib/regression.mjs';

const $ = id => document.getElementById(id);
const dialog = $('regression-dialog');
const approval = $('approve-regression');
const save = $('download-regression');
const kind = $('assertion-kind');
const expected = $('assertion-expected');

function locatorControls(prefix, suggestion) {
  const row = document.createElement('div');
  row.className = 'locator-grid';
  function control(key, caption, limit) {
    const label = document.createElement('label');
    const title = document.createElement('span');
    title.textContent = caption;
    const input = document.createElement(limit ? 'input' : 'select');
    input.id = prefix + '-' + key;
    if (limit) {
      input.maxLength = limit;
      input.autocomplete = 'off';
      input.spellcheck = false;
      input.value = suggestion[key] || '';
    }
    label.append(title, input);
    row.append(label);
    return input;
  }
  const by = control('by', 'Locate by');
  const names = { role: 'Accessible name', label: 'Label', text: 'Exact text', testId: 'Test ID' };
  for (const [key, title] of Object.entries(names)) by.add(new Option(key === 'role' ? 'Role' : title, key));
  by.value = suggestion.by;
  const role = control('role', 'Role', 64);
  const value = control('value', '', 256);
  function update() {
    role.parentElement.hidden = by.value !== 'role';
    value.previousElementSibling.textContent = names[by.value];
  }
  by.addEventListener('change', update);
  update();
  return row;
}

function readLocator(prefix) {
  const by = $(prefix + '-by').value;
  return { by, role: by === 'role' ? $(prefix + '-role').value : '', value: $(prefix + '-value').value };
}

function updateExpected() {
  $('expected-label').hidden = kind.value === 'visible';
  expected.previousElementSibling.textContent = 'Expected ' + kind.value;
  expected.inputMode = kind.value === 'count' ? 'numeric' : 'text';
  expected.value = '';
}

function resetPreview() {
  $('regression-preview').hidden = true;
  $('regression-source').textContent = '';
  $('regression-error').hidden = true;
  approval.checked = false;
  save.disabled = true;
}

function showError(message) {
  resetPreview();
  const error = $('regression-error');
  error.textContent = message;
  error.hidden = false;
  error.scrollIntoView({ block: 'nearest' });
}

$('close-regression').addEventListener('click', () => dialog.close());
kind.addEventListener('change', updateExpected);
dialog.addEventListener('input', event => {
  if (event.target !== approval) resetPreview();
});
approval.addEventListener('change', () => {
  save.disabled = !approval.checked || $('regression-preview').hidden;
});

export function openRegression(session, download) {
  if (!['workflow', 'complete'].includes(session.status)) throw new Error('incomplete_recording');
  const workflow = toWorkflow(session);
  const suggested = suggestRegression(workflow);
  $('regression-name').value = suggested.name;
  $('regression-path').value = suggested.path;
  $('regression-actions').replaceChildren(...workflow.steps.map((step, index) => {
    const group = document.createElement('fieldset');
    const legend = document.createElement('legend');
    const number = index + 1;
    legend.textContent = number + (step.kind === 'field' ? ' · Fill' : ' · Click') + ' · ' + step.label;
    group.append(legend, locatorControls('action-' + number, suggested.actions[index]));
    if (step.kind === 'field') {
      const slot = document.createElement('code');
      slot.textContent = 'TRAVERSE_FIELD_' + number;
      group.append(slot);
    }
    return group;
  }));
  $('assertion-locator').replaceChildren(locatorControls('assertion', suggested.assertion));
  kind.value = suggested.assertion.kind;
  updateExpected();
  resetPreview();

  function generate() {
    return generateRegression(workflow, {
      name: $('regression-name').value,
      path: $('regression-path').value,
      actions: workflow.steps.map(({ id }, index) => ({ id, ...readLocator('action-' + (index + 1)) })),
      assertion: { ...readLocator('assertion'), kind: kind.value, expected: expected.value },
    });
  }

  const controls = new AbortController();
  const { signal } = controls;
  $('preview-regression').addEventListener('click', () => {
    resetPreview();
    try {
      const { source, slots } = generate();
      $('regression-source').textContent = source;
      const variables = ['TRAVERSE_BASE_URL', ...slots].join(', ');
      $('regression-run').textContent = 'Set ' + variables + ' in your test environment. Run vitest run recorded.test.ts on the broken fixture and again after the fix.';
      $('regression-preview').hidden = false;
      $('preview-title').focus();
    } catch (error) { showError(error.message); }
  }, { signal });

  save.addEventListener('click', async () => {
    if (!approval.checked || save.disabled) return;
    save.disabled = true;
    const source = $('regression-source').textContent;
    try {
      const latest = await getSession(session.id);
      if (signal.aborted || !dialog.open || !approval.checked) return;
      if (latest?.revision !== session.revision || latest?.status !== session.status) {
        showError('The saved steps changed in another window. Close this dialog and reopen the workflow.');
        return;
      }
      if (source !== $('regression-source').textContent || source !== generate().source) {
        showError('The test changed. Preview it again before downloading.');
        return;
      }
      download('recorded.test.ts', new Blob([source], { type: 'text/plain;charset=utf-8' }), dialog);
      approval.checked = false;
    } catch {
      if (!signal.aborted) showError('Could not verify the saved recording. Reopen it and try again.');
    }
  }, { signal });
  dialog.addEventListener('close', () => {
    controls.abort();
    resetPreview();
    $('regression-actions').replaceChildren();
    $('assertion-locator').replaceChildren();
    for (const input of dialog.querySelectorAll('input:not([type="checkbox"])')) input.value = '';
  }, { once: true });
  dialog.showModal();
  dialog.scrollTop = 0;
}
