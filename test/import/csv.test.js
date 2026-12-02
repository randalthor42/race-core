import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import {
  parseCsv,
  parseCsvTable,
  normaliseHeader,
  resolveColumns,
  parseMappingOption,
} from '../../src/import/csv.js';
import { ValidationError } from '../../src/util/errors.js';

const fieldsOf = (text, opts) => parseCsv(text, opts).map((r) => r.fields);

describe('parseCsv (RFC 4180)', () => {
  const cases = [
    ['simple LF', 'a,b\n1,2\n', [['a', 'b'], ['1', '2']]],
    ['CRLF', 'a,b\r\n1,2\r\n', [['a', 'b'], ['1', '2']]],
    ['lone CR', 'a,b\r1,2', [['a', 'b'], ['1', '2']]],
    ['no final newline', 'a,b\n1,2', [['a', 'b'], ['1', '2']]],
    ['BOM is stripped', '﻿a,b\n1,2\n', [['a', 'b'], ['1', '2']]],
    ['quoted comma', 'name\n"Quill, Ada"\n', [['name'], ['Quill, Ada']]],
    ['doubled quotes', '"say ""hi"""\n', [['say "hi"']]],
    ['newline in quotes', '"line1\nline2",x\n', [['line1\nline2', 'x']]],
    ['CRLF in quotes kept', '"a\r\nb"\n', [['a\r\nb']]],
    ['empty fields', 'a,,c\n,,\n', [['a', '', 'c'], ['', '', '']]],
    ['empty quoted field', '"",x\n', [['', 'x']]],
    ['blank lines skipped', 'a\n\n\nb\n', [['a'], ['b']]],
    ['trailing comma', 'a,b,\n', [['a', 'b', '']]],
    ['spaces kept', ' a , b \n', [[' a ', ' b ']]],
    ['a lone empty quoted field is a blank line', '""', []],
    ['empty input', '', []],
  ];
  for (const [name, text, expected] of cases) {
    test(name, () => assert.deepEqual(fieldsOf(text), expected));
  }

  test('custom delimiter', () => {
    assert.deepEqual(fieldsOf('a;b\n"x;y";z\n', { delimiter: ';' }), [
      ['a', 'b'],
      ['x;y', 'z'],
    ]);
  });
  test('bad delimiters are rejected', () => {
    assert.throws(() => parseCsv('a', { delimiter: '"' }), ValidationError);
    assert.throws(() => parseCsv('a', { delimiter: ',,' }), ValidationError);
  });
  test('line numbers point at the start of each record', () => {
    const recs = parseCsv('h\n"multi\nline"\nlast\n');
    assert.deepEqual(
      recs.map((r) => r.line),
      [1, 2, 4],
    );
  });
  test('unclosed quote is an error with a line number', () => {
    assert.throws(() => parseCsv('a\n"open\n'), (err) => err instanceof ValidationError && /line 2/.test(err.message));
  });
  test('quote inside an unquoted field is an error', () => {
    assert.throws(() => parseCsv('ab"c\n'), /quote in the middle/);
  });
  test('text after a closing quote is an error', () => {
    assert.throws(() => parseCsv('"ab"c\n'), /after closing quote/);
  });
  test('non-text input', () => assert.throws(() => parseCsv(42), ValidationError));
});

describe('parseCsvTable', () => {
  test('maps rows to normalised headers and trims values', () => {
    const { header, rows, problems } = parseCsvTable('Driver Name, Car-Number\n Ada , 7 \n');
    assert.deepEqual(header, ['driver_name', 'car_number']);
    assert.deepEqual(rows, [{ line: 2, values: { driver_name: 'Ada', car_number: '7' } }]);
    assert.deepEqual(problems, []);
  });
  test('rows with the wrong field count become problems', () => {
    const { rows, problems } = parseCsvTable('a,b\n1,2\n3\n4,5,6\n');
    assert.equal(rows.length, 1);
    assert.deepEqual(problems, [
      { row: 3, reason: 'expected 2 fields, found 1' },
      { row: 4, reason: 'expected 2 fields, found 3' },
    ]);
  });
  test('empty input and bad headers', () => {
    assert.throws(() => parseCsvTable(''), /header row is required/);
    assert.throws(() => parseCsvTable('a,A\n'), /repeats column/);
    assert.throws(() => parseCsvTable('a,,b\n'), /empty column name/);
  });
  test('normaliseHeader', () => {
    assert.equal(normaliseHeader('  Best Lap '), 'best_lap');
    assert.equal(normaliseHeader('laps-led'), 'laps_led');
  });
});

describe('resolveColumns', () => {
  const aliases = { driver: ['driver', 'name'], laps: ['laps'], time: ['time', 'total'] };
  test('first matching alias wins and unknown columns are listed', () => {
    const r = resolveColumns(['name', 'laps', 'extra'], aliases);
    assert.deepEqual(r.columns, { driver: 'name', laps: 'laps', time: undefined });
    assert.deepEqual(r.unknown, ['extra']);
  });
  test('mapping overrides aliases', () => {
    const r = resolveColumns(['pilot', 'laps'], aliases, { driver: 'Pilot' });
    assert.equal(r.columns.driver, 'pilot');
  });
  test('mapping to a missing column is an error', () => {
    assert.throws(() => resolveColumns(['laps'], aliases, { driver: 'pilot' }), /not in the CSV header/);
  });
  test('parseMappingOption', () => {
    assert.deepEqual(parseMappingOption('driver=Pilot, time = Total'), { driver: 'Pilot', time: 'Total' });
    assert.deepEqual(parseMappingOption(''), {});
    assert.deepEqual(parseMappingOption(undefined), {});
    assert.throws(() => parseMappingOption('driver'), /field=Column/);
  });
});
