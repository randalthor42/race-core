// Leagues: the top level. A league has seasons; its default points system is
// copied into each new season unless the season names its own.

import { Problems, checkString, isPlainObject } from '../util/validate.js';
import { ConflictError, ValidationError } from '../util/errors.js';
import { resolveId } from '../entities/ids.js';
import { insert, replace, getById, sortBy, idSet } from '../entities/collection.js';

export const DEFAULT_POINTS_SYSTEM = 'f1-2010';

export function validateLeagueInput(input, { partial = false } = {}) {
  if (!isPlainObject(input)) throw new ValidationError('League must be an object');
  const p = new Problems('league');
  const out = {};
  const name = checkString(p, input, 'name', { required: !partial, max: 100 });
  if (name !== undefined) out.name = name;
  const points = checkString(p, input, 'defaultPointsSystem', { required: false, max: 64 });
  if (points !== undefined) out.defaultPointsSystem = points;
  p.throwIfAny();
  return out;
}

export function createLeague(leagues, input) {
  const fields = validateLeagueInput(input);
  const { id, clash } = resolveId(input.id, fields.name, idSet(leagues));
  if (clash) throw new ConflictError(`League already exists: ${id}`, { kind: 'league', id });
  const league = {
    id,
    name: fields.name,
    defaultPointsSystem: fields.defaultPointsSystem ?? DEFAULT_POINTS_SYSTEM,
  };
  return { leagues: insert(leagues, league, 'League'), league };
}

export function updateLeague(leagues, id, patch) {
  const current = getById(leagues, id, 'League');
  const league = { ...current, ...validateLeagueInput(patch, { partial: true }) };
  return { leagues: replace(leagues, league, 'League'), league };
}

export function listLeagues(leagues) {
  return sortBy(leagues, (l) => l.name.toLowerCase());
}
