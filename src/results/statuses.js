// Finish statuses, kept in a registry so new ones can be added without
// touching the classification or points code.
//
//   rank          sort group: 0 = ran in the race, higher ranks go to the back
//   finished      took the chequered flag
//   classifiable  can be classified if the distance rule is met
//   canScore      may score points at all (DSQ/DNS never do)

import { ValidationError, NotFoundError, ConflictError } from '../util/errors.js';
import { isPlainObject, isSlug } from '../util/validate.js';

export const BUILTIN_STATUSES = Object.freeze([
  {
    id: 'finished',
    label: 'Finished',
    short: 'FIN',
    rank: 0,
    finished: true,
    classifiable: true,
    canScore: true,
    aliases: ['fin', 'finish', 'running', 'ok', 'classified', 'chequered'],
  },
  {
    id: 'dnf',
    label: 'Did not finish',
    short: 'DNF',
    rank: 0,
    finished: false,
    classifiable: true,
    canScore: true,
    aliases: ['ret', 'retired', 'out', 'accident', 'did not finish', 'did-not-finish'],
  },
  {
    id: 'nc',
    label: 'Not classified',
    short: 'NC',
    rank: 0,
    finished: false,
    classifiable: false,
    canScore: false,
    aliases: ['not classified', 'not-classified', 'unclassified'],
  },
  {
    id: 'dsq',
    label: 'Disqualified',
    short: 'DSQ',
    rank: 1,
    finished: false,
    classifiable: false,
    canScore: false,
    aliases: ['dq', 'disqualified', 'excluded', 'exc'],
  },
  {
    id: 'dns',
    label: 'Did not start',
    short: 'DNS',
    rank: 2,
    finished: false,
    classifiable: false,
    canScore: false,
    aliases: ['did not start', 'did-not-start', 'non-starter', 'withdrawn'],
  },
]);

/** Statuses that may never score, whatever a points system says. */
export const NEVER_SCORE = Object.freeze(['dsq', 'dns']);

function checkStatusDef(def) {
  if (!isPlainObject(def)) throw new ValidationError('Status definition must be an object');
  const problems = [];
  if (!isSlug(def.id)) problems.push('id must be a lowercase slug');
  if (typeof def.label !== 'string' || !def.label) problems.push('label is required');
  if (typeof def.short !== 'string' || !/^[A-Z]{1,4}$/.test(def.short)) problems.push('short must be 1-4 capital letters');
  if (!Number.isInteger(def.rank) || def.rank < 0) problems.push('rank must be an integer >= 0');
  for (const flag of ['finished', 'classifiable', 'canScore']) {
    if (typeof def[flag] !== 'boolean') problems.push(`${flag} must be true or false`);
  }
  if (def.aliases !== undefined && !Array.isArray(def.aliases)) problems.push('aliases must be a list');
  if (problems.length) {
    throw new ValidationError(`Invalid status "${def.id}": ${problems.join('; ')}`, {
      problems: problems.map((reason) => ({ field: 'status', reason })),
    });
  }
  return Object.freeze({ ...def, aliases: Object.freeze([...(def.aliases || [])]) });
}

function aliasKey(text) {
  return String(text).trim().toLowerCase().replace(/[_\s]+/g, ' ');
}

export function createStatusRegistry(defs = BUILTIN_STATUSES) {
  const byId = new Map();
  const byAlias = new Map();

  const registry = {
    register(def) {
      const status = checkStatusDef(def);
      if (byId.has(status.id)) throw new ConflictError(`Status already registered: ${status.id}`);
      const keys = [status.id, status.short, ...status.aliases].map(aliasKey);
      for (const k of keys) {
        const owner = byAlias.get(k);
        if (owner && owner !== status.id) {
          throw new ConflictError(`Status alias "${k}" already belongs to ${owner}`);
        }
      }
      byId.set(status.id, status);
      for (const k of keys) byAlias.set(k, status.id);
      return status;
    },
    has(id) {
      return byId.has(id);
    },
    get(id) {
      const status = byId.get(id);
      if (!status) throw new NotFoundError(`Unknown status: ${id}`);
      return status;
    },
    /** Map free text from a CSV ("Ret", "DQ", "finished") to a status id, or undefined. */
    resolve(text) {
      if (text === undefined || text === null) return undefined;
      const alias = aliasKey(text);
      if (!alias) return undefined;
      return byAlias.get(alias);
    },
    list() {
      return [...byId.values()].sort((a, b) => a.rank - b.rank || (a.id < b.id ? -1 : 1));
    },
  };
  for (const def of defs) registry.register(def);
  return registry;
}

let defaultRegistry = null;

/** Shared registry with the built-in statuses. */
export function defaultStatuses() {
  if (!defaultRegistry) defaultRegistry = createStatusRegistry();
  return defaultRegistry;
}
