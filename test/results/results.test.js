import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import {
  createStatusRegistry,
  defaultStatuses,
  BUILTIN_STATUSES,
  NEVER_SCORE,
} from '../../src/results/statuses.js';
import { buildResult, resultFacts, resultView, normaliseRow } from '../../src/results/results.js';
import { positionChange, formatChange, movers } from '../../src/results/positions.js';
import { fastestLap, deltaToFastest } from '../../src/results/fastestLap.js';
import { checkLapsLed, mostLapsLed, lapsLedShare } from '../../src/results/lapsLed.js';
import { Problems } from '../../src/util/validate.js';
import { ValidationError, ConflictError, NotFoundError } from '../../src/util/errors.js';

describe('status registry', () => {
  const statuses = defaultStatuses();
  const aliases = [
    ['finished', 'finished'],
    ['FIN', 'finished'],
    ['Running', 'finished'],
    ['Ret', 'dnf'],
    ['DNF', 'dnf'],
    ['did_not_finish', 'dnf'],
    ['DQ', 'dsq'],
    ['Disqualified', 'dsq'],
    ['dns', 'dns'],
    ['Did Not Start', 'dns'],
    ['NC', 'nc'],
    ['Not classified', 'nc'],
  ];
  for (const [text, id] of aliases) {
    test(`"${text}" resolves to ${id}`, () => assert.equal(statuses.resolve(text), id));
  }
  test('unknown text resolves to undefined', () => {
    assert.equal(statuses.resolve('teleported'), undefined);
    assert.equal(statuses.resolve(''), undefined);
    assert.equal(statuses.resolve(null), undefined);
  });
  test('DSQ and DNS can never score', () => {
    for (const id of NEVER_SCORE) assert.equal(statuses.get(id).canScore, false);
  });
  test('list is ordered by rank', () => {
    assert.deepEqual(
      statuses.list().map((s) => s.id),
      ['dnf', 'finished', 'nc', 'dsq', 'dns'],
    );
  });
  test('get unknown throws', () => assert.throws(() => statuses.get('x'), NotFoundError));
  test('register validates and refuses clashes', () => {
    const reg = createStatusRegistry(BUILTIN_STATUSES);
    assert.throws(() => reg.register({ id: 'Bad Id' }), ValidationError);
    assert.throws(() => reg.register({ ...BUILTIN_STATUSES[0] }), ConflictError);
    assert.throws(
      () =>
        reg.register({
          id: 'retx',
          label: 'x',
          short: 'RX',
          rank: 0,
          finished: false,
          classifiable: true,
          canScore: true,
          aliases: ['ret'],
        }),
      /already belongs to dnf/,
    );
    assert.throws(() => reg.register(null), ValidationError);
    assert.equal(reg.has('dnf'), true);
  });
});

describe('normaliseRow', () => {
  const run = (input) => {
    const problems = new Problems();
    const row = normaliseRow(input, { problems });
    return { row, problems: problems.items };
  };
  test('accepts text times and defaults', () => {
    const { row, problems } = run({ driverId: 'a', lapsCompleted: '20', totalTime: '30:00.000', bestLap: '1:30.000' });
    assert.deepEqual(problems, []);
    assert.deepEqual(row, {
      driverId: 'a',
      status: 'finished',
      lapsCompleted: 20,
      totalTimeMs: 1800000,
      bestLapMs: 90000,
      lapsLed: 0,
      gridPosition: null,
    });
  });
  test('reports bad values', () => {
    const { problems } = run({ status: 'x', lapsCompleted: -1, totalTimeMs: 'bad', gridPosition: 0 });
    const fields = problems.map((p) => p.field);
    for (const f of ['driverId', 'status', 'lapsCompleted', 'totalTimeMs', 'gridPosition']) assert.ok(fields.includes(f), f);
  });
  test('logic checks', () => {
    assert.ok(run({ driverId: 'a', lapsCompleted: 0 }).problems.some((p) => p.reason.includes('at least one lap')));
    assert.ok(run({ driverId: 'a', status: 'dns', lapsCompleted: 2 }).problems.some((p) => p.reason.includes('non-starter')));
    assert.ok(
      run({ driverId: 'a', lapsCompleted: 2, totalTimeMs: 1000, bestLapMs: 2000 }).problems.some((p) =>
        p.reason.includes('longer than the total'),
      ),
    );
  });
  test('non-object row', () => assert.equal(run('x').row, null));
});

