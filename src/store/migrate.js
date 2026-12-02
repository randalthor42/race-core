// Migration runner. Migrations live in src/store/migrations/, one file per
// feature, named "<date>-<feature>.js". They run in file-name order and each
// id is recorded in doc.migrations so it never runs twice.

import { readdir } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { ValidationError } from '../util/errors.js';

export const MIGRATIONS_DIR = join(dirname(fileURLToPath(import.meta.url)), 'migrations');

const FILE_PATTERN = /^\d{4}-\d{2}-\d{2}-[a-z0-9-]+\.js$/;

export function checkMigration(mod, file = '?') {
  if (!mod || typeof mod.id !== 'string' || !mod.id) {
    throw new ValidationError(`Migration ${file} has no id`);
  }
  if (typeof mod.up !== 'function') {
    throw new ValidationError(`Migration ${mod.id} has no up() function`);
  }
  return { id: mod.id, description: mod.description || '', up: mod.up };
}

export async function loadMigrations(dir = MIGRATIONS_DIR) {
  const files = (await readdir(dir)).filter((f) => FILE_PATTERN.test(f)).sort();
  const list = [];
  for (const file of files) {
    const mod = await import(pathToFileURL(join(dir, file)).href);
    const migration = checkMigration(mod, file);
    if (`${migration.id}.js` !== file) {
      throw new ValidationError(`Migration id "${migration.id}" does not match its file name ${file}`);
    }
    list.push(migration);
  }
  const seen = new Set();
  for (const m of list) {
    if (seen.has(m.id)) throw new ValidationError(`Duplicate migration id ${m.id}`);
    seen.add(m.id);
  }
  return list;
}

/** Ids of migrations that have not been applied to `doc` yet, in order. */
export function pendingMigrations(doc, migrations) {
  const done = new Set(doc.migrations || []);
  return migrations.filter((m) => !done.has(m.id));
}

/**
 * Apply every pending migration to a copy of `doc`.
 * Returns { doc, applied } where applied lists the ids that ran.
 */
export function runMigrations(doc, migrations) {
  const known = new Set(migrations.map((m) => m.id));
  for (const done of doc.migrations || []) {
    if (!known.has(done)) {
      throw new ValidationError(
        `Store was written by a newer race-core: unknown migration "${done}". Upgrade race-core before opening it.`,
      );
    }
  }
  let current = structuredClone(doc);
  current.migrations = Array.isArray(current.migrations) ? current.migrations : [];
  const applied = [];
  for (const m of pendingMigrations(current, migrations)) {
    const result = m.up(current);
    current = result && typeof result === 'object' ? result : current;
    current.migrations = [...current.migrations, m.id];
    applied.push(m.id);
  }
  current.schemaVersion = current.migrations.length;
  return { doc: current, applied };
}
