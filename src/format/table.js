// Plain-text tables for the CLI.
//
//   renderTable([{ key: 'pos', header: 'Pos', align: 'right' }, { key: 'name', header: 'Driver' }], rows)

function cellText(value) {
  if (value === null || value === undefined) return '';
  return String(value);
}

/** Visible width; treats every code point as one column (good enough for names). */
export function textWidth(text) {
  return [...text].length;
}

function padCell(text, width, align) {
  const gap = width - textWidth(text);
  if (gap <= 0) return text;
  if (align === 'right') return ' '.repeat(gap) + text;
  if (align === 'center') {
    const left = Math.floor(gap / 2);
    return ' '.repeat(left) + text + ' '.repeat(gap - left);
  }
  return text + ' '.repeat(gap);
}

function truncate(text, max) {
  if (!max || textWidth(text) <= max) return text;
  if (max <= 1) return [...text].slice(0, max).join('');
  return `${[...text].slice(0, max - 1).join('')}…`;
}

export function renderTable(columns, rows, { border = false, emptyText = '(no rows)' } = {}) {
  if (!columns.length) return '';
  const cells = rows.map((row) =>
    columns.map((c) => truncate(cellText(c.format ? c.format(row[c.key], row) : row[c.key]), c.maxWidth)),
  );
  const headers = columns.map((c) => c.header ?? c.key);
  const widths = columns.map((c, i) =>
    Math.max(textWidth(headers[i]), ...cells.map((r) => textWidth(r[i])), c.minWidth || 0),
  );
  const sep = border ? ' | ' : '  ';
  const line = (values) =>
    values
      .map((v, i) => padCell(v, widths[i], columns[i].align))
      .join(sep)
      .replace(/\s+$/, '');
  const out = [line(headers), widths.map((w) => '-'.repeat(w)).join(border ? '-+-' : '  ')];
  if (!cells.length) {
    out.push(emptyText);
  } else {
    for (const r of cells) out.push(line(r));
  }
  return `${out.join('\n')}\n`;
}

/** Two-column "label: value" block for show commands. */
export function renderDetails(pairs) {
  const entries = pairs.filter(([, v]) => v !== undefined);
  const width = Math.max(0, ...entries.map(([k]) => textWidth(k)));
  return `${entries.map(([k, v]) => `${padCell(k, width)}  ${cellText(v)}`).join('\n')}\n`;
}
