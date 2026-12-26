import { isProxy } from 'node:util/types';
import { TraverseError } from './protocol.js';

const MAX_NODES = 10_000;
const MAX_DEPTH = 32;
const paths = new WeakMap();

// Only this module can annotate a trace with a mismatch path. User errors can
// also have a "path" property, often a sensitive filename or URL.
export function contractPath(error) {
  return paths.get(error);
}

const types = new Map([
  [String, value => typeof value === 'string'],
  [Number, Number.isFinite],
  [Boolean, value => typeof value === 'boolean'],
]);

function requireMatch(condition) {
  if (!condition) throw new TraverseError('assertion_failed');
}

function plainObject(value) {
  if (!value || typeof value !== 'object' || isProxy(value) || Array.isArray(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === null || prototype === Object.prototype;
}

function field(object, key) {
  const property = Object.getOwnPropertyDescriptor(object, key);
  requireMatch(property?.enumerable && Object.hasOwn(property, 'value'));
  return property.value;
}

function member(object, key, match, cursor, path) {
  cursor.path = path;
  requireMatch(--cursor.remaining >= 0);
  return match(field(object, key), cursor);
}

// Capture the authored shape once. Later mutations cannot weaken the check.
function compile(shape, budget, depth = 0) {
  requireMatch(depth <= MAX_DEPTH && --budget.remaining >= 0 && !isProxy(shape));
  if (Array.isArray(shape)) {
    requireMatch(shape.length === 1 && Reflect.ownKeys(shape).length === 2);
    const item = compile(field(shape, '0'), budget, depth + 1);
    return (value, cursor) => {
      requireMatch(!isProxy(value) && Array.isArray(value) && value.length <= cursor.remaining);
      const base = cursor.path;
      const list = [];
      for (let i = 0; i < value.length; i++) {
        list.push(member(value, i, item, cursor, `${base}[${i}]`));
      }
      return Object.freeze(list);
    };
  }
  if (plainObject(shape)) {
    const fields = Reflect.ownKeys(shape).map((key, index) => {
      requireMatch(typeof key === 'string');
      const suffix = /^[a-zA-Z_$][a-zA-Z0-9_$]{0,47}$/.test(key) ? `.${key}` : `[field#${index}]`;
      return { key, suffix, match: compile(field(shape, key), budget, depth + 1) };
    });
    return (value, cursor) => {
      requireMatch(plainObject(value));
      const base = cursor.path;
      return Object.freeze(Object.fromEntries(fields.map(({ key, suffix, match }) =>
        [key, member(value, key, match, cursor, base + suffix)])));
    };
  }
  const predicate = types.get(shape);
  requireMatch(predicate || shape === null || typeof shape === 'boolean'
    || typeof shape === 'string' || Number.isFinite(shape));
  return value => {
    requireMatch(predicate ? predicate(value) : value === shape);
    return value;
  };
}

export function contract(shape) {
  let match;
  try { match = compile(shape, { remaining: MAX_NODES }); }
  catch { throw new TraverseError('invalid_options'); }
  return Object.freeze({
    check(value) {
      const cursor = { remaining: MAX_NODES - 1, path: '$' };
      try { return match(value, cursor); }
      catch {
        // Only authored field names and array offsets can enter the diagnostic.
        const error = new TraverseError('assertion_failed');
        error.path = cursor.path;
        paths.set(error, cursor.path);
        throw error;
      }
    },
  });
}
