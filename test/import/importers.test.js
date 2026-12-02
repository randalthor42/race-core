import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { importResultsCsv } from '../../src/import/resultsCsv.js';
import { importEntryListCsv } from '../../src/import/entryListCsv.js';
import {
  createReport,
  addError,
  addWarning,
  enforce,
  formatReport,
  reportProblems,
  hasErrors,
} from '../../src/import/report.js';
import { addDriver } from '../../src/entities/drivers.js';
import { addTeam } from '../../src/entities/teams.js';
import { addCarClass } from '../../src/entities/cars.js';
import { ValidationError } from '../../src/util/errors.js';

function refs() {
  let drivers = [];
  for (const d of [
    { name: 'Ada Quill', number: 7 },
    { name: 'Bo Tran', number: 8 },
    { name: 'Cy Marlow', number: 9 },
  ]) {
    drivers = addDriver(drivers, d).drivers;
  }
  let teams = addTeam([], { name: 'Kestrel Motorsport' }).teams;
  teams = addTeam(teams, { name: 'Lumen Racing' }).teams;
  const classes = addCarClass([], { name: 'GT3' }).classes;
  const entryList = {
    id: 's',
    seasonId: 's',
    entries: [
      { driverId: 'ada-quill', teamId: 'kestrel-motorsport', classId: 'gt3', carNumber: 7 },
      { driverId: 'bo-tran', teamId: 'kestrel-motorsport', classId: 'gt3', carNumber: 8 },
      { driverId: 'cy-marlow', teamId: 'lumen-racing', classId: 'gt3', carNumber: 9 },
    ],
  };
  return { drivers, teams, classes, entryList };
}

describe('import report', () => {
  test('collects errors and warnings', () => {
    const r = createReport('results');
    assert.equal(hasErrors(r), false);
    addError(r, { row: 3, column: 'laps', reason: 'bad' });
    addWarning(r, { reason: 'note' });
    r.accepted = 2;
    r.skipped = 1;
    assert.equal(hasErrors(r), true);
    assert.deepEqual(reportProblems(r), [{ row: 3, field: 'laps', reason: 'bad' }]);
    const text = formatReport(r);
    assert.match(text, /results: 2 accepted, 1 skipped/);
    assert.match(text, /line 3, laps: bad/);
    assert.match(text, /Warnings \(1\):\n {2}- note/);
  });
  test('formatReport truncates long lists', () => {
    const r = createReport('x');
    for (let i = 0; i < 5; i++) addError(r, { row: i, reason: 'e' });
    assert.match(formatReport(r, { maxItems: 2 }), /… and 3 more/);
  });
  test('enforce: strict refuses on any error, otherwise only when nothing was kept', () => {
    const r = createReport('x');
    addError(r, { reason: 'bad' });
    r.accepted = 1;
    assert.throws(() => enforce(r, { strict: true }), /refused \(--strict\)/);
    assert.equal(enforce(r), r);
    const empty = createReport('y');
    assert.throws(() => enforce(empty), /no usable rows/);
  });
});

