// race league | season | round: league structure and the season calendar.

import { printList, printRecord } from '../output.js';
import { pickOptions } from '../input.js';
import { requireOption } from '../../util/args.js';
import { describeIssue } from '../../league/calendar.js';
import { sessionLengthLabel } from '../../league/sessions.js';
import { renderTable } from '../../format/table.js';
import { toJson } from '../../format/json.js';

const league = {
  name: 'league',
  summary: 'Create, list and show leagues',
  usage: [
    'race league create --name <name> [--points <system>] [--id slug]',
    'race league list [--format table|json|csv]',
    'race league show <id> [--format table|json]',
  ],
  subcommands: {
    async create(cli) {
      const ctx = await cli.context();
      requireOption(cli.options, 'name', league.usage[0]);
      const created = await ctx.services.leagues.createLeague(
        pickOptions(cli.options, { id: 'id', name: 'name', points: 'defaultPointsSystem' }),
      );
      cli.out(`Created league ${created.id} (points: ${created.defaultPointsSystem})`);
      return 0;
    },
    async list(cli) {
      const ctx = await cli.context();
      return printList(cli, ctx.services.leagues.listLeagues(), [
        { key: 'id', header: 'Id' },
        { key: 'name', header: 'Name' },
        { key: 'defaultPointsSystem', header: 'Points' },
        { key: 'seasonCount', header: 'Seasons', align: 'right' },
      ]);
    },
    async show(cli) {
      const ctx = await cli.context();
      const id = cli.positionals[0] || requireOption(cli.options, 'id', league.usage[2]);
      const found = ctx.services.leagues.getLeague(id);
      return printRecord(cli, found, [
        ['Id', found.id],
        ['Name', found.name],
        ['Points', found.defaultPointsSystem],
        ['Seasons', found.seasons.map((s) => `${s.id} (${s.year})`).join(', ') || '-'],
      ]);
    },
  },
};

const season = {
  name: 'season',
  summary: 'Create and show seasons',
  usage: [
    'race season create --league <id> --year <yyyy> [--points <system>] [--name <name>] [--min-laps-percent 75] [--id slug]',
    'race season show <id> [--format table|json]',
    'race season list [--league <id>] [--format table|json|csv]',
  ],
  subcommands: {
    async create(cli) {
      const ctx = await cli.context();
      requireOption(cli.options, 'league', season.usage[0]);
      requireOption(cli.options, 'year', season.usage[0]);
      const created = await ctx.services.leagues.createSeason(
        pickOptions(cli.options, {
          id: 'id',
          league: 'leagueId',
          year: 'year',
          name: 'name',
          points: 'pointsSystem',
          'min-laps-percent': 'minLapsPercent',
        }),
      );
      cli.out(`Created season ${created.id} (points: ${created.pointsSystem}, classified at ${created.classification.minLapsPercent}% distance)`);
      return 0;
    },
    async show(cli) {
      const ctx = await cli.context();
      const id = cli.positionals[0] || requireOption(cli.options, 'season', season.usage[1]);
      const found = ctx.services.leagues.getSeason(id);
      const pairs = [
        ['Id', found.id],
        ['League', found.leagueId],
        ['Name', found.name],
        ['Year', found.year],
        ['Points', found.pointsSystem],
        ['Classified at', `${found.classification.minLapsPercent}% of winner's laps`],
        ['Entries', found.entryCount],
        ['Rounds', found.rounds.length],
      ];
      const code = printRecord(cli, found, pairs);
      if (cli.options.format !== 'json' && found.rounds.length) {
        cli.out('');
        cli.out(
          renderTable(
            [
              { key: 'number', header: 'Rd', align: 'right' },
              { key: 'date', header: 'Date' },
              { key: 'name', header: 'Event' },
              { key: 'sessions', header: 'Sessions' },
            ],
            found.rounds.map((r) => ({
              ...r,
              sessions: r.sessions.map((s) => `${s.id}${sessionLengthLabel(s) ? ` (${sessionLengthLabel(s)})` : ''}`).join(', '),
            })),
          ),
        );
      }
      return code;
    },
    async list(cli) {
      const ctx = await cli.context();
      const leagueId = cli.options.league ? String(cli.options.league) : undefined;
      return printList(cli, ctx.services.leagues.listSeasons(leagueId), [
        { key: 'id', header: 'Id' },
        { key: 'leagueId', header: 'League' },
        { key: 'year', header: 'Year', align: 'right' },
        { key: 'name', header: 'Name' },
        { key: 'pointsSystem', header: 'Points' },
      ]);
    },
  },
};

const round = {
  name: 'round',
  summary: 'Add rounds to a season and show the calendar',
  usage: [
    'race round add --season <id> --track <id> --date YYYY-MM-DD [--number N] [--name ..] [--sessions qualifying,race] [--laps N | --duration-min N]',
    'race round list --season <id> [--format table|json]',
    'race round show <id> [--format table|json]',
  ],
  subcommands: {
    async add(cli) {
      const ctx = await cli.context();
      const seasonId = requireOption(cli.options, 'season', round.usage[0]);
      requireOption(cli.options, 'track', round.usage[0]);
      requireOption(cli.options, 'date', round.usage[0]);
      const created = await ctx.services.leagues.addRound(
        seasonId,
        pickOptions(cli.options, {
          track: 'trackId',
          date: 'date',
          number: 'number',
          name: 'name',
          sessions: 'sessions',
          laps: 'raceLaps',
          'duration-min': 'raceDurationMin',
        }),
      );
      cli.out(`Added round ${created.id}: ${created.name} on ${created.date}`);
      for (const s of created.sessions) cli.out(`  session ${s.id} (${s.type})`);
      return 0;
    },
    async list(cli) {
      const ctx = await cli.context();
      const seasonId = requireOption(cli.options, 'season', round.usage[1]);
      const calendar = ctx.services.leagues.listRounds(seasonId);
      if (cli.options.format === 'json') {
        cli.out(toJson(calendar));
        return 0;
      }
      printList(
        cli,
        calendar.rounds.map((r) => ({
          ...r,
          flag: r.clash ? '!' : '',
          sessions: r.sessions.map((s) => `${s.type}${s.hasResults ? '*' : ''}`).join(', '),
        })),
        [
          { key: 'number', header: 'Rd', align: 'right' },
          { key: 'date', header: 'Date' },
          { key: 'flag', header: '' },
          { key: 'name', header: 'Event' },
          { key: 'track', header: 'Track' },
          { key: 'sessions', header: 'Sessions (* = results)' },
        ],
        { allowed: ['table', 'json'] },
      );
      for (const issue of calendar.issues) cli.out(`! ${describeIssue(issue)}`);
      return 0;
    },
    async show(cli) {
      const ctx = await cli.context();
      const id = cli.positionals[0] || requireOption(cli.options, 'round', round.usage[2]);
      const found = ctx.services.leagues.getRound(id);
      return printRecord(cli, found, [
        ['Id', found.id],
        ['Season', found.seasonId],
        ['Round', found.number],
        ['Name', found.name],
        ['Track', found.trackId],
        ['Date', found.date],
        ['Sessions', found.sessions.map((s) => s.id).join(', ')],
      ]);
    },
  },
};

export default [league, season, round];
