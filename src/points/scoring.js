// Points for one race from a classified result and a points system.
//
// The table place is the car's place among the cars that can score: for a
// system with requireClassified, only classified cars count (so a DNF that is
// not classified does not push anyone down); otherwise every car that ran.

import { defaultStatuses, NEVER_SCORE } from '../results/statuses.js';
import { pointsForPlace } from './systems.js';

export const REASONS = Object.freeze({
  SCORED: 'scored',
  OUTSIDE_TABLE: 'outside-table',
  NOT_CLASSIFIED: 'not-classified',
  STATUS: 'status-does-not-score',
});

/**
 * rows: classified result rows (position order, with `classified`).
 * Returns one entry per row: { driverId, position, place, status, classified, points, reason }.
 */
export function scoreRace(rows, system, { statuses = defaultStatuses() } = {}) {
  const ordered = rows.slice().sort((a, b) => a.position - b.position);
  let place = 0;
  return ordered.map((row) => {
    const status = statuses.get(row.status);
    const base = {
      driverId: row.driverId,
      position: row.position,
      place: null,
      status: row.status,
      classified: Boolean(row.classified),
      points: 0,
      reason: REASONS.SCORED,
    };
    // DSQ/DNS (and any status ranked behind the field) never take a place.
    if (NEVER_SCORE.includes(row.status) || status.rank !== 0) {
      return { ...base, reason: REASONS.STATUS };
    }
    if (system.requireClassified && !row.classified) {
      return { ...base, reason: REASONS.NOT_CLASSIFIED };
    }
    place += 1;
    if (!system.scoringStatuses.includes(row.status)) {
      return { ...base, place, reason: REASONS.STATUS };
    }
    const points = pointsForPlace(system, place);
    return {
      ...base,
      place,
      points,
      reason: place <= system.positions.length || points > 0 ? REASONS.SCORED : REASONS.OUTSIDE_TABLE,
    };
  });
}

export function totalPoints(scored) {
  return scored.reduce((sum, r) => sum + r.points, 0);
}

export function describeReason(reason) {
  switch (reason) {
    case REASONS.SCORED:
      return '';
    case REASONS.OUTSIDE_TABLE:
      return 'outside the points';
    case REASONS.NOT_CLASSIFIED:
      return 'not classified';
    case REASONS.STATUS:
      return 'status does not score';
    default:
      return reason;
  }
}
