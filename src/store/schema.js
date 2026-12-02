// Shape of the store document. Each feature owns a top-level collection; new
// features add a collection through their own migration instead of editing
// an existing one, so migrations from different features never collide.

import { ValidationError } from '../util/errors.js';
import { isPlainObject } from '../util/validate.js';

export const STORE_FORMAT = 'race-core-store';

/** A brand-new document before any migration has run. */
export function blankDocument() {
  return { format: STORE_FORMAT, schemaVersion: 0, migrations: [] };
}

/** Basic sanity checks on a document read from disk. */
export function checkDocument(doc, source = 'store') {
  if (!isPlainObject(doc)) {
    throw new ValidationError(`${source} is not a JSON object`);
  }
  if (doc.format !== undefined && doc.format !== STORE_FORMAT) {
    throw new ValidationError(`${source} has format "${doc.format}", expected "${STORE_FORMAT}"`);
  }
  if (doc.migrations !== undefined && !Array.isArray(doc.migrations)) {
    throw new ValidationError(`${source}: "migrations" must be a list`);
  }
  if (doc.schemaVersion !== undefined && !Number.isInteger(doc.schemaVersion)) {
    throw new ValidationError(`${source}: "schemaVersion" must be an integer`);
  }
  for (const [name, value] of Object.entries(doc)) {
    if (['format', 'schemaVersion', 'migrations', 'meta'].includes(name)) continue;
    if (!Array.isArray(value)) {
      throw new ValidationError(`${source}: collection "${name}" must be a list`);
    }
  }
  return doc;
}

/** Collections that exist after every bundled migration has run. */
export const CORE_COLLECTIONS = Object.freeze([
  'leagues',
  'seasons',
  'rounds',
  'sessions',
  'drivers',
  'teams',
  'classes',
  'tracks',
  'entryLists',
  'results',
  'telemetry',
]);

export function collectionNames(doc) {
  return Object.keys(doc).filter((k) => Array.isArray(doc[k]) && k !== 'migrations');
}
