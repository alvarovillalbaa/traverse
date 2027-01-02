import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SourceTextModule } from 'node:vm';
import { generateRegression, suggestRegression } from '../extension/lib/regression.mjs';

function example() {
  const workflow = {
    format: 'tracelet', version: 1, title: 'Private title',
    source: { origin: 'https://live.invalid', path: '/private-path' },
    steps: [
      { id: 'a', at: 1, kind: 'field', label: 'Captured label', note: 'Private note',
        target: { selector: '#internal', tag: 'input', type: 'text', label: 'Project' } },
      { id: 'b', at: 2, kind: 'click', label: 'Edited label', note: '',
        target: { selector: '#approve', tag: 'button', type: 'button', label: 'Review' } },
    ],
  };
  const review = suggestRegression(workflow);
  Object.assign(review.assertion, { value: 'state', expected: 'reviewed' });
  return { workflow, review, build: () => generateRegression(workflow, review) };
}

test('v1 actions become an independent UI test without source metadata or form values', () => {
  const { build, review, workflow } = example();
  assert.throws(() => generateRegression(workflow, suggestRegression(workflow)), /Outcome locator/);
  const { slots, source } = build();
  assert.deepEqual(slots, ['TRAVERSE_FIELD_1']);
  assert.doesNotMatch(source, /live\.invalid|private-path|Private title|Captured label|Edited label|Private note|#internal|#approve|tracelet/i);
  assert.match(source, /ui\.app\.open\("\/"\)/);
  assert.match(source, /getByLabel\("Project"\)\.fill\(field1\)/);
  assert.match(source, /getByRole\("button", \{ name: "Review" \}\)\.click\(\)/);
  assert.match(source, /getByTestId\("state"\)\)\.hasText\("reviewed"\)/);
  assert.ok(source.indexOf('TRAVERSE_FIELD_1') < source.indexOf('chromium.launch'));
  assert.ok(source.indexOf('.fill(') < source.indexOf('.click('));
  assert.equal(build().source, source);
  review.actions[0].value = 'Test-only name';
  assert.doesNotMatch(build().source, /Project/);
});

test('each field has a stable positional slot, including repeated fills', () => {
  const { workflow, review, build } = example();
  workflow.steps.push({ ...workflow.steps[0], id: 'c', at: 3 });
  review.actions.push({ ...review.actions[0], id: 'c' });
  assert.deepEqual(build().slots, ['TRAVERSE_FIELD_1', 'TRAVERSE_FIELD_3']);
});

test('never skip a step, reorder a mapping, or reinterpret a manual step', () => {
  const { workflow, review, build } = example();
  review.actions.reverse();
  assert.throws(build, /Step 1 changed/);
  review.actions.reverse();
  workflow.steps[1] = { ...workflow.steps[1], kind: 'manual', target: null };
  assert.throws(build, /Step 2 is manual/);
  review.actions.pop();
  assert.throws(build, /every action/);
  workflow.steps.length = 0;
  assert.throws(build, /1–20/);
  workflow.steps = Array.from({ length: 21 }, (_, i) => ({ id: String(i), at: i, kind: 'manual', label: 'Inspect', note: '', target: null }));
  assert.throws(build, /1–20/);
});

test('unsupported fields, links and non-v1 properties fail closed', () => {
  const { workflow, build } = example();
  const field = workflow.steps[0].target;
  for (const type of ['checkbox', 'radio', 'tel', 'email', 'date']) {
    field.type = type;
    assert.throws(build, /cannot be filled/);
  }
  Object.assign(field, { tag: 'select', type: 'select-one' });
  assert.throws(build, /cannot be filled/);
  Object.assign(field, { tag: 'textarea', type: 'textarea' });
  assert.match(build().source, /\.fill\(/);
  Object.assign(workflow.steps[1].target, { tag: 'a', type: '' });
  assert.throws(build, /button click/);
  workflow.steps[0].value = 'never recorded';
  assert.throws(build, /workflow_keys/);
});

test('assertion methods and locator methods come from closed sets', () => {
  const { review, build } = example();
  const { assertion } = review;
  Object.assign(assertion, { by: 'text', kind: 'visible', expected: 'ignored' });
  assert.match(build().source, /getByText\("state"\)\)\.isVisible\(\)/);
  assert.doesNotMatch(build().source, /ignored/);
  Object.assign(assertion, { by: 'label', kind: 'value', expected: 'done' });
  assert.match(build().source, /getByLabel\("state"\)\)\.hasValue\("done"\)/);
  assertion.kind = 'count';
  for (const expected of ['', '-1', '1e2', '01', '10001', '1.5', '1);bad()']) {
    assertion.expected = expected;
    assert.throws(build, /Expected/);
  }
  assertion.expected = '0';
  assert.match(build().source, /\.count\(0\);/);
  assertion.kind = 'unknown';
  assert.throws(build, /outcome check/);
  assertion.by = 'selector';
  assert.throws(build, /supported locator/);
});

test('an authored path cannot change the origin or embed location parameters', () => {
  const { review, build } = example();
  for (const path of ['https://outside.invalid', '//outside.invalid', '/\\outside.invalid', '/./ok', '/a/../b', '/x?token=1', '/#fragment', '/\nb']) {
    review.path = path;
    assert.throws(build, /path/);
  }
  review.path = '/checklists/2';
  assert.match(build().source, /app\.open\("\/checklists\/2"\)/);
});

test('quotes and template syntax stay inert and ambiguous controls are refused', () => {
  const { review, build } = example();
  const hostile = '"); throw Error("unsafe"); // ' + String.fromCharCode(96) + '$' + '{code} </script>';
  review.name = hostile;
  review.actions[0].value = hostile;
  review.assertion.expected = hostile;
  const { source } = build();
  assert.doesNotMatch(source, /<\/script>/u);
  assert.ok(source.includes(String.raw`\"); throw Error(\"unsafe\"); //`));
  assert.equal(new SourceTextModule(source).status, 'unlinked');
  review.name = 'misleading\u202e';
  assert.throws(build, /Test name/);
  review.name = 'Safe';
  review.actions[1].role = 'button[name="x"]';
  assert.throws(build, /lowercase role/);
  review.actions[1].role = 'button';
  review.actions[0].value = 'x'.repeat(257);
  assert.throws(build, /locator/);
});
