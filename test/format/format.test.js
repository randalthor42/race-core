import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { renderTable, renderDetails, textWidth } from '../../src/format/table.js';
import { toJson, stableStringify, parseJson } from '../../src/format/json.js';
import { toCsv, csvField, csvLine } from '../../src/format/csvOut.js';

describe('renderTable', () => {
  const columns = [
    { key: 'pos', header: 'Pos', align: 'right' },
    { key: 'name', header: 'Driver' },
    { key: 'pts', header: 'Pts', align: 'right' },
  ];
  test('aligns columns', () => {
    const text = renderTable(columns, [
      { pos: 1, name: 'Ada Quill', pts: 25 },
      { pos: 10, name: 'Bo Tran', pts: 1 },
    ]);
    assert.equal(
      text,
      ['Pos  Driver     Pts', '---  ---------  ---', '  1  Ada Quill   25', ' 10  Bo Tran      1', ''].join('\n'),
    );
  });
  test('empty tables say so', () => {
    assert.match(renderTable(columns, []), /\(no rows\)/);
    assert.match(renderTable(columns, [], { emptyText: 'nothing' }), /nothing/);
  });
  test('format functions, nulls and truncation', () => {
    const text = renderTable(
      [
        { key: 'a', header: 'A', format: (v) => (v ? 'yes' : 'no') },
        { key: 'b', header: 'B', maxWidth: 4 },
      ],
      [
        { a: true, b: 'abcdefgh' },
        { a: false, b: null },
      ],
    );
    assert.match(text, /yes  abc…/);
    assert.match(text, /no\n/);
  });
  test('border style', () => {
    const text = renderTable([{ key: 'x', header: 'X' }, { key: 'y', header: 'Y' }], [{ x: 1, y: 2 }], { border: true });
    assert.match(text, /X \| Y/);
    assert.match(text, /--\+--/);
  });
  test('center alignment and min width', () => {
    const text = renderTable([{ key: 'x', header: 'X', align: 'center', minWidth: 5 }], [{ x: 'a' }]);
    assert.equal(text.split('\n')[2], '  a');
  });
  test('no columns gives empty output', () => assert.equal(renderTable([], [{}]), ''));
  test('details block', () => {
    assert.equal(renderDetails([['Name', 'Ada'], ['Number', 7], ['Skip', undefined]]), 'Name    Ada\nNumber  7\n');
  });
  test('textWidth counts code points', () => assert.equal(textWidth('Élodie'), 6));
});

describe('json', () => {
  test('toJson pretty prints with newline', () => {
    assert.equal(toJson({ a: 1 }), '{\n  "a": 1\n}\n');
  });
  test('stableStringify sorts keys deeply', () => {
    assert.equal(stableStringify({ b: 1, a: { d: 1, c: [{ z: 1, y: 2 }] } }), stableStringify({ a: { c: [{ y: 2, z: 1 }], d: 1 }, b: 1 }));
    assert.ok(stableStringify({ b: 1, a: 2 }).indexOf('"a"') < stableStringify({ b: 1, a: 2 }).indexOf('"b"'));
  });
  test('parseJson wraps errors', () => {
    assert.deepEqual(parseJson('{"a":1}'), { a: 1 });
    assert.throws(() => parseJson('{', 'Body'), /Body is not valid JSON/);
  });
});

describe('csv output', () => {
  const fields = [
    ['plain', 'plain'],
    ['a,b', '"a,b"'],
    ['say "hi"', '"say ""hi"""'],
    ['line\nbreak', '"line\nbreak"'],
    [' padded', '" padded"'],
    [null, ''],
    [undefined, ''],
    [42, '42'],
  ];
  for (const [value, out] of fields) {
    test(`csvField(${JSON.stringify(value)})`, () => assert.equal(csvField(value), out));
  }
  test('csvLine', () => assert.equal(csvLine(['a', 'b,c', 1]), 'a,"b,c",1'));
  test('toCsv with string and object columns', () => {
    assert.equal(
      toCsv(['id', { key: 'name', header: 'Name' }, { key: 'pts', header: 'Points', format: (v) => v * 2 }], [
        { id: 'a', name: 'Ada, Q', pts: 2 },
      ]),
      'id,Name,Points\na,"Ada, Q",4\n',
    );
  });
});
