// Session results: import from CSV or JSON rows, store, and show.

import { buildResult, resultView, resultFacts } from '../results/results.js';
import { importResultsCsv } from '../import/resultsCsv.js';
import { getById, findById } from '../entities/collection.js';
import { NotFoundError } from '../util/errors.js';
import { sessionsOfRound } from '../league/sessions.js';

/** Season that a session belongs to (session -> round -> season). */
export function seasonOfSession(doc, sessionId) {
  const session = getById(doc.sessions, sessionId, 'Session');
  const round = getById(doc.rounds, session.roundId, 'Round');
  const season = getById(doc.seasons, round.seasonId, 'Season');
  return { session, round, season };
}

/** Display names for every driver: name, code, team name and car number in the season. */
export function driverNames(doc, seasonId) {
  const entryList = findById(doc.entryLists, seasonId);
  const teams = new Map(doc.teams.map((t) => [t.id, t]));
  const entries = new Map((entryList?.entries || []).map((e) => [e.driverId, e]));
  const names = new Map();
  for (const d of doc.drivers) {
    const e = entries.get(d.id);
    names.set(d.id, {
      name: d.name,
      shortName: d.shortName,
      carNumber: e ? e.carNumber : d.number,
      teamId: e?.teamId ?? null,
      teamName: e?.teamId ? teams.get(e.teamId)?.name ?? e.teamId : null,
      classId: e?.classId ?? null,
    });
  }
  return names;
}

export function createResultsService(ctx) {
  const { store, statuses } = ctx;

  async function save(sessionId, buildRows) {
    return store.update((doc) => {
      const { season } = seasonOfSession(doc, sessionId);
      const { rows, report } = buildRows(doc, season);
      const result = buildResult(sessionId, rows, {
        statuses,
        minLapsPercent: season.classification?.minLapsPercent ?? 75,
        knownDrivers: new Set(doc.drivers.map((d) => d.id)),
      });
      doc.results = [...doc.results.filter((r) => r.id !== sessionId), result];
      return { result, report };
    });
  }

  return {
    /** Import a results CSV for a session; replaces earlier results of that session. */
    async importCsv(sessionId, text, { strict = false, mapping } = {}) {
      return save(sessionId, (doc, season) => {
        const entryList = findById(doc.entryLists, season.id) || null;
        return importResultsCsv(text, { drivers: doc.drivers, entryList }, { strict, mapping, statuses });
      });
    },
    /** Store results given as JSON rows (the shape documented in docs/data-model.md). */
    async setRows(sessionId, rows) {
      return save(sessionId, () => ({ rows, report: null }));
    },
    async deleteResult(sessionId) {
      return store.update((doc) => {
        if (!findById(doc.results, sessionId)) throw new NotFoundError(`No results for session ${sessionId}`);
        doc.results = doc.results.filter((r) => r.id !== sessionId);
        return true;
      });
    },
    getResult(sessionId) {
      const doc = store.read();
      getById(doc.sessions, sessionId, 'Session');
      const result = findById(doc.results, sessionId);
      if (!result) throw new NotFoundError(`No results for session ${sessionId}`, { sessionId });
      return result;
    },
    hasResult(sessionId) {
      return Boolean(findById(store.read().results, sessionId));
    },
    /** Enriched results: rows with names, gaps and markers, plus summary facts. */
    showResult(sessionId) {
      const doc = store.read();
      const { session, round, season } = seasonOfSession(doc, sessionId);
      const result = findById(doc.results, sessionId);
      if (!result) throw new NotFoundError(`No results for session ${sessionId}`, { sessionId });
      return {
        session,
        round: { id: round.id, number: round.number, name: round.name, date: round.date, trackId: round.trackId },
        seasonId: season.id,
        facts: resultFacts(result, { statuses }),
        rows: resultView(result, { statuses, names: driverNames(doc, season.id) }),
      };
    },
    /** Results of every race session of a season, in round order. */
    seasonRaceResults(seasonId) {
      const doc = store.read();
      getById(doc.seasons, seasonId, 'Season');
      const rounds = doc.rounds.filter((r) => r.seasonId === seasonId).sort((a, b) => a.number - b.number);
      const out = [];
      for (const round of rounds) {
        for (const s of sessionsOfRound(doc.sessions, round.id)) {
          if (s.type !== 'race') continue;
          const result = findById(doc.results, s.id);
          if (result) out.push({ round, session: s, result });
        }
      }
      return out;
    },
  };
}
