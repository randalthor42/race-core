// Rounds: one event of a season at a track on a date. Round numbers are
// unique within a season; ids are "<season>-r<number>".

import { Problems, checkString, checkInt, checkDate, isPlainObject } from '../util/validate.js';
import { ConflictError, ValidationError } from '../util/errors.js';
import { insert, replace, getById } from '../entities/collection.js';

export function validateRoundInput(input, { partial = false } = {}) {
  if (!isPlainObject(input)) throw new ValidationError('Round must be an object');
  const p = new Problems('round');
  const out = {};
  const trackId = checkString(p, input, 'trackId', { required: !partial, max: 64 });
  if (trackId !== undefined) out.trackId = trackId;
  const date = checkDate(p, input, 'date', { required: !partial });
  if (date !== undefined) out.date = date;
  const number = checkInt(p, input, 'number', { required: false, min: 1, max: 99 });
  if (number !== undefined) out.number = number;
  const name = checkString(p, input, 'name', { required: false, max: 100 });
  if (name !== undefined) out.name = name;
  p.throwIfAny();
  return out;
}

export function roundsOfSeason(rounds, seasonId) {
  return rounds.filter((r) => r.seasonId === seasonId).sort((a, b) => a.number - b.number);
}

export function nextRoundNumber(rounds, seasonId) {
  const numbers = roundsOfSeason(rounds, seasonId).map((r) => r.number);
  return numbers.length ? Math.max(...numbers) + 1 : 1;
}

/**
 * Add a round to a season. `track` is the looked-up track record so the
 * default name can use it.
 */
export function addRound(rounds, season, input, { track } = {}) {
  const fields = validateRoundInput(input);
  if (!track || track.id !== fields.trackId) {
    throw new ValidationError(`Track not given for round: ${fields.trackId}`);
  }
  const number = fields.number ?? nextRoundNumber(rounds, season.id);
  if (roundsOfSeason(rounds, season.id).some((r) => r.number === number)) {
    throw new ConflictError(`Round ${number} already exists in ${season.id}`, { field: 'number', number });
  }
  const round = {
    id: `${season.id}-r${number}`,
    seasonId: season.id,
    number,
    name: fields.name ?? track.name,
    trackId: track.id,
    date: fields.date,
  };
  return { rounds: insert(rounds, round, 'Round'), round };
}

export function updateRound(rounds, id, patch) {
  const current = getById(rounds, id, 'Round');
  const fields = validateRoundInput(patch, { partial: true });
  if (fields.number !== undefined && fields.number !== current.number) {
    throw new ValidationError('Round numbers cannot be changed; the id depends on them');
  }
  const round = { ...current, ...fields };
  return { rounds: replace(rounds, round, 'Round'), round };
}
