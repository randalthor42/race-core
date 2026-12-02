// race points list | race points race --session <id>

import { printList, formatOption } from '../output.js';
import { requireOption } from '../../util/args.js';
import { describeReason } from '../../points/scoring.js';
import { renderTable } from '../../format/table.js';
import { toJson } from '../../format/json.js';
import { toCsv } from '../../format/csvOut.js';

const usage = ['race points list [--format table|json]', 'race points race --session <id> [--format table|json|csv]'];

const RACE_COLUMNS = [
  { key: 'position', header: 'Pos', align: 'right' },
  { key: 'carNumber', header: 'No', align: 'right' },
  { key: 'name', header: 'Driver' },
  { key: 'status', header: 'Status' },
  { key: 'points', header: 'Pts', align: 'right' },
  { key: 'note', header: 'Note' },
];

export default {
  name: 'points',
  summary: 'Points systems and points per race',
  usage,
  subcommands: {
    async list(cli) {
      const ctx = await cli.context();
      const systems = ctx.services.points.listSystems();
      return printList(
        cli,
        systems.map((s) => ({ ...s, classifiedOnly: s.requireClassified ? 'yes' : 'no', statuses: s.scoringStatuses.join(', ') })),
        [
          { key: 'id', header: 'Id' },
          { key: 'name', header: 'Name' },
          { key: 'table', header: 'Table' },
          { key: 'statuses', header: 'Scoring statuses' },
          { key: 'classifiedOnly', header: 'Classified only' },
        ],
        { allowed: ['table', 'json'], json: systems },
      );
    },
    async race(cli) {
      const ctx = await cli.context();
      const sessionId = requireOption(cli.options, 'session', usage[1]);
      const format = formatOption(cli, ['table', 'json', 'csv']);
      const data = ctx.services.points.racePoints(sessionId);
      if (format === 'json') {
        cli.out(toJson(data));
        return 0;
      }
      const rows = data.rows.map((r) => ({ ...r, note: describeReason(r.reason) }));
      if (format === 'csv') {
        cli.out(toCsv(RACE_COLUMNS, rows));
        return 0;
      }
      cli.out(`${data.round.name} (round ${data.round.number}) - points system ${data.pointsSystem.id}\n`);
      cli.out(renderTable(RACE_COLUMNS, rows));
      cli.out(`total awarded: ${data.totalAwarded}`);
      return 0;
    },
  },
};