describe('buildResult', () => {
  const rows = [
    { driverId: 'a', lapsCompleted: 20, totalTimeMs: 1800000, bestLapMs: 88000, lapsLed: 12, gridPosition: 3 },
    { driverId: 'b', lapsCompleted: 20, totalTimeMs: 1805000, bestLapMs: 87500, lapsLed: 8, gridPosition: 1 },
    { driverId: 'c', status: 'dnf', lapsCompleted: 4, bestLapMs: 89000, gridPosition: 2 },
  ];
  test('classifies and stores the classification setting', () => {
    const result = buildResult('s1', rows, { minLapsPercent: 75 });
    assert.equal(result.id, 's1');
    assert.equal(result.minLapsPercent, 75);
    assert.deepEqual(
      result.rows.map((r) => [r.driverId, r.position, r.classified]),
      [
        ['a', 1, true],
        ['b', 2, true],
        ['c', 3, false],
      ],
    );
  });
  test('rejects empty, duplicate and unknown drivers', () => {
    assert.throws(() => buildResult('s', []), /at least one row/);
    assert.throws(() => buildResult('s', [rows[0], rows[0]]), /appears twice/);
    assert.throws(() => buildResult('s', rows, { knownDrivers: new Set(['a', 'b']) }), /unknown driver c/);
  });
  test('rejects duplicate grid slots and impossible laps led', () => {
    assert.throws(() => buildResult('s', [rows[0], { ...rows[1], gridPosition: 3 }]), /grid slot 3/);
    assert.throws(() => buildResult('s', [{ ...rows[0], lapsLed: 25 }]), /led 25 laps/);
  });
  test('facts and view', () => {
    const result = buildResult('s1', rows);
    const facts = resultFacts(result);
    assert.equal(facts.winnerDriverId, 'a');
    assert.equal(facts.fastestLap.driverId, 'b');
    assert.deepEqual(facts.mostLapsLed, { laps: 12, driverIds: ['a'] });
    assert.deepEqual(facts.gainer, { driverId: 'a', change: 2 });
    assert.deepEqual(facts.loser, { driverId: 'b', change: -1 });
    const view = resultView(result, { names: new Map([['a', { name: 'Ada Quill', shortName: 'QUI', carNumber: 7, teamName: 'K' }]]) });
    assert.equal(view[0].name, 'Ada Quill');
    assert.equal(view[0].carNumber, 7);
    assert.equal(view[1].name, 'b');
    assert.deepEqual(view[1].gapToLeader, { ms: 5000 });
    assert.equal(view[1].fastestLap, true);
    assert.equal(view[2].statusShort, 'DNF');
    assert.equal(view[2].gapToLeader, null);
    assert.equal(view[0].positionChange, 2);
  });
});

describe('positions, fastest lap, laps led', () => {
  test('positionChange and formatChange', () => {
    assert.equal(positionChange({ gridPosition: 5, position: 2 }), 3);
    assert.equal(positionChange({ gridPosition: 1, position: 4 }), -3);
    assert.equal(positionChange({ gridPosition: null, position: 4 }), null);
    assert.equal(positionChange({ gridPosition: 3, position: 9, status: 'dns' }), null);
    assert.equal(formatChange(3), '+3');
    assert.equal(formatChange(-2), '-2');
    assert.equal(formatChange(0), '=');
    assert.equal(formatChange(null), '');
  });
  test('movers only counts classified cars', () => {
    const m = movers([
      { driverId: 'a', gridPosition: 10, position: 1, classified: true },
      { driverId: 'b', gridPosition: 1, position: 8, classified: false },
      { driverId: 'c', gridPosition: 2, position: 5, classified: true },
    ]);
    assert.deepEqual(m, { gainer: { driverId: 'a', change: 9 }, loser: { driverId: 'c', change: -3 } });
    assert.deepEqual(movers([]), { gainer: null, loser: null });
  });
  test('fastestLap with ties and filters', () => {
    const rows = [
      { driverId: 'a', bestLapMs: 90000, position: 3, classified: true },
      { driverId: 'b', bestLapMs: 90000, position: 2, classified: true },
      { driverId: 'c', bestLapMs: 89000, position: 9, classified: false },
      { driverId: 'd', bestLapMs: 80000, status: 'dns', position: 10 },
      { driverId: 'e', bestLapMs: null, position: 1 },
    ];
    assert.equal(fastestLap(rows).driverId, 'c');
    assert.equal(fastestLap(rows, { classifiedOnly: true }).driverId, 'b');
    assert.equal(fastestLap([]), null);
    assert.deepEqual(
      deltaToFastest(rows).map((d) => d.deltaMs),
      [1000, 1000, 0, -9000, null],
    );
  });
  test('laps led checks and leaders', () => {
    const rows = [
      { driverId: 'a', lapsCompleted: 20, lapsLed: 10 },
      { driverId: 'b', lapsCompleted: 20, lapsLed: 10 },
      { driverId: 'c', lapsCompleted: 5, lapsLed: 0 },
    ];
    assert.deepEqual(checkLapsLed(rows), []);
    assert.deepEqual(mostLapsLed(rows), { laps: 10, driverIds: ['a', 'b'] });
    assert.deepEqual(mostLapsLed([{ driverId: 'x', lapsLed: 0 }]), { laps: 0, driverIds: [] });
    assert.deepEqual(lapsLedShare(rows), [
      { driverId: 'a', lapsLed: 10, share: 50 },
      { driverId: 'b', lapsLed: 10, share: 50 },
    ]);
    assert.deepEqual(lapsLedShare([]), []);
    const bad = checkLapsLed([
      { driverId: 'a', lapsCompleted: 3, lapsLed: 5 },
      { driverId: 'b', lapsCompleted: 3, lapsLed: -1 },
    ]);
    assert.equal(bad.length, 3);
  });
});
