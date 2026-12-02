import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { computeDriverStandings, compareStandings, withGaps } from '../../src/standings/drivers.js';

const r = (driverId, position, points, { status = 'finished', classified = true } = {}) => ({
  driverId,
  position,
  points,
  status,
  classified,
});

describe('computeDriverStandings', () => {
  const races = [
    {
      sessionId: 'r1',
      rows: [r('a', 1, 25), r('b', 2, 18), r('c', 3, 15), r('d', 4, 0, { status: 'dnf', classified: false }), r('e', 5, 0, { status: 'dns', classified: false })],
    },
    {
      sessionId: 'r2',
      rows: [r('b', 1, 25), r('c', 2, 18), r('a', 3, 15), r('e', 4, 12), r('d', 5, 0, { status: 'dsq', classified: false })],
    },
  ];
  const names = new Map([
    ['a', { name: 'Ada Quill' }],
    ['b', { name: 'Bo Tran' }],
    ['c', { name: 'Cy Marlow' }],
    ['d', { name: 'Dee Okafor' }],
    ['e', { name: 'Eli Varga' }],
  ]);
  const table = computeDriverStandings(races, { names });

  test('order is points desc', () => {
    assert.deepEqual(
      table.map((l) => [l.position, l.driverId, l.points]),
      [
        [1, 'b', 43],
        [2, 'a', 40],
        [3, 'c', 33],
        [4, 'e', 12],
        [5, 'd', 0],
      ],
    );
  });
  test('wins, podiums, starts, DNFs, best finish', () => {
    const byId = Object.fromEntries(table.map((l) => [l.driverId, l]));
    assert.deepEqual(
      [byId.a.wins, byId.a.podiums, byId.a.starts, byId.a.dnfs, byId.a.bestFinish, byId.a.races],
      [1, 2, 2, 0, 1, 2],
    );
    assert.deepEqual([byId.e.starts, byId.e.bestFinish], [1, 4]);
    assert.deepEqual([byId.d.starts, byId.d.dnfs, byId.d.bestFinish, byId.d.podiums], [2, 1, null, 0]);
  });
  test('names come from the map', () => assert.equal(table[0].name, 'Bo Tran'));

  test('ties on points are broken by wins', () => {
    const t = computeDriverStandings([
      { rows: [r('x', 1, 10), r('y', 2, 20)] },
      { rows: [r('y', 1, 0), r('x', 2, 10)] },
    ]);
    // x: 20 pts, 1 win (place 1 in race 1). y: 20 pts, 1 win. Same: falls to name.
    assert.deepEqual(
      t.map((l) => l.driverId),
      ['x', 'y'],
    );
    const t2 = computeDriverStandings([{ rows: [r('x', 2, 10), r('y', 1, 10)] }]);
    assert.deepEqual(
      t2.map((l) => l.driverId),
      ['y', 'x'],
    );
  });
  test('wins count the first classified car, not the first row', () => {
    const t = computeDriverStandings([{ rows: [r('nc', 1, 0, { classified: false }), r('w', 2, 25)] }]);
    assert.equal(t.find((l) => l.driverId === 'w').wins, 1);
    assert.equal(t.find((l) => l.driverId === 'nc').wins, 0);
  });
  test('ties on points and wins fall back to name, then id', () => {
    const t = computeDriverStandings([{ rows: [r('z', 3, 5), r('y', 4, 5)] }], {
      names: new Map([
        ['z', { name: 'Ava' }],
        ['y', { name: 'Bea' }],
      ]),
    });
    assert.deepEqual(
      t.map((l) => l.driverId),
      ['z', 'y'],
    );
    assert.ok(compareStandings({ points: 1, wins: 0, name: 'same', driverId: 'a' }, { points: 1, wins: 0, name: 'Same', driverId: 'b' }) < 0);
  });
  test('entry-list drivers with no results are listed with zero', () => {
    const t = computeDriverStandings([], { includeDriverIds: ['q'], names: new Map([['q', { name: 'Quinn' }]]) });
    assert.deepEqual(t, [
      { position: 1, driverId: 'q', name: 'Quinn', points: 0, wins: 0, podiums: 0, starts: 0, dnfs: 0, bestFinish: null, races: 0 },
    ]);
  });
  test('withGaps', () => {
    const g = withGaps(table);
    assert.deepEqual(
      g.map((l) => [l.behindLeader, l.behindNext]),
      [
        [0, 0],
        [3, 3],
        [10, 7],
        [31, 21],
        [43, 12],
      ],
    );
    assert.deepEqual(withGaps([]), []);
  });
});
