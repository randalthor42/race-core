// race driver|team|track|class add|list: master data shared by every season.

import { printList, printRecord } from '../output.js';
import { requireOption } from '../../util/args.js';
import { trackLabel } from '../../entities/tracks.js';

function pickOptions(options, mapping) {
  const out = {};
  for (const [optName, field] of Object.entries(mapping)) {
    if (options[optName] !== undefined && options[optName] !== true) out[field] = String(options[optName]);
  }
  return out;
}

const driverColumns = [
  { key: 'id', header: 'Id' },
  { key: 'name', header: 'Name' },
  { key: 'shortName', header: 'Code' },
  { key: 'number', header: 'No', align: 'right' },
  { key: 'country', header: 'Country' },
  { key: 'active', header: 'Active', format: (v) => (v === false ? 'no' : 'yes') },
];

const driver = {
  name: 'driver',
  summary: 'Add, update and list drivers',
  usage: [
    'race driver add --name <name> [--short ABC] [--number N] [--country GB] [--id slug]',
    'race driver update <id> [--name ..] [--short ..] [--number ..] [--country ..] [--active true|false]',
    'race driver list [--active true|false] [--format table|json|csv]',
  ],
  subcommands: {
    async add(cli) {
      const ctx = await cli.context();
      requireOption(cli.options, 'name', driver.usage[0]);
      const input = pickOptions(cli.options, { id: 'id', name: 'name', short: 'shortName', number: 'number', country: 'country' });
      const created = await ctx.services.entities.addDriver(input);
      cli.out(`Added driver ${created.id} (${created.shortName}${created.number !== null ? ` #${created.number}` : ''})`);
      return 0;
    },
    async update(cli) {
      const ctx = await cli.context();
      const id = cli.positionals[0] || requireOption(cli.options, 'id', driver.usage[1]);
      const patch = pickOptions(cli.options, { name: 'name', short: 'shortName', number: 'number', country: 'country', active: 'active' });
      const updated = await ctx.services.entities.updateDriver(id, patch);
      return printRecord(cli, updated, driverColumns.map((c) => [c.header, c.format ? c.format(updated[c.key]) : updated[c.key]]));
    },
    async list(cli) {
      const ctx = await cli.context();
      const filter = {};
      if (cli.options.active !== undefined) filter.active = String(cli.options.active) !== 'false';
      return printList(cli, ctx.services.entities.listDrivers(filter), driverColumns);
    },
  },
};

const teamColumns = [
  { key: 'id', header: 'Id' },
  { key: 'name', header: 'Name' },
  { key: 'colour', header: 'Colour' },
];

const team = {
  name: 'team',
  summary: 'Add and list teams',
  usage: ['race team add --name <name> [--colour #rrggbb] [--id slug]', 'race team list [--format table|json|csv]'],
  subcommands: {
    async add(cli) {
      const ctx = await cli.context();
      requireOption(cli.options, 'name', team.usage[0]);
      const created = await ctx.services.entities.addTeam(pickOptions(cli.options, { id: 'id', name: 'name', colour: 'colour' }));
      cli.out(`Added team ${created.id}`);
      return 0;
    },
    async list(cli) {
      const ctx = await cli.context();
      return printList(cli, ctx.services.entities.listTeams(), teamColumns);
    },
  },
};

const trackColumns = [
  { key: 'id', header: 'Id' },
  { key: 'label', header: 'Track' },
  { key: 'lengthM', header: 'Length (m)', align: 'right' },
];

const track = {
  name: 'track',
  summary: 'Add and list tracks',
  usage: [
    'race track add --name <name> --length <metres> [--layout <name>] [--id slug]',
    'race track list [--format table|json|csv]',
  ],
  subcommands: {
    async add(cli) {
      const ctx = await cli.context();
      requireOption(cli.options, 'name', track.usage[0]);
      requireOption(cli.options, 'length', track.usage[0]);
      const created = await ctx.services.entities.addTrack(
        pickOptions(cli.options, { id: 'id', name: 'name', length: 'lengthM', layout: 'layout' }),
      );
      cli.out(`Added track ${created.id} (${created.lengthM} m)`);
      return 0;
    },
    async list(cli) {
      const ctx = await cli.context();
      const rows = ctx.services.entities.listTracks().map((t) => ({ ...t, label: trackLabel(t) }));
      return printList(cli, rows, trackColumns, { json: ctx.services.entities.listTracks() });
    },
  },
};

const carClass = {
  name: 'class',
  summary: 'Add and list car classes',
  usage: ['race class add --name <name> [--id slug]', 'race class list [--format table|json|csv]'],
  subcommands: {
    async add(cli) {
      const ctx = await cli.context();
      requireOption(cli.options, 'name', carClass.usage[0]);
      const created = await ctx.services.entities.addCarClass(pickOptions(cli.options, { id: 'id', name: 'name' }));
      cli.out(`Added class ${created.id}`);
      return 0;
    },
    async list(cli) {
      const ctx = await cli.context();
      return printList(cli, ctx.services.entities.listCarClasses(), [
        { key: 'id', header: 'Id' },
        { key: 'name', header: 'Name' },
      ]);
    },
  },
};

export default [driver, team, track, carClass];
