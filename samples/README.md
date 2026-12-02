# Sample data

Generated files; do not edit by hand. Every name in them is invented.

| File | Made by |
|---|---|
| `league/setup.json` | `node scripts/make-league.js --seed 42`: master data (classes, teams, tracks, drivers, league, season, rounds) |
| `league/entry-list.csv` | same: entry list for the season |
| `league/results/round-NN-race.csv` | same: one results sheet per race |
| `league/store.json` | same: all of the above loaded through the services; copy it and use with `--store` |
| `telemetry-session.csv` | `node scripts/make-telemetry.js --seed 7`: 15 laps with an out-lap, an in-lap and one incomplete lap on Northfield Circuit (4200 m) |

`node scripts/check-samples.js` confirms the files match the generators.

Try it:

```sh
cp samples/league/store.json runtime/sample.json
node src/cli.js standings --season twilight-gt-cup-2026 --store runtime/sample.json
node src/cli.js results show --session twilight-gt-cup-2026-r1-race --store runtime/sample.json
```
