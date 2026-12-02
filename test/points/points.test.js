import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { writeFile } from 'node:fs/promises';
import { validatePointsSystem, pointsForPlace, tableLabel } from '../../src/points/systems.js';
import { createPointsRegistry, loadPointsDir } from '../../src/points/registry.js';
import { scoreRace, totalPoints, describeReason, REASONS } from '../../src/points/scoring.js';
import { classify } from '../../src/results/classify.js';
import { repoPath } from '../../src/config.js';
import { ValidationError, NotFoundError, ConflictError } from '../../src/util/errors.js';
import { withTempDir } from '../helpers/tmp.js';

const base = {
  id: 'test-table',
  name: 'Test table',
  positions: [10, 6, 4, 3, 2, 1],
  scoringStatuses: ['finished', 'dnf'],
  requireClassified: true,
};

describe('validatePointsSystem', () => {
  test('accepts a valid system and fills defaults', () => {
    const s = validatePointsSystem(base);
    assert.equal(s.beyondTable, 0);
    assert.equal(s.description, '');
    assert.ok(Object.isFrozen(s.positions));
  });
  const bad = [
    ['bad id', { id: 'Bad Id' }, 'id'],
    ['missing name', { name: '' }, 'name'],
    ['empty table', { positions: [] }, 'positions'],
    ['negative points', { positions: [5, -1] }, 'positions[1]'],
    ['fractional points', { positions: [5, 2.5] }, 'positions[1]'],
    ['increasing table', { positions: [5, 6] }, 'positions[1]'],
    ['too long', { positions: Array(101).fill(1) }, 'positions'],
    ['beyondTable above last place', { beyondTable: 5 }, 'beyondTable'],
    ['beyondTable negative', { beyondTable: -1 }, 'beyondTable'],
    ['no statuses', { scoringStatuses: [] }, 'scoringStatuses'],
    ['unknown status', { scoringStatuses: ['finished', 'flying'] }, 'scoringStatuses'],
    ['DSQ may not score', { scoringStatuses: ['finished', 'dsq'] }, 'scoringStatuses'],
    ['DNS may not score', { scoringStatuses: ['dns'] }, 'scoringStatuses'],
    ['duplicate status', { scoringStatuses: ['finished', 'finished'] }, 'scoringStatuses'],
    ['requireClassified not boolean', { requireClassified: 'yes' }, 'requireClassified'],
    ['description not text', { description: 5 }, 'description'],
  ];
  for (const [name, patch, field] of bad) {
    test(`rejects ${name}`, () => {
      assert.throws(
        () => validatePointsSystem({ ...base, ...patch }),
        (err) => err instanceof ValidationError && err.details.problems.some((p) => p.field === field),
      );
    });
  }
  test('rejects non-objects', () => assert.throws(() => validatePointsSystem([]), ValidationError));
  test('pointsForPlace and tableLabel', () => {
    const s = validatePointsSystem({ ...base, beyondTable: 1 });
    assert.equal(pointsForPlace(s, 1), 10);
    assert.equal(pointsForPlace(s, 6), 1);
    assert.equal(pointsForPlace(s, 7), 1);
    assert.equal(pointsForPlace(s, 0), 0);
    assert.equal(tableLabel(s), '10-6-4-3-2-1');
    assert.equal(tableLabel(s, { max: 3 }), '10-6-4-…');
  });
});

describe('points registry', () => {
  test('bundled config files load', async () => {
    const reg = await loadPointsDir(repoPath('config/points'));
    assert.deepEqual(
      reg.list().map((s) => s.id),
      ['f1-2010', 'indycar-like', 'participation', 'simple-top10'],
    );
    assert.deepEqual(reg.get('f1-2010').positions, [25, 18, 15, 12, 10, 8, 6, 4, 2, 1]);
    assert.equal(reg.get('indycar-like').beyondTable, 5);
    assert.equal(reg.get('participation').positions.length, 30);
    assert.equal(reg.size, 4);
  });
  test('register, has, get, duplicates', () => {
    const reg = createPointsRegistry();
    reg.register(base);
    assert.equal(reg.has('test-table'), true);
    assert.throws(() => reg.register(base), ConflictError);
    assert.throws(() => reg.get('nope'), (err) => err instanceof NotFoundError && /Known: test-table/.test(err.message));
  });
  test('loadPointsDir checks file names and JSON', async () => {
    await withTempDir(async (dir) => {
      await writeFile(join(dir, 'mine.json'), JSON.stringify({ ...base, id: 'mine' }));
      assert.equal((await loadPointsDir(dir)).get('mine').name, 'Test table');
      await writeFile(join(dir, 'other.json'), JSON.stringify(base));
      await assert.rejects(loadPointsDir(dir), /must match the file name/);
    });
    await withTempDir(async (dir) => {
      await writeFile(join(dir, 'broken.json'), '{');
      await assert.rejects(loadPointsDir(dir), /not valid JSON/);
    });
    await assert.rejects(loadPointsDir(join(repoPath('config'), 'missing-folder')), NotFoundError);
  });
});

