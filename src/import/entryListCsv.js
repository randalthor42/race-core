// Entry-list CSV importer: driver, team, class, car number per line.
// Drivers, teams and classes are matched by id or name; unknown ones are
// reported (they must be added first with `race driver add` etc.).

import { parseCsvTable, resolveColumns } from './csv.js';
import { createReport, addError, addWarning, enforce } from './report.js';
import { lookupDriver } from '../entities/drivers.js';
import { lookupTeam } from '../entities/teams.js';
import { lookupCarClass } from '../entities/cars.js';
import { toInt } from '../util/validate.js';
import { CAR_NUMBER_MIN, CAR_NUMBER_MAX } from '../league/entryList.js';

export const ENTRY_COLUMN_ALIASES = Object.freeze({
  driver: ['driver', 'driver_id', 'driver_name', 'name'],
  team: ['team', 'team_id', 'team_name'],
  class: ['class', 'class_id', 'car_class', 'category'],
  carNumber: ['car_number', 'car', 'number', 'no', '#'],
});

/**
 * refs: { drivers, teams, classes }
 * Returns { entries, report } — entries ready for buildEntryList().
 */
export function importEntryListCsv(text, refs, { mapping = {}, strict = false } = {}) {
  const report = createReport('entry list');
  const { header, rows, problems } = parseCsvTable(text);
  for (const p of problems) {
    addError(report, p);
    report.skipped++;
  }
  const { columns, unknown } = resolveColumns(header, ENTRY_COLUMN_ALIASES, mapping);
  for (const missing of ['driver', 'carNumber']) {
    if (!columns[missing]) {
      addError(report, { reason: `CSV needs a ${missing === 'carNumber' ? 'car number' : 'driver'} column` });
      return { entries: [], report: enforce(report, { strict }) };
    }
  }
  for (const col of unknown) addWarning(report, { column: col, reason: 'column ignored' });

  const entries = [];
  const seenDriver = new Map();
  const seenNumber = new Map();
  for (const rec of rows) {
    const v = rec.values;
    const rowErrors = [];
    const err = (column, reason) => rowErrors.push({ row: rec.line, column, reason });

    const driver = lookupDriver(refs.drivers, v[columns.driver]);
    if (!v[columns.driver]) err(columns.driver, 'driver is missing');
    else if (!driver) err(columns.driver, `unknown driver "${v[columns.driver]}"`);
    else if (seenDriver.has(driver.id)) err(columns.driver, `driver ${driver.id} already on line ${seenDriver.get(driver.id)}`);

    let team = null;
    if (columns.team && v[columns.team]) {
      team = lookupTeam(refs.teams, v[columns.team]);
      if (!team) err(columns.team, `unknown team "${v[columns.team]}"`);
    }
    let carClass = null;
    if (columns.class && v[columns.class]) {
      carClass = lookupCarClass(refs.classes, v[columns.class]);
      if (!carClass) err(columns.class, `unknown class "${v[columns.class]}"`);
    }
    const n = toInt(v[columns.carNumber]);
    if (Number.isNaN(n) || n < CAR_NUMBER_MIN || n > CAR_NUMBER_MAX) {
      err(columns.carNumber, `car number must be ${CAR_NUMBER_MIN}-${CAR_NUMBER_MAX}`);
    } else if (seenNumber.has(n)) {
      err(columns.carNumber, `car number ${n} already on line ${seenNumber.get(n)}`);
    }

    if (rowErrors.length) {
      for (const e of rowErrors) addError(report, e);
      report.skipped++;
      continue;
    }
    seenDriver.set(driver.id, rec.line);
    seenNumber.set(n, rec.line);
    if (!team) addWarning(report, { row: rec.line, reason: `${driver.id} has no team` });
    entries.push({ driverId: driver.id, teamId: team?.id ?? null, classId: carClass?.id ?? null, carNumber: n });
    report.accepted++;
  }
  enforce(report, { strict });
  return { entries, report };
}
