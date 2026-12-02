import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { writeFile } from 'node:fs/promises';
import { runCli } from '../../src/cli.js';
import { withTempDir, captureIo } from '../helpers/tmp.js';
import { ENTRY_CSV, RACE1_CSV, DRIVERS } from '../helpers/league.js';

function runner(dir) {
  return async (...argv) => {
    const io = captureIo();
    const code = await runCli(['--store', join(dir, 'store.json'), ...argv], { ...io, cwd: dir });
    return { code, out: io.stdoutText, err: io.stderrText };
  };
}

async function setup(dir) {
  const race = runner(dir);
  await race('init');
  for (const d of DRIVERS) await race('driver', 'add', '--name', d.name, '--number', String(d.number));
  await race('team', 'add', '--name', 'Kestrel Motorsport');
  await race('team', 'add', '--name', 'Lumen Racing');
  await race('class', 'add', '--name', 'GT3');
  await race('track', 'add', '--name', 'Northfield Circuit', '--length', '4200');
  await race('league', 'create', '--name', 'Evening Cup');
  await race('season', 'create', '--league', 'evening-cup', '--year', '2026');
  await writeFile(join(dir, 'entries.csv'), ENTRY_CSV);
  await writeFile(join(dir, 'race1.csv'), RACE1_CSV);
  return race;
}

