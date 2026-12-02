// Leagues, seasons, rounds, sessions and entry lists.

import { createLeague, listLeagues, updateLeague } from '../league/leagues.js';
import { createSeason, updateSeason, seasonsOfLeague } from '../league/seasons.js';
import { addRound, roundsOfSeason, updateRound } from '../league/rounds.js';
import { createSession, sessionsOfRound, parseSessionSpec } from '../league/sessions.js';
import { buildCalendar } from '../league/calendar.js';
import { buildEntryList, addEntry, removeEntry, mergeEntries, emptyEntryList } from '../league/entryList.js';
import { importEntryListCsv } from '../import/entryListCsv.js';
import { getById, findById } from '../entities/collection.js';
import { ValidationError } from '../util/errors.js';

export function createLeagueService(ctx) {
  const { store, config } = ctx;

  function checkPointsSystem(id) {
    if (id && ctx.points && !ctx.points.has(id)) {
      throw new ValidationError(`Unknown points system "${id}". Run "race points list" to see them.`, {
        problems: [{ field: 'pointsSystem', reason: `unknown points system ${id}` }],
      });
    }
  }

  function refsOf(doc) {
    return { drivers: doc.drivers, teams: doc.teams, classes: doc.classes };
  }

  const service = {
    async createLeague(input) {
      checkPointsSystem(input?.defaultPointsSystem);
      return store.update((doc) => {
        const { leagues, league } = createLeague(doc.leagues, input);
        checkPointsSystem(league.defaultPointsSystem);
        doc.leagues = leagues;
        return league;
      });
    },
    async updateLeague(id, patch) {
      checkPointsSystem(patch?.defaultPointsSystem);
      return store.update((doc) => {
        const { leagues, league } = updateLeague(doc.leagues, id, patch);
        doc.leagues = leagues;
        return league;
      });
    },
    listLeagues() {
      const doc = store.read();
      return listLeagues(doc.leagues).map((l) => ({
        ...l,
        seasonCount: doc.seasons.filter((s) => s.leagueId === l.id).length,
      }));
    },
    getLeague(id) {
      const doc = store.read();
      const league = getById(doc.leagues, id, 'League');
      return { ...league, seasons: seasonsOfLeague(doc.seasons, id) };
    },

    async createSeason(input) {
      checkPointsSystem(input?.pointsSystem);
      return store.update((doc) => {
        const league = getById(doc.leagues, input?.leagueId, 'League');
        const { seasons, season } = createSeason(doc.seasons, input, {
          league,
          defaults: config.classification,
        });
        checkPointsSystem(season.pointsSystem);
        doc.seasons = seasons;
        return season;
      });
    },
    async updateSeason(id, patch) {
      checkPointsSystem(patch?.pointsSystem);
      return store.update((doc) => {
        const { seasons, season } = updateSeason(doc.seasons, id, patch);
        doc.seasons = seasons;
        return season;
      });
    },
    getSeason(id) {
      const doc = store.read();
      const season = getById(doc.seasons, id, 'Season');
      const rounds = roundsOfSeason(doc.rounds, id).map((r) => ({
        ...r,
        sessions: sessionsOfRound(doc.sessions, r.id),
      }));
      const entryList = findById(doc.entryLists, id) || emptyEntryList(id);
      return { ...season, rounds, entryCount: entryList.entries.length };
    },
    listSeasons(leagueId) {
      const doc = store.read();
      if (leagueId) getById(doc.leagues, leagueId, 'League');
      return leagueId ? seasonsOfLeague(doc.seasons, leagueId) : doc.seasons.slice();
    },

    /**
     * Add a round with its sessions. input: { trackId, date, number?, name?,
     * sessions?: "qualifying,race", raceLaps?, raceDurationMin? }
     */
    async addRound(seasonId, input = {}) {
      const types = parseSessionSpec(input.sessions);
      return store.update((doc) => {
        const season = getById(doc.seasons, seasonId, 'Season');
        const track = getById(doc.tracks, input.trackId, 'Track');
        const { rounds, round } = addRound(doc.rounds, season, input, { track });
        let sessions = doc.sessions;
        const created = [];
        for (const type of types) {
          const spec = { type };
          if (type === 'race') {
            if (input.raceLaps !== undefined && input.raceLaps !== '') spec.laps = input.raceLaps;
            if (input.raceDurationMin !== undefined && input.raceDurationMin !== '') spec.durationMin = input.raceDurationMin;
          }
          const res = createSession(sessions, round, spec);
          sessions = res.sessions;
          created.push(res.session);
        }
        doc.rounds = rounds;
        doc.sessions = sessions;
        return { ...round, sessions: created };
      });
    },
    async updateRound(id, patch) {
      return store.update((doc) => {
        if (patch?.trackId) getById(doc.tracks, patch.trackId, 'Track');
        const { rounds, round } = updateRound(doc.rounds, id, patch);
        doc.rounds = rounds;
        return round;
      });
    },
    async addSession(roundId, input) {
      return store.update((doc) => {
        const round = getById(doc.rounds, roundId, 'Round');
        const { sessions, session } = createSession(doc.sessions, round, input);
        doc.sessions = sessions;
        return session;
      });
    },
    listRounds(seasonId) {
      const doc = store.read();
      const season = getById(doc.seasons, seasonId, 'Season');
      const rounds = roundsOfSeason(doc.rounds, seasonId);
      const calendar = buildCalendar(rounds, { season, tracks: doc.tracks });
      const resultIds = new Set(doc.results.map((r) => r.sessionId));
      calendar.rounds = calendar.rounds.map((r) => {
        const sessions = sessionsOfRound(doc.sessions, r.id);
        return {
          ...r,
          sessions: sessions.map((s) => ({ id: s.id, type: s.type, hasResults: resultIds.has(s.id) })),
        };
      });
      return calendar;
    },
    getRound(id) {
      const doc = store.read();
      const round = getById(doc.rounds, id, 'Round');
      return { ...round, sessions: sessionsOfRound(doc.sessions, id) };
    },
    getSession(id) {
      return getById(store.read().sessions, id, 'Session');
    },

    getEntryList(seasonId) {
      const doc = store.read();
      getById(doc.seasons, seasonId, 'Season');
      return findById(doc.entryLists, seasonId) || emptyEntryList(seasonId);
    },
    async setEntryList(seasonId, entries) {
      return store.update((doc) => {
        getById(doc.seasons, seasonId, 'Season');
        const list = buildEntryList(seasonId, entries, refsOf(doc));
        doc.entryLists = [...doc.entryLists.filter((l) => l.id !== seasonId), list];
        return list;
      });
    },
    async addEntry(seasonId, input) {
      return store.update((doc) => {
        getById(doc.seasons, seasonId, 'Season');
        const current = findById(doc.entryLists, seasonId) || emptyEntryList(seasonId);
        const list = addEntry(current, input, refsOf(doc));
        doc.entryLists = [...doc.entryLists.filter((l) => l.id !== seasonId), list];
        return list;
      });
    },
    async removeEntry(seasonId, driverId) {
      return store.update((doc) => {
        const current = findById(doc.entryLists, seasonId) || emptyEntryList(seasonId);
        const list = removeEntry(current, driverId);
        doc.entryLists = [...doc.entryLists.filter((l) => l.id !== seasonId), list];
        return list;
      });
    },
    /** Import an entry-list CSV. Replaces the list unless `append` is set. */
    async importEntryListCsv(seasonId, text, { strict = false, append = false, mapping } = {}) {
      return store.update((doc) => {
        getById(doc.seasons, seasonId, 'Season');
        const { entries, report } = importEntryListCsv(text, refsOf(doc), { strict, mapping });
        const fresh = buildEntryList(seasonId, entries, refsOf(doc));
        const current = findById(doc.entryLists, seasonId) || emptyEntryList(seasonId);
        const list = append ? mergeEntries(current, fresh.entries) : fresh;
        doc.entryLists = [...doc.entryLists.filter((l) => l.id !== seasonId), list];
        return { entryList: list, report };
      });
    },
  };
  return service;
}
