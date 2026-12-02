import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { buildLeague, RACE1_CSV, RACE2_CSV } from '../helpers/league.js';
import { withServer } from '../helpers/http.js';
import { createMemoryContext } from '../../src/services/context.js';
import { generateTelemetry } from '../../src/samples/telemetryGenerator.js';

describe('api: basics', () => {
  test('GET /health', async () => {
    const ctx = await createMemoryContext();
    await withServer(ctx, async (api) => {
      const r = await api.get('/health');
      assert.equal(r.status, 200);
      assert.equal(r.body.status, 'ok');
      assert.equal(r.body.name, 'race-core');
      assert.equal(r.body.schemaVersion, 2);
      assert.equal(r.headers.get('content-type'), 'application/json; charset=utf-8');
    });
  });
  test('unknown paths are 404 with the error shape', async () => {
    const ctx = await createMemoryContext();
    await withServer(ctx, async (api) => {
      const r = await api.get('/nope');
      assert.equal(r.status, 404);
      assert.equal(r.body.error.code, 'not_found');
      const gitkeep = await api.get('/.gitkeep');
      assert.equal(gitkeep.status, 404);
      const root = await api.get('/');
      assert.equal(root.status, 404);
    });
  });
  test('wrong method is 405 with an Allow header', async () => {
    const ctx = await createMemoryContext();
    await withServer(ctx, async (api) => {
      const r = await api.del('/leagues');
      assert.equal(r.status, 405);
      assert.equal(r.headers.get('allow'), 'GET, POST');
      assert.equal(r.body.error.code, 'method_not_allowed');
    });
  });
  test('lists', async () => {
    const ctx = await buildLeague();
    await withServer(ctx, async (api) => {
      assert.equal((await api.get('/drivers')).body.drivers.length, 5);
      assert.equal((await api.get('/drivers?active=false')).body.drivers.length, 0);
      assert.equal((await api.get('/teams')).body.teams.length, 2);
      assert.equal((await api.get('/tracks')).body.tracks.length, 2);
      assert.equal((await api.get('/classes')).body.classes[0].id, 'gt3');
      const ps = (await api.get('/points-systems')).body.pointsSystems;
      assert.deepEqual(
        ps.map((s) => s.id),
        ['f1-2010', 'indycar-like', 'participation', 'simple-top10'],
      );
    });
  });
});

describe('api: leagues, seasons, rounds', () => {
  test('create and read', async () => {
    const ctx = await createMemoryContext();
    await ctx.services.entities.addTrack({ name: 'Northfield Circuit', lengthM: 4200 });
    await withServer(ctx, async (api) => {
      let r = await api.post('/leagues', { json: { name: 'Night League', defaultPointsSystem: 'simple-top10' } });
      assert.equal(r.status, 201);
      assert.equal(r.headers.get('location'), '/leagues/night-league');
      r = await api.get('/leagues');
      assert.equal(r.body.leagues[0].id, 'night-league');
      r = await api.get('/leagues/night-league');
      assert.deepEqual(r.body.seasons, []);
      r = await api.post('/seasons', { json: { leagueId: 'night-league', year: 2026 } });
      assert.equal(r.status, 201);
      assert.equal(r.body.pointsSystem, 'simple-top10');
      r = await api.post('/seasons/night-league-2026/rounds', {
        json: { trackId: 'northfield-circuit', date: '2026-05-01', sessions: 'qualifying,race', raceLaps: 25 },
      });
      assert.equal(r.status, 201);
      assert.equal(r.body.sessions.length, 2);
      r = await api.get('/seasons/night-league-2026/rounds');
      assert.equal(r.body.rounds[0].track, 'Northfield Circuit');
      r = await api.get('/seasons/night-league-2026');
      assert.equal(r.body.rounds[0].sessions[1].laps, 25);
      r = await api.get('/seasons/night-league-2026/entries');
      assert.deepEqual(r.body.entries, []);
    });
  });
  test('errors: 400, 404, 409, 415', async () => {
    const ctx = await createMemoryContext();
    await withServer(ctx, async (api) => {
      let r = await api.post('/leagues', { json: { name: '' } });
      assert.equal(r.status, 400);
      assert.equal(r.body.error.code, 'validation');
      assert.equal(r.body.error.details.problems[0].field, 'name');
      await api.post('/leagues', { json: { name: 'Night League' } });
      r = await api.post('/leagues', { json: { name: 'Other', id: 'night-league' } });
      assert.equal(r.status, 409);
      assert.equal(r.body.error.code, 'conflict');
      r = await api.get('/seasons/nope');
      assert.equal(r.status, 404);
      r = await api.post('/leagues', { text: 'name=x', type: 'application/x-www-form-urlencoded' });
      assert.equal(r.status, 415);
      assert.equal(r.body.error.code, 'unsupported_media_type');
      r = await api.post('/leagues', { text: '{bad json', type: 'application/json' });
      assert.equal(r.status, 400);
      assert.match(r.body.error.message, /not valid JSON/);
      r = await api.post('/leagues', { json: ['not', 'an', 'object'] });
      assert.equal(r.status, 400);
      r = await api.post('/leagues', { text: '', type: 'application/json' });
      assert.equal(r.status, 400);
      r = await api.post('/seasons', { json: { leagueId: 'night-league', year: 2026, pointsSystem: 'nope' } });
      assert.equal(r.status, 400);
    });
  });
});

