import { createApi } from './api.js';
import { contractPath } from './contract.js';
import { withDeadline } from './deadline.js';
import { label, record, safeError, TraverseError } from './protocol.js';
import { openSession } from './session.js';

const cancelled = ['session_cancelled', 'session_timeout', 'step_timeout'];

// Keep a rejection observable to the caller without leaving detached work unhandled.
function reject(error) {
  const result = Promise.reject(error);
  result.catch(() => {});
  return result;
}

function outcome(start, code) {
  const status = code === null ? 'passed' : cancelled.includes(code) ? 'cancelled' : 'failed';
  return { status, code, durationMs: Math.max(0, Math.round(performance.now() - start)) };
}

function checkOptions(options) {
  record(options, ['signal', 'timeoutMs', 'stepTimeoutMs', 'api', 'ui', 'onTrace'], []);
  const { signal, timeoutMs = 30_000, stepTimeoutMs = 5_000, onTrace } = options;
  if ((signal !== undefined && !(signal instanceof AbortSignal))
    || (onTrace !== undefined && typeof onTrace !== 'function')
    || !Number.isSafeInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > 300_000
    || !Number.isSafeInteger(stepTimeoutMs) || stepTimeoutMs < 1 || stepTimeoutMs > 30_000) {
    throw new TraverseError('invalid_options');
  }
  const snapshot = { ...options, timeoutMs, stepTimeoutMs };
  if (options.api !== undefined) {
    record(options.api, ['baseURL', 'fetch', 'timeoutMs'], ['baseURL', 'fetch']);
    snapshot.api = { ...options.api };
  }
  if (options.ui !== undefined) {
    record(options.ui, ['createDriver', 'sessionTimeoutMs', 'stepTimeoutMs', 'cleanupTimeoutMs',
      'maxActions', 'maxAgentSteps', 'executor', 'replay'], ['createDriver']);
    snapshot.ui = { ...options.ui };
  }
  return snapshot;
}

// Keep host assertion errors (and their diffs) available to the runner. Only finite
// codes cross the evidence boundary, including when a callback throws a non-Error.
function failures() {
  const errors = [];
  let combined;
  return {
    get code() { return errors.length ? safeError(errors[0], 'step_failed').code : null; },
    get path() { return contractPath(errors[0]); },
    add(error) {
      if ((combined && error === combined) || errors.includes(error)) return;
      errors.push(error);
      if (errors.length > 1) combined = new AggregateError(errors, 'traverse_failed');
    },
    check() {
      if (combined) throw combined;
      if (errors.length) throw errors[0];
    },
  };
}

async function apiStep(options, signal, work) {
  if (!options) throw new TraverseError('invalid_options');
  const dispatch = createApi({ ...options, signal });
  let pending = false;
  let accepting = true;
  let failure;
  const request = (path, init) => {
    if (!accepting || signal.aborted) return reject(new TraverseError('step_inactive'));
    if (failure) return reject(failure);
    if (pending) {
      failure = new TraverseError('operation_in_progress');
      return reject(failure);
    }
    pending = true;
    const result = dispatch(path, init);
    result.then(() => { pending = false; }, error => { pending = false; failure = error; });
    return result;
  };
  try {
    const value = await work(request, signal);
    if (failure) throw failure;
    if (pending) throw new TraverseError('incomplete_work');
    return value;
  } finally { accepting = false; }
}

async function execute(step, work, options, signal, errors) {
  const start = performance.now();
  let ui;
  let closing;
  const close = () => {
    closing ??= ui.close().catch(error => {
      // Session.close also rejects with its original terminal error.
      if (errors.code !== error.code && !(errors.code && error.code === 'session_cancelled')) errors.add(error);
    });
    return closing;
  };
  try {
    return await withDeadline({ signal, timeoutMs: options.stepTimeoutMs }, async (child, guard) => {
      if (step.layer === 'api') return apiStep(options.api, child, work);
      if (step.layer !== 'ui') return work(child);
      if (!options.ui) throw new TraverseError('invalid_options');
      ui = await openSession({ ...options.ui, signal: child });
      guard();
      try { return await work(ui, child); }
      catch (error) { guard(); errors.add(error); }
      finally { await close(); }
    });
  } catch (error) {
    if (!signal.aborted || !errors.code) errors.add(error);
  } finally {
    // The deadline can win while a user callback is still pending.
    if (ui) {
      await close();
      step.session = ui.evidence();
    }
    if (errors.path && errors.code === 'assertion_failed') step.path = errors.path;
    Object.assign(step, outcome(start, errors.code));
    Object.freeze(step);
    errors.check();
  }
}

/** Trace one behavior inside the consumer's test or script. Never collect or retry tests. */
export async function traverse(name, body, input = {}) {
  label(name);
  if (typeof body !== 'function') throw new TraverseError('invalid_options');
  const options = checkOptions(input);
  const errors = failures();
  const steps = [];
  const start = performance.now();
  let active;
  let misuse;
  try {
    const { signal, timeoutMs } = options;
    await withDeadline({ signal, timeoutMs, timeoutCode: 'session_timeout' }, async (child, guard) => {
      let accepting = true;
      const step = layer => (name, work) => {
        try {
          if (!accepting) throw new TraverseError('step_inactive');
          guard();
          errors.check();
          if (misuse) throw misuse;
          if (active) throw new TraverseError('operation_in_progress');
          if (steps.length >= 100) throw new TraverseError('step_limit');
          if (typeof work !== 'function') throw new TraverseError('invalid_options');
          label(name);
        } catch (error) {
          // A discarded rejection must not turn a skipped check into a passing trace.
          if (accepting && !child.aborted && !errors.code) misuse ??= error;
          return reject(error);
        }
        const entry = { sequence: steps.length + 1, layer, name };
        steps.push(entry);
        const pending = execute(entry, work, options, child, errors);
        active = pending;
        const clear = () => { active = undefined; };
        pending.then(clear, clear);
        return pending;
      };
      try {
        await body(Object.freeze({
          signal: child, unit: step('unit'), integration: step('integration'),
          api: step('api'), ui: step('ui'),
        }));
      } finally { accepting = false; }
      if (misuse) throw misuse;
      if (active || !steps.length) throw new TraverseError('incomplete_work');
    });
  } catch (error) {
    errors.add(error);
  }
  if (active) await active.catch(() => {});
  const trace = Object.freeze({
    schemaVersion: 1, name, ...outcome(start, errors.code), steps: Object.freeze(steps),
  });
  if (options.onTrace) {
    try { await withDeadline({ timeoutMs: 3_000 }, () => options.onTrace(trace)); }
    catch { errors.add(new TraverseError('evidence_failed')); }
  }
  errors.check();
  return trace;
}
