// Shared output helpers for CLI commands: one call prints a list as a table,
// JSON or CSV depending on --format.

import { renderTable, renderDetails } from '../format/table.js';
import { toJson } from '../format/json.js';
import { toCsv } from '../format/csvOut.js';
import { optionChoice } from '../util/args.js';

export function formatOption(cli, allowed = ['table', 'json'], fallback = 'table') {
  return optionChoice(cli.options, 'format', allowed, fallback);
}

/**
 * Print `rows` in the requested format.
 * columns: [{ key, header, align, format }] (used for table and csv).
 * json: optional value printed for --format json (defaults to rows).
 */
export function printList(cli, rows, columns, { allowed = ['table', 'json', 'csv'], json, title } = {}) {
  const format = formatOption(cli, allowed);
  if (format === 'json') {
    cli.out(toJson(json === undefined ? rows : json));
  } else if (format === 'csv') {
    cli.out(toCsv(columns, rows));
  } else {
    if (title) cli.out(`${title}\n\n`);
    cli.out(renderTable(columns, rows));
  }
  return 0;
}

export function printRecord(cli, record, pairs, { allowed = ['table', 'json'] } = {}) {
  const format = formatOption(cli, allowed);
  if (format === 'json') cli.out(toJson(record));
  else cli.out(renderDetails(pairs));
  return 0;
}
