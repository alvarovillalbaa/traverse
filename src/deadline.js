import { TraverseError } from './protocol.js';

const deadlines = new WeakMap();

// Refresh an enclosing budget before handing control to a driver. A standalone
// caller's AbortSignal has no entry and retains its own cancellation policy.
export function refreshDeadline(signal) {
  deadlines.get(signal)?.();
}

// A timer alone cannot detect a callback that blocked the event loop past its budget.
export async function withDeadline({ signal, timeoutMs, timeoutCode = 'step_timeout' }, work) {
  const controller = new AbortController();
  const end = performance.now() + timeoutMs;
  const cancel = () => controller.abort(new TraverseError('session_cancelled'));
  const expire = () => controller.abort(new TraverseError(timeoutCode));
  const refresh = () => {
    refreshDeadline(signal);
    if (performance.now() >= end) expire();
  };
  const guard = () => {
    refresh();
    controller.signal.throwIfAborted();
  };
  if (signal?.aborted) throw new TraverseError('session_cancelled');
  deadlines.set(controller.signal, refresh);
  signal?.addEventListener('abort', cancel, { once: true });
  const timer = setTimeout(expire, timeoutMs);
  const aborted = new Promise((_, reject) => {
    controller.signal.addEventListener('abort', () => reject(controller.signal.reason), { once: true });
  });
  try {
    return await Promise.race([aborted, Promise.resolve().then(() => {
      guard();
      return work(controller.signal, guard);
    })]);
  } finally {
    clearTimeout(timer);
    try { guard(); }
    finally {
      deadlines.delete(controller.signal);
      signal?.removeEventListener('abort', cancel);
      controller.abort(new TraverseError('step_inactive'));
    }
  }
}
