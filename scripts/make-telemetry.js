// Generate the sample telemetry session.
//
//   node scripts/make-telemetry.js [--seed 7] [--laps 15] [--out samples/telemetry-session.csv]
//
// Same seed -> byte-identical output. scripts/check-samples.js verifies that
// the checked-in file still matches the generator.

import { writeFile, mkdir } from 'node:fs/promises';
import { dirname, resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgv, optionInt } from '../src/util/args.js';
import { generateTelemetry } from '../src/samples/telemetryGenerator.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
export const DEFAULT_TELEMETRY_OUT = join(ROOT, 'samples', 'telemetry-session.csv');
export const DEFAULT_TELEMETRY_SEED = 7;

export function buildTelemetrySample({ seed = DEFAULT_TELEMETRY_SEED, laps = 15 } = {}) {
  return generateTelemetry({ seed, laps }).csv;
}

async function main(argv) {
  const { options } = parseArgv(argv);
  const seed = optionInt(options, 'seed', DEFAULT_TELEMETRY_SEED);
  const laps = optionInt(options, 'laps', 15);
  const out = options.out ? resolve(String(options.out)) : DEFAULT_TELEMETRY_OUT;
  const csv = buildTelemetrySample({ seed, laps });
  await mkdir(dirname(out), { recursive: true });
  await writeFile(out, csv);
  process.stdout.write(`Wrote ${out} (${csv.split('\n').length - 2} samples, seed ${seed})\n`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).catch((err) => {
    process.stderr.write(`${err.message}\n`);
    process.exitCode = 1;
  });
}
