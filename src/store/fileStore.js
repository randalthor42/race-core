// JSON file store. The whole league lives in one JSON document; raw telemetry
// samples are kept as separate CSV files in a folder next to it.
//
//   const store = await openFileStore('runtime/race-core.json');
//   const doc = store.read();                       // deep copy
//   await store.update((draft) => { draft.leagues.push(x); return x; });

import { readFile, copyFile, mkdir, access } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { writeFileAtomic } from './atomicWrite.js';
import { blankDocument, checkDocument } from './schema.js';
import { loadMigrations, runMigrations, pendingMigrations } from './migrate.js';
import { systemClock, fileStamp } from '../util/clock.js';
import { ValidationError, NotFoundError } from '../util/errors.js';

async function exists(path) {
  try {
    await access(path);
    return true;
  } catch {
    return false;
  }
}

function serialize(doc) {
  return `${JSON.stringify(doc, null, 2)}\n`;
}

const RAW_NAME = /^[a-z0-9][a-z0-9._-]*$/;

function checkRawName(name) {
  if (!RAW_NAME.test(name) || name.includes('..')) {
    throw new ValidationError(`Invalid raw file name: ${name}`);
  }
  return name;
}

/** Shared queue so updates never interleave. */
function createQueue() {
  let tail = Promise.resolve();
  return (task) => {
    const run = tail.then(task, task);
    tail = run.catch(() => {});
    return run;
  };
}

export async function openFileStore(path, { clock = systemClock(), migrations, create = true } = {}) {
  const file = resolve(path);
  const list = migrations || (await loadMigrations());
  let doc;
  let backupPath = null;
  if (await exists(file)) {
    const text = await readFile(file, 'utf8');
    let parsed;
    try {
      parsed = JSON.parse(text);
    } catch (err) {
      throw new ValidationError(`Store file is not valid JSON: ${file} (${err.message})`);
    }
    checkDocument(parsed, file);
    if (pendingMigrations(parsed, list).length) {
      backupPath = `${file}.bak-${fileStamp(clock.now())}`;
      await copyFile(file, backupPath);
      const { doc: migrated } = runMigrations(parsed, list);
      doc = migrated;
      await writeFileAtomic(file, serialize(doc));
    } else {
      doc = runMigrations(parsed, list).doc;
    }
  } else {
    if (!create) throw new NotFoundError(`Store not found: ${file}. Run "race init" first.`);
    doc = runMigrations(blankDocument(), list).doc;
    await writeFileAtomic(file, serialize(doc));
  }

  const rawDir = join(dirname(file), 'telemetry');
  const enqueue = createQueue();

  return {
    kind: 'file',
    path: file,
    rawDir,
    backupPath,
    read() {
      return structuredClone(doc);
    },
    update(mutator) {
      return enqueue(async () => {
        const draft = structuredClone(doc);
        const result = await mutator(draft);
        checkDocument(draft, file);
        await writeFileAtomic(file, serialize(draft));
        doc = draft;
        return result;
      });
    },
    async writeRaw(name, text) {
      checkRawName(name);
      await mkdir(rawDir, { recursive: true });
      await writeFileAtomic(join(rawDir, name), text);
      return join(rawDir, name);
    },
    async readRaw(name) {
      checkRawName(name);
      try {
        return await readFile(join(rawDir, name), 'utf8');
      } catch (err) {
        if (err.code === 'ENOENT') throw new NotFoundError(`Raw file not found: ${name}`);
        throw err;
      }
    },
  };
}

/** Create an empty store file (used by `race init`). Refuses to overwrite. */
export async function initFileStore(path, options = {}) {
  const file = resolve(path);
  if (await exists(file)) {
    return { created: false, store: await openFileStore(file, options) };
  }
  return { created: true, store: await openFileStore(file, options) };
}
