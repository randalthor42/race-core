// race standings --season <id>: the driver season table.

import { formatOption } from '../output.js';
import { requireOption } from '../../util/args.js';
import { renderTable } from '../../format/table.js';
import { toJson } from '../../format/json.js';
import { toCsv } from '../../format/csvOut.js';

const usage = ['race standings --season <id> [--format table|json|csv]'];

export const STANDINGS_COLUMNS = [
  { key: 'position', header: 'Pos', align: 'right' },
  { key: 'carNumber', header: 'No', align: 'right' },
  { key: 'name', header: 'Driver' },
  { key: 'team', header: 'Team' },
  { key: 'points', header: 'Pts', align: 'right' },
  { key: 'wins', header: 'Wins', align: 'right' },
  { key: 'podiums', header: 'Podiums', align: 'right' },
  { key: 'starts', header: 'Starts', align: 'right' },
  { key: 'dnfs', header: 'DNFs', align: 'right' },
  { key: 'behindLeader', header: 'Gap', align: 'right', format: (v, row) => (row.position === 1 ? '' : `-${v}`) },
];

const CSV_COLUMNS = [
  { key: 'position', header: 'position' },
  { key: 'driverId', header: 'driver_id' },
  { key: 'name', header: 'driver' },
  { key: 'team', header: 'team' },
  { key: 'carNumber', header: 'car_number' },
  { key: 'points', header: 'points' },
  { key: 'wins', header: 'wins' },
  { key: 'podiums', header: 'podiums' },
  { key: 'starts', header: 'starts' },
  { key: 'dnfs', header: 'dnfs' },
  { key: 'bestFinish', header: 'best_finish' },
];

export default {
  name: 'standings',
  summary: 'Driver standings of a season (points, then wins)',
  usage,
  async run(cli) {
    const ctx = await cli.context();
    const seasonId = requireOption(cli.options, 'season', usage[0]);
    const format = formatOption(cli, ['table', 'json', 'csv']);
    const data = ctx.services.standings.seasonStandings(seasonId);
    if (format === 'json') {
      cli.out(toJson(data));
    } else if (format === 'csv') {
      cli.out(toCsv(CSV_COLUMNS, data.rows));
    } else {
      cli.out(`${data.seasonName} - after ${data.racesCounted} of ${data.roundsTotal} rounds (${data.pointsSystem.id})\n`);
      cli.out(renderTable(STANDINGS_COLUMNS, data.rows));
    }
    return 0;
  },
};
