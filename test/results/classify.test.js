import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { classify, requiredLaps, compareRows, classificationSummary } from '../../src/results/classify.js';
import { createStatusRegistry, BUILTIN_STATUSES } from '../../src/results/statuses.js';

const row = (driverId, status, lapsCompleted, totalTimeMs = null, gridPosition = null) => ({
  driverId,
  status,
  lapsCompleted,
  totalTimeMs,
  gridPosition,
});

describe('requiredLaps', () => {
  const cases = [
    [20, 75, 15],
    [21, 75, 16],
    [10, 90, 9],
    [3, 75, 3],
    [0, 75, 0],
    [20, 0, 0],
    [20, 100, 20],
    [57, 90, 52],
  ];
  for (const [laps, pct, expected] of cases) {
    test(`${pct}% of ${laps} laps -> ${expected}`, () => assert.equal(requiredLaps(laps, pct), expected));
  }
});

describe('classify: ordering', () => {
  const table = [
    {
      name: 'laps desc then time asc',
      rows: [row('c', 'finished', 20, 1810000), row('a', 'finished', 20, 1800000), row('b', 'finished', 19, 1790000)],
      order: ['a', 'c', 'b'],
    },
    {
      name: 'DNF ordered by laps completed',
      rows: [row('a', 'dnf', 5), row('b', 'dnf', 12), row('c', 'finished', 20, 1800000), row('d', 'dnf', 18)],
      order: ['c', 'd', 'b', 'a'],
    },
    {
      name: 'finisher ahead of a DNF on the same lap count',
      rows: [row('dnf', 'dnf', 20, 1700000), row('fin', 'finished', 20, 1800000)],
      order: ['fin', 'dnf'],
    },
    {
      name: 'DSQ and DNS go last, DSQ before DNS',
      rows: [row('dns', 'dns', 0), row('dsq', 'dsq', 20, 1700000), row('a', 'dnf', 1), row('b', 'finished', 20, 1800000)],
      order: ['b', 'a', 'dsq', 'dns'],
    },
    {
      name: 'missing time sorts after known time on the same lap',
      rows: [row('a', 'finished', 20, null), row('b', 'finished', 20, 1900000)],
      order: ['b', 'a'],
    },
    {
      name: 'equal laps and time fall back to grid then id',
      rows: [row('z', 'dnf', 3, null, 2), row('y', 'dnf', 3, null, 1), row('x', 'dnf', 3, null, null), row('w', 'dnf', 3)],
      order: ['y', 'z', 'w', 'x'],
    },
    {
      name: 'NC cars run with the rest by laps',
      rows: [row('nc', 'nc', 15), row('a', 'dnf', 10), row('b', 'finished', 20, 1)],
      order: ['b', 'nc', 'a'],
    },
  ];
  for (const t of table) {
    test(t.name, () => {
      assert.deepEqual(
        classify(t.rows).map((r) => r.driverId),
        t.order,
      );
    });
  }
  test('positions are 1..n', () => {
    const out = classify([row('a', 'finished', 2, 10), row('b', 'dns', 0)]);
    assert.deepEqual(
      out.map((r) => r.position),
      [1, 2],
    );
  });
  test('input is not mutated', () => {
    const input = [row('b', 'finished', 1, 20), row('a', 'finished', 1, 10)];
    classify(input);
    assert.equal(input[0].driverId, 'b');
    assert.equal(input[0].position, undefined);
  });
  test('compareRows directly', () => {
    assert.ok(compareRows(row('a', 'finished', 5, 1), row('b', 'finished', 4, 1)) < 0);
    assert.equal(compareRows(row('a', 'dns', 0), row('a', 'dns', 0)), 0);
  });
});

describe('classify: classified-distance rule', () => {
  const rows = [
    row('w', 'finished', 20, 1800000),
    row('slow', 'finished', 14, 1810000),
    row('ok-dnf', 'dnf', 15),
    row('short-dnf', 'dnf', 14),
    row('nc', 'nc', 19),
    row('dsq', 'dsq', 20, 1790000),
    row('dns', 'dns', 0),
  ];
  const byId = Object.fromEntries(classify(rows, { minLapsPercent: 75 }).map((r) => [r.driverId, r]));
  const expected = {
    w: [true, undefined],
    slow: [false, 'distance'],
    'ok-dnf': [true, undefined],
    'short-dnf': [false, 'distance'],
    nc: [false, 'status'],
    dsq: [false, 'status'],
    dns: [false, 'status'],
  };
  for (const [id, [classified, reason]] of Object.entries(expected)) {
    test(`${id}: classified=${classified}`, () => {
      assert.equal(byId[id].classified, classified);
      assert.equal(byId[id].notClassifiedReason, reason);
    });
  }
  test('0% classifies every classifiable car', () => {
    const out = classify(rows, { minLapsPercent: 0 });
    assert.equal(out.filter((r) => r.classified).length, 4);
  });
  test('with no finishers the leading DNF sets the distance', () => {
    const out = classify([row('a', 'dnf', 10), row('b', 'dnf', 7), row('c', 'dnf', 8)], { minLapsPercent: 75 });
    assert.deepEqual(
      out.map((r) => [r.driverId, r.classified]),
      [
        ['a', true],
        ['c', true],
        ['b', false],
      ],
    );
  });
  test('winner laps come from finishers, not a DSQ car with more laps', () => {
    const out = classify([row('dsq', 'dsq', 40, 1), row('a', 'finished', 20, 2), row('b', 'dnf', 15)]);
    assert.equal(out.find((r) => r.driverId === 'b').classified, true);
  });
  test('summary numbers', () => {
    const summary = classificationSummary(classify(rows), { minLapsPercent: 75 });
    assert.deepEqual(summary, {
      starters: 6,
      finishers: 2,
      classified: 2,
      winnerDriverId: 'w',
      winnerLaps: 20,
      requiredLaps: 15,
    });
  });
  test('summary of an all-DNS result', () => {
    const summary = classificationSummary(classify([row('a', 'dns', 0)]));
    assert.equal(summary.winnerDriverId, null);
    assert.equal(summary.starters, 0);
  });
  test('custom statuses join the registry', () => {
    const statuses = createStatusRegistry([
      ...BUILTIN_STATUSES,
      {
        id: 'black-flag',
        label: 'Black flag',
        short: 'BF',
        rank: 1,
        finished: false,
        classifiable: false,
        canScore: false,
        aliases: ['black flagged'],
      },
    ]);
    const out = classify([row('bf', 'black-flag', 20, 1), row('a', 'finished', 20, 2)], { statuses });
    assert.deepEqual(
      out.map((r) => r.driverId),
      ['a', 'bf'],
    );
    assert.equal(statuses.resolve('Black Flagged'), 'black-flag');
  });
});
