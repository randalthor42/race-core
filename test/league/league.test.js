import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { createLeague, updateLeague, listLeagues, DEFAULT_POINTS_SYSTEM } from '../../src/league/leagues.js';
import { createSeason, updateSeason, seasonsOfLeague } from '../../src/league/seasons.js';
import { addRound, updateRound, roundsOfSeason, nextRoundNumber } from '../../src/league/rounds.js';
import {
  createSession,
  sessionsOfRound,
  raceSessionOf,
  sessionLengthLabel,
  parseSessionSpec,
  validateSessionInput,
} from '../../src/league/sessions.js';
import { buildCalendar, nextRound, describeIssue } from '../../src/league/calendar.js';
import {
  buildEntryList,
  addEntry,
  removeEntry,
  mergeEntries,
  entryForDriver,
  entryForCarNumber,
  emptyEntryList,
  findDuplicates,
} from '../../src/league/entryList.js';
import { ValidationError, ConflictError, NotFoundError } from '../../src/util/errors.js';

const league = { id: 'evening-cup', name: 'Evening Cup', defaultPointsSystem: 'simple-top10' };
const track = { id: 'northfield-circuit', name: 'Northfield Circuit', layout: 'Grand Prix', lengthM: 4200 };
const track2 = { id: 'lake-varra-ring', name: 'Lake Varra Ring', layout: 'Grand Prix', lengthM: 3600 };

describe('leagues', () => {
  test('create with default points system', () => {
    const { league: l } = createLeague([], { name: 'Evening Cup' });
    assert.deepEqual(l, { id: 'evening-cup', name: 'Evening Cup', defaultPointsSystem: DEFAULT_POINTS_SYSTEM });
  });
  test('duplicate id is a conflict; missing name is invalid', () => {
    const { leagues } = createLeague([], { name: 'Evening Cup' });
    assert.throws(() => createLeague(leagues, { name: 'X', id: 'evening-cup' }), ConflictError);
    assert.throws(() => createLeague([], {}), ValidationError);
    assert.throws(() => createLeague([], []), ValidationError);
  });
  test('update and list', () => {
    let { leagues } = createLeague([], { name: 'Zed League' });
    ({ leagues } = createLeague(leagues, { name: 'Alpha League', defaultPointsSystem: 'simple-top10' }));
    ({ leagues } = updateLeague(leagues, 'zed-league', { defaultPointsSystem: 'participation' }));
    assert.deepEqual(
      listLeagues(leagues).map((l) => [l.id, l.defaultPointsSystem]),
      [
        ['alpha-league', 'simple-top10'],
        ['zed-league', 'participation'],
      ],
    );
  });
});

describe('seasons', () => {
  test('defaults come from the league and config', () => {
    const { season } = createSeason([], { leagueId: 'evening-cup', year: '2026' }, { league, defaults: { minLapsPercent: 80 } });
    assert.deepEqual(season, {
      id: 'evening-cup-2026',
      leagueId: 'evening-cup',
      year: 2026,
      name: 'Evening Cup 2026',
      pointsSystem: 'simple-top10',
      classification: { minLapsPercent: 80 },
    });
  });
  test('explicit settings win', () => {
    const { season } = createSeason(
      [],
      { leagueId: 'evening-cup', year: 2027, name: 'Winter Series', pointsSystem: 'f1-2010', minLapsPercent: '50' },
      { league },
    );
    assert.equal(season.name, 'Winter Series');
    assert.equal(season.pointsSystem, 'f1-2010');
    assert.equal(season.classification.minLapsPercent, 50);
  });
  test('validation', () => {
    assert.throws(() => createSeason([], { leagueId: 'evening-cup', year: 1800 }, { league }), ValidationError);
    assert.throws(() => createSeason([], { leagueId: 'evening-cup', year: 2026, minLapsPercent: 120 }, { league }), ValidationError);
    assert.throws(() => createSeason([], { leagueId: 'other', year: 2026 }, { league }), /League not given/);
    assert.throws(() => createSeason([], 'x', { league }), ValidationError);
  });
  test('duplicate season id', () => {
    const { seasons } = createSeason([], { leagueId: 'evening-cup', year: 2026 }, { league });
    assert.throws(() => createSeason(seasons, { leagueId: 'evening-cup', year: 2026, id: 'evening-cup-2026' }, { league }), ConflictError);
    const second = createSeason(seasons, { leagueId: 'evening-cup', year: 2026 }, { league });
    assert.equal(second.season.id, 'evening-cup-2026-2');
  });
  test('update keeps the league and merges classification', () => {
    const { seasons } = createSeason([], { leagueId: 'evening-cup', year: 2026 }, { league });
    const { season } = updateSeason(seasons, 'evening-cup-2026', { minLapsPercent: 90, pointsSystem: 'f1-2010', name: 'Renamed' });
    assert.equal(season.classification.minLapsPercent, 90);
    assert.equal(season.pointsSystem, 'f1-2010');
    assert.equal(season.name, 'Renamed');
    assert.throws(() => updateSeason(seasons, 'evening-cup-2026', { leagueId: 'other' }), /cannot move/);
  });
  test('seasonsOfLeague sorts by year', () => {
    let { seasons } = createSeason([], { leagueId: 'evening-cup', year: 2027 }, { league });
    ({ seasons } = createSeason(seasons, { leagueId: 'evening-cup', year: 2025 }, { league }));
    seasons.push({ id: 'x', leagueId: 'other', year: 2000 });
    assert.deepEqual(
      seasonsOfLeague(seasons, 'evening-cup').map((s) => s.year),
      [2025, 2027],
    );
  });
});

