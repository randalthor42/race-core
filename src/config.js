// Loads config/race-core.json and merges overrides. Relative paths in the
// config are resolved against the repo root, except the store path which is
// resolved against the working directory the command runs in.

import { readFileSync, existsSync } from 'node:fs';
import { dirname, join, resolve, isAbsolute } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ValidationError } from './util/errors.js';
import { isPlainObject } from './util/validate.js';

export const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
export const DEFAULT_CONFIG_PATH = join(REPO_ROOT, 'config', 'race-core.json');

export const BUILTIN_DEFAULTS = Object.freeze({
  storePath: 'runtime/race-core.json',
  pointsDir: 'config/points',
  http: { port: 3100, host: '127.0.0.1', bodyLimitBytes: 5 * 1024 * 1024, publicDir: 'public' },
  classification: { minLapsPercent: 75 },
  telemetry: { distanceTolerancePct: 3, pitSpeedKph: 80, maxSampleGapMs: 2000 },
});

function merge(base, extra) {
  const out = { ...base };
  for (const [k, v] of Object.entries(extra || {})) {
    out[k] = isPlainObject(v) && isPlainObject(base[k]) ? merge(base[k], v) : v;
  }
  return out;
}

export function checkConfig(config) {
  const problems = [];
  const pct = config.classification?.minLapsPercent;
  if (!Number.isFinite(pct) || pct < 0 || pct > 100) problems.push('classification.minLapsPercent must be 0-100');
  const port = config.http?.port;
  if (!Number.isInteger(port) || port < 0 || port > 65535) problems.push('http.port must be 0-65535');
  const limit = config.http?.bodyLimitBytes;
  if (!Number.isInteger(limit) || limit < 1) problems.push('http.bodyLimitBytes must be a positive integer');
  const tol = config.telemetry?.distanceTolerancePct;
  if (!Number.isFinite(tol) || tol < 0 || tol > 50) problems.push('telemetry.distanceTolerancePct must be 0-50');
  if (typeof config.storePath !== 'string' || !config.storePath) problems.push('storePath must be a path');
  if (problems.length) {
    throw new ValidationError(`Invalid config: ${problems.join('; ')}`, { problems });
  }
  return config;
}

export function loadConfig({ path = DEFAULT_CONFIG_PATH, overrides = {} } = {}) {
  let fromFile = {};
  if (existsSync(path)) {
    try {
      fromFile = JSON.parse(readFileSync(path, 'utf8'));
    } catch (err) {
      throw new ValidationError(`Config file is not valid JSON: ${path} (${err.message})`);
    }
  }
  return checkConfig(merge(merge(BUILTIN_DEFAULTS, fromFile), overrides));
}

/** Resolve a repo-relative config path (points dir, public dir) to absolute. */
export function repoPath(p) {
  return isAbsolute(p) ? p : join(REPO_ROOT, p);
}
