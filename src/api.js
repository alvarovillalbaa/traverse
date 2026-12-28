import { withDeadline } from './deadline.js';
import { TraverseError, record, safeError } from './protocol.js';

const MAX_BYTES = 65_536;
const METHODS = ['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'];

function resolveUrl(value, base) {
  const denied = new TraverseError('origin_denied');
  if (typeof value !== 'string' || !value || value.length > 2048 || /[\x00-\x20\x7f]/.test(value)) throw denied;
  let url;
  try { url = new URL(value, base); } catch { throw denied; }
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.hash
    || (base ? url.origin !== base.origin : url.search)) throw denied;
  return url;
}

function makeRequest(url, init, signal) {
  record(init, ['method', 'headers', 'json'], []);
  const { method = 'GET', headers: supplied, json } = init;
  if (!METHODS.includes(method)) throw new TraverseError('invalid_options');
  try {
    const headers = new Headers(supplied);
    if (['host', 'transfer-encoding', 'content-length'].some(name => headers.has(name))) throw new Error();
    let body;
    if (json !== undefined) {
      body = JSON.stringify(json);
      if (body === undefined || body.length > MAX_BYTES || new TextEncoder().encode(body).length > MAX_BYTES) {
        throw new Error();
      }
      if (!headers.has('content-type')) headers.set('content-type', 'application/json');
    }
    return new Request(url, { method, headers, body, signal, redirect: 'manual', credentials: 'omit' });
  } catch { throw new TraverseError('invalid_options'); }
}

function snapshot(status, headers, body) {
  return Object.freeze({
    status,
    header(name) {
      if (typeof name !== 'string') throw new TraverseError('invalid_options');
      try { return headers.get(name); } catch { throw new TraverseError('invalid_options'); }
    },
    text: () => body,
    json() {
      try { return JSON.parse(body); } catch { throw new TraverseError('invalid_json'); }
    },
    expectStatus(expected) {
      if (!Number.isInteger(expected) || expected < 100 || expected > 599) throw new TraverseError('invalid_assertion');
      if (status !== expected) throw new TraverseError('unexpected_status');
    },
  });
}

async function readResponse(response, base, signal, guard) {
  if (!(response instanceof Response) || !response.status || response.bodyUsed) throw new TraverseError('api_failed');
  const reader = response.body?.getReader();
  const cancel = () => reader?.cancel().catch(() => {});
  signal.addEventListener('abort', cancel, { once: true });
  try {
    // A caller-supplied handler can ignore abort and return a stream after the deadline.
    guard();
    if (response.redirected) throw new TraverseError('origin_denied');
    if (response.url) resolveUrl(response.url, base);
    const headers = new Headers(response.headers);
    if (!reader) return snapshot(response.status, headers, '');
    if (Number(headers.get('content-length')) > MAX_BYTES) throw new TraverseError('response_too_large');
    const decoder = new TextDecoder('utf-8', { fatal: true });
    let bytes = 0;
    let body = '';
    while (true) {
      guard();
      const { done, value } = await reader.read();
      guard();
      if (done) break;
      if (!(value instanceof Uint8Array)) throw new TraverseError('api_failed');
      bytes += value.byteLength;
      if (bytes > MAX_BYTES) throw new TraverseError('response_too_large');
      body += decoder.decode(value, { stream: true });
    }
    return snapshot(response.status, headers, body + decoder.decode());
  } catch (error) {
    cancel();
    throw error;
  } finally {
    signal.removeEventListener('abort', cancel);
    reader?.releaseLock();
  }
}

/** Issue one bounded request per call through an explicit handler or native fetch. */
export function createApi(options) {
  record(options, ['baseURL', 'fetch', 'timeoutMs', 'signal'], ['baseURL', 'fetch']);
  const { fetch: transport, timeoutMs = 5_000, signal } = options;
  const base = resolveUrl(options.baseURL);
  if (typeof transport !== 'function' || (signal !== undefined && !(signal instanceof AbortSignal))
    || !Number.isSafeInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > 30_000) throw new TraverseError('invalid_options');

  return async (path, init = {}) => {
    try {
      return await withDeadline({ signal, timeoutMs }, async (child, guard) => {
        const request = makeRequest(resolveUrl(path, base), init, child);
        guard();
        return readResponse(await transport(request), base, child, guard);
      });
    } catch (error) { throw safeError(error, 'api_failed'); }
  };
}
