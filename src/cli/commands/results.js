// race results: import and show session results.

import { readInputFile } from '../input.js';
import { formatOption } from '../output.js';
import { requireOption } from '../../util/args.js';
import { parseMappingOption } from '../../import/csv.js';
import { formatReport } from '../../import/report.js';
import { renderTable } from '../../format/table.js';
import { toJson } from '../../format/json.js';
import { toCsv } from '../../format/csvOut.js';
import { formatLapTime } from '../../time/laptime.js';
import { formatGap } from '../../time/gaps.js';
import { formatChange } from '../../results/positions.js';

const usage = [
  'race results import <csv> --session <id> [--strict] [--map field=Column,...]',
  'race results show --session <id> [--format table|json|csv]',
  'race results delete --session <id>',
];

function timeColumn(row, index) {
  if (row.statusShort !== 'FIN') return row.statusShort;
  if (index === 0) return formatLapTime(row.totalTimeMs);
  return formatGap(row.gapToLeader) || '';
}

export const RESULT_COLUMNS = [
  { key: 'pos', header: 'Pos', align: 'right' },
  { key: 'carNumber', header: 'No', align: 'right' },
  { key: 'name', header: 'Driver' },
  { key: 'team', header: 'Team' },
  { key: 'lapsCompleted', header: 'Laps', align: 'right' },
  { key: 'time', header: 'Time/Gap', align: 'right' },
  { key: 'best', header: 'Best lap', align: 'right' },
  { key: 'grid', header: 'Grid', align: 'right' },
  { key: 'change', header: '+/-', align: 'right' },
  { key: 'lapsLed', header: 'Led', align: 'right' },
];

export function resultTableRows(rows) {
  return rows.map((r, i) => ({
    pos: r.classified ? r.position : 'NC',
    carNumber: r.carNumber,
    name: r.name,
    team: r.team ?? '',
    lapsCompleted: r.lapsCompleted,
    time: timeColumn(r, i),
    best: r.bestLapMs !== null ? `${formatLapTime(r.bestLapMs)}${r.fastestLap ? ' *' : ''}` : '',
    grid: r.gridPosition ?? '',
    change: formatChange(r.positionChange),
    lapsLed: r.lapsLed || '',
  }));
}

export default {
  name: 'results',
  summary: 'Import and show session results',
  usage,
  subcommands: {
    async import(cli) {
      const ctx = await cli.context();
      const sessionId = requireOption(cli.options, 'session', usage[0]);
      const text = await readInputFile(cli, cli.positionals[0], usage[0]);
      const { result, report } = await ctx.services.results.importCsv(sessionId, text, {
        strict: Boolean(cli.options.strict),
        mapping: parseMappingOption(cli.options.map === true ? '' : cli.options.map),
      });
      cli.out(formatReport(report));
      const classified = result.rows.filter((r) => r.classified).length;
      cli.out(`Stored ${result.rows.length} rows for ${sessionId} (${classified} classified)`);
      return 0;
    },
    async show(cli) {
      const ctx = await cli.context();
      const sessionId = requireOption(cli.options, 'session', usage[1]);
      const format = formatOption(cli, ['table', 'json', 'csv']);
      const view = ctx.services.results.showResult(sessionId);
      if (format === 'json') {
        cli.out(toJson(view));
        return 0;
      }
      const rows = resultTableRows(view.rows);
      if (format === 'csv') {
        cli.out(toCsv(RESULT_COLUMNS, rows));
        return 0;
      }
      cli.out(`${view.round.name} (round ${view.round.number}, ${view.round.date}) - ${view.session.type}\n`);
      cli.out(renderTable(RESULT_COLUMNS, rows));
      const facts = view.facts;
      const notes = [];
      if (facts.fastestLap) notes.push(`* fastest lap: ${facts.fastestLap.driverId} ${formatLapTime(facts.fastestLap.bestLapMs)}`);
      if (facts.mostLapsLed.driverIds.length) notes.push(`most laps led: ${facts.mostLapsLed.driverIds.join(', ')} (${facts.mostLapsLed.laps})`);
      notes.push(`classified: ${facts.classified} of ${facts.starters} starters (needed ${facts.requiredLaps} laps)`);
      cli.out(notes.join('\n'));
      return 0;
    },
    async delete(cli) {
      const ctx = await cli.context();
      const sessionId = requireOption(cli.options, 'session', usage[2]);
      await ctx.services.results.deleteResult(sessionId);
      cli.out(`Deleted results of ${sessionId}`);
      return 0;
    },
  },
};
