import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { buildLeague } from '../helpers/league.js';
import { NotFoundError, ValidationError } from '../../src/util/errors.js';

describe('points service', () => {
  test('lists the bundled systems with a table label', async () => {
    const { services } = await buildLeague();
    const systems = services.points.listSystems();
    assert.equal(systems.length, 4);
    assert.equal(systems.find((s) => s.id === 'f1-2010').table, '25-18-15-12-10-8-6-4-2-1');
    assert.equal(services.points.getSystem('simple-top10').positions[0], 10);
    assert.throws(() => services.points.getSystem('nope'), NotFoundError);
  });
  test('race points use the season system', async () => {
    const { services } = await buildLeague({ withResults: true });
    const data = services.points.racePoints('evening-cup-2026-r1-race');
    assert.equal(data.pointsSystem.id, 'f1-2010');
    assert.deepEqual(
      data.rows.map((r) => [r.driverId, r.points, r.reason]),
      [
        ['ada-quill', 25, 'scored'],
        ['bo-tran', 18, 'scored'],
        ['dee-okafor', 15, 'scored'],
        ['cy-marlow', 0, 'not-classified'],
        ['eli-varga', 0, 'status-does-not-score'],
      ],
    );
    assert.equal(data.totalAwarded, 58);
    assert.equal(data.rows[0].name, 'Ada Quill');
    assert.equal(data.rows[0].carNumber, 7);
  });
  test('changing the season system changes the points', async () => {
    const { services } = await buildLeague({ withResults: true });
    await services.leagues.updateSeason('evening-cup-2026', { pointsSystem: 'participation' });
    const data = services.points.racePoints('evening-cup-2026-r1-race');
    assert.deepEqual(
      data.rows.map((r) => r.points),
      [30, 29, 28, 27, 0],
    );
  });
  test('missing results and unknown systems', async () => {
    const ctx = await buildLeague();
    assert.throws(() => ctx.services.points.racePoints('evening-cup-2026-r1-race'), NotFoundError);
    await assert.rejects(ctx.services.leagues.createSeason({ leagueId: 'evening-cup', year: 2027, pointsSystem: 'nope' }), ValidationError);
  });
});

describe('standings service', () => {
  test('season table after two rounds', async () => {
    const { services } = await buildLeague({ withResults: true });
    const data = services.standings.seasonStandings('evening-cup-2026');
    assert.equal(data.racesCounted, 2);
    assert.equal(data.roundsTotal, 2);
    assert.deepEqual(
      data.rows.map((r) => [r.position, r.driverId, r.points, r.wins, r.podiums, r.starts, r.dnfs]),
      [
        [1, 'bo-tran', 43, 1, 2, 2, 0],
        [2, 'ada-quill', 40, 1, 2, 2, 0],
        [3, 'cy-marlow', 18, 0, 1, 2, 1],
        [4, 'dee-okafor', 15, 0, 1, 2, 0],
        [5, 'eli-varga', 12, 0, 0, 1, 0],
      ],
    );
    assert.equal(data.rows[0].team, 'Kestrel Motorsport');
    assert.equal(data.rows[0].shortName, 'TRA');
    assert.equal(data.rows[1].behindLeader, 3);
  });
  test('entered drivers without results appear with zero points', async () => {
    const { services } = await buildLeague();
    const data = services.standings.seasonStandings('evening-cup-2026');
    assert.equal(data.racesCounted, 0);
    assert.equal(data.rows.length, 5);
    assert.ok(data.rows.every((r) => r.points === 0));
    assert.deepEqual(
      data.rows.map((r) => r.name),
      ['Ada Quill', 'Bo Tran', 'Cy Marlow', 'Dee Okafor', 'Eli Varga'],
    );
  });
  test('qualifying results do not count', async () => {
    const { services } = await buildLeague({ withResults: true });
    await services.results.setRows('evening-cup-2026-r1-qualifying', [{ driverId: 'eli-varga', lapsCompleted: 5 }]);
    const data = services.standings.seasonStandings('evening-cup-2026');
    assert.equal(data.rows.find((r) => r.driverId === 'eli-varga').points, 12);
  });
  test('unknown season', async () => {
    const { services } = await buildLeague();
    assert.throws(() => services.standings.seasonStandings('nope'), NotFoundError);
  });
});
