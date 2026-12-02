import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { readFile } from 'node:fs/promises';
import { runCli } from '../../src/cli.js';
import { loadCommands, checkCommand } from '../../src/cli/registry.js';
import { withTempDir, captureIo } from '../helpers/tmp.js';

async function run(dir, argv) {
  const io = captureIo();
  const code = await runCli(['--store', join(dir, 'store.json'), ...argv], { ...io, cwd: dir });
  return { code, out: io.stdoutText, err: io.stderrText };
}

describe('command registry', () => {
  test('discovers the bundled commands', async () => {
    const commands = await loadCommands();
    for (const name of ['init', 'driver', 'team', 'track', 'class']) assert.ok(commands.has(name), name);
  });
  test('checkCommand rejects malformed commands', () => {
    assert.throws(() => checkCommand(null, 'x.js'), /default export/);
    assert.throws(() => checkCommand({ name: 'Bad' }, 'x.js'), /lowercase/);
    assert.throws(() => checkCommand({ name: 'ok' }, 'x.js'), /run\(\) or subcommands/);
    assert.throws(() => checkCommand({ name: 'ok', subcommands: { a: 1 } }, 'x.js'), /not a function/);
  });
});

describe('cli basics', () => {
  test('no arguments prints help with exit 1', async () => {
    await withTempDir(async (dir) => {
      const io = captureIo();
      const code = await runCli([], { ...io, cwd: dir });
      assert.equal(code, 1);
      assert.match(io.stdoutText, /Usage:/);
    });
  });
  test('help exits 0 and command help works', async () => {
    await withTempDir(async (dir) => {
      let r = await run(dir, ['help']);
      assert.equal(r.code, 0);
      assert.match(r.out, /race driver add/);
      r = await run(dir, ['help', 'track']);
      assert.match(r.out, /race track: Add and list tracks/);
      r = await run(dir, ['driver', '--help']);
      assert.equal(r.code, 0);
      assert.match(r.out, /race driver list/);
    });
  });
  test('unknown command and subcommand are usage errors', async () => {
    await withTempDir(async (dir) => {
      let r = await run(dir, ['fly']);
      assert.equal(r.code, 1);
      assert.match(r.err, /unknown command "fly"/);
      r = await run(dir, ['driver', 'fly']);
      assert.equal(r.code, 1);
      assert.match(r.err, /unknown subcommand "fly"/);
      r = await run(dir, ['driver']);
      assert.equal(r.code, 1);
      assert.match(r.err, /missing subcommand/);
    });
  });
  test('commands other than init need an existing store (exit 3)', async () => {
    await withTempDir(async (dir) => {
      const r = await run(dir, ['driver', 'list']);
      assert.equal(r.code, 3);
      assert.match(r.err, /race init/);
    });
  });
  test('init creates the store once', async () => {
    await withTempDir(async (dir) => {
      let r = await run(dir, ['init']);
      assert.equal(r.code, 0);
      assert.match(r.out, /Created store/);
      const doc = JSON.parse(await readFile(join(dir, 'store.json'), 'utf8'));
      assert.equal(doc.schemaVersion, 2);
      r = await run(dir, ['init']);
      assert.match(r.out, /already exists/);
    });
  });
  test('driver add/list/update round trip', async () => {
    await withTempDir(async (dir) => {
      await run(dir, ['init']);
      let r = await run(dir, ['driver', 'add', '--name', 'Ada Quill', '--number', '7', '--country', 'gb']);
      assert.equal(r.code, 0, r.err);
      assert.match(r.out, /Added driver ada-quill \(QUI #7\)/);
      r = await run(dir, ['driver', 'add', '--name', 'Bo Tran']);
      assert.match(r.out, /Added driver bo-tran \(TRA\)/);
      r = await run(dir, ['driver', 'list']);
      assert.match(r.out, /ada-quill\s+Ada Quill\s+QUI\s+7\s+GB\s+yes/);
      r = await run(dir, ['driver', 'list', '--format', 'json']);
      assert.equal(JSON.parse(r.out).length, 2);
      r = await run(dir, ['driver', 'list', '--format', 'csv']);
      assert.match(r.out, /^Id,Name,Code,No,Country,Active\n/);
      r = await run(dir, ['driver', 'update', 'bo-tran', '--active', 'false']);
      assert.equal(r.code, 0, r.err);
      r = await run(dir, ['driver', 'list', '--active', 'true', '--format', 'json']);
      assert.deepEqual(
        JSON.parse(r.out).map((d) => d.id),
        ['ada-quill'],
      );
    });
  });
  test('validation and conflict errors exit 2 and list problems', async () => {
    await withTempDir(async (dir) => {
      await run(dir, ['init']);
      let r = await run(dir, ['driver', 'add', '--name', 'Ada Quill', '--short', 'TOOLONG']);
      assert.equal(r.code, 2);
      assert.match(r.err, /shortName: must be exactly 3 letters/);
      await run(dir, ['driver', 'add', '--name', 'Ada Quill', '--number', '7']);
      r = await run(dir, ['driver', 'add', '--name', 'Bo Tran', '--number', '7']);
      assert.equal(r.code, 2);
      assert.match(r.err, /already used/);
    });
  });
  test('missing required option is a usage error', async () => {
    await withTempDir(async (dir) => {
      await run(dir, ['init']);
      const r = await run(dir, ['team', 'add']);
      assert.equal(r.code, 1);
      assert.match(r.err, /Missing --name/);
    });
  });
  test('bad --format is a usage error', async () => {
    await withTempDir(async (dir) => {
      await run(dir, ['init']);
      const r = await run(dir, ['team', 'list', '--format', 'xml']);
      assert.equal(r.code, 1);
    });
  });
  test('team, track and class commands', async () => {
    await withTempDir(async (dir) => {
      await run(dir, ['init']);
      assert.equal((await run(dir, ['team', 'add', '--name', 'Kestrel Motorsport', '--colour', '#ff8800'])).code, 0);
      assert.equal((await run(dir, ['track', 'add', '--name', 'Northfield Circuit', '--length', '4200'])).code, 0);
      assert.equal(
        (await run(dir, ['track', 'add', '--name', 'Northfield Circuit', '--length', '2900', '--layout', 'National'])).code,
        0,
      );
      assert.equal((await run(dir, ['class', 'add', '--name', 'GT3'])).code, 0);
      let r = await run(dir, ['team', 'list']);
      assert.match(r.out, /kestrel-motorsport\s+Kestrel Motorsport\s+#ff8800/);
      r = await run(dir, ['track', 'list']);
      assert.match(r.out, /Northfield Circuit \(National\)\s+2900/);
      r = await run(dir, ['track', 'list', '--format', 'json']);
      assert.equal(JSON.parse(r.out)[0].sectors, null);
      r = await run(dir, ['class', 'list']);
      assert.match(r.out, /gt3\s+GT3/);
      r = await run(dir, ['track', 'add', '--name', 'X']);
      assert.equal(r.code, 1);
    });
  });
  test('RACE_STORE env var picks the store', async () => {
    await withTempDir(async (dir) => {
      const io = captureIo();
      const code = await runCli(['init'], { ...io, cwd: dir, env: { RACE_STORE: 'env-store.json' } });
      assert.equal(code, 0);
      assert.match(io.stdoutText, /env-store\.json/);
    });
  });
});
