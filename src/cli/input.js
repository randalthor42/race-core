// Reading input files named on the command line.

import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { UsageError, NotFoundError } from '../util/errors.js';

export async function readInputFile(cli, path, usage) {
  if (!path) throw new UsageError(`Missing input file${usage ? `\nUsage: ${usage}` : ''}`);
  const full = resolve(cli.cwd, path);
  try {
    return await readFile(full, 'utf8');
  } catch (err) {
    if (err.code === 'ENOENT') throw new NotFoundError(`File not found: ${path}`);
    if (err.code === 'EISDIR') throw new UsageError(`Expected a file, got a folder: ${path}`);
    throw err;
  }
}

/** Collect simple string options into an object using an option->field map. */
export function pickOptions(options, mapping) {
  const out = {};
  for (const [optName, field] of Object.entries(mapping)) {
    if (options[optName] !== undefined && options[optName] !== true) out[field] = String(options[optName]);
  }
  return out;
}
