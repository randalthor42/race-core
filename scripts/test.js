// Test runner: node scripts/test.js [all|domain|services|api] [--list]
//
// Groups are built from the folders in test/, so a new folder is picked up
// without editing this file:
//   services = test/services, test/scripts
//   api      = test/api, test/cli
//   domain   = every other folder (time, entities, league, results, …)

import { readdirSync, statSync } from 'node:fs';
import { join, relative, dirname, resolve } from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const TEST_DIR = join(ROOT, 'test');
const NOT_TESTS = new Set(['fixtures', 'helpers']);
const NAMED_GROUPS = {
  services: ['services', 'scripts'],
  api: ['api', 'cli'],
};

function findTests(dir) {
  const out = [];
  for (const entry of readdirSync(dir).sort()) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) out.push(...findTests(full));
    else if (entry.endsWith('.test.js')) out.push(full);
  }
  return out;
}

export function testFolders() {
  return readdirSync(TEST_DIR)
    .filter((name) => statSync(join(TEST_DIR, name)).isDirectory() && !NOT_TESTS.has(name))
    .sort();
}

export function foldersForGroup(group) {
  const all = testFolders();
  if (group === 'all') return all;
  if (NAMED_GROUPS[group]) return all.filter((f) => NAMED_GROUPS[group].includes(f));
  if (group === 'domain') {
    const named = new Set(Object.values(NAMED_GROUPS).flat());
    return all.filter((f) => !named.has(f));
  }
  return null;
}

function main(argv) {
  const group = argv.find((a) => !a.startsWith('--')) || 'all';
  const folders = foldersForGroup(group);
  if (!folders) {
    process.stderr.write(`Unknown test group "${group}". Use: all, domain, services, api\n`);
    return Promise.resolve(1);
  }
  const files = folders.flatMap((f) => findTests(join(TEST_DIR, f)));
  if (argv.includes('--list')) {
    for (const f of files) process.stdout.write(`${relative(ROOT, f)}\n`);
    return Promise.resolve(0);
  }
  if (!files.length) {
    process.stderr.write(`No test files in group "${group}"\n`);
    return Promise.resolve(1);
  }
  process.stdout.write(`race-core tests: group "${group}" (${folders.join(', ')}), ${files.length} files\n`);
  return new Promise((resolvePromise) => {
    const child = spawn(process.execPath, ['--test', ...files], { cwd: ROOT, stdio: 'inherit' });
    child.on('close', (code) => resolvePromise(code ?? 1));
  });
}

const invoked = process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1]);
if (invoked) {
  main(process.argv.slice(2)).then((code) => {
    process.exitCode = code;
  });
}
