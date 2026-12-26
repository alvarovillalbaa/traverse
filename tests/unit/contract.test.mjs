import test from 'node:test';
import assert from 'node:assert/strict';
import { contract } from '../../src/contract.js';
import { TraverseError } from '../../src/protocol.js';

const mismatch = path => error => error instanceof TraverseError && error.code === 'assertion_failed'
  && error.message === 'assertion_failed' && error.path === path && !('cause' in error);

test('one contract projects declared data from multiple sources without sharing mutable state', () => {
  const shape = { id: String, paid: true, items: [{ sku: String, units: Number }] };
  const order = contract(shape);
  shape.paid = false;
  shape.items[0].units = String;
  const input = { id: 'A', paid: true, token: 'private', items: [{ sku: 'B', units: 2, cost: 50 }] };
  const first = order.check(input);
  assert.deepEqual(order.check({ ...input, items: [] }), { id: 'A', paid: true, items: [] });
  input.items[0].units = 0;
  assert.deepEqual(first, { id: 'A', paid: true, items: [{ sku: 'B', units: 2 }] });
  for (const part of [order, first, first.items, first.items[0]]) assert.ok(Object.isFrozen(part));
});

test('literals, primitive types and null are exact and finite without coercion', () => {
  for (const [shape, valid, invalid] of [
    [String, '', 1], [Boolean, false, 0], [Number, 0, '0'], [Number, -1.5, NaN],
    [Number, 2, Infinity], [null, null, undefined], ['paid', 'paid', 'Paid'], [3, 3, 4], [true, true, false],
  ]) {
    const rule = contract(shape);
    assert.equal(rule.check(valid), valid);
    assert.throws(() => rule.check(invalid), mismatch('$'));
  }
});

test('errors identify the expected field and array offset without echoing application data', () => {
  const rule = contract({ items: [{ sku: String, count: Number }] });
  const invalid = { items: [{ sku: 'A', count: 1 }, { sku: 'B', count: 'secret', secret: true }] };
  assert.throws(() => rule.check(invalid), error => {
    assert.doesNotMatch(JSON.stringify(error), /secret/);
    return mismatch('$.items[1].count')(error);
  });
  assert.throws(() => rule.check({ items: [{}] }), mismatch('$.items[0].sku'));
  assert.throws(() => rule.check({ items: Array(1) }), mismatch('$.items[0]'));
  assert.throws(() => contract({ 'unsafe\nkey': Number }).check({}), mismatch('$[field#0]'));
});

test('only own data properties qualify and no application getter or proxy trap runs', () => {
  let reads = 0;
  const input = { get id() { reads++; return 1; } };
  const proxy = new Proxy({}, { getPrototypeOf() { reads++; throw new Error('private'); } });
  const rule = contract({ id: Number });
  for (const value of [input, proxy, Object.create({ id: 1 }), Object.defineProperty({}, 'id', { value: 1 }), null, []]) {
    assert.throws(() => rule.check(value), { code: 'assertion_failed' });
  }
  assert.throws(() => contract(input), { code: 'invalid_options' });
  assert.throws(() => contract(proxy), { code: 'invalid_options' });
  assert.deepEqual(rule.check({ id: 1, get ignored() { reads++; } }), { id: 1 });
  assert.equal(reads, 0);
});

test('prototype-like field names remain ordinary data in the projection', () => {
  const rule = contract({ ['__proto__']: { flag: Boolean } });
  const output = rule.check(JSON.parse('{"__proto__":{"flag":true}}'));
  assert.equal(Object.getPrototypeOf(output), Object.prototype);
  assert.deepEqual(output, { ['__proto__']: { flag: true } });
});

test('invalid or unbounded shapes and oversized input fail closed', () => {
  const cycle = {};
  cycle.self = cycle;
  for (const shape of [undefined, NaN, Infinity, Date, new Date(), () => true, [], Array(1), [1, 2],
    { bad: undefined }, { [Symbol()]: 1 }, cycle, Array.from({ length: 33 }).reduce(s => [s], Number)]) {
    assert.throws(() => contract(shape), { code: 'invalid_options' });
  }
  const rule = contract([Number]);
  assert.throws(() => rule.check(Array(10_000).fill(1)), mismatch('$'));
  assert.deepEqual(rule.check([1]), [1]);
});
