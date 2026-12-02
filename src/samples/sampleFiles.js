// Everything under samples/ is generated from seeds. This module builds the
// full set of files in memory so the make scripts can write them and the
// check script (and a test) can confirm the checked-in copies still match.

import { generateLeague, loadLeagueInto } from './leagueGenerator.js';
import { generateTelemetry } from './telemetryGenerator.js';
import { createMemoryContext } from '../services/context.js';
import { fixedClock } from '../util/clock.js';
import { toJson } from '../format/json.js';

export const LEAGUE_SEED = 42;
export const TELEMETRY_SEED = 7;

function pad2(n) {
  return String(n).padStart(2, '0');
}

/** League sample files: setup JSON, entry list, one CSV per race, and the loaded store. */
export async function buildLeagueFiles({ seed = LEAGUE_SEED } = {}) {
  const data = generateLeague({ seed });
  const files = new Map();
  const setup = {
    seed,
    league: data.league,
    season: data.season,
    classes: data.classes,
    teams: data.teams,
    tracks: data.tracks,
    drivers: data.drivers,
    rounds: data.rounds,
  };
  files.set('league/setup.json', toJson(setup));
  files.set('league/entry-list.csv', data.entryCsv);
  for (const race of data.races) files.set(`league/results/round-${pad2(race.round)}-race.csv`, race.csv);

  const ctx = await createMemoryContext({ clock: fixedClock('2026-12-02T00:00:00Z') });
  const seasonId = await loadLeagueInto(ctx, data);
  files.set('league/store.json', toJson(ctx.store.read()));
  return { files, data, ctx, seasonId };
}

export function buildTelemetryFiles({ seed = TELEMETRY_SEED } = {}) {
  const gen = generateTelemetry({ seed });
  return { files: new Map([['telemetry-session.csv', gen.csv]]), gen };
}

/** Every file under samples/, keyed by path relative to samples/ with "/" separators. */
export async function buildAllSampleFiles() {
  const league = await buildLeagueFiles();
  const telemetry = buildTelemetryFiles();
  return new Map([...league.files, ...telemetry.files]);
}
