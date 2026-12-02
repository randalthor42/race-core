// Seasons belong to a league and fix the points system and the
// classification rule used for every race in them.

import { Problems, checkString, checkInt, isPlainObject, toNumber } from '../util/validate.js';
import { ConflictError, ValidationError } from '../util/errors.js';
import { resolveId, slugify } from '../entities/ids.js';
import { insert, replace, getById, sortBy, idSet } from '../entities/collection.js';

export const SEASON_YEAR_MIN = 1950;
export const SEASON_YEAR_MAX = 2100;

export function validateSeasonInput(input, { partial = false } = {}) {
  if (!isPlainObject(input)) throw new ValidationError('Season must be an object');
  const p = new Problems('season');
  const out = {};
  const leagueId = checkString(p, input, 'leagueId', { required: !partial, max: 64 });
  if (leagueId !== undefined) out.leagueId = leagueId;
  const year = checkInt(p, input, 'year', { required: !partial, min: SEASON_YEAR_MIN, max: SEASON_YEAR_MAX });
  if (year !== undefined) out.year = year;
  const name = checkString(p, input, 'name', { required: false, max: 100 });
  if (name !== undefined) out.name = name;
  const points = checkString(p, input, 'pointsSystem', { required: false, max: 64 });
  if (points !== undefined) out.pointsSystem = points;
  if (input.minLapsPercent !== undefined && input.minLapsPercent !== '') {
    const pct = toNumber(input.minLapsPercent);
    if (Number.isNaN(pct) || pct < 0 || pct > 100) p.add('minLapsPercent', 'must be a number from 0 to 100');
    else out.minLapsPercent = pct;
  }
  p.throwIfAny();
  return out;
}

/**
 * Create a season. `league` is the parent league record (already looked up);
 * `defaults.minLapsPercent` comes from config.
 */
export function createSeason(seasons, input, { league, defaults = {} } = {}) {
  const fields = validateSeasonInput(input);
  if (!league || league.id !== fields.leagueId) {
    throw new ValidationError(`League not given for season: ${fields.leagueId}`);
  }
  const name = fields.name ?? `${league.name} ${fields.year}`;
  const { id, clash } = resolveId(input.id, slugify(`${league.id}-${fields.year}`), idSet(seasons));
  if (clash) throw new ConflictError(`Season already exists: ${id}`, { kind: 'season', id });
  const season = {
    id,
    leagueId: league.id,
    year: fields.year,
    name,
    pointsSystem: fields.pointsSystem ?? league.defaultPointsSystem,
    classification: {
      minLapsPercent: fields.minLapsPercent ?? defaults.minLapsPercent ?? 75,
    },
  };
  return { seasons: insert(seasons, season, 'Season'), season };
}

export function updateSeason(seasons, id, patch) {
  const current = getById(seasons, id, 'Season');
  const fields = validateSeasonInput(patch, { partial: true });
  if (fields.leagueId && fields.leagueId !== current.leagueId) {
    throw new ValidationError('A season cannot move to another league');
  }
  const season = { ...current };
  if (fields.name !== undefined) season.name = fields.name;
  if (fields.year !== undefined) season.year = fields.year;
  if (fields.pointsSystem !== undefined) season.pointsSystem = fields.pointsSystem;
  if (fields.minLapsPercent !== undefined) {
    season.classification = { ...current.classification, minLapsPercent: fields.minLapsPercent };
  }
  return { seasons: replace(seasons, season, 'Season'), season };
}

export function seasonsOfLeague(seasons, leagueId) {
  return sortBy(
    seasons.filter((s) => s.leagueId === leagueId),
    (s) => s.year,
  );
}
