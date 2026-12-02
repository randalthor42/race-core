// Sessions inside a round: practice, qualifying, race. A race has a lap count
// or a duration; results are attached to sessions.

import { Problems, checkEnum, checkInt, isPlainObject } from '../util/validate.js';
import { ValidationError, ConflictError } from '../util/errors.js';
import { uniqueId } from '../entities/ids.js';
import { insert, idSet } from '../entities/collection.js';

export const SESSION_TYPES = Object.freeze(['practice', 'qualifying', 'race']);
const TYPE_ORDER = { practice: 0, qualifying: 1, race: 2 };

export function validateSessionInput(input) {
  if (!isPlainObject(input)) throw new ValidationError('Session must be an object');
  const p = new Problems('session');
  const type = checkEnum(p, input, 'type', SESSION_TYPES);
  const laps = checkInt(p, input, 'laps', { required: false, min: 1, max: 1000 });
  const durationMin = checkInt(p, input, 'durationMin', { required: false, min: 1, max: 1440 });
  if (laps !== undefined && durationMin !== undefined) {
    p.add('laps', 'give laps or durationMin, not both');
  }
  p.throwIfAny();
  return { type, laps: laps ?? null, durationMin: durationMin ?? null };
}

export function createSession(sessions, round, input) {
  const fields = validateSessionInput(input);
  const id = uniqueId(`${round.id}-${fields.type}`, idSet(sessions));
  const session = { id, roundId: round.id, ...fields };
  return { sessions: insert(sessions, session, 'Session'), session };
}

export function sessionsOfRound(sessions, roundId) {
  return sessions
    .filter((s) => s.roundId === roundId)
    .sort((a, b) => TYPE_ORDER[a.type] - TYPE_ORDER[b.type] || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}

/** The race session of a round (first one if a round has several). */
export function raceSessionOf(sessions, roundId) {
  return sessionsOfRound(sessions, roundId).find((s) => s.type === 'race');
}

export function sessionLengthLabel(session) {
  if (session.laps) return `${session.laps} laps`;
  if (session.durationMin) return `${session.durationMin} min`;
  return '';
}

/** Default sessions for a new round. `spec` like "qualifying,race". */
export function parseSessionSpec(spec) {
  if (spec === undefined || spec === null || spec === '') return ['race'];
  const types = String(spec)
    .split(',')
    .map((t) => t.trim().toLowerCase())
    .filter(Boolean);
  for (const t of types) {
    if (!SESSION_TYPES.includes(t)) {
      throw new ValidationError(`Unknown session type "${t}". Use: ${SESSION_TYPES.join(', ')}`);
    }
  }
  if (new Set(types).size !== types.length) {
    throw new ConflictError('Each session type can be listed once per round');
  }
  return types;
}