describe('api: results, points, standings', () => {
  test('CSV results, points and standings', async () => {
    const ctx = await buildLeague();
    await withServer(ctx, async (api) => {
      let r = await api.post('/sessions/evening-cup-2026-r1-race/results', { text: RACE1_CSV });
      assert.equal(r.status, 201, JSON.stringify(r.body));
      assert.deepEqual([r.body.rows, r.body.classified], [5, 3]);
      assert.equal(r.body.report.accepted, 5);
      r = await api.post('/sessions/evening-cup-2026-r2-race/results', { text: RACE2_CSV, type: 'text/csv; charset=utf-8' });
      assert.equal(r.status, 201);
      r = await api.get('/sessions/evening-cup-2026-r1-race/results');
      assert.equal(r.body.rows[0].name, 'Ada Quill');
      assert.equal(r.body.facts.fastestLap.driverId, 'bo-tran');
      r = await api.get('/sessions/evening-cup-2026-r1-race/points');
      assert.equal(r.body.totalAwarded, 58);
      r = await api.get('/seasons/evening-cup-2026/standings');
      assert.deepEqual(
        r.body.rows.slice(0, 2).map((x) => [x.driverId, x.points]),
        [
          ['bo-tran', 43],
          ['ada-quill', 40],
        ],
      );
    });
  });
  test('JSON results and strict CSV', async () => {
    const ctx = await buildLeague();
    await withServer(ctx, async (api) => {
      let r = await api.post('/sessions/evening-cup-2026-r1-race/results', {
        json: { rows: [{ driverId: 'ada-quill', lapsCompleted: 20, totalTime: '35:00.000' }] },
      });
      assert.equal(r.status, 201);
      assert.equal(r.body.report, null);
      r = await api.post('/sessions/evening-cup-2026-r1-race/results', {
        json: [{ driverId: 'bo-tran', lapsCompleted: 20 }],
      });
      assert.equal(r.status, 201);
      r = await api.post('/sessions/evening-cup-2026-r1-race/results', { json: { nope: true } });
      assert.equal(r.status, 400);
      r = await api.post('/sessions/evening-cup-2026-r1-race/results?strict=true', { text: 'driver,laps\nAda Quill,10\nGhost,10\n' });
      assert.equal(r.status, 400);
      assert.equal(r.body.error.details.problems[0].row, 3);
      r = await api.post('/sessions/nope/results', { text: RACE1_CSV });
      assert.equal(r.status, 404);
      r = await api.get('/sessions/evening-cup-2026-r2-race/results');
      assert.equal(r.status, 404);
      r = await api.get('/sessions/evening-cup-2026-r2-race/points');
      assert.equal(r.status, 404);
    });
  });
});

describe('api: telemetry', () => {
  const csv = generateTelemetry({ seed: 7 }).csv;
  test('POST /telemetry then laps and summary', async () => {
    const ctx = await buildLeague();
    await withServer(ctx, async (api) => {
      let r = await api.post('/telemetry?driver=ada-quill&track=northfield-circuit&date=2026-03-02', { text: csv });
      assert.equal(r.status, 201, JSON.stringify(r.body));
      assert.equal(r.body.id, 'tel-2026-03-02-ada-quill');
      assert.equal(r.body.summary.validLaps, 12);
      assert.equal(r.headers.get('location'), '/telemetry/tel-2026-03-02-ada-quill/summary');
      r = await api.get('/telemetry/tel-2026-03-02-ada-quill/laps');
      assert.equal(r.body.laps.length, 15);
      r = await api.get('/telemetry/tel-2026-03-02-ada-quill/summary');
      assert.equal(r.body.lapCount, 15);
      r = await api.get('/telemetry?driver=ada-quill');
      assert.equal(r.body.sessions.length, 1);
    });
  });
  test('telemetry errors', async () => {
    const ctx = await buildLeague();
    await withServer(ctx, async (api) => {
      let r = await api.post('/telemetry?driver=ada-quill', { text: csv });
      assert.equal(r.status, 400);
      assert.equal(r.body.error.code, 'usage');
      r = await api.post('/telemetry?driver=ada-quill&track=northfield-circuit', { json: { a: 1 } });
      assert.equal(r.status, 415);
      r = await api.post('/telemetry?driver=ghost&track=northfield-circuit', { text: csv });
      assert.equal(r.status, 404);
      r = await api.get('/telemetry/nope/laps');
      assert.equal(r.status, 404);
    });
  });
  test('body size limit gives 413', async () => {
    const ctx = await buildLeague();
    await withServer(
      ctx,
      async (api) => {
        const r = await api.post('/telemetry?driver=ada-quill&track=northfield-circuit', { text: csv });
        assert.equal(r.status, 413);
        assert.equal(r.body.error.code, 'payload_too_large');
      },
      { bodyLimitBytes: 1024 },
    );
  });
});
