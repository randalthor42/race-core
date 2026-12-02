// race telemetry import | laps | summary | list

import { readInputFile } from '../input.js';
import { printList, formatOption } from '../output.js';
import { requireOption } from '../../util/args.js';
import { formatReport } from '../../import/report.js';
import { renderTable, renderDetails } from '../../format/table.js';
import { toJson } from '../../format/json.js';
import { formatLapTime, formatDelta } from '../../time/laptime.js';

const usage = [
  'race telemetry import <csv> --driver <id> --track <id> [--date YYYY-MM-DD] [--strict]',
  'race telemetry laps --session <id> [--format table|json]',
  'race telemetry summary --session <id> [--format table|json]',
  'race telemetry list [--driver <id>] [--track <id>] [--format table|json|csv]',
];

const LAP_COLUMNS = [
  { key: 'lap', header: 'Lap', align: 'right' },
  { key: 'time', header: 'Time', align: 'right' },
  { key: 'delta', header: 'Delta', align: 'right' },
  { key: 'kind', header: 'Kind' },
  { key: 'valid', header: 'Valid' },
  { key: 'coveredM', header: 'Dist (m)', align: 'right' },
  { key: 'topSpeedKph', header: 'Top kph', align: 'right' },
  { key: 'fuel', header: 'Fuel (ml)', align: 'right' },
  { key: 'notes', header: 'Notes' },
];

function lapRows(laps) {
  return laps.map((l) => ({
    lap: l.lap,
    time: formatLapTime(l.timeMs),
    delta: l.deltaToBestMs === null || l.deltaToBestMs === undefined ? '' : l.deltaToBestMs === 0 ? 'best' : formatDelta(l.deltaToBestMs),
    kind: l.kind,
    valid: l.valid ? 'yes' : 'no',
    coveredM: l.coveredM,
    topSpeedKph: l.topSpeedKph,
    fuel: l.fuelStartMl - l.fuelEndMl,
    notes: l.issues.filter((i) => i !== 'out-lap' && i !== 'in-lap').join(', '),
  }));
}

export function summaryPairs(s) {
  return [
    ['Session', s.id],
    ['Driver', s.driverId],
    ['Track', s.trackId],
    ['Date', s.date],
    ['Laps', `${s.lapCount} (${s.lapsCompleted} completed, ${s.validLaps} valid)`],
    ['Best lap', s.bestLap ? `${formatLapTime(s.bestLap.timeMs)} (lap ${s.bestLap.lap})` : '-'],
    ['Average valid lap', s.averageValidLapMs !== null ? formatLapTime(s.averageValidLapMs) : '-'],
    ['Fuel per lap', s.fuelPerLapMl.avg !== null ? `${s.fuelPerLapMl.avg} ml avg, ${s.fuelPerLapMl.max} ml max` : '-'],
    ['Top speed', s.topSpeedKph !== null ? `${s.topSpeedKph} km/h` : '-'],
    ['Distance', `${(s.totalDistanceM / 1000).toFixed(1)} km`],
    ['Duration', formatLapTime(s.durationMs)],
    ['Samples', s.sampleCount],
  ];
}

export default {
  name: 'telemetry',
  summary: 'Import lap telemetry and look at laps and summaries',
  usage,
  subcommands: {
    async import(cli) {
      const ctx = await cli.context();
      const driverId = requireOption(cli.options, 'driver', usage[0]);
      const trackId = requireOption(cli.options, 'track', usage[0]);
      const text = await readInputFile(cli, cli.positionals[0], usage[0]);
      const { session, report } = await ctx.services.telemetry.importCsv(text, {
        driverId,
        trackId,
        date: cli.options.date ? String(cli.options.date) : undefined,
        strict: Boolean(cli.options.strict),
      });
      cli.out(formatReport(report));
      const s = session.summary;
      cli.out(
        `Stored telemetry session ${session.id}: ${s.lapCount} laps, ${s.validLaps} valid, best ${s.bestLap ? formatLapTime(s.bestLap.timeMs) : '-'}`,
      );
      return 0;
    },
    async laps(cli) {
      const ctx = await cli.context();
      const id = requireOption(cli.options, 'session', usage[1]);
      const format = formatOption(cli, ['table', 'json']);
      const data = ctx.services.telemetry.getLaps(id);
      if (format === 'json') cli.out(toJson(data));
      else cli.out(renderTable(LAP_COLUMNS, lapRows(data.laps)));
      return 0;
    },
    async summary(cli) {
      const ctx = await cli.context();
      const id = requireOption(cli.options, 'session', usage[2]);
      const format = formatOption(cli, ['table', 'json']);
      const data = ctx.services.telemetry.getSummary(id);
      if (format === 'json') cli.out(toJson(data));
      else cli.out(renderDetails(summaryPairs(data)));
      return 0;
    },
    async list(cli) {
      const ctx = await cli.context();
      const filter = {};
      if (cli.options.driver) filter.driverId = String(cli.options.driver);
      if (cli.options.track) filter.trackId = String(cli.options.track);
      const rows = ctx.services.telemetry.listSessions(filter);
      return printList(
        cli,
        rows,
        [
          { key: 'id', header: 'Id' },
          { key: 'date', header: 'Date' },
          { key: 'driverId', header: 'Driver' },
          { key: 'trackId', header: 'Track' },
          { key: 'laps', header: 'Laps', align: 'right' },
          { key: 'validLaps', header: 'Valid', align: 'right' },
          { key: 'bestLapMs', header: 'Best', align: 'right', format: (v) => (v === null ? '' : formatLapTime(v)) },
        ],
        { json: rows },
      );
    },
  },
};
