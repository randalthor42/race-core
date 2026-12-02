# Points systems

A points system is a JSON file in `config/points/`. The file name must match the `id`. Adding a file adds a system;
`race points list` and `GET /points-systems` show what is loaded.

```json
{
  "id": "f1-2010",
  "name": "Top-10 table 25-18-15",
  "description": "Points for the first ten classified cars.",
  "positions": [25, 18, 15, 12, 10, 8, 6, 4, 2, 1],
  "scoringStatuses": ["finished", "dnf"],
  "requireClassified": true,
  "beyondTable": 0
}
```

| Field | Rules |
|---|---|
| `id` | lowercase slug, same as the file name |
| `name` | required |
| `description` | optional text |
| `positions` | 1-100 whole numbers >= 0, never increasing |
| `scoringStatuses` | statuses that may score; `dsq` and `dns` are never allowed |
| `requireClassified` | `true`: only classified cars take a place in the table |
| `beyondTable` | optional points for places past the table (not more than the last place); default 0 |

## Bundled systems

| id | Table | Who scores |
|---|---|---|
| `f1-2010` | 25-18-15-12-10-8-6-4-2-1 | classified finishers and classified DNFs |
| `simple-top10` | 10-9-8-…-1 | classified finishers and classified DNFs |
| `indycar-like` | 50-40-35-32-30-28-…-5, then 5 for every later place | every car that took part (finished, DNF, NC) |
| `participation` | 30 down to 1 | every car that took part |

## How one race is scored

1. The result is classified (see below).
2. Rows are taken in finishing order. DSQ and DNS rows never take a place and never score.
3. With `requireClassified`, cars that are not classified are skipped: they do not push anyone down the table.
4. Each remaining car takes the next place. If its status is in `scoringStatuses` it gets the table points for that
   place (or `beyondTable` past the end of the table); otherwise it takes the place but scores 0.

Every scored row carries a `reason`: `scored`, `outside-table`, `not-classified` or `status-does-not-score`.

## Classification

- Cars that took part (finished, DNF, NC) are ordered by laps completed, then finishers ahead of non-finishers on the
  same lap, then total time, then grid position.
- DSQ and DNS go to the back (DSQ first).
- **Classified-distance rule:** a car is classified when its status allows it and it completed at least
  `minLapsPercent` of the winner's laps, rounded up (75 % of 20 laps = 15 laps). The winner's laps come from the
  finishers. The percentage is set per season (`race season create --min-laps-percent 90`), default from
  `config/race-core.json`.

## Season standings

The v1 table is deliberately simple:

- points summed over every race session that has results
- order: **points desc, then wins desc, then driver name**
- wins and podiums count classified places only
- drivers on the entry list appear even before they score

Bonuses (pole, fastest lap, laps led), configurable tie-breaks, standings after each round and team standings are
on the [roadmap](../ROADMAP.md).