describe('importResultsCsv', () => {
  test('car numbers, gaps, lap gaps and status aliases', () => {
    const csv = [
      'Pos,Car,Status,Laps,Time,Best Lap,Led,Grid',
      '1,7,Finished,20,35:12.345,1:44.100,15,2',
      '2,8,finished,20,+3.210,1:44.050,5,1',
      '3,9,Ret,19,+1 Lap,1:45.000,,3',
    ].join('\n');
    const { rows, report } = importResultsCsv(csv, refs());
    assert.equal(report.accepted, 3);
    assert.deepEqual(rows[0], {
      driverId: 'ada-quill',
      status: 'finished',
      lapsCompleted: 20,
      totalTimeMs: 2112345,
      bestLapMs: 104100,
      lapsLed: 15,
      gridPosition: 2,
    });
    assert.equal(rows[1].totalTimeMs, 2112345 + 3210);
    assert.equal(rows[2].status, 'dnf');
    assert.equal(rows[2].totalTimeMs, null);
  });
  test('rows are read in position order for gaps', () => {
    const csv = ['pos,driver,laps,time', '2,Bo Tran,20,+1.000', '1,Ada Quill,20,30:00.000'].join('\n');
    const { rows } = importResultsCsv(csv, refs());
    assert.deepEqual(
      rows.map((r) => [r.driverId, r.totalTimeMs]),
      [
        ['ada-quill', 1800000],
        ['bo-tran', 1801000],
      ],
    );
  });
  test('drivers by name, id or code; status defaults to finished', () => {
    const csv = ['driver,laps', 'Ada Quill,10', 'bo-tran,10', 'MAR,10'].join('\n');
    const { rows } = importResultsCsv(csv, refs());
    assert.deepEqual(
      rows.map((r) => [r.driverId, r.status]),
      [
        ['ada-quill', 'finished'],
        ['bo-tran', 'finished'],
        ['cy-marlow', 'finished'],
      ],
    );
  });
  test('bad rows are skipped and reported, good rows kept', () => {
    const csv = [
      'driver,car,status,laps,time,best_lap,grid',
      'Ada Quill,7,finished,20,30:00.000,1:30.000,1',
      'Nobody,,finished,20,,,',
      'Bo Tran,9,finished,20,,,',
      'Cy Marlow,,teleported,x,1:99.000,abc,0',
      'Ada Quill,,finished,20,,,',
    ].join('\n');
    const { rows, report } = importResultsCsv(csv, refs());
    assert.equal(rows.length, 1);
    assert.equal(report.accepted, 1);
    assert.equal(report.skipped, 4);
    const reasons = report.errors.map((e) => `${e.row}:${e.reason}`);
    assert.ok(reasons.some((r) => r.startsWith('3:unknown driver "Nobody"')));
    assert.ok(reasons.some((r) => r.startsWith('4:car 9 belongs to cy-marlow, not bo-tran')));
    assert.ok(reasons.some((r) => r.startsWith('5:unknown status "teleported"')));
    assert.ok(reasons.some((r) => r.startsWith('5:laps must be a whole number')));
    assert.ok(reasons.some((r) => r.includes('seconds must be below 60')));
    assert.ok(reasons.some((r) => r.startsWith('5:grid must be')));
    assert.ok(reasons.some((r) => r.startsWith('6:driver ada-quill already on line 2')));
  });
  test('strict mode refuses the whole import', () => {
    const csv = ['driver,laps', 'Ada Quill,10', 'Nobody,10'].join('\n');
    assert.throws(
      () => importResultsCsv(csv, refs(), { strict: true }),
      (err) => err instanceof ValidationError && err.details.problems[0].row === 3,
    );
  });
  test('missing driver/laps columns', () => {
    assert.throws(() => importResultsCsv('laps\n10\n', refs()), /no usable rows/);
    assert.throws(() => importResultsCsv('driver\nAda Quill\n', refs()), /no usable rows/);
  });
  test('gap without a winner time', () => {
    const { report } = importResultsCsv(['driver,laps,time', 'Ada Quill,10,', 'Bo Tran,10,+1.000'].join('\n'), refs());
    assert.match(report.errors[0].reason, /winner has no total time/);
  });
  test('unknown columns are warnings; drivers missing from the entry list are warnings', () => {
    const r = refs();
    r.entryList.entries = r.entryList.entries.filter((e) => e.driverId !== 'cy-marlow');
    const { report } = importResultsCsv(['driver,laps,colour', 'Cy Marlow,10,red'].join('\n'), r);
    const warnings = report.warnings.map((w) => w.reason);
    assert.ok(warnings.includes('column ignored'));
    assert.ok(warnings.some((w) => w.includes('not on the season entry list')));
  });
  test('column mapping', () => {
    const { rows } = importResultsCsv(['pilot,rounds', 'Ada Quill,12'].join('\n'), refs(), {
      mapping: { driver: 'pilot', laps: 'rounds' },
    });
    assert.equal(rows[0].lapsCompleted, 12);
  });
  test('car number not in entry list', () => {
    const { report } = importResultsCsv(['car,laps', '99,10', '7,10'].join('\n'), refs());
    assert.match(report.errors[0].reason, /no entry with car number 99/);
  });
  test('wrong field count rows are skipped', () => {
    const { report } = importResultsCsv(['driver,laps', 'Ada Quill,10', 'Bo Tran'].join('\n'), refs());
    assert.equal(report.skipped, 1);
  });
});

describe('importEntryListCsv', () => {
  test('resolves drivers, teams and classes', () => {
    const csv = ['driver,team,class,car_number', 'Ada Quill,Kestrel Motorsport,GT3,7', 'bo-tran,lumen-racing,gt3,8'].join('\n');
    const { entries, report } = importEntryListCsv(csv, refs());
    assert.equal(report.accepted, 2);
    assert.deepEqual(entries[1], { driverId: 'bo-tran', teamId: 'lumen-racing', classId: 'gt3', carNumber: 8 });
  });
  test('reports unknown references and duplicates', () => {
    const csv = [
      'driver,team,class,car',
      'Ada Quill,Nope Team,GT3,7',
      'Bo Tran,,LMP9,8',
      'Cy Marlow,,,8',
      'Ada Quill,,,12',
      'Ghost,,,13',
      ',,,14',
      'Bo Tran,,,1000',
    ].join('\n');
    const { report, entries } = importEntryListCsv(csv, refs());
    // Rejected rows do not reserve their driver or number, so these two get in.
    assert.deepEqual(
      entries.map((e) => [e.driverId, e.carNumber]),
      [
        ['cy-marlow', 8],
        ['ada-quill', 12],
      ],
    );
    assert.equal(report.skipped, 5);
    const reasons = report.errors.map((e) => e.reason);
    assert.ok(reasons.includes('unknown team "Nope Team"'));
    assert.ok(reasons.includes('unknown class "LMP9"'));
    assert.ok(reasons.includes('unknown driver "Ghost"'));
    assert.ok(reasons.includes('driver is missing'));
    assert.ok(reasons.some((r) => r.startsWith('car number must be')));
  });
  test('duplicate car numbers and drivers within the file', () => {
    const csv = ['driver,car_number', 'Ada Quill,7', 'Bo Tran,7', 'Ada Quill,9'].join('\n');
    const { report, entries } = importEntryListCsv(csv, refs());
    assert.equal(entries.length, 1);
    assert.deepEqual(
      report.errors.map((e) => e.reason),
      ['car number 7 already on line 2', 'driver ada-quill already on line 2'],
    );
  });
  test('needs driver and car number columns', () => {
    assert.throws(() => importEntryListCsv('team\nX\n', refs()), /no usable rows/);
    assert.throws(() => importEntryListCsv('driver\nAda Quill\n', refs()), /no usable rows/);
  });
  test('missing team is a warning', () => {
    const { report } = importEntryListCsv('driver,car\nAda Quill,7\n', refs());
    assert.match(report.warnings[0].reason, /has no team/);
  });
});
