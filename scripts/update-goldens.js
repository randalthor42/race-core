// Golden files for the regression tests in test/scripts/goldens.test.js.
//
//   node scripts/update-goldens.js     rewrite test/fixtures/*.golden.json
//
// Only run this after a deliberate change to results, points, standings or
// telemetry output, and review the diff before committing it.

import { writeFile, mkdir } from 'node:fs/promises';
import { dirname, resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildLeagueFiles, buildTelemetryFiles } from '../src/samples/sampleFiles.js';
import { analyzeTelemetry } from '../src/telemetry/analyze.js';
import { SAMPLE_TRACK } from '../src/samples/telemetryGenerator.js';
import { stableStringify } from '../src/format/json.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
export const FIXTURES_DIR = join(ROOT, 'test', 'fixtures');

/** Map of fixture file name -> expected content. */
export async function buildGoldens() {
  const { ctx, seasonId } = await buildLeagueFiles();
  const s = ctx.services;
  const goldens = new Map();
  goldens.set('sample-results-round-01.golden.json', stableStringify(s.results.showResult(`${seasonId}-r1-race`)));
  goldens.set('sample-points-round-01.golden.json', stableStringify(s.points.racePoints(`${seasonId}-r1-race`)));
  goldens.set('sample-standings.golden.json', stableStringify(s.standings.seasonStandings(seasonId)));
  const { gen } = buildTelemetryFiles();
  const analysis = analyzeTelemetry(gen.csv, { trackLengthM: SAMPLE_TRACK.lengthM });
  goldens.set('sample-telemetry.golden.json', stableStringify({ laps: analysis.laps, summary: analysis.summary }));
  return goldens;
}

async function main() {
  const goldens = await buildGoldens();
  await mkdir(FIXTURES_DIR, { recursive: true });
  for (const [name, content] of goldens) await writeFile(join(FIXTURES_DIR, name), content);
  process.stdout.write(`Wrote ${goldens.size} golden files to ${FIXTURES_DIR}\n`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((err) => {
    process.stderr.write(`${err.stack || err.message}\n`);
    process.exitCode = 1;
  });
}