describe('rounds', () => {
  const season = { id: 'evening-cup-2026', year: 2026 };
  test('numbers are assigned in order and ids follow them', () => {
    let { rounds, round } = addRound([], season, { trackId: track.id, date: '2026-03-01' }, { track });
    assert.deepEqual(round, {
      id: 'evening-cup-2026-r1',
      seasonId: 'evening-cup-2026',
      number: 1,
      name: 'Northfield Circuit',
      trackId: 'northfield-circuit',
      date: '2026-03-01',
    });
    ({ rounds, round } = addRound(rounds, season, { trackId: track2.id, date: '2026-04-01', name: 'Spring Sprint' }, { track: track2 }));
    assert.equal(round.number, 2);
    assert.equal(round.name, 'Spring Sprint');
    assert.equal(nextRoundNumber(rounds, season.id), 3);
    assert.equal(nextRoundNumber(rounds, 'other'), 1);
  });
  test('explicit duplicate number is a conflict', () => {
    const { rounds } = addRound([], season, { trackId: track.id, date: '2026-03-01', number: 4 }, { track });
    assert.throws(() => addRound(rounds, season, { trackId: track.id, date: '2026-05-01', number: 4 }, { track }), ConflictError);
  });
  test('validation and track check', () => {
    assert.throws(() => addRound([], season, { trackId: track.id, date: '2026-02-30' }, { track }), ValidationError);
    assert.throws(() => addRound([], season, { date: '2026-02-01' }, { track }), ValidationError);
    assert.throws(() => addRound([], season, { trackId: 'other', date: '2026-02-01' }, { track }), /Track not given/);
  });
  test('update date and track but not number', () => {
    const { rounds } = addRound([], season, { trackId: track.id, date: '2026-03-01' }, { track });
    const { round } = updateRound(rounds, 'evening-cup-2026-r1', { date: '2026-03-08', trackId: track2.id });
    assert.equal(round.date, '2026-03-08');
    assert.equal(round.trackId, track2.id);
    assert.throws(() => updateRound(rounds, 'evening-cup-2026-r1', { number: 5 }), /cannot be changed/);
    assert.throws(() => updateRound(rounds, 'nope', {}), NotFoundError);
  });
  test('roundsOfSeason sorts by number', () => {
    const rounds = [
      { id: 'b', seasonId: 's', number: 2 },
      { id: 'a', seasonId: 's', number: 1 },
      { id: 'c', seasonId: 't', number: 1 },
    ];
    assert.deepEqual(
      roundsOfSeason(rounds, 's').map((r) => r.id),
      ['a', 'b'],
    );
  });
});

