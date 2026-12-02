// Telemetry CSV import with validation. Bad rows are skipped and reported
// (row, column, reason); with { strict: true } any problem refuses the file.

import { parseCsvTable } from '../import/csv.js';
import { createReport, addError, addWarning, enforce } from '../import/report.js';
import { toNumber, toInt } from '../util/validate.js';
import { ValidationError } from '../util/errors.js';
import { TELEMETRY_COLUMNS } from './schema.js';

export const MIN_SAMPLES = 2;

function parseValue(col, text) {
  if (text === '') return { error: 'is empty' };
  const n = col.integer ? toInt(text) : toNumber(text);
  if (Number.isNaN(n)) return { error: col.integer ? 'must be a whole number' : 'must be a number' };
  if (n < col.min || n > col.max) return { error: `must be between ${col.min} and ${col.max}` };
  return { value: n };
}

/**
 * Parse telemetry CSV text. Returns { samples, report }.
 * Samples: [{ tMs, lap, distM, speedKph, throttle, brake, gear, fuelMl }].
 */
export function importSamples(text, { strict = false } = {}) {
  const report = createReport('telemetry');
  const { header, rows, problems } = parseCsvTable(text);
  const missing = TELEMETRY_COLUMNS.filter((c) => !header.includes(c.name)).map((c) => c.name);
  if (missing.length) {
    throw new ValidationError(`Telemetry CSV is missing column(s): ${missing.join(', ')}`, {
      problems: missing.map((m) => ({ field: m, reason: 'required column is missing' })),
    });
  }
  const known = new Set(TELEMETRY_COLUMNS.map((c) => c.name));
  for (const h of header) if (!known.has(h)) addWarning(report, { column: h, reason: 'column ignored' });
  for (const p of problems) {
    addError(report, p);
    report.skipped++;
  }

  const samples = [];
  let last = null;
  for (const rec of rows) {
    const sample = {};
    const errors = [];
    for (const col of TELEMETRY_COLUMNS) {
      const { value, error } = parseValue(col, rec.values[col.name]);
      if (error) errors.push({ row: rec.line, column: col.name, reason: error });
      else sample[col.field] = value;
    }
    if (!errors.length && last) {
      if (sample.tMs <= last.tMs) {
        errors.push({ row: rec.line, column: 't_ms', reason: `time must increase (previous ${last.tMs})` });
      }
      if (sample.lap < last.lap) {
        errors.push({ row: rec.line, column: 'lap', reason: `lap number goes backwards (previous ${last.lap})` });
      }
    }
    if (errors.length) {
      for (const e of errors) addError(report, e);
      report.skipped++;
      continue;
    }
    samples.push(sample);
    last = sample;
    report.accepted++;
  }
  enforce(report, { strict });
  if (samples.length < MIN_SAMPLES) {
    throw new ValidationError(`Telemetry needs at least ${MIN_SAMPLES} valid samples, got ${samples.length}`);
  }
  return { samples, report };
}
