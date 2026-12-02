// race entry: the entry list of a season.

import { printList } from '../output.js';
import { readInputFile, pickOptions } from '../input.js';
import { requireOption } from '../../util/args.js';
import { parseMappingOption } from '../../import/csv.js';
import { formatReport } from '../../import/report.js';

const usage = [
  'race entry import <csv> --season <id> [--append] [--strict] [--map field=Column,...]',
  'race entry list --season <id> [--format table|json|csv]',
  'race entry add --season <id> --driver <id> --car <number> [--team <id>] [--class <id>]',
  'race entry remove --season <id> --driver <id>',
];

export default {
  name: 'entry',
  summary: 'Manage the entry list of a season',
  usage,
  booleans: ['append'],
  subcommands: {
    async import(cli) {
      const ctx = await cli.context();
      const seasonId = requireOption(cli.options, 'season', usage[0]);
      const text = await readInputFile(cli, cli.positionals[0], usage[0]);
      const { entryList, report } = await ctx.services.leagues.importEntryListCsv(seasonId, text, {
        strict: Boolean(cli.options.strict),
        append: Boolean(cli.options.append),
        mapping: parseMappingOption(cli.options.map === true ? '' : cli.options.map),
      });
      cli.out(formatReport(report));
      cli.out(`Entry list for ${seasonId} now has ${entryList.entries.length} entries`);
      return 0;
    },
    async list(cli) {
      const ctx = await cli.context();
      const seasonId = requireOption(cli.options, 'season', usage[1]);
      const list = ctx.services.leagues.getEntryList(seasonId);
      const drivers = new Map(ctx.services.entities.listDrivers().map((d) => [d.id, d]));
      const teams = new Map(ctx.services.entities.listTeams().map((t) => [t.id, t]));
      const rows = list.entries.map((e) => ({
        ...e,
        driver: drivers.get(e.driverId)?.name ?? e.driverId,
        team: e.teamId ? teams.get(e.teamId)?.name ?? e.teamId : '',
      }));
      return printList(
        cli,
        rows,
        [
          { key: 'carNumber', header: 'No', align: 'right' },
          { key: 'driverId', header: 'Driver id' },
          { key: 'driver', header: 'Driver' },
          { key: 'team', header: 'Team' },
          { key: 'classId', header: 'Class' },
        ],
        { json: list },
      );
    },
    async add(cli) {
      const ctx = await cli.context();
      const seasonId = requireOption(cli.options, 'season', usage[2]);
      requireOption(cli.options, 'driver', usage[2]);
      requireOption(cli.options, 'car', usage[2]);
      const input = pickOptions(cli.options, { driver: 'driverId', team: 'teamId', class: 'classId', car: 'carNumber' });
      const list = await ctx.services.leagues.addEntry(seasonId, input);
      cli.out(`Entered ${input.driverId} as car ${input.carNumber} (${list.entries.length} entries)`);
      return 0;
    },
    async remove(cli) {
      const ctx = await cli.context();
      const seasonId = requireOption(cli.options, 'season', usage[3]);
      const driverId = requireOption(cli.options, 'driver', usage[3]);
      const list = await ctx.services.leagues.removeEntry(seasonId, driverId);
      cli.out(`Removed ${driverId} (${list.entries.length} entries left)`);
      return 0;
    },
  },
};
