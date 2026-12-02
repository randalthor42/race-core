// End-to-end demo on generated data, in memory (nothing is written).
//
//   node scripts/demo.js
//
// Loads the seeded sample league through the services, then prints round 1
// results, the points of that race, the season standings and a telemetry
// session summary.

import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildLeagueFiles, buildTelemetryFiles } from '../src/samples/sampleFiles.js';
import { renderTable, renderDetails } from '../src/format/table.js';
import { RESULT_COLUMNS, resultTableRows } from '../src/cli/commands/results.js';
import { STANDINGS_COLUMNS } from '../src/cli/commands/standings.js';
import { summaryPairs } from '../src/cli/commands/telemetry.js';

export async function runDemo(write = (t) => process.stdout.write(t)) {
  const { ctx, seasonId } = await buildLeagueFiles();
  const s = ctx.services;

  const firstRace = `${seasonId}-r1-race`;
  const view = s.results.showResult(firstRace);
  write(`== ${view.round.name}, round 1 (${view.round.date}) ==\n`);
  write(renderTable(RESULT_COLUMNS, resultTableRows(view.rows)));

  const pts = s.points.racePoints(firstRace);
  write(`\n== Points, round 1 (${pts.pointsSystem.id}) ==\n`);
  write(
    renderTable(
      [
        { key: 'position', header: 'Pos', align: 'right' },
        { key: 'name', header: 'Driver' },
        { key: 'points', header: 'Pts', align: 'right' },
      ],
      pts.rows.filter((r) => r.points > 0),
    ),
  );

  const table = s.standings.seasonStandings(seasonId);
  write(`\n== ${table.seasonName} standings after ${table.racesCounted} races ==\n`);
  write(renderTable(STANDINGS_COLUMNS, table.rows));

  await s.entities.addDriver({ name: 'Demo Driver', number: 1 });
  const { gen } = buildTelemetryFiles();
  const { session } = await s.telemetry.importCsv(gen.csv, {
    driverId: 'demo-driver',
    trackId: 'northfield-circuit',
    date: '2026-03-06',
  });
  write('\n== Telemetry session ==\n');
  write(renderDetails(summaryPairs(s.telemetry.getSummary(session.id))));
  return { seasonId, telemetryId: session.id };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  runDemo().catch((err) => {
    process.stderr.write(`${err.stack || err.message}\n`);
    process.exitCode = 1;
  });
}
