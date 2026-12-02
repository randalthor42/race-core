// Simple driver season table: points, then wins, then name. Nothing is
// configurable on purpose; countback tie-breaks are on the roadmap.

function emptyLine(driverId, name) {
  return {
    driverId,
    name,
    points: 0,
    wins: 0,
    podiums: 0,
    starts: 0,
    dnfs: 0,
    bestFinish: null,
    races: 0,
  };
}

/**
 * races: [{ sessionId, rows: scored rows from scoreRace() }] in round order.
 * names: Map driverId -> { name } used for display and the name tie-break.
 * includeDriverIds: drivers listed even with no results (the entry list).
 */
export function computeDriverStandings(races, { names = new Map(), includeDriverIds = [] } = {}) {
  const lines = new Map();
  const line = (id) => {
    if (!lines.has(id)) lines.set(id, emptyLine(id, names.get(id)?.name ?? id));
    return lines.get(id);
  };
  for (const id of includeDriverIds) line(id);

  for (const race of races) {
    let classifiedPlace = 0;
    const ordered = race.rows.slice().sort((a, b) => a.position - b.position);
    for (const row of ordered) {
      const l = line(row.driverId);
      l.races += 1;
      l.points += row.points;
      if (row.status !== 'dns') l.starts += 1;
      if (row.status === 'dnf') l.dnfs += 1;
      if (row.classified) {
        classifiedPlace += 1;
        if (classifiedPlace === 1) l.wins += 1;
        if (classifiedPlace <= 3) l.podiums += 1;
        if (l.bestFinish === null || classifiedPlace < l.bestFinish) l.bestFinish = classifiedPlace;
      }
    }
  }

  const sorted = [...lines.values()].sort(compareStandings);
  return sorted.map((l, i) => ({ position: i + 1, ...l }));
}

export function compareStandings(a, b) {
  if (b.points !== a.points) return b.points - a.points;
  if (b.wins !== a.wins) return b.wins - a.wins;
  const byName = a.name.localeCompare(b.name, 'en', { sensitivity: 'base' });
  if (byName !== 0) return byName;
  return a.driverId < b.driverId ? -1 : a.driverId > b.driverId ? 1 : 0;
}

/** Gap in points to the leader and to the driver ahead. */
export function withGaps(standings) {
  const leader = standings[0];
  return standings.map((row, i) => ({
    ...row,
    behindLeader: leader ? leader.points - row.points : 0,
    behindNext: i === 0 ? 0 : standings[i - 1].points - row.points,
  }));
}
