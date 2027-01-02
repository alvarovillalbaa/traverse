import { validateWorkflow } from './workflow.mjs';

// A v1 capture is a list of observations. Only the reviewed projection below
// can become TypeScript. Never evaluate an import or copy a recorded URL.
export function suggestRegression(input) {
  const { steps } = validateWorkflow(input);
  return {
    name: 'Recorded journey', path: '/',
    actions: steps.map(({ id, kind, target }) => ({
      id, by: kind === 'click' ? 'role' : 'label', role: kind === 'click' ? 'button' : '',
      value: target?.label ?? '',
    })),
    assertion: { by: 'testId', role: '', value: '', kind: 'text', expected: '' },
  };
}

function required(value, max, field) {
  if (typeof value !== 'string' || !value.trim() || value.length > max ||
      /[\p{Cc}\p{Cs}\p{Bidi_Control}\u2028\u2029]/u.test(value)) {
    throw new Error(field + ' needs 1–' + max + ' characters without control characters.');
  }
  return value;
}

// All variable text goes into quoted literals, never comments, methods,
// template strings, filenames or environment variable names.
function literal(text) {
  return JSON.stringify(text).replaceAll('<', '\\u003c');
}

function locator(target, field) {
  const value = literal(required(target?.value, 256, field + ' locator'));
  switch (target.by) {
    case 'label': return 'ui.screen.getByLabel(' + value + ')';
    case 'testId': return 'ui.screen.getByTestId(' + value + ')';
    case 'text': return 'ui.screen.getByText(' + value + ')';
    case 'role': {
      const role = required(target.role, 64, field + ' role');
      if (!/^[a-z]+$/u.test(role)) throw new Error(field + ' needs a lowercase role such as button.');
      return 'ui.screen.getByRole(' + literal(role) + ', { name: ' + value + ' })';
    }
    default: throw new Error(field + ' needs a supported locator.');
  }
}

function check(assertion) {
  const target = locator(assertion, 'Outcome');
  const prefix = 'await ui.check(' + target + ').';
  if (assertion.kind === 'visible') return prefix + 'isVisible();';
  const expected = required(assertion.expected, 4096, 'Expected result');
  switch (assertion.kind) {
    case 'text': return prefix + 'hasText(' + literal(expected) + ');';
    case 'value': return prefix + 'hasValue(' + literal(expected) + ');';
    case 'count':
      if (!/^(0|[1-9]\d{0,3}|10000)$/u.test(expected)) {
        throw new Error('Expected count must be a whole number from 0 to 10000.');
      }
      return prefix + 'count(' + Number(expected) + ');';
    default: throw new Error('Choose a supported outcome check.');
  }
}

function action(step, mapping, index, slots) {
  const field = 'Step ' + (index + 1);
  if (mapping?.id !== step.id) throw new Error(field + ' changed. Reopen the test and review the steps again.');
  if (step.kind === 'manual') throw new Error(field + ' is manual. Resolve it in the checklist before creating a test.');
  const { tag, type } = step.target;
  const target = locator(mapping, field);
  if (step.kind === 'click') {
    // Includes non-native [role=button] elements. Links and form submits
    // must not be silently promoted to button clicks.
    if (!((['button', 'input'].includes(tag) && type === 'button') ||
          (['button', 'div', 'span'].includes(tag) && !type))) {
      throw new Error(field + ' needs a supported button click.');
    }
    return 'await ' + target + '.click();';
  }
  if (!(tag === 'textarea' || (tag === 'input' && ['', 'text', 'search', 'url', 'number'].includes(type)))) {
    throw new Error(field + ' cannot be filled as text. Resolve this control in the checklist first.');
  }
  const slot = 'TRAVERSE_FIELD_' + (index + 1);
  slots.push(slot);
  return 'await ' + target + '.fill(field' + (index + 1) + ');';
}

export function generateRegression(input, review) {
  const { steps } = validateWorkflow(input);
  if (!steps.length || steps.length > 20) throw new Error('Review a journey of 1–20 actions. Split longer recordings into smaller tests.');
  if (!Array.isArray(review?.actions) || review.actions.length !== steps.length) {
    throw new Error('Review every action in the saved order.');
  }
  const name = required(review.name, 96, 'Test name');
  const path = required(review.path, 1024, 'Test path');
  if (!/^\/(?!\/)[^\\?#\s]*$/u.test(path) || new URL(path, 'http://localhost').pathname !== path) {
    throw new Error('Use a local path such as /review without a host, query, fragment or relative segments.');
  }
  const slots = [];
  const commands = steps.map((step, index) => action(step, review.actions[index], index, slots));
  commands.push(check(review.assertion));
  const fields = slots.flatMap(slot => {
    const variable = 'field' + slot.slice('TRAVERSE_FIELD_'.length);
    return [
      '  const ' + variable + ' = process.env.' + slot + ';',
      '  if (!' + variable + ' || ' + variable + '.length > 4096) throw new Error("Supply synthetic data for ' + slot + ' (1–4096 characters).");',
    ];
  });
  const source = [
    '// Traverse Recorder · Run against a disposable local fixture with synthetic inputs.',
    "import { test } from 'vitest';",
    "import { chromium } from 'playwright';",
    "import { traverse } from '@alvarovillalbaa/traverse';",
    "import { createPlaywrightDriver } from '@alvarovillalbaa/traverse/playwright';",
    "import { formatTrace } from '@alvarovillalbaa/traverse/report';",
    '',
    'const behavior = ' + literal(name) + ';',
    '',
    "test(behavior + ' [ui]', { timeout: 45_000 }, async ({ signal }) => {",
    '  const baseURL = process.env.TRAVERSE_BASE_URL;',
    '  if (!baseURL || !/^https?:\\/\\/(localhost|127\\.0\\.0\\.1|\\[::1\\])(:[0-9]{1,5})?\\/?$/.test(baseURL) || !URL.canParse(baseURL)) {',
    "    throw new Error('Set TRAVERSE_BASE_URL to a loopback origin, e.g. http://127.0.0.1:4177');",
    '  }',
    ...fields,
    '',
    "  const browser = await chromium.launch({ channel: 'chromium', timeout: 10_000 });",
    '  try {',
    '    await traverse(behavior, async steps => {',
    '      await steps.ui(behavior, async ui => {',
    '        await ui.app.open(' + literal(path) + ');',
    ...commands.map(line => '        ' + line),
    '      });',
    '    }, {',
    '      signal, stepTimeoutMs: 25_000,',
    '      ui: {',
    '        stepTimeoutMs: 3_000,',
    '        createDriver: ({ signal }) => createPlaywrightDriver(browser, { baseURL, signal }),',
    '      },',
    '      onTrace(trace) { console.log(formatTrace(trace)); },',
    '    });',
    '  } finally {',
    '    await browser.close();',
    '  }',
    '});',
    '',
  ].join('\n');
  return { source, slots };
}
