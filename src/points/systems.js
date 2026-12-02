// Points systems: a finishing-position table plus which statuses may score.
//
//   {
//     "id": "f1-2010",
//     "name": "Top-10 table 25-18-15",
//     "positions": [25, 18, 15, 12, 10, 8, 6, 4, 2, 1],
//     "scoringStatuses": ["finished", "dnf"],
//     "requireClassified": true,
//     "beyondTable": 0            // optional: points for places past the table
//   }
//
// DSQ and DNS never score, whatever the file says.

import { ValidationError } from '../util/errors.js';
import { isPlainObject, isSlug } from '../util/validate.js';
import { defaultStatuses, NEVER_SCORE } from '../results/statuses.js';

export const MAX_TABLE_LENGTH = 100;

export function validatePointsSystem(def, { statuses = defaultStatuses(), source = 'points system' } = {}) {
  if (!isPlainObject(def)) throw new ValidationError(`${source} must be a JSON object`);
  const problems = [];
  const add = (field, reason) => problems.push({ field, reason });

  if (!isSlug(def.id)) add('id', 'must be a lowercase slug like "simple-top10"');
  if (typeof def.name !== 'string' || !def.name.trim()) add('name', 'is required');
  if (def.description !== undefined && typeof def.description !== 'string') add('description', 'must be text');

  if (!Array.isArray(def.positions) || def.positions.length === 0) {
    add('positions', 'must be a non-empty list of points');
  } else if (def.positions.length > MAX_TABLE_LENGTH) {
    add('positions', `can have at most ${MAX_TABLE_LENGTH} places`);
  } else {
    def.positions.forEach((p, i) => {
      if (!Number.isInteger(p) || p < 0) add(`positions[${i}]`, 'must be a whole number >= 0');
      else if (i > 0 && Number.isInteger(def.positions[i - 1]) && p > def.positions[i - 1]) {
        add(`positions[${i}]`, 'must not be more than the place before it');
      }
    });
  }

  const beyond = def.beyondTable ?? 0;
  if (!Number.isInteger(beyond) || beyond < 0) add('beyondTable', 'must be a whole number >= 0');
  else if (Array.isArray(def.positions) && def.positions.length && beyond > def.positions[def.positions.length - 1]) {
    add('beyondTable', 'must not be more than the last place in the table');
  }

  if (!Array.isArray(def.scoringStatuses) || def.scoringStatuses.length === 0) {
    add('scoringStatuses', 'must list at least one status');
  } else {
    for (const s of def.scoringStatuses) {
      if (!statuses.has(s)) add('scoringStatuses', `unknown status "${s}"`);
      else if (NEVER_SCORE.includes(s) || statuses.get(s).rank !== 0) {
        add('scoringStatuses', `status "${s}" can never score`);
      }
    }
    if (new Set(def.scoringStatuses).size !== def.scoringStatuses.length) add('scoringStatuses', 'lists a status twice');
  }
  if (typeof def.requireClassified !== 'boolean') add('requireClassified', 'must be true or false');

  if (problems.length) {
    throw new ValidationError(`Invalid ${source}: ${problems.map((p) => `${p.field}: ${p.reason}`).join('; ')}`, {
      problems,
    });
  }
  return Object.freeze({
    id: def.id,
    name: def.name.trim(),
    description: def.description ?? '',
    positions: Object.freeze([...def.positions]),
    scoringStatuses: Object.freeze([...def.scoringStatuses]),
    requireClassified: def.requireClassified,
    beyondTable: beyond,
  });
}

/** Points for a 1-based place in the table. */
export function pointsForPlace(system, place) {
  if (!Number.isInteger(place) || place < 1) return 0;
  if (place <= system.positions.length) return system.positions[place - 1];
  return system.beyondTable;
}

/** Short text like "25-18-15-12-10-8-6-4-2-1". */
export function tableLabel(system, { max = 10 } = {}) {
  const shown = system.positions.slice(0, max).join('-');
  return system.positions.length > max ? `${shown}-…` : shown;
}
