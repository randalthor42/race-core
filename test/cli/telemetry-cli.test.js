import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { writeFile } from 'node:fs/promises';
import { runCli } from '../../src/cli.js';
import { withTempDir, captureIo } from '../helpers/tmp.js';
import { generateTelemetry } from '../../src/samples/telemetryGenerator.js';
import { fixedClock } from '../../src/util/clock.js';

function runner(dir) {
  return async (...argv) => {
    const io = captureIo();
    const code = await runCli(['--store', join(dir, 'store.json'), ...argv], {
      ...io,
      cwd: dir,
      clock: fixedClock('2026-06-01T09:00:00Z'),
    });
    return { code, out: io.stdoutText, err: io.stderrText };
  };
}

describe('cli: telemetry', () => {
  test('import, laps, summary, list', async () => {
    await withTempDir(async (dir) => {
      const race = runner(dir);
      await race('init');
      await race('driver', 'add', '--name', 'Ada Quill');
      await race('track', 'add', '--name', 'Northfield Circuit', '--length', '4200');
      await writeFile(join(dir, 'tel.csv'), generateTelemetry({ seed: 7 }).csv);
      let r = await race('telemetry', 'import', 'tel.csv', '--driver', 'ada-quill', '--track', 'northfield-circuit');
      assert.equal(r.code, 0, r.err);
      assert.match(r.out, /Stored telemetry session tel-2026-06-01-ada-quill: 15 laps, 12 valid, best 1:27\.\d{3}/);
      r = await race('telemetry', 'laps', '--session', 'tel-2026-06-01-ada-quill');
      assert.match(r.out, /^Lap\s+Time\s+Delta\s+Kind\s+Valid/);
      assert.match(r.out, /\n\s+1\s+1:4\d\.\d{3}\s+out\s+no/);
      assert.match(r.out, /\n\s+9\s+\S+\s+flying\s+no.*incomplete, sample-gap/);
      assert.match(r.out, /\s+best\s+flying\s+yes/);
      assert.match(r.out, /\n\s+15\s+\S+\s+in\s+no/);
      r = await race('telemetry', 'laps', '--session', 'tel-2026-06-01-ada-quill', '--format', 'json');
      assert.equal(JSON.parse(r.out).laps.length, 15);
      r = await race('telemetry', 'summary', '--session', 'tel-2026-06-01-ada-quill');
      assert.match(r.out, /Laps\s+15 \(14 completed, 12 valid\)/);
      assert.match(r.out, /Fuel per lap\s+\d+ ml avg, \d+ ml max/);
      r = await race('telemetry', 'summary', '--session', 'tel-2026-06-01-ada-quill', '--format', 'json');
      assert.equal(JSON.parse(r.out).validLaps, 12);
      r = await race('telemetry', 'list');
      assert.match(r.out, /tel-2026-06-01-ada-quill\s+2026-06-01\s+ada-quill\s+northfield-circuit\s+15\s+12\s+1:27/);
      r = await race('telemetry', 'list', '--driver', 'nobody', '--format', 'json');
      assert.deepEqual(JSON.parse(r.out), []);
    });
  });
  test('errors', async () => {
    await withTempDir(async (dir) => {
      const race = runner(dir);
      await race('init');
      await race('driver', 'add', '--name', 'Ada Quill');
      await race('track', 'add', '--name', 'Northfield Circuit', '--length', '4200');
      await writeFile(join(dir, 'bad.csv'), 't_ms,lap,dist_m,speed_kph,throttle,brake,gear,fuel_ml\n0,1,0,50,100,0,2,5000\n100,1,1,900,100,0,2,4999\n200,1,2,50,100,0,2,4998\n');
      let r = await race('telemetry', 'import', 'bad.csv', '--driver', 'ada-quill', '--track', 'northfield-circuit', '--strict');
      assert.equal(r.code, 2);
      assert.match(r.err, /row 3, speed_kph: must be between 0 and 500/);
      r = await race('telemetry', 'import', 'bad.csv', '--driver', 'ada-quill', '--track', 'northfield-circuit');
      assert.equal(r.code, 0, r.err);
      assert.match(r.out, /2 accepted, 1 skipped/);
      r = await race('telemetry', 'import', 'bad.csv', '--track', 'northfield-circuit');
      assert.equal(r.code, 1);
      r = await race('telemetry', 'laps', '--session', 'nope');
      assert.equal(r.code, 3);
      r = await race('telemetry', 'summary', '--session', 'nope', '--format', 'csv');
      assert.equal(r.code, 1);
    });
  });
});
