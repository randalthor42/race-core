// Fastest lap of a race. Ties go to the driver who set the time first; we
// do not know that from a results sheet, so the better finishing position wins.

export function fastestLap(rows, { classifiedOnly = false } = {}) {
  let best = null;
  for (const row of rows) {
    if (!Number.isInteger(row.bestLapMs) || row.bestLapMs <= 0) continue;
    if (row.status === 'dns') continue;
    if (classifiedOnly && !row.classified) continue;
    if (
      !best ||
      row.bestLapMs < best.bestLapMs ||
      (row.bestLapMs === best.bestLapMs && (row.position ?? Infinity) < (best.position ?? Infinity))
    ) {
      best = { driverId: row.driverId, bestLapMs: row.bestLapMs, position: row.position ?? null };
    }
  }
  return best;
}

/** Each row's best lap compared to the race's fastest lap (ms slower). */
export function deltaToFastest(rows) {
  const fl = fastestLap(rows);
  return rows.map((row) => ({
    driverId: row.driverId,
    deltaMs: fl && Number.isInteger(row.bestLapMs) ? row.bestLapMs - fl.bestLapMs : null,
  }));
}
