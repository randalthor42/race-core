import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { writeFile } from 'node:fs/promises';
import { runCli } from '../../src/cli.js';
import { withTempDir, captureIo } from '../helpers/tmp.js';
import { ENTRY_CSV, RACE1_CSV, RACE2_CSV, DRIVERS } from '../helpers/league.js';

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
  await race('round', 'add', '--season', 'evening-cup-2026', '--track', 'northfield-circuit', '--date', '2026-03-01');
  await race('round', 'add', '--season', 'evening-cup-2026', '--track', 'northfield-circuit', '--date', '2026-03-15');
  await writeFile(join(dir, 'entries.csv'), ENTRY_CSV);
  await writeFile(join(dir, 'race1.csv'), RACE1_CSV);
  await writeFile(join(dir, 'race2.csv'), RACE2_CSV);
  await race('entry', 'import', 'entries.csv', '--season', 'evening-cup-2026');
  await race('results', 'import', 'race1.csv', '--session', 'evening-cup-2026-r1-race');
  await race('results', 'import', 'race2.csv', '--session', 'evening-cup-2026-r2-race');
  return race;
}

describe('cli: points and standings', () => {
  test('points list', async () => {
    await withTempDir(async (dir) => {
      const race = runner(dir);
      await race('init');
      let r = await race('points', 'list');
      assert.equal(r.code, 0, r.err);
      assert.match(r.out, /f1-2010\s+Top-10 table 25-18-15\s+25-18-15-12-10-8-6-4-2-1\s+finished, dnf\s+yes/);
      assert.match(r.out, /indycar-like/);
      r = await race('points', 'list', '--format', 'json');
      assert.equal(JSON.parse(r.out).length, 4);
    });
  });
  test('points race', async () => {
    await withTempDir(async (dir) => {
      const race = await setup(dir);
      let r = await race('points', 'race', '--session', 'evening-cup-2026-r1-race');
      assert.equal(r.code, 0, r.err);
      assert.match(r.out, /1\s+7\s+Ada Quill\s+finished\s+25/);
      assert.match(r.out, /4\s+9\s+Cy Marlow\s+dnf\s+0\s+not classified/);
      assert.match(r.out, /5\s+11\s+Eli Varga\s+dns\s+0\s+status does not score/);
      assert.match(r.out, /total awarded: 58/);
      r = await race('points', 'race', '--session', 'evening-cup-2026-r1-race', '--format', 'json');
      assert.equal(JSON.parse(r.out).totalAwarded, 58);
      r = await race('points', 'race', '--session', 'evening-cup-2026-r1-race', '--format', 'csv');
      assert.match(r.out, /^Pos,No,Driver,Status,Pts,Note\n1,7,Ada Quill,finished,25,\n/);
      r = await race('points', 'race', '--session', 'nope');
      assert.equal(r.code, 3);
      r = await race('points', 'race');
      assert.equal(r.code, 1);
    });
  });
  test('standings in all formats', async () => {
    await withTempDir(async (dir) => {
      const race = await setup(dir);
      let r = await race('standings', '--season', 'evening-cup-2026');
      assert.equal(r.code, 0, r.err);
      assert.match(r.out, /after 2 of 2 rounds \(f1-2010\)/);
      assert.match(r.out, /1\s+8\s+Bo Tran\s+Kestrel Motorsport\s+43\s+1\s+2\s+2\s+0\s*\n/);
      assert.match(r.out, /2\s+7\s+Ada Quill\s+Kestrel Motorsport\s+40\s+1\s+2\s+2\s+0\s+-3/);
      r = await race('standings', '--season', 'evening-cup-2026', '--format', 'json');
      assert.equal(JSON.parse(r.out).rows[0].driverId, 'bo-tran');
      r = await race('standings', '--season', 'evening-cup-2026', '--format', 'csv');
      assert.equal(
        r.out.split('\n')[0],
        'position,driver_id,driver,team,car_number,points,wins,podiums,starts,dnfs,best_finish',
      );
      assert.equal(r.out.split('\n')[1], '1,bo-tran,Bo Tran,Kestrel Motorsport,8,43,1,2,2,0,1');
      r = await race('standings', '--season', 'nope');
      assert.equal(r.code, 3);
    });
  });
  test('season with an unknown points system is refused', async () => {
    await withTempDir(async (dir) => {
      const race = runner(dir);
      await race('init');
      await race('league', 'create', '--name', 'Evening Cup');
      const r = await race('season', 'create', '--league', 'evening-cup', '--year', '2026', '--points', 'made-up');
      assert.equal(r.code, 2);
      assert.match(r.err, /Unknown points system "made-up"/);
    });
  });
});
