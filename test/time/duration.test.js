import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { formatDuration, parseDuration, formatMinutes, averageMs } from '../../src/time/duration.js';
import { ValidationError } from '../../src/util/errors.js';

describe('parseDuration', () => {
  const good = [
    ['45m', 45 * 60000],
    ['1h', 3600000],
    ['1h30m', 5400000],
    ['1h 30m', 5400000],
    ['90s', 90000],
    ['2h15m30s', 8130000],
    ['90', 5400000],
    ['  20M ', 1200000],
  ];
  for (const [input, ms] of good) {
    test(`"${input}" -> ${ms}`, () => assert.equal(parseDuration(input), ms));
  }
  test('numbers are minutes', () => {
    assert.equal(parseDuration(30), 1800000);
    assert.equal(parseDuration(1.5), 90000);
  });
  const bad = ['', 'abc', '1x', '30m1h', 'm', '1h-30m', '1.5h'];
  for (const input of bad) {
    test(`rejects "${input}"`, () => assert.throws(() => parseDuration(input), ValidationError));
  }
  test('rejects negative numbers', () => assert.throws(() => parseDuration(-1), ValidationError));
});

describe('formatDuration and formatMinutes', () => {
  test('race totals', () => {
    assert.equal(formatDuration(5525123), '1:32:05.123');
    assert.equal(formatDuration(2712345), '45:12.345');
  });
  const minutes = [
    [0, '0m'],
    [45, '45m'],
    [60, '1h'],
    [90, '1h 30m'],
    [125, '2h 5m'],
  ];
  for (const [m, text] of minutes) {
    test(`${m} minutes -> ${text}`, () => assert.equal(formatMinutes(m), text));
  }
  test('formatMinutes rejects bad input', () => {
    assert.throws(() => formatMinutes(-1), RangeError);
    assert.throws(() => formatMinutes(1.5), RangeError);
  });
});

describe('averageMs', () => {
  test('rounds to whole ms', () => {
    assert.equal(averageMs([1000, 1001]), 1001);
    assert.equal(averageMs([90000, 91000, 92000]), 91000);
  });
  test('ignores non-finite values', () => {
    assert.equal(averageMs([1000, null, NaN, 3000]), 2000);
  });
  test('empty gives null', () => {
    assert.equal(averageMs([]), null);
  });
});
