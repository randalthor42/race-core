import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { createRng } from '../../src/util/rng.js';
import { fixedClock, fileStamp } from '../../src/util/clock.js';
import { parseArgv, requireOption, optionInt, optionChoice } from '../../src/util/args.js';
import {
  EXIT,
  RaceError,
  UsageError,
  ValidationError,
  NotFoundError,
  ConflictError,
  PayloadTooLargeError,
  UnsupportedMediaTypeError,
  isRaceError,
  requireFound,
} from '../../src/util/errors.js';

describe('rng', () => {
  test('same seed gives the same sequence', () => {
    const a = createRng(42);
    const b = createRng(42);
    const seqA = Array.from({ length: 20 }, () => a.next());
    const seqB = Array.from({ length: 20 }, () => b.next());
    assert.deepEqual(seqA, seqB);
  });
  test('different seeds differ', () => {
    assert.notEqual(createRng(1).next(), createRng(2).next());
  });
  test('string seeds are hashed deterministically', () => {
    assert.equal(createRng('league').next(), createRng('league').next());
  });
  test('next() stays in [0, 1)', () => {
    const r = createRng(9);
    for (let i = 0; i < 2000; i++) {
      const v = r.next();
      assert.ok(v >= 0 && v < 1);
    }
  });
  test('int() covers the inclusive range', () => {
    const r = createRng(3);
    const seen = new Set();
    for (let i = 0; i < 500; i++) seen.add(r.int(1, 6));
    assert.deepEqual([...seen].sort(), [1, 2, 3, 4, 5, 6]);
  });
  test('int() rejects bad bounds', () => {
    assert.throws(() => createRng(1).int(5, 1), RangeError);
    assert.throws(() => createRng(1).int(1.5, 3), RangeError);
  });
  test('pick and shuffle', () => {
    const r = createRng(5);
    const list = [1, 2, 3, 4, 5];
    assert.ok(list.includes(r.pick(list)));
    const shuffled = r.shuffle(list);
    assert.deepEqual([...shuffled].sort(), list);
    assert.deepEqual(list, [1, 2, 3, 4, 5], 'input untouched');
    assert.throws(() => r.pick([]), RangeError);
  });
  test('normal() has roughly the right mean', () => {
    const r = createRng(11);
    let sum = 0;
    for (let i = 0; i < 4000; i++) sum += r.normal(10, 2);
    assert.ok(Math.abs(sum / 4000 - 10) < 0.2);
  });
  test('chance() respects extremes', () => {
    const r = createRng(1);
    assert.equal(r.chance(0), false);
    assert.equal(r.chance(1), true);
  });
  test('fork() is deterministic and independent', () => {
    const a = createRng(7);
    const b = createRng(7);
    const fa = a.fork('x');
    const fb = b.fork('x');
    assert.equal(fa.next(), fb.next());
    assert.equal(a.next(), b.next());
  });
  test('float() range', () => {
    const r = createRng(2);
    for (let i = 0; i < 100; i++) {
      const v = r.float(5, 6);
      assert.ok(v >= 5 && v < 6);
    }
  });
});

describe('clock', () => {
  test('fixedClock returns the set time and advances', () => {
    const c = fixedClock('2026-03-01T10:00:00.000Z');
    assert.equal(c.now().toISOString(), '2026-03-01T10:00:00.000Z');
    assert.equal(c.today(), '2026-03-01');
    c.advance(86400000);
    assert.equal(c.today(), '2026-03-02');
    c.set('2027-01-01T00:00:00Z');
    assert.equal(c.nowMs(), Date.UTC(2027, 0, 1));
  });
  test('fixedClock rejects invalid times', () => {
    assert.throws(() => fixedClock('nope'), RangeError);
    assert.throws(() => fixedClock().set('bad'), RangeError);
  });
  test('fileStamp is filename-safe', () => {
    assert.equal(fileStamp(new Date('2026-01-02T03:04:05.678Z')), '20260102T030405Z');
  });
});

