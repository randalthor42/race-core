// CSV writer (RFC 4180): quotes fields containing comma, quote or newline.
// Always LF line endings so output is identical on every platform.

export function csvField(value) {
  if (value === null || value === undefined) return '';
  const text = String(value);
  if (/[",\r\n]/.test(text) || /^\s|\s$/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

export function csvLine(values) {
  return values.map(csvField).join(',');
}

/**
 * columns: [{ key, header }] or plain strings (used as both key and header).
 */
export function toCsv(columns, rows) {
  const cols = columns.map((c) => (typeof c === 'string' ? { key: c, header: c } : c));
  const lines = [csvLine(cols.map((c) => c.header ?? c.key))];
  for (const row of rows) {
    lines.push(csvLine(cols.map((c) => (c.format ? c.format(row[c.key], row) : row[c.key]))));
  }
  return `${lines.join('\n')}\n`;
}