describe('sessions', () => {
  const round = { id: 'r1' };
  test('create sessions with laps or duration', () => {
    let { sessions, session } = createSession([], round, { type: 'race', laps: '20' });
    assert.deepEqual(session, { id: 'r1-race', roundId: 'r1', type: 'race', laps: 20, durationMin: null });
    ({ sessions, session } = createSession(sessions, round, { type: 'qualifying', durationMin: 15 }));
    assert.equal(sessionLengthLabel(session), '15 min');
    ({ sessions, session } = createSession(sessions, round, { type: 'race' }));
    assert.equal(session.id, 'r1-race-2');
    assert.equal(sessionLengthLabel(session), '');
    assert.deepEqual(
      sessionsOfRound(sessions, 'r1').map((s) => s.id),
      ['r1-qualifying', 'r1-race', 'r1-race-2'],
    );
    assert.equal(raceSessionOf(sessions, 'r1').id, 'r1-race');
    assert.equal(raceSessionOf(sessions, 'r9'), undefined);
  });
  test('validation', () => {
    assert.throws(() => validateSessionInput({ type: 'sprint' }), ValidationError);
    assert.throws(() => validateSessionInput({ type: 'race', laps: 10, durationMin: 30 }), /not both/);
    assert.throws(() => validateSessionInput({ type: 'race', laps: 0 }), ValidationError);
    assert.throws(() => validateSessionInput(null), ValidationError);
  });
  test('parseSessionSpec', () => {
    assert.deepEqual(parseSessionSpec(undefined), ['race']);
    assert.deepEqual(parseSessionSpec('Practice, qualifying ,race'), ['practice', 'qualifying', 'race']);
    assert.throws(() => parseSessionSpec('race,sprint'), /Unknown session type "sprint"/);
    assert.throws(() => parseSessionSpec('race,race'), ConflictError);
  });
});

describe('calendar', () => {
  const season = { id: 's', year: 2026 };
  const rounds = [
    { id: 's-r1', number: 1, name: 'Opener', date: '2026-03-01', trackId: 'northfield-circuit' },
    { id: 's-r2', number: 2, name: 'Second', date: '2026-02-15', trackId: 'lake-varra-ring' },
    { id: 's-r3', number: 3, name: 'Third', date: '2026-03-01', trackId: 'ghost-track' },
    { id: 's-r5', number: 5, name: 'Late', date: '2027-01-10', trackId: 'northfield-circuit' },
  ];
  const cal = buildCalendar(rounds, { season, tracks: [track, track2] });
  test('sorted by date then number', () => {
    assert.deepEqual(
      cal.rounds.map((r) => r.id),
      ['s-r2', 's-r1', 's-r3', 's-r5'],
    );
  });
  test('track labels fall back to the id', () => {
    assert.equal(cal.rounds[0].track, 'Lake Varra Ring');
    assert.equal(cal.rounds[2].track, 'ghost-track');
  });
  test('flags clashes, order mismatch, gaps and out-of-season rounds', () => {
    const types = cal.issues.map((i) => i.type);
    assert.deepEqual(types, ['date-clash', 'order-mismatch', 'number-gap', 'outside-season']);
    assert.deepEqual(cal.issues[0].rounds, ['s-r1', 's-r3']);
    assert.equal(cal.rounds[1].clash, true);
    assert.equal(cal.rounds[0].clash, false);
    assert.deepEqual(cal.issues[2], { type: 'number-gap', expected: 4, found: 5 });
  });
  test('describeIssue', () => {
    const text = cal.issues.map(describeIssue);
    assert.match(text[0], /share the date 2026-03-01/);
    assert.match(text[1], /Round 1 is dated after round 2/);
    assert.match(text[2], /expected 4, found 5/);
    assert.match(text[3], /outside season year 2026/);
    assert.equal(describeIssue({ type: 'other' }), 'other');
  });
  test('a clean calendar has no issues', () => {
    const clean = buildCalendar(
      [
        { id: 'a', number: 1, date: '2026-01-01', trackId: 'x' },
        { id: 'b', number: 2, date: '2026-02-01', trackId: 'x' },
      ],
      { season },
    );
    assert.deepEqual(clean.issues, []);
  });
  test('nextRound', () => {
    assert.equal(nextRound(rounds, '2026-02-20').id, 's-r1');
    assert.equal(nextRound(rounds, '2026-03-01').id, 's-r1');
    assert.equal(nextRound(rounds, '2027-02-01'), null);
  });
});

