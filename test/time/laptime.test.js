import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import {
  parseLapTime,
  parseOptionalLapTime,
  formatLapTime,
  formatDelta,
  isLapTimeText,
} from '../../src/time/laptime.js';
import { ValidationError } from '../../src/util/errors.js';

describe('parseLapTime', () => {
  const good = [
    ['1:23.456', 83456],
    ['83.456', 83456],
    ['83', 83000],
    ['0.001', 1],
    ['1:23.4', 83400],
    ['1:23.45', 83450],
    ['1:02:03.004', 3723004],
    ['2:00:00', 7200000],
    ['  1:23.456  ', 83456],
    ['0:59.999', 59999],
    ['59:59.999', 3599999],
    ['125.5', 125500],
    ['10:00.000', 600000],
  ];
  for (const [input, ms] of good) {
    test(`parses "${input}" as ${ms}`, () => {
      assert.equal(parseLapTime(input), ms);
    });
  }

  test('accepts whole-millisecond numbers', () => {
    assert.equal(parseLapTime(83456), 83456);
    assert.equal(parseLapTime(0), 0);
  });

  const bad = [
    ['', 'empty'],
    ['   ', 'empty'],
    ['-1:23.456', 'negative'],
    ['1:60.000', 'seconds must be below 60'],
    ['1:75:00.000', 'minutes must be below 60'],
    ['1:5:00.000', 'two digits'],
    ['1:23.4567', '3 decimal'],
    ['abc', 'expected seconds'],
    ['1:2a.000', 'expected seconds'],
    ['1::23.000', 'whole numbers'],
    ['1:2:3:4', 'too many'],
    ['1.2.3', 'expected seconds'],
  ];
  for (const [input, reason] of bad) {
    test(`rejects "${input}" (${reason})`, () => {
      assert.throws(() => parseLapTime(input), (err) => err instanceof ValidationError && err.message.includes(reason));
    });
  }

  test('rejects non-integer and negative numbers', () => {
    assert.throws(() => parseLapTime(1.5), ValidationError);
    assert.throws(() => parseLapTime(-5), ValidationError);
  });

  test('rejects non-string, non-number input', () => {
    assert.throws(() => parseLapTime(null), ValidationError);
    assert.throws(() => parseLapTime({}), ValidationError);
  });

  test('error details carry the input', () => {
    try {
      parseLapTime('x');
      assert.fail('should throw');
    } catch (err) {
      assert.equal(err.details.input, 'x');
      assert.equal(err.code, 'validation');
    }
  });
});

describe('parseOptionalLapTime', () => {
  test('blank values become null', () => {
    assert.equal(parseOptionalLapTime(''), null);
    assert.equal(parseOptionalLapTime('  '), null);
    assert.equal(parseOptionalLapTime(undefined), null);
    assert.equal(parseOptionalLapTime(null), null);
  });
  test('non-blank values are parsed', () => {
    assert.equal(parseOptionalLapTime('1:00.000'), 60000);
  });
  test('bad values still throw', () => {
    assert.throws(() => parseOptionalLapTime('bad'), ValidationError);
  });
});

describe('formatLapTime', () => {
  const cases = [
    [83456, '1:23.456'],
    [59999, '0:59.999'],
    [0, '0:00.000'],
    [1, '0:00.001'],
    [600000, '10:00.000'],
    [3723004, '1:02:03.004'],
    [36000000, '10:00:00.000'],
  ];
  for (const [ms, text] of cases) {
    test(`formats ${ms} as ${text}`, () => {
      assert.equal(formatLapTime(ms), text);
    });
  }

  test('compact drops minutes under a minute', () => {
    assert.equal(formatLapTime(59999, { compact: true }), '59.999');
    assert.equal(formatLapTime(412, { compact: true }), '0.412');
    assert.equal(formatLapTime(83456, { compact: true }), '1:23.456');
  });

  test('null and undefined give an empty string', () => {
    assert.equal(formatLapTime(null), '');
    assert.equal(formatLapTime(undefined), '');
  });

  test('rejects fractional or negative ms', () => {
    assert.throws(() => formatLapTime(1.5), RangeError);
    assert.throws(() => formatLapTime(-1), RangeError);
  });

  test('round-trips through parseLapTime', () => {
    for (const ms of [1, 999, 1000, 61001, 83456, 3599999, 3600000, 5432109]) {
      assert.equal(parseLapTime(formatLapTime(ms)), ms);
    }
  });
});

describe('formatDelta and isLapTimeText', () => {
  test('signs deltas', () => {
    assert.equal(formatDelta(412), '+0.412');
    assert.equal(formatDelta(-1050), '-1.050');
    assert.equal(formatDelta(0), '+0.000');
    assert.equal(formatDelta(61000), '+1:01.000');
    assert.equal(formatDelta(null), '');
  });
  test('isLapTimeText', () => {
    assert.equal(isLapTimeText('1:23.456'), true);
    assert.equal(isLapTimeText('nope'), false);
  });
});
