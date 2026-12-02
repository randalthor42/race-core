// Points per race and the list of registered points systems.

import { scoreRace, totalPoints } from '../points/scoring.js';
import { tableLabel } from '../points/systems.js';
import { NotFoundError } from '../util/errors.js';
import { findById } from '../entities/collection.js';
import { seasonOfSession, driverNames } from './resultsService.js';

export function createPointsService(ctx) {
  const { store, statuses } = ctx;

  return {
    listSystems() {
      return ctx.points.list().map((s) => ({ ...s, table: tableLabel(s) }));
    },
    getSystem(id) {
      return ctx.points.get(id);
    },
    /** Points each driver scored in one session, using the season's system. */
    racePoints(sessionId) {
      const doc = store.read();
      const { session, round, season } = seasonOfSession(doc, sessionId);
      const result = findById(doc.results, sessionId);
      if (!result) throw new NotFoundError(`No results for session ${sessionId}`, { sessionId });
      const system = ctx.points.get(season.pointsSystem);
      const names = driverNames(doc, season.id);
      const rows = scoreRace(result.rows, system, { statuses }).map((r) => ({
        ...r,
        name: names.get(r.driverId)?.name ?? r.driverId,
        carNumber: names.get(r.driverId)?.carNumber ?? null,
      }));
      return {
        sessionId,
        sessionType: session.type,
        round: { id: round.id, number: round.number, name: round.name, date: round.date },
        seasonId: season.id,
        pointsSystem: { id: system.id, name: system.name },
        totalAwarded: totalPoints(rows),
        rows,
      };
    },
  };
}