const raw = (driverId, status, lapsCompleted, totalTimeMs = null) => ({ driverId, status, lapsCompleted, totalTimeMs });

describe('scoreRace', () => {
  const rows = classify([
    raw('p1', 'finished', 20, 1000),
    raw('p2', 'finished', 20, 1001),
    raw('nc-dnf', 'dnf', 5),
    raw('p3', 'finished', 19, 1002),
    raw('ok-dnf', 'dnf', 18),
    raw('dsq', 'dsq', 20, 999),
    raw('dns', 'dns', 0),
    raw('p5', 'finished', 17, 1003),
    raw('p6', 'finished', 16, 1004),
    raw('p7', 'finished', 15, 1005),
  ]);
  const system = validatePointsSystem(base);

  test('classified cars score by place among classified cars', () => {
    const scored = scoreRace(rows, system);
    const pts = Object.fromEntries(scored.map((r) => [r.driverId, [r.place, r.points, r.reason]]));
    assert.deepEqual(pts, {
      p1: [1, 10, REASONS.SCORED],
      p2: [2, 6, REASONS.SCORED],
      p3: [3, 4, REASONS.SCORED],
      'ok-dnf': [4, 3, REASONS.SCORED],
      p5: [5, 2, REASONS.SCORED],
      p6: [6, 1, REASONS.SCORED],
      p7: [7, 0, REASONS.OUTSIDE_TABLE],
      'nc-dnf': [null, 0, REASONS.NOT_CLASSIFIED],
      dsq: [null, 0, REASONS.STATUS],
      dns: [null, 0, REASONS.STATUS],
    });
    assert.equal(totalPoints(scored), 26);
  });
  test('a finishers-only system gives a DNF a place but no points', () => {
    const scored = scoreRace(rows, validatePointsSystem({ ...base, scoringStatuses: ['finished'] }));
    const okDnf = scored.find((r) => r.driverId === 'ok-dnf');
    assert.deepEqual([okDnf.place, okDnf.points, okDnf.reason], [4, 0, REASONS.STATUS]);
    assert.equal(scored.find((r) => r.driverId === 'p5').points, 2);
  });
  test('systems that do not require classification count every runner', () => {
    const scored = scoreRace(rows, validatePointsSystem({ ...base, requireClassified: false, beyondTable: 1 }));
    const pts = Object.fromEntries(scored.map((r) => [r.driverId, r.points]));
    assert.equal(pts['nc-dnf'], 1);
    assert.equal(pts.p7, 1);
    assert.equal(pts.dsq, 0);
    assert.equal(pts.dns, 0);
  });
  test('NC status scores only when the system lists it', () => {
    const ncRows = classify([raw('a', 'finished', 10, 1), raw('b', 'nc', 9)]);
    const without = scoreRace(ncRows, validatePointsSystem({ ...base, requireClassified: false }));
    assert.equal(without[1].points, 0);
    const withNc = scoreRace(ncRows, validatePointsSystem({ ...base, requireClassified: false, scoringStatuses: ['finished', 'nc'] }));
    assert.equal(withNc[1].points, 6);
  });
  test('input order does not matter', () => {
    const shuffled = rows.slice().reverse();
    assert.deepEqual(scoreRace(shuffled, system), scoreRace(rows, system));
  });
  test('describeReason', () => {
    assert.equal(describeReason(REASONS.SCORED), '');
    assert.equal(describeReason(REASONS.OUTSIDE_TABLE), 'outside the points');
    assert.equal(describeReason(REASONS.NOT_CLASSIFIED), 'not classified');
    assert.equal(describeReason(REASONS.STATUS), 'status does not score');
    assert.equal(describeReason('x'), 'x');
  });
});
