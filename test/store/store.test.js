import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, writeFile, readdir, mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { withTempDir } from '../helpers/tmp.js';
import { writeFileAtomic } from '../../src/store/atomicWrite.js';
import { openFileStore, initFileStore } from '../../src/store/fileStore.js';
import { createMemoryStore } from '../../src/store/memoryStore.js';
import { loadMigrations, runMigrations, pendingMigrations, checkMigration } from '../../src/store/migrate.js';
import { blankDocument, checkDocument, CORE_COLLECTIONS, collectionNames, STORE_FORMAT } from '../../src/store/schema.js';
import { fixedClock } from '../../src/util/clock.js';
import { ValidationError, NotFoundError } from '../../src/util/errors.js';

describe('atomicWrite', () => {
  test('writes the file and leaves no temp files', async () => {
    await withTempDir(async (dir) => {
      const target = join(dir, 'nested', 'out.json');
      await writeFileAtomic(target, '{"a":1}\n');
      await writeFileAtomic(target, '{"a":2}\n');
      assert.equal(await readFile(target, 'utf8'), '{"a":2}\n');
      assert.deepEqual(await readdir(join(dir, 'nested')), ['out.json']);
    });
  });
});

describe('schema', () => {
  test('blank document', () => {
    assert.deepEqual(blankDocument(), { format: STORE_FORMAT, schemaVersion: 0, migrations: [] });
  });
  test('checkDocument rejects bad shapes', () => {
    assert.throws(() => checkDocument([]), ValidationError);
    assert.throws(() => checkDocument({ format: 'other' }), ValidationError);
    assert.throws(() => checkDocument({ migrations: 'x' }), ValidationError);
    assert.throws(() => checkDocument({ schemaVersion: 'one' }), ValidationError);
    assert.throws(() => checkDocument({ leagues: {} }), /collection "leagues"/);
    assert.doesNotThrow(() => checkDocument({ leagues: [], meta: { note: 'x' } }));
  });
  test('collectionNames', () => {
    assert.deepEqual(collectionNames({ migrations: [], a: [], b: 1, c: [] }), ['a', 'c']);
  });
});

describe('migrations', () => {
  test('bundled migrations load in file-name order', async () => {
    const list = await loadMigrations();
    assert.deepEqual(
      list.map((m) => m.id),
      ['2026-12-02-initial', '2026-12-02-telemetry'],
    );
  });
  test('running all migrations creates every core collection', async () => {
    const list = await loadMigrations();
    const { doc, applied } = runMigrations(blankDocument(), list);
    assert.equal(applied.length, 2);
    assert.equal(doc.schemaVersion, 2);
    for (const name of CORE_COLLECTIONS) assert.deepEqual(doc[name], [], name);
  });
  test('migrations are not applied twice', async () => {
    const list = await loadMigrations();
    const once = runMigrations(blankDocument(), list).doc;
    once.leagues.push({ id: 'keep-me' });
    const twice = runMigrations(once, list);
    assert.deepEqual(twice.applied, []);
    assert.equal(twice.doc.leagues[0].id, 'keep-me');
    assert.deepEqual(pendingMigrations(twice.doc, list), []);
  });
  test('unknown applied migration means a newer store', async () => {
    const list = await loadMigrations();
    assert.throws(
      () => runMigrations({ migrations: ['2099-01-01-future'] }, list),
      /newer race-core/,
    );
  });
  test('runMigrations does not mutate the input', () => {
    const input = blankDocument();
    runMigrations(input, [{ id: 'x', up: (d) => ((d.things = []), d) }]);
    assert.equal(input.things, undefined);
  });
  test('migrations that mutate in place without returning work', () => {
    const { doc } = runMigrations(blankDocument(), [
      {
        id: 'm1',
        up: (d) => {
          d.extra = [];
        },
      },
    ]);
    assert.deepEqual(doc.extra, []);
    assert.deepEqual(doc.migrations, ['m1']);
  });
  test('checkMigration validates shape', () => {
    assert.throws(() => checkMigration({}, 'a.js'), /no id/);
    assert.throws(() => checkMigration({ id: 'x' }, 'a.js'), /no up/);
    assert.equal(checkMigration({ id: 'x', up() {} }).id, 'x');
  });
  test('loadMigrations from a custom folder checks names', async () => {
    await withTempDir(async (dir) => {
      await writeFile(join(dir, '2026-01-01-a.js'), "export const id = '2026-01-01-a'; export function up(d) { d.a = []; }\n");
      await writeFile(join(dir, 'README.txt'), 'ignored');
      const list = await loadMigrations(dir);
      assert.deepEqual(
        list.map((m) => m.id),
        ['2026-01-01-a'],
      );
      await writeFile(join(dir, '2026-01-02-b.js'), "export const id = 'wrong'; export function up() {}\n");
      await assert.rejects(loadMigrations(dir), /does not match/);
    });
  });
});