describe('entry list', () => {
  const refs = {
    drivers: [{ id: 'a' }, { id: 'b' }, { id: 'c' }],
    teams: [{ id: 't1' }],
    classes: [{ id: 'gt3' }],
  };
  test('build sorts by car number', () => {
    const list = buildEntryList('s', [
      { driverId: 'b', carNumber: '22', teamId: 't1', classId: 'gt3' },
      { driverId: 'a', carNumber: 7 },
    ], refs);
    assert.deepEqual(list, {
      id: 's',
      seasonId: 's',
      entries: [
        { driverId: 'a', teamId: null, classId: null, carNumber: 7 },
        { driverId: 'b', teamId: 't1', classId: 'gt3', carNumber: 22 },
      ],
    });
  });
  test('build reports every problem', () => {
    try {
      buildEntryList('s', [
        { driverId: 'x', carNumber: 1 },
        { driverId: 'a', carNumber: 1000, teamId: 'nope', classId: 'lmp' },
        { driverId: 'b', carNumber: 5 },
        { driverId: 'b', carNumber: 5 },
        { carNumber: '' },
        'bad',
      ], refs);
      assert.fail('should throw');
    } catch (err) {
      assert.ok(err instanceof ValidationError);
      const reasons = err.details.problems.map((p) => p.reason);
      assert.ok(reasons.includes('unknown driver x'));
      assert.ok(reasons.includes('unknown team nope'));
      assert.ok(reasons.includes('unknown class lmp'));
      assert.ok(reasons.some((r) => r.startsWith('must be a whole number')));
      assert.ok(reasons.includes('driver b is entered twice'));
      assert.ok(reasons.includes('car number 5 is used twice'));
      assert.ok(reasons.includes('must be an object'));
    }
  });
  test('build needs a list', () => assert.throws(() => buildEntryList('s', 'x', refs), ValidationError));
  test('add and remove entries', () => {
    let list = emptyEntryList('s');
    list = addEntry(list, { driverId: 'a', carNumber: 7 }, refs);
    list = addEntry(list, { driverId: 'b', carNumber: 3 }, refs);
    assert.deepEqual(
      list.entries.map((e) => e.carNumber),
      [3, 7],
    );
    assert.throws(() => addEntry(list, { driverId: 'a', carNumber: 9 }, refs), /already entered/);
    assert.throws(() => addEntry(list, { driverId: 'c', carNumber: 7 }, refs), /already used by a/);
    assert.throws(() => addEntry(list, { driverId: 'c' }, refs), ValidationError);
    list = removeEntry(list, 'a');
    assert.equal(list.entries.length, 1);
    assert.throws(() => removeEntry(list, 'a'), NotFoundError);
  });
  test('merge replaces entries of the same driver', () => {
    const list = buildEntryList('s', [{ driverId: 'a', carNumber: 7 }, { driverId: 'b', carNumber: 8 }], refs);
    const merged = mergeEntries(list, [{ driverId: 'a', teamId: null, classId: null, carNumber: 70 }]);
    assert.deepEqual(
      merged.entries.map((e) => [e.driverId, e.carNumber]),
      [
        ['b', 8],
        ['a', 70],
      ],
    );
    assert.throws(() => mergeEntries(list, [{ driverId: 'c', carNumber: 8 }]), ConflictError);
  });
  test('lookups', () => {
    const list = buildEntryList('s', [{ driverId: 'a', carNumber: 7 }], refs);
    assert.equal(entryForDriver(list, 'a').carNumber, 7);
    assert.equal(entryForDriver(null, 'a'), undefined);
    assert.equal(entryForCarNumber(list, '7').driverId, 'a');
    assert.equal(entryForCarNumber(list, 'x'), undefined);
    assert.equal(entryForCarNumber(list, 8), undefined);
    assert.deepEqual(findDuplicates([{ driverId: null, carNumber: null }]), []);
  });
});