describe('parseArgv', () => {
  test('positionals and options', () => {
    const { positionals, options } = parseArgv(['results', 'import', 'a.csv', '--session', 's1', '--strict'], {
      booleans: ['strict'],
    });
    assert.deepEqual(positionals, ['results', 'import', 'a.csv']);
    assert.deepEqual(options, { session: 's1', strict: true });
  });
  test('--name=value form', () => {
    assert.deepEqual(parseArgv(['--format=json']).options, { format: 'json' });
  });
  test('flag at the end without value is true', () => {
    assert.deepEqual(parseArgv(['--verbose']).options, { verbose: true });
  });
  test('flag followed by another flag is true', () => {
    assert.deepEqual(parseArgv(['--a', '--b', 'x']).options, { a: true, b: 'x' });
  });
  test('boolean options do not consume the next word', () => {
    const r = parseArgv(['--strict', 'file.csv'], { booleans: ['strict'] });
    assert.deepEqual(r.positionals, ['file.csv']);
  });
  test('-- ends option parsing', () => {
    const r = parseArgv(['a', '--', '--not-an-option']);
    assert.deepEqual(r.positionals, ['a', '--not-an-option']);
  });
  test('short aliases', () => {
    assert.deepEqual(parseArgv(['-h'], { aliases: { h: 'help' }, booleans: ['help'] }).options, { help: true });
    assert.deepEqual(parseArgv(['-p', '80'], { aliases: { p: 'port' } }).options, { port: '80' });
    assert.throws(() => parseArgv(['-p'], { aliases: { p: 'port' } }), UsageError);
  });
  test('requireOption / optionInt / optionChoice', () => {
    assert.equal(requireOption({ season: 's' }, 'season'), 's');
    assert.throws(() => requireOption({}, 'season', 'race x'), /Missing --season/);
    assert.throws(() => requireOption({ season: true }, 'season'), UsageError);
    assert.equal(optionInt({ port: '3100' }, 'port', 1), 3100);
    assert.equal(optionInt({}, 'port', 1), 1);
    assert.throws(() => optionInt({ port: 'x' }, 'port'), UsageError);
    assert.equal(optionChoice({ format: 'json' }, 'format', ['json', 'table']), 'json');
    assert.equal(optionChoice({}, 'format', ['json'], 'table'), 'table');
    assert.throws(() => optionChoice({ format: 'xml' }, 'format', ['json']), UsageError);
  });
});

describe('errors', () => {
  const cases = [
    [UsageError, 'usage', EXIT.USAGE, 400],
    [ValidationError, 'validation', EXIT.VALIDATION, 400],
    [NotFoundError, 'not_found', EXIT.NOT_FOUND, 404],
    [ConflictError, 'conflict', EXIT.VALIDATION, 409],
    [PayloadTooLargeError, 'payload_too_large', EXIT.VALIDATION, 413],
    [UnsupportedMediaTypeError, 'unsupported_media_type', EXIT.USAGE, 415],
  ];
  for (const [Cls, code, exitCode, status] of cases) {
    test(`${Cls.name} maps to ${code}/${exitCode}/${status}`, () => {
      const err = new Cls('msg', { a: 1 });
      assert.ok(err instanceof RaceError);
      assert.ok(isRaceError(err));
      assert.equal(err.code, code);
      assert.equal(err.exitCode, exitCode);
      assert.equal(err.status, status);
      assert.deepEqual(err.toJSON(), { code, message: 'msg', details: { a: 1 } });
    });
  }
  test('toJSON omits missing details', () => {
    assert.deepEqual(new UsageError('x').toJSON(), { code: 'usage', message: 'x' });
  });
  test('plain errors are not race errors', () => {
    assert.equal(isRaceError(new Error('x')), false);
  });
  test('requireFound', () => {
    assert.equal(requireFound(5, 'Thing', 't'), 5);
    assert.throws(() => requireFound(undefined, 'Season', 's1'), /Season not found: s1/);
  });
});
