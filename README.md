# race-core

A sim-racing league manager and lap-telemetry analyzer. It runs offline on Node with **no dependencies**.

- **League side:** drivers, teams, car classes, tracks, leagues, seasons, rounds, sessions, entry lists, result imports from CSV, race classification, points per race and season driver standings.
- **Telemetry side:** imports lap telemetry in race-core's own CSV format, splits it into laps, checks each lap (out-lap, in-lap, incomplete, distance mismatch, sample gaps) and summarises the session.
- **Two front ends on one core:** a CLI (`race …`) and an HTTP JSON API (`race serve`).

Everything is stored in one JSON file. Raw telemetry samples are kept as CSV files next to it.

## Requirements

- Node.js **22.2 or newer**
- Nothing to install: there are no runtime or dev dependencies (`npm install` is not needed)

## Quick start

```sh
node src/cli.js init                                   # creates runtime/race-core.json
node src/cli.js driver add --name "Ada Quill" --number 7 --country GB
node src/cli.js track add --name "Northfield Circuit" --length 4200
node src/cli.js league create --name "Evening Cup"
node src/cli.js season create --league evening-cup --year 2026 --points f1-2010
node src/cli.js round add --season evening-cup-2026 --track northfield-circuit --date 2026-03-01 --laps 20
node src/cli.js results import results.csv --session evening-cup-2026-r1-race
node src/cli.js standings --season evening-cup-2026
```

`npm run race -- <command>` does the same as `node src/cli.js <command>`.

To try it on generated data without typing anything:

```sh
node scripts/demo.js          # loads the sample league in memory and prints results, points, standings, telemetry
```

Or copy the generated sample store and use it with any command:

```sh
cp samples/league/store.json runtime/sample.json
node src/cli.js standings --season twilight-gt-cup-2026 --store runtime/sample.json
```

## Commands

| Command | What it does |
|---|---|
| `race init [--store path]` | Create an empty store |
| `race driver add\|update\|list` | Drivers (name, 3-letter code, number, country) |
| `race team add\|list` / `race class add\|list` / `race track add\|list` | Teams, car classes, tracks |
| `race league create\|list\|show` | Leagues |
| `race season create\|show\|list` | Seasons (points system, classification rule) |
| `race round add\|list\|show` | Rounds and their sessions; `list` shows the calendar with date clashes flagged |
| `race entry import\|list\|add\|remove` | The season entry list |
| `race results import\|show\|delete` | Session results (CSV import with a report) |
| `race points list` / `race points race --session <id>` | Points systems and points per race |
| `race standings --season <id>` | Driver standings: points, then wins, then name |
| `race telemetry import\|laps\|summary\|list` | Lap telemetry |
| `race serve [--port 3100]` | Start the HTTP API |

Most list commands take `--format table|json|csv`. Exit codes: `0` ok, `1` usage error, `2` validation error, `3` not found.
Full reference: [docs/cli.md](docs/cli.md).

## HTTP API

`race serve` starts a JSON API on `127.0.0.1:3100`:

```
GET  /health
GET  /leagues                POST /leagues
GET  /seasons/:id            POST /seasons
GET  /seasons/:id/rounds     POST /seasons/:id/rounds
GET  /sessions/:id/results   POST /sessions/:id/results   (CSV or JSON)
GET  /sessions/:id/points
GET  /seasons/:id/standings
GET  /drivers  /teams  /tracks  /points-systems
POST /telemetry              (CSV body)
GET  /telemetry/:id/laps     /telemetry/:id/summary
```

Errors always look like `{ "error": { "code", "message", "details" } }`. See [docs/http-api.md](docs/http-api.md).

## Tests

```sh
npm test                    # all groups
npm run test:domain         # pure logic: time, entities, league, results, points, standings, telemetry, import, store
npm run test:services       # services and the sample/golden checks
npm run test:api            # HTTP API (real requests on a free port) and CLI
node scripts/test.js all --list   # list the test files of a group
```

Tests use only `node:test` and `node:assert`, and pass on Linux and Windows. More in [docs/testing.md](docs/testing.md).

## Sample data

`samples/` is generated and checked in:

- `node scripts/make-league.js --seed 42`: a season of 8 rounds with 20 made-up drivers in 10 teams and 2 classes, with some DNF, DSQ and DNS results.
- `node scripts/make-telemetry.js --seed 7`: one 15-lap session with an out-lap, an in-lap and one incomplete lap.
- `node scripts/check-samples.js` confirms the files still match the generators (a test runs it too).

All drivers, teams, leagues and tracks are invented.

## Documentation

For developers:

- [docs/development.md](docs/development.md): setup, conventions, and how to add a command, endpoint, migration, points system or status
- [docs/modules.md](docs/modules.md): every module and file with its main exports
- [docs/architecture.md](docs/architecture.md): layers, registries and extension points
- [docs/data-model.md](docs/data-model.md): entities and the store file
- [docs/csv-formats.md](docs/csv-formats.md): results, entry list and telemetry CSV formats
- [docs/points-systems.md](docs/points-systems.md): points tables and how a race is scored
- [docs/cli.md](docs/cli.md): every command and option
- [docs/http-api.md](docs/http-api.md): every endpoint, request and error
- [docs/testing.md](docs/testing.md): test groups, kinds of tests, cross-platform rules
- [ROADMAP.md](ROADMAP.md): planned features

## Project layout

```
config/          race-core.json (defaults), points/*.json (points systems)
docs/            developer documentation
public/          static files for the API (empty in v1)
samples/         generated sample league and telemetry
scripts/         test runner, sample generators, demo, golden-file update
src/
  util/ time/ entities/ league/ results/ points/ standings/ telemetry/ import/   domain + helpers
  store/         JSON file store and migrations
  services/      use cases called by the CLI and the API
  cli.js cli/    command line
  http/          JSON API
  format/        table, JSON and CSV output
  samples/       seeded generators
test/            one folder per module, plus helpers/ and fixtures/
```

## License

MIT. See [LICENSE](LICENSE).
