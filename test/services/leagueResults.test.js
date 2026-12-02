import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { buildLeague, RACE1_CSV } from '../helpers/league.js';
import { ValidationError, NotFoundError, ConflictError } from '../../src/util/errors.js';

describe('league service', () => {
  test('league, season and rounds', async () => {
    const { services } = await buildLeague();
    const leagues = services.leagues.listLeagues();
    assert.deepEqual(leagues, [{ id: 'evening-cup', name: 'Evening Cup', defaultPointsSystem: 'f1-2010', seasonCount: 1 }]);
    const league = services.leagues.getLeague('evening-cup');
    assert.equal(league.seasons[0].id, 'evening-cup-2026');
    const season = services.leagues.getSeason('evening-cup-2026');
    assert.equal(season.rounds.length, 2);
    assert.deepEqual(
      season.rounds[0].sessions.map((s) => s.type),
      ['qualifying', 'race'],
    );
    assert.equal(season.rounds[0].sessions[1].laps, 20);
    assert.equal(season.entryCount, 5);
    assert.deepEqual(
      services.leagues.listSeasons('evening-cup').map((s) => s.id),
      ['evening-cup-2026'],
    );
    assert.equal(services.leagues.listSeasons().length, 1);
    assert.throws(() => services.leagues.listSeasons('nope'), NotFoundError);
  });
  test('missing parents are not found', async () => {
    const { services } = await buildLeague();
    await assert.rejects(services.leagues.createSeason({ leagueId: 'nope', year: 2026 }), NotFoundError);
    await assert.rejects(services.leagues.addRound('nope', { trackId: 'northfield-circuit', date: '2026-01-01' }), NotFoundError);
    await assert.rejects(services.leagues.addRound('evening-cup-2026', { trackId: 'nope', date: '2026-01-01' }), NotFoundError);
    assert.throws(() => services.leagues.getSeason('nope'), NotFoundError);
    assert.throws(() => services.leagues.getRound('nope'), NotFoundError);
    assert.throws(() => services.leagues.getSession('nope'), NotFoundError);
  });
  test('round with a race duration and extra sessions', async () => {
    const { services } = await buildLeague();
    const round = await services.leagues.addRound('evening-cup-2026', {
      trackId: 'northfield-circuit',
      date: '2026-04-01',
      sessions: 'practice,race',
      raceDurationMin: 45,
    });
    assert.equal(round.number, 3);
    assert.deepEqual(
      round.sessions.map((s) => [s.type, s.laps, s.durationMin]),
      [
        ['practice', null, null],
        ['race', null, 45],
      ],
    );
    const extra = await services.leagues.addSession(round.id, { type: 'qualifying', durationMin: 10 });
    assert.equal(extra.id, 'evening-cup-2026-r3-qualifying');
    const updated = await services.leagues.updateRound(round.id, { date: '2026-04-02' });
    assert.equal(updated.date, '2026-04-02');
    await assert.rejects(services.leagues.updateRound(round.id, { trackId: 'nope' }), NotFoundError);
  });
  test('calendar lists sessions with result markers', async () => {
    const { services } = await buildLeague({ withResults: true });
    const cal = services.leagues.listRounds('evening-cup-2026');
    assert.deepEqual(cal.issues, []);
    assert.deepEqual(cal.rounds[0].sessions, [
      { id: 'evening-cup-2026-r1-qualifying', type: 'qualifying', hasResults: false },
      { id: 'evening-cup-2026-r1-race', type: 'race', hasResults: true },
    ]);
  });
  test('entry list: get, add, remove, append import', async () => {
    const { services } = await buildLeague();
    let list = services.leagues.getEntryList('evening-cup-2026');
    assert.equal(list.entries.length, 5);
    await services.entities.addDriver({ name: 'Fen Holloway', number: 12 });
    list = await services.leagues.addEntry('evening-cup-2026', { driverId: 'fen-holloway', carNumber: 12, teamId: 'lumen-racing' });
    assert.equal(list.entries.length, 6);
    list = await services.leagues.removeEntry('evening-cup-2026', 'fen-holloway');
    assert.equal(list.entries.length, 5);
    const { entryList } = await services.leagues.importEntryListCsv('evening-cup-2026', 'driver,car\nFen Holloway,12\n', {
      append: true,
    });
    assert.equal(entryList.entries.length, 6);
    const replaced = await services.leagues.importEntryListCsv('evening-cup-2026', 'driver,car\nFen Holloway,12\n');
    assert.equal(replaced.entryList.entries.length, 1);
    await assert.rejects(
      services.leagues.importEntryListCsv('evening-cup-2026', 'driver,car\nAda Quill,12\n', { append: true }),
      ConflictError,
    );
    const set = await services.leagues.setEntryList('evening-cup-2026', [{ driverId: 'ada-quill', carNumber: 1 }]);
    assert.equal(set.entries.length, 1);
  });
  test('unknown points systems are refused once a registry is loaded', async () => {
    const ctx = await buildLeague();
    ctx.points = { has: (id) => id === 'f1-2010' };
    await assert.rejects(ctx.services.leagues.createLeague({ name: 'X', defaultPointsSystem: 'nope' }), ValidationError);
    await assert.rejects(ctx.services.leagues.createSeason({ leagueId: 'evening-cup', year: 2030, pointsSystem: 'nope' }), ValidationError);
    await assert.rejects(ctx.services.leagues.updateSeason('evening-cup-2026', { pointsSystem: 'nope' }), ValidationError);
    await assert.rejects(ctx.services.leagues.updateLeague('evening-cup', { defaultPointsSystem: 'nope' }), ValidationError);
    const s = await ctx.services.leagues.updateSeason('evening-cup-2026', { minLapsPercent: 90 });
    assert.equal(s.classification.minLapsPercent, 90);
    const l = await ctx.services.leagues.updateLeague('evening-cup', { name: 'Evening Cup Renamed' });
    assert.equal(l.name, 'Evening Cup Renamed');
  });
});

