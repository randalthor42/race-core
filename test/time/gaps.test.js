import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { gapBetween, formatGap, computeGaps, gapLabel } from '../../src/time/gaps.js';

describe('gapBetween', () => {
  const leader = { lapsCompleted: 20, totalTimeMs: 1800000 };
  test('same lap gives a time gap', () => {
    assert.deepEqual(gapBetween({ lapsCompleted: 20, totalTimeMs: 1805123 }, leader), { ms: 5123 });
  });
  test('laps down gives a lap gap', () => {
    assert.deepEqual(gapBetween({ lapsCompleted: 19, totalTimeMs: 1810000 }, leader), { laps: 1 });
    assert.deepEqual(gapBetween({ lapsCompleted: 17, totalTimeMs: 1700000 }, leader), { laps: 3 });
  });
  test('missing time on the same lap gives null', () => {
    assert.equal(gapBetween({ lapsCompleted: 20, totalTimeMs: null }, leader), null);
  });
  test('more laps than the reference gives null', () => {
    assert.equal(gapBetween({ lapsCompleted: 21, totalTimeMs: 1 }, leader), null);
  });
  test('negative time difference is clamped to zero', () => {
    assert.deepEqual(gapBetween({ lapsCompleted: 20, totalTimeMs: 1799000 }, leader), { ms: 0 });
  });
  test('missing rows give null', () => {
    assert.equal(gapBetween(null, leader), null);
    assert.equal(gapBetween(leader, undefined), null);
  });
});

describe('formatGap', () => {
  const cases = [
    [{ ms: 5123 }, '+5.123'],
    [{ ms: 65123 }, '+1:05.123'],
    [{ ms: 0 }, '+0.000'],
    [{ laps: 1 }, '+1 Lap'],
    [{ laps: 2 }, '+2 Laps'],
    [null, ''],
  ];
  for (const [gap, text] of cases) {
    test(`${JSON.stringify(gap)} -> "${text}"`, () => assert.equal(formatGap(gap), text));
  }
});

describe('computeGaps', () => {
  const rows = [
    { driverId: 'a', lapsCompleted: 20, totalTimeMs: 1800000 },
    { driverId: 'b', lapsCompleted: 20, totalTimeMs: 1802000 },
    { driverId: 'c', lapsCompleted: 20, totalTimeMs: 1807500 },
    { driverId: 'd', lapsCompleted: 19, totalTimeMs: 1801000 },
    { driverId: 'e', lapsCompleted: 12, totalTimeMs: null, running: false },
  ];
  const out = computeGaps(rows);

  test('leader has no gap', () => {
    assert.equal(out[0].gapToLeader, null);
    assert.equal(out[0].interval, null);
  });
  test('gaps to leader and intervals', () => {
    assert.deepEqual(out[1].gapToLeader, { ms: 2000 });
    assert.deepEqual(out[1].interval, { ms: 2000 });
    assert.deepEqual(out[2].gapToLeader, { ms: 7500 });
    assert.deepEqual(out[2].interval, { ms: 5500 });
    assert.deepEqual(out[3].gapToLeader, { laps: 1 });
    assert.deepEqual(out[3].interval, { laps: 1 });
  });
  test('cars not running get null gaps', () => {
    assert.equal(out[4].gapToLeader, null);
    assert.equal(out[4].interval, null);
  });
  test('does not mutate the input', () => {
    assert.equal(rows[1].gapToLeader, undefined);
  });
  test('custom running predicate', () => {
    const custom = computeGaps(rows, { isRunning: (r) => r.driverId !== 'a' });
    assert.equal(custom[0].gapToLeader, null);
    assert.equal(custom[1].gapToLeader, null);
    assert.deepEqual(custom[2].gapToLeader, { ms: 5500 });
  });
  test('gapLabel shows total for the leader', () => {
    assert.equal(gapLabel(out[0], 0), '30:00.000');
    assert.equal(gapLabel(out[2], 2), '+7.500');
    assert.equal(gapLabel(out[3], 3), '+1 Lap');
  });
});