describe('cli: league, season, round', () => {
  test('create and show', async () => {
    await withTempDir(async (dir) => {
      const race = await setup(dir);
      let r = await race('league', 'list');
      assert.match(r.out, /evening-cup\s+Evening Cup\s+f1-2010\s+1/);
      r = await race('league', 'show', 'evening-cup');
      assert.match(r.out, /Seasons\s+evening-cup-2026 \(2026\)/);
      r = await race('round', 'add', '--season', 'evening-cup-2026', '--track', 'northfield-circuit', '--date', '2026-03-01', '--sessions', 'qualifying,race', '--laps', '20');
      assert.equal(r.code, 0, r.err);
      assert.match(r.out, /session evening-cup-2026-r1-race \(race\)/);
      r = await race('round', 'add', '--season', 'evening-cup-2026', '--track', 'northfield-circuit', '--date', '2026-03-01');
      assert.equal(r.code, 0, r.err);
      r = await race('round', 'list', '--season', 'evening-cup-2026');
      assert.match(r.out, /! Rounds evening-cup-2026-r1, evening-cup-2026-r2 share the date 2026-03-01/);
      r = await race('round', 'list', '--season', 'evening-cup-2026', '--format', 'json');
      assert.equal(JSON.parse(r.out).rounds.length, 2);
      r = await race('round', 'show', 'evening-cup-2026-r1');
      assert.match(r.out, /Sessions\s+evening-cup-2026-r1-qualifying, evening-cup-2026-r1-race/);
      r = await race('season', 'show', 'evening-cup-2026');
      assert.match(r.out, /Classified at\s+75% of winner's laps/);
      assert.match(r.out, /evening-cup-2026-r1-race \(20 laps\)/);
      r = await race('season', 'show', 'evening-cup-2026', '--format', 'json');
      assert.equal(JSON.parse(r.out).rounds.length, 2);
      r = await race('season', 'list', '--league', 'evening-cup', '--format', 'csv');
      assert.match(r.out, /evening-cup-2026,evening-cup,2026/);
    });
  });
  test('errors map to exit codes', async () => {
    await withTempDir(async (dir) => {
      const race = await setup(dir);
      let r = await race('season', 'show', 'nope');
      assert.equal(r.code, 3);
      r = await race('season', 'create', '--league', 'evening-cup');
      assert.equal(r.code, 1);
      r = await race('round', 'add', '--season', 'evening-cup-2026', '--track', 'northfield-circuit', '--date', 'tomorrow');
      assert.equal(r.code, 2);
      assert.match(r.err, /date: must be a date/);
      r = await race('league', 'create', '--name', 'Evening Cup', '--id', 'evening-cup');
      assert.equal(r.code, 2);
    });
  });
});

describe('cli: entry and results', () => {
  test('entry import/list/add/remove', async () => {
    await withTempDir(async (dir) => {
      const race = await setup(dir);
      let r = await race('entry', 'import', 'entries.csv', '--season', 'evening-cup-2026');
      assert.equal(r.code, 0, r.err);
      assert.match(r.out, /5 accepted, 0 skipped/);
      r = await race('entry', 'list', '--season', 'evening-cup-2026');
      assert.match(r.out, /7\s+ada-quill\s+Ada Quill\s+Kestrel Motorsport\s+gt3/);
      r = await race('entry', 'list', '--season', 'evening-cup-2026', '--format', 'json');
      assert.equal(JSON.parse(r.out).entries.length, 5);
      await race('driver', 'add', '--name', 'Fen Holloway');
      r = await race('entry', 'add', '--season', 'evening-cup-2026', '--driver', 'fen-holloway', '--car', '12');
      assert.match(r.out, /6 entries/);
      r = await race('entry', 'remove', '--season', 'evening-cup-2026', '--driver', 'fen-holloway');
      assert.match(r.out, /5 entries left/);
      r = await race('entry', 'import', 'missing.csv', '--season', 'evening-cup-2026');
      assert.equal(r.code, 3);
      r = await race('entry', 'import', '--season', 'evening-cup-2026');
      assert.equal(r.code, 1);
    });
  });
  test('results import/show/delete', async () => {
    await withTempDir(async (dir) => {
      const race = await setup(dir);
      await race('round', 'add', '--season', 'evening-cup-2026', '--track', 'northfield-circuit', '--date', '2026-03-01', '--laps', '20');
      await race('entry', 'import', 'entries.csv', '--season', 'evening-cup-2026');
      let r = await race('results', 'import', 'race1.csv', '--session', 'evening-cup-2026-r1-race');
      assert.equal(r.code, 0, r.err);
      assert.match(r.out, /Stored 5 rows for evening-cup-2026-r1-race \(3 classified\)/);
      r = await race('results', 'show', '--session', 'evening-cup-2026-r1-race');
      assert.match(r.out, /1\s+7\s+Ada Quill\s+Kestrel Motorsport\s+20\s+35:12\.345\s+1:44\.100\s+2\s+\+1\s+15/);
      assert.match(r.out, /3\s+10\s+Dee Okafor\s+Lumen Racing\s+19\s+\+1 Lap/);
      assert.match(r.out, /NC\s+9\s+Cy Marlow.*DNF/);
      assert.match(r.out, /\* fastest lap: bo-tran 1:44\.050/);
      r = await race('results', 'show', '--session', 'evening-cup-2026-r1-race', '--format', 'json');
      assert.equal(JSON.parse(r.out).rows.length, 5);
      r = await race('results', 'show', '--session', 'evening-cup-2026-r1-race', '--format', 'csv');
      assert.match(r.out, /^Pos,No,Driver,Team,Laps,Time\/Gap,Best lap,Grid,\+\/-,Led\n1,7,Ada Quill/);
      r = await race('results', 'delete', '--session', 'evening-cup-2026-r1-race');
      assert.equal(r.code, 0);
      r = await race('results', 'show', '--session', 'evening-cup-2026-r1-race');
      assert.equal(r.code, 3);
    });
  });
  test('strict import refuses bad files with exit 2 and lists the rows', async () => {
    await withTempDir(async (dir) => {
      const race = await setup(dir);
      await race('round', 'add', '--season', 'evening-cup-2026', '--track', 'northfield-circuit', '--date', '2026-03-01');
      await writeFile(join(dir, 'bad.csv'), 'driver,laps\nAda Quill,10\nGhost,10\n');
      let r = await race('results', 'import', 'bad.csv', '--session', 'evening-cup-2026-r1-race', '--strict');
      assert.equal(r.code, 2);
      assert.match(r.err, /row 3, driver: unknown driver "Ghost"/);
      r = await race('results', 'import', 'bad.csv', '--session', 'evening-cup-2026-r1-race');
      assert.equal(r.code, 0);
      assert.match(r.out, /1 accepted, 1 skipped/);
      await writeFile(join(dir, 'mapped.csv'), 'pilot,rounds\nAda Quill,10\n');
      r = await race('results', 'import', 'mapped.csv', '--session', 'evening-cup-2026-r1-race', '--map', 'driver=pilot,laps=rounds');
      assert.equal(r.code, 0, r.err);
    });
  });
});
