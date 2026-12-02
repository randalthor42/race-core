// Session results: validate raw rows, classify them and build the stored
// result record plus the enriched view shown by `race results show`.

import { Problems, isPlainObject, toInt } from '../util/validate.js';
import { ValidationError } from '../util/errors.js';
import { defaultStatuses } from './statuses.js';
import { classify, classificationSummary } from './classify.js';
import { fastestLap } from './fastestLap.js';
import { mostLapsLed, checkLapsLed } from './lapsLed.js';
import { positionChange, movers } from './positions.js';
import { computeGaps } from '../time/gaps.js';
import { parseOptionalLapTime } from '../time/laptime.js';

export const RESULT_FIELDS = Object.freeze([
  'driverId',
  'status',
  'lapsCompleted',
  'totalTimeMs',
  'bestLapMs',
  'lapsLed',
  'gridPosition',
]);

function intOrNull(problems, where, field, value, { min = 0, max = Infinity } = {}) {
  if (value === undefined || value === null || value === '') return null;
  const n = toInt(value);
  if (Number.isNaN(n) || n < min || n > max) {
    problems.add(`${where}${field}`, `must be a whole number from ${min}${max === Infinity ? ' up' : ` to ${max}`}`);
    return null;
  }
  return n;
}

function timeOrNull(problems, where, field, value) {
  if (typeof value === 'number') return intOrNull(problems, where, field, value, { min: 0 });
  try {
    return parseOptionalLapTime(value);
  } catch (err) {
    problems.add(`${where}${field}`, err.details?.reason || err.message);
    return null;
  }
}

/**
 * Normalise one raw row ({ driverId, status, lapsCompleted, totalTimeMs|totalTime,
 * bestLapMs|bestLap, lapsLed, gridPosition }). Problems are added to `problems`.
 */
export function normaliseRow(input, { statuses = defaultStatuses(), problems, where = '' }) {
  if (!isPlainObject(input)) {
    problems.add(`${where}row`, 'must be an object');
    return null;
  }
  const row = {};
  if (!input.driverId || typeof input.driverId !== 'string') problems.add(`${where}driverId`, 'is required');
  else row.driverId = input.driverId;
  const statusText = input.status === undefined || input.status === '' ? 'finished' : input.status;
  const status = statuses.resolve(statusText);
  if (!status) problems.add(`${where}status`, `unknown status "${statusText}"`);
  else row.status = status;
  row.lapsCompleted = intOrNull(problems, where, 'lapsCompleted', input.lapsCompleted, { max: 10000 }) ?? 0;
  row.totalTimeMs = timeOrNull(problems, where, 'totalTimeMs', input.totalTimeMs ?? input.totalTime);
  row.bestLapMs = timeOrNull(problems, where, 'bestLapMs', input.bestLapMs ?? input.bestLap);
  row.lapsLed = intOrNull(problems, where, 'lapsLed', input.lapsLed, { max: 10000 }) ?? 0;
  row.gridPosition = intOrNull(problems, where, 'gridPosition', input.gridPosition, { min: 1, max: 999 });
  if (row.status === 'finished' && row.lapsCompleted === 0) {
    problems.add(`${where}lapsCompleted`, 'a finisher must have completed at least one lap');
  }
  if (row.status === 'dns' && row.lapsCompleted > 0) {
    problems.add(`${where}lapsCompleted`, 'a non-starter cannot have completed laps');
  }
  if (row.bestLapMs !== null && row.totalTimeMs !== null && row.bestLapMs > row.totalTimeMs) {
    problems.add(`${where}bestLapMs`, 'best lap is longer than the total race time');
  }
  return row;
}

/**
 * Validate, classify and package rows into a result record for a session.
 * knownDrivers: Set of driver ids that may appear.
 */
export function buildResult(sessionId, rawRows, { statuses = defaultStatuses(), minLapsPercent = 75, knownDrivers } = {}) {
  if (!Array.isArray(rawRows) || rawRows.length === 0) {
    throw new ValidationError('A result needs at least one row');
  }
  const problems = new Problems('result');
  const rows = rawRows.map((r, i) => normaliseRow(r, { statuses, problems, where: `rows[${i}].` }));
  const seen = new Set();
  rows.forEach((row, i) => {
    if (!row?.driverId) return;
    if (seen.has(row.driverId)) problems.add(`rows[${i}].driverId`, `driver ${row.driverId} appears twice`);
    seen.add(row.driverId);
    if (knownDrivers && !knownDrivers.has(row.driverId)) {
      problems.add(`rows[${i}].driverId`, `unknown driver ${row.driverId}`);
    }
  });
  const grids = new Map();
  rows.forEach((row, i) => {
    if (row?.gridPosition === null || row?.gridPosition === undefined) return;
    if (grids.has(row.gridPosition)) problems.add(`rows[${i}].gridPosition`, `grid slot ${row.gridPosition} is used twice`);
    grids.set(row.gridPosition, i);
  });
  problems.throwIfAny();
  for (const p of checkLapsLed(rows)) problems.add(p.driverId ? `lapsLed(${p.driverId})` : 'lapsLed', p.reason);
  problems.throwIfAny();

  const classified = classify(rows, { statuses, minLapsPercent });
  return {
    id: sessionId,
    sessionId,
    minLapsPercent,
    rows: classified,
  };
}

/** Extra facts about a stored result: winner, fastest lap, most laps led, movers. */
export function resultFacts(result, { statuses = defaultStatuses() } = {}) {
  return {
    ...classificationSummary(result.rows, { minLapsPercent: result.minLapsPercent, statuses }),
    fastestLap: fastestLap(result.rows),
    mostLapsLed: mostLapsLed(result.rows),
    ...movers(result.rows),
  };
}

/**
 * Rows ready for display: gaps, position change and a fastest-lap marker.
 * names: Map driverId -> { name, shortName, teamName, carNumber }
 */
export function resultView(result, { statuses = defaultStatuses(), names = new Map() } = {}) {
  const fl = fastestLap(result.rows);
  const withGaps = computeGaps(result.rows, { isRunning: (r) => statuses.get(r.status).finished });
  return withGaps.map((row) => {
    const who = names.get(row.driverId) || {};
    return {
      position: row.position,
      classified: row.classified,
      driverId: row.driverId,
      name: who.name ?? row.driverId,
      shortName: who.shortName ?? null,
      carNumber: who.carNumber ?? null,
      team: who.teamName ?? null,
      status: row.status,
      statusShort: statuses.get(row.status).short,
      lapsCompleted: row.lapsCompleted,
      totalTimeMs: row.totalTimeMs,
      gapToLeader: row.gapToLeader,
      interval: row.interval,
      bestLapMs: row.bestLapMs,
      fastestLap: Boolean(fl && fl.driverId === row.driverId),
      lapsLed: row.lapsLed,
      gridPosition: row.gridPosition,
      positionChange: positionChange(row),
    };
  });
}
