// Positions gained or lost from the grid.

/** Positive = places gained. null when the car did not start or has no grid slot. */
export function positionChange(row) {
  if (!Number.isInteger(row.gridPosition) || !Number.isInteger(row.position)) return null;
  if (row.status === 'dns') return null;
  return row.gridPosition - row.position;
}

export function formatChange(change) {
  if (change === null || change === undefined) return '';
  if (change > 0) return `+${change}`;
  if (change < 0) return `${change}`;
  return '=';
}

/** Biggest gainer and loser among cars that were classified. */
export function movers(rows) {
  let gainer = null;
  let loser = null;
  for (const row of rows) {
    if (!row.classified) continue;
    const change = positionChange(row);
    if (change === null) continue;
    if (change > 0 && (!gainer || change > gainer.change)) gainer = { driverId: row.driverId, change };
    if (change < 0 && (!loser || change < loser.change)) loser = { driverId: row.driverId, change };
  }
  return { gainer, loser };
}
