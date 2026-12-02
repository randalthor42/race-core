// Race classification.
//
// Order: cars that took part (finished, DNF, NC) by laps completed desc, then
// finishers ahead of non-finishers on the same lap, then total time asc,
// then grid position. DSQ and DNS go last (in that order, by status rank).
//
// Classified-distance rule: a car is classified only when its status allows it
// and it completed at least minLapsPercent of the winner's laps (rounded up).

import { defaultStatuses } from './statuses.js';

function cmpNullableAsc(a, b) {
  const an = a === null || a === undefined;
  const bn = b === null || b === undefined;
  if (an && bn) return 0;
  if (an) return 1;
  if (bn) return -1;
  return a - b;
}

export function compareRows(a, b, statuses = defaultStatuses()) {
  const sa = statuses.get(a.status);
  const sb = statuses.get(b.status);
  if (sa.rank !== sb.rank) return sa.rank - sb.rank;
  if (sa.rank === 0) {
    const laps = (b.lapsCompleted ?? 0) - (a.lapsCompleted ?? 0);
    if (laps !== 0) return laps;
    if (sa.finished !== sb.finished) return sa.finished ? -1 : 1;
    const time = cmpNullableAsc(a.totalTimeMs, b.totalTimeMs);
    if (time !== 0) return time;
  }
  const grid = cmpNullableAsc(a.gridPosition, b.gridPosition);
  if (grid !== 0) return grid;
  return a.driverId < b.driverId ? -1 : a.driverId > b.driverId ? 1 : 0;
}

/** Laps needed to be classified given the winner's laps and the percentage. */
export function requiredLaps(winnerLaps, minLapsPercent) {
  if (!winnerLaps) return 0;
  return Math.max(0, Math.ceil((winnerLaps * minLapsPercent) / 100 - 1e-9));
}

/**
 * Sort and classify result rows. Returns new rows with `position` (finishing
 * order, 1..n for every row) and `classified`; non-classified rows also get
 * `notClassifiedReason` ('status' or 'distance').
 */
export function classify(rows, { statuses = defaultStatuses(), minLapsPercent = 75 } = {}) {
  const sorted = rows.slice().sort((a, b) => compareRows(a, b, statuses));
  const finishers = sorted.filter((r) => statuses.get(r.status).finished);
  const reference = finishers.length ? finishers : sorted.filter((r) => statuses.get(r.status).rank === 0);
  const winnerLaps = reference.length ? Math.max(...reference.map((r) => r.lapsCompleted ?? 0)) : 0;
  const needed = requiredLaps(winnerLaps, minLapsPercent);

  return sorted.map((row, i) => {
    const status = statuses.get(row.status);
    const out = { ...row, position: i + 1 };
    if (!status.classifiable) {
      out.classified = false;
      out.notClassifiedReason = 'status';
    } else if ((row.lapsCompleted ?? 0) < needed) {
      out.classified = false;
      out.notClassifiedReason = 'distance';
    } else {
      out.classified = true;
      delete out.notClassifiedReason;
    }
    return out;
  });
}

export function classificationSummary(classifiedRows, { minLapsPercent = 75, statuses = defaultStatuses() } = {}) {
  const finishers = classifiedRows.filter((r) => statuses.get(r.status).finished);
  const winner = classifiedRows.find((r) => r.classified) || null;
  const winnerLaps = finishers.length ? Math.max(...finishers.map((r) => r.lapsCompleted ?? 0)) : winner?.lapsCompleted ?? 0;
  return {
    starters: classifiedRows.filter((r) => r.status !== 'dns').length,
    finishers: finishers.length,
    classified: classifiedRows.filter((r) => r.classified).length,
    winnerDriverId: winner ? winner.driverId : null,
    winnerLaps,
    requiredLaps: requiredLaps(winnerLaps, minLapsPercent),
  };
}
