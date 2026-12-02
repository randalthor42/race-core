// Results CSV importer. Turns a results sheet into raw result rows for
// results.buildResult(). Drivers can be named by id, name, 3-letter code or
// car number (looked up in the season's entry list). Times may be absolute
// ("1:02:03.004") or gaps to the winner ("+5.123"); "+1 Lap" style gaps are
// accepted and leave the time empty, since the laps column says it all.

import { parseCsvTable, resolveColumns } from './csv.js';
import { createReport, addError, addWarning, enforce } from './report.js';
import { lookupDriver } from '../entities/drivers.js';
import { entryForCarNumber, entryForDriver } from '../league/entryList.js';
import { parseLapTime } from '../time/laptime.js';
import { toInt } from '../util/validate.js';
import { defaultStatuses } from '../results/statuses.js';

export const RESULT_COLUMN_ALIASES = Object.freeze({
  position: ['position', 'pos', 'p', 'finish', 'place'],
  driver: ['driver', 'driver_id', 'driver_name', 'name', 'code'],
  car: ['car', 'car_number', 'number', 'no', '#'],
  status: ['status', 'result', 'state'],
  laps: ['laps', 'laps_completed', 'lap_count'],
  time: ['time', 'total_time', 'race_time', 'total', 'gap'],
  bestLap: ['best_lap', 'fastest_lap', 'best', 'fastest', 'best_lap_time'],
  lapsLed: ['laps_led', 'led'],
  grid: ['grid', 'grid_position', 'start', 'start_position', 'starting_position'],
});

const LAP_GAP = /^\+\s*(\d+)\s*laps?$/i;

function parseTimeCell(text, firstTimeMs) {
  if (!text) return { ms: null };
  if (LAP_GAP.test(text)) return { ms: null, lapGap: Number(LAP_GAP.exec(text)[1]) };
  if (text.startsWith('+')) {
    if (firstTimeMs === null) return { error: 'gap given but the winner has no total time' };
    return { ms: firstTimeMs + parseLapTime(text.slice(1)) };
  }
  return { ms: parseLapTime(text) };
}

/**
 * Parse a results CSV.
 * refs: { drivers, entryList } — entryList may be null.
 * options: { mapping, strict, statuses }
 * Returns { rows, report } where rows are raw rows for buildResult().
 */
export function importResultsCsv(text, refs, { mapping = {}, strict = false, statuses = defaultStatuses() } = {}) {
  const report = createReport('results');
  const { header, rows: records, problems } = parseCsvTable(text);
  for (const p of problems) {
    addError(report, p);
    report.skipped++;
  }
  const { columns, unknown } = resolveColumns(header, RESULT_COLUMN_ALIASES, mapping);
  if (!columns.driver && !columns.car) {
    addError(report, { reason: 'CSV needs a driver or car number column' });
    return { rows: [], report: enforce(report, { strict }) };
  }
  if (!columns.laps) {
    addError(report, { reason: 'CSV needs a laps column' });
    return { rows: [], report: enforce(report, { strict }) };
  }
  for (const col of unknown) addWarning(report, { column: col, reason: 'column ignored' });

  const { drivers, entryList = null } = refs;
  const out = [];
  const seen = new Map();
  let firstTimeMs = null;

  const ordered = records.slice();
  if (columns.position) {
    // Gaps are relative to P1, so read rows in finishing order when positions are given.
    ordered.sort((a, b) => {
      const pa = toInt(a.values[columns.position]);
      const pb = toInt(b.values[columns.position]);
      return (Number.isNaN(pa) ? Infinity : pa) - (Number.isNaN(pb) ? Infinity : pb) || a.line - b.line;
    });
  }

  for (const rec of ordered) {
    const v = rec.values;
    const rowErrors = [];
    const err = (column, reason) => rowErrors.push({ row: rec.line, column, reason });

    let driver;
    if (columns.driver && v[columns.driver]) {
      driver = lookupDriver(drivers, v[columns.driver]);
      if (!driver) err(columns.driver, `unknown driver "${v[columns.driver]}"`);
    }
    if (columns.car && v[columns.car]) {
      const entry = entryForCarNumber(entryList, v[columns.car]);
      if (!entry) {
        if (!driver) err(columns.car, `no entry with car number ${v[columns.car]}`);
      } else if (driver && entry.driverId !== driver.id) {
        err(columns.car, `car ${v[columns.car]} belongs to ${entry.driverId}, not ${driver.id}`);
      } else if (!driver) {
        driver = drivers.find((d) => d.id === entry.driverId);
      }
    }
    if (!driver && !rowErrors.length) err(columns.driver || columns.car, 'driver is missing');

    if (driver && seen.has(driver.id)) err(columns.driver || columns.car, `driver ${driver.id} already on line ${seen.get(driver.id)}`);

    const statusText = columns.status ? v[columns.status] : '';
    const status = statusText ? statuses.resolve(statusText) : 'finished';
    if (!status) err(columns.status, `unknown status "${statusText}"`);

    const laps = toInt(v[columns.laps]);
    if (Number.isNaN(laps) || laps < 0) err(columns.laps, 'laps must be a whole number');

    let totalTimeMs = null;
    if (columns.time) {
      try {
        const t = parseTimeCell(v[columns.time], firstTimeMs);
        if (t.error) err(columns.time, t.error);
        else totalTimeMs = t.ms;
      } catch (e) {
        err(columns.time, e.details?.reason ? `${e.details.reason} ("${v[columns.time]}")` : e.message);
      }
    }
    let bestLapMs = null;
    if (columns.bestLap && v[columns.bestLap]) {
      try {
        bestLapMs = parseLapTime(v[columns.bestLap]);
      } catch (e) {
        err(columns.bestLap, e.details?.reason ? `${e.details.reason} ("${v[columns.bestLap]}")` : e.message);
      }
    }
    let lapsLed = 0;
    if (columns.lapsLed && v[columns.lapsLed]) {
      lapsLed = toInt(v[columns.lapsLed]);
      if (Number.isNaN(lapsLed) || lapsLed < 0) err(columns.lapsLed, 'laps led must be a whole number');
    }
    let gridPosition = null;
    if (columns.grid && v[columns.grid]) {
      gridPosition = toInt(v[columns.grid]);
      if (Number.isNaN(gridPosition) || gridPosition < 1) err(columns.grid, 'grid must be a whole number from 1');
    }

    if (rowErrors.length) {
      for (const e of rowErrors) addError(report, e);
      report.skipped++;
      continue;
    }
    if (entryList && entryList.entries.length && !entryForDriver(entryList, driver.id)) {
      addWarning(report, { row: rec.line, reason: `${driver.id} is not on the season entry list` });
    }
    if (firstTimeMs === null && totalTimeMs !== null && status === 'finished') firstTimeMs = totalTimeMs;
    seen.set(driver.id, rec.line);
    out.push({
      driverId: driver.id,
      status,
      lapsCompleted: laps,
      totalTimeMs,
      bestLapMs,
      lapsLed,
      gridPosition,
    });
    report.accepted++;
  }
  enforce(report, { strict });
  return { rows: out, report };
}
