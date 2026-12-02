import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, writeFile, mkdir, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { generateLeague, simulateRace, raceSheetCsv } from '../../src/samples/leagueGenerator.js';
import { buildAllSampleFiles, buildLeagueFiles } from '../../src/samples/sampleFiles.js';
import { checkSamples } from '../../scripts/check-samples.js';
import { writeSampleFiles } from '../../scripts/make-league.js';
import { buildTelemetrySample } from '../../scripts/make-telemetry.js';
import { buildGoldens, FIXTURES_DIR } from '../../scripts/update-goldens.js';
import { runDemo } from '../../scripts/demo.js';
import { createRng } from '../../src/util/rng.js';
import { withTempDir } from '../helpers/tmp.js';

describe('league generator', () => {
  const data = generateLeague({ seed: 42 });
  test('shape from the design: 8 rounds, 20 drivers, 10 teams, 2 classes', () => {
    assert.equal(data.rounds.length, 8);
    assert.equal(data.drivers.length, 20);
    assert.equal(data.teams.length, 10);
    assert.equal(data.classes.length, 2);
    assert.equal(data.races.length, 8);
    assert.equal(new Set(data.drivers.map((d) => d.name)).size, 20);
    assert.equal(new Set(data.drivers.map((d) => d.number)).size, 20);
  });
  test('results include DNF, DSQ and DNS somewhere in the season', () => {
    const all = data.races.map((r) => r.csv).join('\n');
    for (const status of ['DNF', 'DSQ', 'DNS']) assert.ok(all.includes(`,${status},`), status);
  });
  test('rounds are two weeks apart', () => {
    assert.deepEqual(
      data.rounds.map((r) => r.date).slice(0, 3),
      ['2026-03-07', '2026-03-21', '2026-04-04'],
    );
  });
  test('same seed -> identical data, other seed -> different', () => {
    assert.deepEqual(generateLeague({ seed: 42 }), data);
    assert.notDeepEqual(generateLeague({ seed: 43 }).drivers, data.drivers);
  });
  test('options are checked', () => {
    assert.throws(() => generateLeague({ driverCount: 10 }), RangeError);
    assert.throws(() => generateLeague({ roundCount: 0 }), RangeError);
    assert.throws(() => generateLeague({ roundCount: 9 }), RangeError);
  });
  test('simulateRace: lapped cars, laps led and fates', () => {
    const rng = createRng(1);
    const entrants = [
      { key: 'fast', grid: 1, pace: 90000 },
      { key: 'mid', grid: 2, pace: 91000 },
      { key: 'slow', grid: 3, pace: 99000 },
    ];
    const rows = simulateRace(rng, entrants, 20, { dnfChance: 0, dsqChance: 0, dnsChance: 0 });
    const byKey = Object.fromEntries(rows.map((r) => [r.key, r]));
    assert.equal(byKey.fast.laps, 20);
    assert.equal(byKey.mid.laps, 20);
    assert.ok(byKey.slow.laps < 20);
    assert.equal(byKey.fast.lapsLed, 20);
    assert.ok(byKey.fast.totalMs < byKey.mid.totalMs);
    const dns = simulateRace(createRng(2), entrants, 5, { dnfChance: 0, dsqChance: 0, dnsChance: 1 });
    assert.ok(dns.every((r) => r.status === 'dns' && r.laps === 0));
  });
  test('raceSheetCsv formats gaps and lapped cars', () => {
    const csv = raceSheetCsv(
      [
        { key: 'b', grid: 2, status: 'finished', laps: 10, totalMs: 600500, bestMs: 59000, lapsLed: 0 },
        { key: 'a', grid: 1, status: 'finished', laps: 10, totalMs: 600000, bestMs: 58900, lapsLed: 10 },
        { key: 'c', grid: 3, status: 'finished', laps: 8, totalMs: 590000, bestMs: 61000, lapsLed: 0 },
        { key: 'd', grid: 4, status: 'dnf', laps: 3, totalMs: null, bestMs: null, lapsLed: 0 },
      ],
      (key) => ({ name: key.toUpperCase(), number: key.charCodeAt(0) }),
    );
    assert.equal(
      csv,
      [
        'pos,car,driver,status,laps,time,best_lap,laps_led,grid',
        '1,97,A,Finished,10,10:00.000,0:58.900,10,1',
        '2,98,B,Finished,10,+0.500,0:59.000,,2',
        '3,99,C,Finished,8,+2 Laps,1:01.000,,3',
        '4,100,D,DNF,3,,,,4',
        '',
      ].join('\n'),
    );
  });
});

describe('sample files', () => {
  test('checked-in samples match the generators', async () => {
    assert.deepEqual(await checkSamples(), []);
  });
  test('generation is deterministic (byte-identical)', async () => {
    const a = await buildAllSampleFiles();
    const b = await buildAllSampleFiles();
    assert.deepEqual([...a.keys()], [...b.keys()]);
    for (const [k, v] of a) assert.equal(b.get(k), v, k);
    assert.equal(buildTelemetrySample(), a.get('telemetry-session.csv'));
  });
  test('the loaded store has the full season', async () => {
    const { ctx, seasonId } = await buildLeagueFiles();
    assert.equal(seasonId, 'twilight-gt-cup-2026');
    const doc = ctx.store.read();
    assert.equal(doc.results.length, 8);
    assert.equal(doc.entryLists[0].entries.length, 20);
    assert.equal(ctx.services.standings.seasonStandings(seasonId).racesCounted, 8);
  });
  test('check reports missing, changed and extra files', async () => {
    await withTempDir(async (dir) => {
      const files = await buildAllSampleFiles();
      await writeSampleFiles(files, dir);
      assert.deepEqual(await checkSamples(dir), []);
      await writeFile(join(dir, 'league', 'entry-list.csv'), 'changed\n');
      await rm(join(dir, 'telemetry-session.csv'));
      await mkdir(join(dir, 'extra'));
      await writeFile(join(dir, 'extra', 'x.txt'), 'x');
      assert.deepEqual((await checkSamples(dir)).sort(), [
        'differs: samples/league/entry-list.csv',
        'missing: samples/telemetry-session.csv',
        'not generated: samples/extra/x.txt',
      ]);
    });
  });
  test('CRLF checkouts still count as matching', async () => {
    await withTempDir(async (dir) => {
      const files = await buildAllSampleFiles();
      await writeSampleFiles(files, dir);
      const p = join(dir, 'league', 'entry-list.csv');
      await writeFile(p, (await readFile(p, 'utf8')).replace(/\n/g, '\r\n'));
      assert.deepEqual(await checkSamples(dir), []);
    });
  });
});

describe('golden files', () => {
  test('results, points, standings and telemetry match test/fixtures', async () => {
    const goldens = await buildGoldens();
    assert.equal(goldens.size, 4);
    for (const [name, content] of goldens) {
      const onDisk = (await readFile(join(FIXTURES_DIR, name), 'utf8')).replace(/\r\n/g, '\n');
      assert.equal(content, onDisk, `${name} differs: run node scripts/update-goldens.js if the change is intended`);
    }
  });
});

describe('demo', () => {
  test('runs end to end and prints every section', async () => {
    let out = '';
    const ids = await runDemo((t) => {
      out += t;
    });
    assert.equal(ids.seasonId, 'twilight-gt-cup-2026');
    for (const heading of ['round 1', '== Points, round 1', 'standings after 8 races', '== Telemetry session ==']) {
      assert.ok(out.includes(heading), heading);
    }
  });
});