describe('file store', () => {
  test('creates a new store file with all migrations', async () => {
    await withTempDir(async (dir) => {
      const path = join(dir, 'runtime', 'race.json');
      const store = await openFileStore(path);
      const onDisk = JSON.parse(await readFile(path, 'utf8'));
      assert.equal(onDisk.schemaVersion, 2);
      assert.deepEqual(store.read().leagues, []);
      assert.equal(store.backupPath, null);
      assert.equal(store.rawDir, join(dir, 'runtime', 'telemetry'));
    });
  });
  test('create: false refuses a missing store', async () => {
    await withTempDir(async (dir) => {
      await assert.rejects(openFileStore(join(dir, 'missing.json'), { create: false }), NotFoundError);
    });
  });
  test('update persists and read returns copies', async () => {
    await withTempDir(async (dir) => {
      const path = join(dir, 'race.json');
      const store = await openFileStore(path);
      const result = await store.update((doc) => {
        doc.leagues.push({ id: 'l1', name: 'League One' });
        return 'done';
      });
      assert.equal(result, 'done');
      const copy = store.read();
      copy.leagues.push({ id: 'not-saved' });
      assert.equal(store.read().leagues.length, 1);
      const reopened = await openFileStore(path);
      assert.equal(reopened.read().leagues[0].name, 'League One');
    });
  });
  test('a failing update leaves the store unchanged', async () => {
    await withTempDir(async (dir) => {
      const path = join(dir, 'race.json');
      const store = await openFileStore(path);
      await assert.rejects(
        store.update((doc) => {
          doc.leagues.push({ id: 'x' });
          throw new Error('boom');
        }),
        /boom/,
      );
      assert.deepEqual(store.read().leagues, []);
      assert.deepEqual(JSON.parse(await readFile(path, 'utf8')).leagues, []);
      await store.update((doc) => doc.leagues.push({ id: 'after' }));
      assert.equal(store.read().leagues.length, 1);
    });
  });
  test('concurrent updates are serialised', async () => {
    await withTempDir(async (dir) => {
      const store = await openFileStore(join(dir, 'race.json'));
      await Promise.all(
        Array.from({ length: 10 }, (_, i) => store.update((doc) => doc.leagues.push({ id: `l${i}` }))),
      );
      assert.equal(store.read().leagues.length, 10);
    });
  });
  test('old stores are backed up before migrating', async () => {
    await withTempDir(async (dir) => {
      const path = join(dir, 'race.json');
      const old = { format: STORE_FORMAT, schemaVersion: 1, migrations: ['2026-12-02-initial'], leagues: [{ id: 'x' }] };
      for (const name of ['seasons', 'rounds', 'sessions', 'drivers', 'teams', 'classes', 'tracks', 'entryLists', 'results']) {
        old[name] = [];
      }
      await writeFile(path, JSON.stringify(old));
      const store = await openFileStore(path, { clock: fixedClock('2026-12-02T08:00:00Z') });
      assert.equal(store.backupPath, `${path}.bak-20261202T080000Z`);
      const backup = JSON.parse(await readFile(store.backupPath, 'utf8'));
      assert.equal(backup.schemaVersion, 1);
      assert.deepEqual(store.read().telemetry, []);
      assert.equal(store.read().leagues[0].id, 'x');
    });
  });
  test('invalid JSON is reported', async () => {
    await withTempDir(async (dir) => {
      const path = join(dir, 'race.json');
      await writeFile(path, '{ not json');
      await assert.rejects(openFileStore(path), /not valid JSON/);
    });
  });
  test('raw files round-trip and names are checked', async () => {
    await withTempDir(async (dir) => {
      const store = await openFileStore(join(dir, 'race.json'));
      await store.writeRaw('tel-1.csv', 'a,b\n1,2\n');
      assert.equal(await store.readRaw('tel-1.csv'), 'a,b\n1,2\n');
      await assert.rejects(store.readRaw('missing.csv'), NotFoundError);
      await assert.rejects(store.writeRaw('../escape.csv', 'x'), ValidationError);
      await assert.rejects(store.writeRaw('UPPER.csv', 'x'), ValidationError);
    });
  });
  test('initFileStore reports whether it created the file', async () => {
    await withTempDir(async (dir) => {
      const path = join(dir, 'race.json');
      assert.equal((await initFileStore(path)).created, true);
      assert.equal((await initFileStore(path)).created, false);
    });
  });
  test('documents that fail checks are not written', async () => {
    await withTempDir(async (dir) => {
      const store = await openFileStore(join(dir, 'race.json'));
      await assert.rejects(
        store.update((doc) => {
          doc.leagues = 'broken';
        }),
        ValidationError,
      );
      assert.deepEqual(store.read().leagues, []);
    });
  });
  test('store in a folder that already has other files', async () => {
    await withTempDir(async (dir) => {
      await mkdir(join(dir, 'telemetry'));
      const store = await openFileStore(join(dir, 'race.json'));
      assert.ok(store.read());
    });
  });
});

describe('memory store', () => {
  test('behaves like the file store', async () => {
    const migrations = await loadMigrations();
    const store = createMemoryStore({ migrations });
    await store.update((doc) => doc.drivers.push({ id: 'd1' }));
    assert.equal(store.read().drivers.length, 1);
    await store.writeRaw('x.csv', 'data');
    assert.equal(await store.readRaw('x.csv'), 'data');
    await assert.rejects(store.readRaw('y.csv'), NotFoundError);
    await assert.rejects(
      store.update(() => {
        throw new Error('nope');
      }),
      /nope/,
    );
    assert.equal(store.read().drivers.length, 1);
  });
  test('accepts an initial document and migrates it', async () => {
    const migrations = await loadMigrations();
    const store = createMemoryStore({ migrations, initial: { leagues: [{ id: 'a' }] } });
    assert.equal(store.read().leagues[0].id, 'a');
    assert.deepEqual(store.read().telemetry, []);
  });
  test('requires migrations', () => {
    assert.throws(() => createMemoryStore({}), ValidationError);
  });
});
