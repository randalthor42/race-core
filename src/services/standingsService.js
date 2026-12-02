// Season driver standings from every race session that has results.

import { computeDriverStandings, withGaps } from '../standings/drivers.js';
import { scoreRace } from '../points/scoring.js';
import { findById, getById } from '../entities/collection.js';
import { driverNames } from './resultsService.js';
import { sessionsOfRound } from '../league/sessions.js';

export function createStandingsService(ctx) {
  const { store, statuses } = ctx;

  return {
    seasonStandings(seasonId) {
      const doc = store.read();
      const season = getById(doc.seasons, seasonId, 'Season');
      const system = ctx.points.get(season.pointsSystem);
      const rounds = doc.rounds.filter((r) => r.seasonId === seasonId).sort((a, b) => a.number - b.number);
      const races = [];
      for (const round of rounds) {
        for (const session of sessionsOfRound(doc.sessions, round.id)) {
          if (session.type !== 'race') continue;
          const result = findById(doc.results, session.id);
          if (!result) continue;
          races.push({ sessionId: session.id, roundNumber: round.number, rows: scoreRace(result.rows, system, { statuses }) });
        }
      }
      const names = driverNames(doc, seasonId);
      const entryList = findById(doc.entryLists, seasonId);
      const rows = withGaps(
        computeDriverStandings(races, {
          names,
          includeDriverIds: (entryList?.entries || []).map((e) => e.driverId),
        }),
      ).map((r) => ({
        ...r,
        shortName: names.get(r.driverId)?.shortName ?? null,
        team: names.get(r.driverId)?.teamName ?? null,
        carNumber: names.get(r.driverId)?.carNumber ?? null,
      }));
      return {
        seasonId,
        seasonName: season.name,
        pointsSystem: { id: system.id, name: system.name },
        racesCounted: races.length,
        roundsTotal: rounds.length,
        rows,
      };
    },
  };
}
