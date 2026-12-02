// In-memory store with the same interface as the file store. Used by tests,
// the demo script and anywhere persistence is not wanted.

import { blankDocument, checkDocument } from './schema.js';
import { runMigrations } from './migrate.js';
import { NotFoundError, ValidationError } from '../util/errors.js';

export function createMemoryStore({ migrations, initial } = {}) {
  if (!migrations) throw new ValidationError('createMemoryStore needs the migration list');
  let doc = runMigrations(initial ? checkDocument(structuredClone(initial)) : blankDocument(), migrations).doc;
  const raw = new Map();
  let tail = Promise.resolve();

  return {
    kind: 'memory',
    path: null,
    rawDir: null,
    backupPath: null,
    read() {
      return structuredClone(doc);
    },
    update(mutator) {
      const run = tail.then(async () => {
        const draft = structuredClone(doc);
        const result = await mutator(draft);
        checkDocument(draft);
        doc = draft;
        return result;
      });
      tail = run.catch(() => {});
      return run;
    },
    async writeRaw(name, text) {
      raw.set(name, text);
      return `memory:${name}`;
    },
    async readRaw(name) {
      if (!raw.has(name)) throw new NotFoundError(`Raw file not found: ${name}`);
      return raw.get(name);
    },
  };
}
