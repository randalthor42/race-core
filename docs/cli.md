# CLI reference

Run with `node src/cli.js <command>` or `npm run race -- <command>`. `race help` lists everything and
`race <command> --help` shows one command.

## Global options

| Option | Meaning |
|---|---|
| `--store <path>` | store file; default `storePath` from the config (`runtime/race-core.json`), or `RACE_STORE` |
| `--config <path>` | another config file |
| `--format table\|json\|csv` | output format, where the command supports it |
| `--strict` | refuse a whole import on any problem |

Exit codes: `0` ok, `1` usage error (bad or missing options, unknown command), `2` validation error (bad data,
conflicts), `3` not found (unknown id, missing file, store not initialised).
Validation errors print every problem, one per line, with the CSV line number where there is one.

## Store

```
race init [--store path]
```
Creates the store, or reports the existing one (migrating it if it was written by an older version).

## Master data

```
race driver add --name <name> [--short ABC] [--number N] [--country GB] [--id slug]
race driver update <id> [--name ..] [--short ..] [--number ..] [--country ..] [--active true|false]
race driver list [--active true|false] [--format table|json|csv]
race team add --name <name> [--colour #rrggbb] [--id slug]
race team list
race class add --name <name>
race class list
race track add --name <name> --length <metres> [--layout <name>] [--id slug]
race track list
```

## League structure

```
race league create --name <name> [--points <system>] [--id slug]
race league list
race league show <id>
race season create --league <id> --year <yyyy> [--points <system>] [--name ..] [--min-laps-percent 75]
race season show <id>
race season list [--league <id>]
race round add --season <id> --track <id> --date YYYY-MM-DD [--number N] [--name ..]
               [--sessions qualifying,race] [--laps N | --duration-min N]
race round list --season <id>         # calendar; "!" marks date clashes, issues listed below the table
race round show <id>
```

Session ids are `<season>-r<number>-<type>`, e.g. `evening-cup-2026-r1-race`.

## Entry list

```
race entry import <csv> --season <id> [--append] [--strict] [--map field=Column,...]
race entry list --season <id>
race entry add --season <id> --driver <id> --car <number> [--team <id>] [--class <id>]
race entry remove --season <id> --driver <id>
```

## Results

```
race results import <csv> --session <id> [--strict] [--map field=Column,...]
race results show --session <id> [--format table|json|csv]
race results delete --session <id>
```

Importing again replaces the session's results. `show` prints position (`NC` when not classified), car, driver,
team, laps, total time or gap, best lap (`*` = fastest lap), grid, places gained and laps led.

## Points and standings

```
race points list
race points race --session <id> [--format table|json|csv]
race standings --season <id> [--format table|json|csv]
```

## Telemetry

```
race telemetry import <csv> --driver <id> --track <id> [--date YYYY-MM-DD] [--strict]
race telemetry list [--driver <id>] [--track <id>]
race telemetry laps --session <id> [--format table|json]
race telemetry summary --session <id> [--format table|json]
```

The date defaults to today. The track's length is used for the lap checks.

## Server

```
race serve [--port 3100] [--host 127.0.0.1]
```

## Scripts

```
node scripts/test.js [all|domain|services|api] [--list]
node scripts/make-league.js [--seed 42] [--out samples]
node scripts/make-telemetry.js [--seed 7] [--laps 15] [--out file]
node scripts/check-samples.js
node scripts/update-goldens.js
node scripts/demo.js
```
