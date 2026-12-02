// RFC 4180 CSV parser: quoted fields, commas and newlines inside quotes,
// doubled quotes, CRLF or LF line endings, an optional UTF-8 BOM and a
// missing final newline. Returns line numbers so reports can point at rows.

import { ValidationError } from '../util/errors.js';

const BOM = '﻿';

/**
 * Parse CSV text into records: [{ line, fields: string[] }]. `line` is the
 * 1-based line where the record starts. Blank lines are skipped.
 */
export function parseCsv(text, { delimiter = ',' } = {}) {
  if (typeof text !== 'string') throw new ValidationError('CSV input must be text');
  if (delimiter.length !== 1 || delimiter === '"' || delimiter === '\n' || delimiter === '\r') {
    throw new ValidationError(`Invalid CSV delimiter: ${JSON.stringify(delimiter)}`);
  }
  const src = text.startsWith(BOM) ? text.slice(1) : text;
  const records = [];
  let fields = [];
  let field = '';
  let inQuotes = false;
  let quotedField = false;
  let line = 1;
  let recordLine = 1;
  let i = 0;

  const endField = () => {
    fields.push(field);
    field = '';
    quotedField = false;
  };
  const endRecord = () => {
    endField();
    const blank = fields.length === 1 && fields[0] === '';
    if (!blank) records.push({ line: recordLine, fields });
    fields = [];
  };

  while (i < src.length) {
    const ch = src[i];
    if (inQuotes) {
      if (ch === '"') {
        if (src[i + 1] === '"') {
          field += '"';
          i += 2;
          continue;
        }
        inQuotes = false;
        i++;
        const next = src[i];
        if (next !== undefined && next !== delimiter && next !== '\n' && next !== '\r') {
          throw new ValidationError(`CSV line ${line}: unexpected character after closing quote`, {
            problems: [{ row: line, reason: 'unexpected character after closing quote' }],
          });
        }
        continue;
      }
      if (ch === '\n') line++;
      field += ch;
      i++;
      continue;
    }
    if (ch === '"') {
      if (field !== '' || quotedField) {
        throw new ValidationError(`CSV line ${line}: quote in the middle of an unquoted field`, {
          problems: [{ row: line, reason: 'quote in the middle of an unquoted field' }],
        });
      }
      inQuotes = true;
      quotedField = true;
      i++;
      continue;
    }
    if (ch === delimiter) {
      endField();
      i++;
      continue;
    }
    if (ch === '\r' || ch === '\n') {
      endRecord();
      if (ch === '\r' && src[i + 1] === '\n') i++;
      i++;
      line++;
      recordLine = line;
      continue;
    }
    field += ch;
    i++;
  }
  if (inQuotes) {
    throw new ValidationError(`CSV line ${recordLine}: quoted field is never closed`, {
      problems: [{ row: recordLine, reason: 'quoted field is never closed' }],
    });
  }
  if (field !== '' || fields.length > 0 || quotedField) endRecord();
  return records;
}

/** Header cells to lookup keys: trimmed, lower case, spaces and dashes as "_". */
export function normaliseHeader(name) {
  return String(name)
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, '_');
}

/**
 * Parse CSV with a header row into objects.
 * Returns { header: string[], rows: [{ line, values: { column: text } }], problems }.
 * Rows with a different number of fields than the header are reported in
 * `problems` and left out.
 */
export function parseCsvTable(text, options = {}) {
  const records = parseCsv(text, options);
  if (!records.length) throw new ValidationError('CSV is empty: a header row is required');
  const header = records[0].fields.map(normaliseHeader);
  const dupes = header.filter((h, i) => header.indexOf(h) !== i);
  if (dupes.length) throw new ValidationError(`CSV header repeats column(s): ${[...new Set(dupes)].join(', ')}`);
  if (header.some((h) => h === '')) throw new ValidationError('CSV header has an empty column name');
  const rows = [];
  const problems = [];
  for (const rec of records.slice(1)) {
    if (rec.fields.length !== header.length) {
      problems.push({
        row: rec.line,
        reason: `expected ${header.length} fields, found ${rec.fields.length}`,
      });
      continue;
    }
    const values = {};
    header.forEach((h, idx) => {
      values[h] = rec.fields[idx].trim();
    });
    rows.push({ line: rec.line, values });
  }
  return { header, rows, problems };
}

/**
 * Pick which CSV column feeds each field. `aliases` maps field -> accepted
 * column names; `mapping` (field -> column) overrides them.
 * Returns { columns: { field: column|undefined }, unknown: string[] }.
 */
export function resolveColumns(header, aliases, mapping = {}) {
  const columns = {};
  const used = new Set();
  for (const [field, names] of Object.entries(aliases)) {
    const wanted = mapping[field] !== undefined ? [normaliseHeader(mapping[field])] : names.map(normaliseHeader);
    const found = wanted.find((n) => header.includes(n));
    if (mapping[field] !== undefined && !found) {
      throw new ValidationError(`Column "${mapping[field]}" mapped to ${field} is not in the CSV header`);
    }
    columns[field] = found;
    if (found) used.add(found);
  }
  const unknown = header.filter((h) => !used.has(h));
  return { columns, unknown };
}

/** Parse a mapping option like "driver=Pilot,time=Total" into an object. */
export function parseMappingOption(text) {
  if (!text) return {};
  const out = {};
  for (const part of String(text).split(',')) {
    const [field, column] = part.split('=').map((s) => s && s.trim());
    if (!field || !column) throw new ValidationError(`Bad column mapping "${part}": use field=Column`);
    out[field] = column;
  }
  return out;
}
