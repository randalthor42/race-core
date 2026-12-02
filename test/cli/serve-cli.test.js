import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { runCli } from '../../src/cli.js';
import { withTempDir, captureIo } from '../helpers/tmp.js';

describe('cli: serve', () => {
  test('starts the API on the given port and answers /health', async () => {
    await withTempDir(async (dir) => {
      const store = join(dir, 'store.json');
      await runCli(['init', '--store', store], { ...captureIo(), cwd: dir });
      const io = captureIo();
      let health;
      const code = await runCli(['serve', '--store', store, '--port', '0'], {
        ...io,
        cwd: dir,
        onListening: async (running) => {
          try {
            const res = await fetch(`${running.url}/health`);
            health = await res.json();
          } finally {
            await running.close();
          }
        },
      });
      assert.equal(code, 0, io.stderrText);
      assert.match(io.stdoutText, /race-core API listening on http:\/\/127\.0\.0\.1:\d+/);
      assert.equal(health.status, 'ok');
      assert.equal(health.store, 'file');
    });
  });
  test('bad port is a usage error', async () => {
    await withTempDir(async (dir) => {
      const store = join(dir, 'store.json');
      await runCli(['init', '--store', store], { ...captureIo(), cwd: dir });
      const io = captureIo();
      const code = await runCli(['serve', '--store', store, '--port', 'abc'], { ...io, cwd: dir });
      assert.equal(code, 1);
      assert.match(io.stderrText, /--port must be a whole number/);
    });
  });
});
