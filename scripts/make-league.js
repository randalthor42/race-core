// Generate the sample league files under samples/league/.
//
//   node scripts/make-league.js [--seed 42] [--out samples]
//
// Writes setup.json (master data), entry-list.csv, results/round-NN-race.csv
// and store.json (the same data loaded through the services, ready to copy
// and use with --store).

import { writeFile, mkdir } from 'node:fs/promises';
import { dirname, resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgv, optionInt } from '../src/util/args.js';
import { buildLeagueFiles, LEAGUE_SEED } from '../src/samples/sampleFiles.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

export async function writeSampleFiles(files, outDir) {
  for (const [rel, content] of files) {
    const target = join(outDir, ...rel.split('/'));
    await mkdir(dirname(target), { recursive: true });
    await writeFile(target, content);
  }
}

async function main(argv) {
  const { options } = parseArgv(argv);
  const seed = optionInt(options, 'seed', LEAGUE_SEED);
  const out = options.out ? resolve(String(options.out)) : join(ROOT, 'samples');
  const { files, seasonId } = await buildLeagueFiles({ seed });
  await writeSampleFiles(files, out);
  process.stdout.write(`Wrote ${files.size} files to ${out} (season ${seasonId}, seed ${seed})\n`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).catch((err) => {
    process.stderr.write(`${err.stack || err.message}\n`);
    process.exitCode = 1;
  });
}