describe('results service', () => {
  test('import CSV classifies with the season setting', async () => {
    const { services } = await buildLeague();
    const { result, report } = await services.results.importCsv('evening-cup-2026-r1-race', RACE1_CSV);
    assert.equal(report.accepted, 5);
    assert.deepEqual(
      result.rows.map((r) => [r.driverId, r.position, r.status, r.classified]),
      [
        ['ada-quill', 1, 'finished', true],
        ['bo-tran', 2, 'finished', true],
        ['dee-okafor', 3, 'finished', true],
        ['cy-marlow', 4, 'dnf', false],
        ['eli-varga', 5, 'dns', false],
      ],
    );
    assert.equal(services.results.hasResult('evening-cup-2026-r1-race'), true);
  });
  test('a stricter season classifies fewer cars', async () => {
    const { services } = await buildLeague();
    await services.leagues.updateSeason('evening-cup-2026', { minLapsPercent: 100 });
    const { result } = await services.results.importCsv('evening-cup-2026-r1-race', RACE1_CSV);
    assert.equal(result.rows.find((r) => r.driverId === 'dee-okafor').classified, false);
  });
  test('show adds names, teams, gaps and facts', async () => {
    const { services } = await buildLeague({ withResults: true });
    const view = services.results.showResult('evening-cup-2026-r1-race');
    assert.equal(view.round.number, 1);
    assert.equal(view.seasonId, 'evening-cup-2026');
    assert.equal(view.rows[0].name, 'Ada Quill');
    assert.equal(view.rows[0].team, 'Kestrel Motorsport');
    assert.equal(view.rows[0].carNumber, 7);
    assert.deepEqual(view.rows[1].gapToLeader, { ms: 3210 });
    assert.deepEqual(view.rows[2].gapToLeader, { laps: 1 });
    assert.equal(view.rows[4].team, null);
    assert.equal(view.facts.fastestLap.driverId, 'bo-tran');
    assert.deepEqual(view.facts.mostLapsLed.driverIds, ['ada-quill']);
  });
  test('JSON rows, replace and delete', async () => {
    const { services } = await buildLeague({ withResults: true });
    const { result, report } = await services.results.setRows('evening-cup-2026-r1-race', [
      { driverId: 'cy-marlow', lapsCompleted: 20, totalTime: '35:00.000' },
      { driverId: 'ada-quill', lapsCompleted: 20, totalTime: '35:01.000' },
    ]);
    assert.equal(report, null);
    assert.equal(result.rows[0].driverId, 'cy-marlow');
    assert.equal(services.results.getResult('evening-cup-2026-r1-race').rows.length, 2);
    await services.results.deleteResult('evening-cup-2026-r1-race');
    assert.throws(() => services.results.getResult('evening-cup-2026-r1-race'), NotFoundError);
    assert.throws(() => services.results.showResult('evening-cup-2026-r1-race'), NotFoundError);
    await assert.rejects(services.results.deleteResult('evening-cup-2026-r1-race'), NotFoundError);
  });
  test('unknown drivers and sessions', async () => {
    const { services } = await buildLeague();
    await assert.rejects(services.results.setRows('evening-cup-2026-r1-race', [{ driverId: 'ghost', lapsCompleted: 3 }]), /unknown driver ghost/);
    await assert.rejects(services.results.importCsv('nope', RACE1_CSV), NotFoundError);
    assert.throws(() => services.results.getResult('nope'), NotFoundError);
  });
  test('seasonRaceResults only includes race sessions with results', async () => {
    const { services } = await buildLeague({ withResults: true });
    await services.results.setRows('evening-cup-2026-r1-qualifying', [{ driverId: 'ada-quill', lapsCompleted: 3 }]);
    const list = services.results.seasonRaceResults('evening-cup-2026');
    assert.deepEqual(
      list.map((x) => x.session.id),
      ['evening-cup-2026-r1-race', 'evening-cup-2026-r2-race'],
    );
  });
});
