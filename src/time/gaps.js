// Gaps between classified cars: time behind the leader / car ahead, or
// "+N Laps" when a car finished laps down.

import { formatLapTime } from './laptime.js';

/**
 * Gap of `row` behind `ref`. Both need lapsCompleted; totalTimeMs is used when
 * the laps are equal. Returns { laps } when laps down, { ms } when on the same
 * lap, or null when there is not enough data (for example no time recorded).
 */
export function gapBetween(row, ref) {
  if (!row || !ref) return null;
  const lapsDown = (ref.lapsCompleted ?? 0) - (row.lapsCompleted ?? 0);
  if (lapsDown > 0) return { laps: lapsDown };
  if (lapsDown < 0) return null;
  if (!Number.isInteger(row.totalTimeMs) || !Number.isInteger(ref.totalTimeMs)) return null;
  return { ms: Math.max(0, row.totalTimeMs - ref.totalTimeMs) };
}

export function formatGap(gap) {
  if (!gap) return '';
  if (gap.laps !== undefined) return gap.laps === 1 ? '+1 Lap' : `+${gap.laps} Laps`;
  return `+${formatLapTime(gap.ms, { compact: true })}`;
}

/**
 * Adds gapToLeader and interval (gap to the car directly ahead) to rows that
 * are already in finishing order. Rows that are not running at the end
 * (`running === false`) get null gaps; the status column explains them.
 */
export function computeGaps(rows, { isRunning = (r) => r.running !== false } = {}) {
  const leader = rows.find(isRunning);
  let ahead = null;
  return rows.map((row) => {
    if (!isRunning(row)) {
      return { ...row, gapToLeader: null, interval: null };
    }
    const isLeader = row === leader;
    const gapToLeader = isLeader ? null : gapBetween(row, leader);
    const interval = isLeader || !ahead ? null : gapBetween(row, ahead);
    ahead = row;
    return { ...row, gapToLeader, interval };
  });
}

/** Text for a results table: leader shows total time, others their gap. */
export function gapLabel(row, index) {
  if (index === 0 && Number.isInteger(row.totalTimeMs)) return formatLapTime(row.totalTimeMs);
  return formatGap(row.gapToLeader);
}
