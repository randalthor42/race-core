import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { readFile } from 'node:fs/promises';
import { buildLeague } from '../helpers/league.js';
import { generateTelemetry } from '../../src/samples/telemetryGenerator.js';
import { createContext } from '../../src/services/context.js';
import { fixedClock } from '../../src/util/clock.js';
import { withTempDir } from '../helpers/tmp.js';
import { NotFoundError, ValidationError } from '../../src/util/errors.js';

const CSV = generateTelemetry({ seed: 7 }).csv;

describe('telemetry service', () => {
  test('import stores laps and summary, keeps raw samples', async () => {
    const { services } = await buildLeague();
    const { session, report } = await services.telemetry.importCsv(CSV, {
      driverId: 'ada-quill',
      trackId: 'northfield-circuit',
      date: '2026-03-02',
    });
    assert.equal(session.id, 'tel-2026-03-02-ada-quill');
    assert.equal(session.rawFile, 'tel-2026-03-02-ada-quill.csv');
    assert.equal(session.laps.length, 15);
    assert.equal(session.laps[0].samples, undefined);
    assert.equal(report.accepted, session.sampleCount);
    const summary = services.telemetry.getSummary(session.id);
    assert.equal(summary.validLaps, 12);
    assert.equal(summary.driverId, 'ada-quill');
    const laps = services.telemetry.getLaps(session.id);
    assert.equal(laps.laps.filter((l) => l.deltaToBestMs === 0).length, 1);
    assert.equal(laps.laps[0].deltaToBestMs, null);
    const samples = await services.telemetry.getSamples(session.id);
    assert.equal(samples.length, session.sampleCount);
    const lap3 = await services.telemetry.getSamples(session.id, { lap: 3 });
    assert.ok(lap3.every((s) => s.lap === 3));
  });
  test('date defaults to the clock and ids stay unique', async () => {
    const { services } = await buildLeague();
    const a = await services.telemetry.importCsv(CSV, { driverId: 'bo-tran', trackId: 'northfield-circuit' });
    const b = await services.telemetry.importCsv(CSV, { driverId: 'bo-tran', trackId: 'northfield-circuit' });
    assert.equal(a.session.date, '2026-03-10');
    assert.equal(b.session.id, 'tel-2026-03-10-bo-tran-2');
    assert.equal(services.telemetry.listSessions().length, 2);
    assert.equal(services.telemetry.listSessions({ driverId: 'ada-quill' }).length, 0);
    assert.equal(services.telemetry.listSessions({ trackId: 'northfield-circuit' })[0].laps, 15);
  });
  test('validation and lookups', async () => {
    const { services } = await buildLeague();
    await assert.rejects(services.telemetry.importCsv(CSV, { trackId: 'northfield-circuit' }), ValidationError);
    await assert.rejects(services.telemetry.importCsv(CSV, { driverId: 'ada-quill' }), ValidationError);
    await assert.rejects(services.telemetry.importCsv(CSV, { driverId: 'nobody', trackId: 'northfield-circuit' }), NotFoundError);
    await assert.rejects(services.telemetry.importCsv(CSV, { driverId: 'ada-quill', trackId: 'nowhere' }), NotFoundError);
    await assert.rejects(
      services.telemetry.importCsv(CSV, { driverId: 'ada-quill', trackId: 'northfield-circuit', date: '02/03/2026' }),
      /Invalid date/,
    );
    await assert.rejects(services.telemetry.importCsv('a,b\n1,2\n', { driverId: 'ada-quill', trackId: 'northfield-circuit' }), /missing column/);
    assert.throws(() => services.telemetry.getSummary('nope'), NotFoundError);
    assert.throws(() => services.telemetry.getLaps('nope'), NotFoundError);
    await assert.rejects(services.telemetry.getSamples('nope'), NotFoundError);
  });
  test('a different track length changes lap validity', async () => {
    const { services } = await buildLeague();
    // Lake Varra Ring is 3600 m: the 4.2 km laps are too long for it.
    const { session } = await services.telemetry.importCsv(CSV, { driverId: 'ada-quill', trackId: 'lake-varra-ring', date: '2026-03-02' });
    assert.equal(session.summary.validLaps, 0);
    assert.ok(session.laps[3].issues.includes('distance-mismatch'));
  });
  test('file store writes the raw CSV next to the store', async () => {
    await withTempDir(async (dir) => {
      const ctx = await createContext({ cwd: dir, storePath: 'runtime/store.json', clock: fixedClock('2026-05-01T00:00:00Z') });
      await ctx.services.entities.addDriver({ name: 'Ada Quill' });
      await ctx.services.entities.addTrack({ name: 'Northfield Circuit', lengthM: 4200 });
      const { session } = await ctx.services.telemetry.importCsv(CSV, { driverId: 'ada-quill', trackId: 'northfield-circuit' });
      const raw = await readFile(join(dir, 'runtime', 'telemetry', `${session.id}.csv`), 'utf8');
      assert.equal(raw, CSV);
    });
  });
});
