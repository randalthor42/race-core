import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import {
  Problems,
  isIsoDate,
  isSlug,
  isHexColour,
  isPlainObject,
  isNonEmptyString,
  toInt,
  toNumber,
  checkString,
  checkInt,
  checkEnum,
  checkBoolean,
  checkDate,
  checkSlug,
} from '../../src/util/validate.js';
import { ValidationError } from '../../src/util/errors.js';

describe('predicates', () => {
  const dates = [
    ['2026-03-14', true],
    ['2024-02-29', true],
    ['2026-02-29', false],
    ['2026-13-01', false],
    ['2026-00-10', false],
    ['2026-04-31', false],
    ['26-03-14', false],
    ['2026-3-14', false],
    [20260314, false],
  ];
  for (const [value, ok] of dates) {
    test(`isIsoDate(${JSON.stringify(value)}) = ${ok}`, () => assert.equal(isIsoDate(value), ok));
  }
  test('isSlug', () => {
    assert.equal(isSlug('northfield-circuit'), true);
    assert.equal(isSlug('a_b-2'), true);
    assert.equal(isSlug('Upper'), false);
    assert.equal(isSlug('-lead'), false);
    assert.equal(isSlug('trail-'), false);
    assert.equal(isSlug('a--b'), false);
    assert.equal(isSlug('x'.repeat(65)), false);
  });
  test('isHexColour', () => {
    assert.equal(isHexColour('#1e90ff'), true);
    assert.equal(isHexColour('#1E90FF'), true);
    assert.equal(isHexColour('1e90ff'), false);
    assert.equal(isHexColour('#fff'), false);
  });
  test('isPlainObject / isNonEmptyString', () => {
    assert.equal(isPlainObject({}), true);
    assert.equal(isPlainObject([]), false);
    assert.equal(isPlainObject(null), false);
    assert.equal(isNonEmptyString(' a '), true);
    assert.equal(isNonEmptyString('  '), false);
  });
  test('toInt', () => {
    assert.equal(toInt('42'), 42);
    assert.equal(toInt(' -3 '), -3);
    assert.equal(toInt(7), 7);
    assert.ok(Number.isNaN(toInt('4.2')));
    assert.ok(Number.isNaN(toInt(4.2)));
    assert.ok(Number.isNaN(toInt('')));
    assert.ok(Number.isNaN(toInt(null)));
  });
  test('toNumber', () => {
    assert.equal(toNumber('4.25'), 4.25);
    assert.equal(toNumber('.5'), 0.5);
    assert.equal(toNumber('1e3'), 1000);
    assert.equal(toNumber(3), 3);
    assert.ok(Number.isNaN(toNumber('1,5')));
    assert.ok(Number.isNaN(toNumber('abc')));
    assert.ok(Number.isNaN(toNumber(Infinity)));
  });
});

describe('check helpers', () => {
  test('checkString', () => {
    const p = new Problems();
    assert.equal(checkString(p, { a: '  hi ' }, 'a'), 'hi');
    assert.equal(checkString(p, {}, 'b'), undefined);
    assert.equal(checkString(p, { c: 5 }, 'c'), undefined);
    assert.equal(checkString(p, { d: 'xxxx' }, 'd', { max: 3 }), undefined);
    assert.equal(checkString(p, {}, 'e', { required: false }), undefined);
    assert.equal(checkString(p, { f: '   ' }, 'f'), undefined);
    assert.deepEqual(
      p.items.map((i) => i.field),
      ['b', 'c', 'd', 'f'],
    );
  });
  test('checkInt', () => {
    const p = new Problems();
    assert.equal(checkInt(p, { n: '5' }, 'n'), 5);
    assert.equal(checkInt(p, { n: 'x' }, 'n'), undefined);
    assert.equal(checkInt(p, { n: 50 }, 'n', { max: 10 }), undefined);
    assert.equal(checkInt(p, {}, 'n', { required: false }), undefined);
    assert.equal(p.items.length, 2);
    assert.match(p.items[1].reason, /between/);
  });
  test('checkEnum', () => {
    const p = new Problems();
    assert.equal(checkEnum(p, { t: 'race' }, 't', ['race', 'qualifying']), 'race');
    assert.equal(checkEnum(p, { t: 'sprint' }, 't', ['race']), undefined);
    assert.equal(checkEnum(p, {}, 't', ['race'], { required: false }), undefined);
    assert.equal(p.items.length, 1);
  });
  test('checkBoolean', () => {
    const p = new Problems();
    assert.equal(checkBoolean(p, { b: true }, 'b'), true);
    assert.equal(checkBoolean(p, { b: 'yes' }, 'b'), true);
    assert.equal(checkBoolean(p, { b: 'false' }, 'b'), false);
    assert.equal(checkBoolean(p, {}, 'b', { fallback: true }), true);
    assert.equal(checkBoolean(p, { b: 'maybe' }, 'b'), undefined);
    assert.equal(p.items.length, 1);
  });
  test('checkDate and checkSlug', () => {
    const p = new Problems();
    assert.equal(checkDate(p, { d: '2026-05-01' }, 'd'), '2026-05-01');
    assert.equal(checkDate(p, { d: '05/01/2026' }, 'd'), undefined);
    assert.equal(checkSlug(p, { s: 'ok-slug' }, 's'), 'ok-slug');
    assert.equal(checkSlug(p, { s: 'Not Ok' }, 's'), undefined);
    assert.equal(checkSlug(p, {}, 's'), undefined);
    assert.equal(p.items.length, 3);
  });
  test('Problems.throwIfAny', () => {
    const p = new Problems('driver');
    p.throwIfAny();
    p.add('name', 'is required').add('number', 'must be an integer');
    assert.equal(p.ok, false);
    assert.throws(
      () => p.throwIfAny(),
      (err) =>
        err instanceof ValidationError &&
        err.message === 'Invalid driver: name: is required; number: must be an integer' &&
        err.details.problems.length === 2,
    );
    assert.throws(() => p.throwIfAny('custom'), /custom/);
  });
});
