// Confirm the checked-in files under samples/ match the generators.
//
//   node scripts/check-samples.js        exit 0 when everything matches
//
// After changing a generator on purpose, regenerate with
// `node scripts/make-league.js` and `node scripts/make-telemetry.js`.

import { readFile, readdir, stat } from 'node:fs/promises';
import { dirname, resolve, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildAllSampleFiles } from '../src/samples/sampleFiles.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
export const SAMPLES_DIR = join(ROOT, 'samples');

async function listFiles(dir) {
  const out = [];
  for (const name of await readdir(dir)) {
    const full = join(dir, name);
    if ((await stat(full)).isDirectory()) out.push(...(await listFiles(full)));
    else out.push(full);
  }
  return out;
}

/** Returns a list of problems; empty means samples/ matches the generators. */
export async function checkSamples(dir = SAMPLES_DIR) {
  const expected = await buildAllSampleFiles();
  const problems = [];
  for (const [rel, content] of expected) {
    let actual;
    try {
      actual = await readFile(join(dir, ...rel.split('/')), 'utf8');
    } catch {
      problems.push(`missing: samples/${rel}`);
      continue;
    }
    if (actual.replace(/\r\n/g, '\n') !== content) problems.push(`differs: samples/${rel}`);
  }
  let present = [];
  try {
    present = (await listFiles(dir)).map((f) => relative(dir, f).split(sep).join('/'));
  } catch {
    problems.push('missing: samples/');
  }
  for (const rel of present) {
    if (!expected.has(rel) && rel !== 'README.md') problems.push(`not generated: samples/${rel}`);
  }
  return problems;
}

async function main() {
  const problems = await checkSamples();
  if (problems.length) {
    for (const p of problems) process.stderr.write(`${p}\n`);
    process.stderr.write('samples/ is out of date: run scripts/make-league.js and scripts/make-telemetry.js\n');
    return 1;
  }
  process.stdout.write('samples/ matches the generators\n');
  return 0;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().then((code) => {
    process.exitCode = code;
  });
}
