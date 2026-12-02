// Laps led: sanity checks and who led the most.

/** Problems with laps-led values: more than laps completed, or more in total than the race had. */
export function checkLapsLed(rows) {
  const problems = [];
  const raceLaps = Math.max(0, ...rows.map((r) => r.lapsCompleted ?? 0));
  let total = 0;
  for (const row of rows) {
    const led = row.lapsLed ?? 0;
    if (led < 0) problems.push({ driverId: row.driverId, reason: 'laps led cannot be negative' });
    if (led > (row.lapsCompleted ?? 0)) {
      problems.push({ driverId: row.driverId, reason: `led ${led} laps but completed only ${row.lapsCompleted ?? 0}` });
    }
    total += Math.max(0, led);
  }
  if (total > raceLaps) {
    problems.push({ driverId: null, reason: `laps led add up to ${total}, more than the ${raceLaps} laps raced` });
  }
  return problems;
}

/** Driver ids that led the most laps (several on a tie); empty when nobody led. */
export function mostLapsLed(rows) {
  const max = Math.max(0, ...rows.map((r) => r.lapsLed ?? 0));
  if (max === 0) return { laps: 0, driverIds: [] };
  return {
    laps: max,
    driverIds: rows.filter((r) => (r.lapsLed ?? 0) === max).map((r) => r.driverId),
  };
}

export function lapsLedShare(rows) {
  const total = rows.reduce((sum, r) => sum + (r.lapsLed ?? 0), 0);
  if (!total) return [];
  return rows
    .filter((r) => (r.lapsLed ?? 0) > 0)
    .map((r) => ({ driverId: r.driverId, lapsLed: r.lapsLed, share: Math.round((r.lapsLed / total) * 1000) / 10 }));
}
