# Data model

All ids are short slugs (`northfield-circuit`, `evening-cup-2026-r3-race`). All times are **integer
milliseconds**, distances are **metres**, fuel is **millilitres**.

## Store file

One JSON document (default `runtime/race-core.json`):

```json
{
  "format": "race-core-store",
  "schemaVersion": 2,
  "migrations": ["2026-12-02-initial", "2026-12-02-telemetry"],
  "leagues": [], "seasons": [], "rounds": [], "sessions": [],
  "drivers": [], "teams": [], "classes": [], "tracks": [],
  "entryLists": [], "results": [], "telemetry": []
}
```

- `schemaVersion` is the number of applied migrations.
- Every collection is a list of records with an `id`.
- Raw telemetry samples are **not** in this file: they are stored as `telemetry/<session-id>.csv` in the folder next
  to the store (`runtime/telemetry/` by default).
- Opening a store written by an older race-core migrates it and writes a backup first
  (`race-core.json.bak-20261202T080000Z`). A store written by a newer race-core (unknown migration ids) is refused.

## Entities

### Driver
| Field | Type | Notes |
|---|---|---|
| id | slug | from the name, `-2`, `-3` … on clashes |
| name | string | |
| shortName | string | 3 capital letters; default: first three letters of the last name |
| number | int 0-999 or null | preferred number; unique among active drivers |
| country | ISO 3166 alpha-2 or null | `GB`, `DE` … |
| active | boolean | |

### Team
`id`, `name` (unique), `colour` (`#rrggbb`, default `#808080`).

### CarClass
`id`, `name` (`GT3`, `LMP2` …).

### Track
`id`, `name`, `layout` (default `Grand Prix`; other layouts go into the id), `lengthM` (500-30000),
`sectors` (always `null` in v1; reserved for sector analysis).

### League
`id`, `name`, `defaultPointsSystem` (copied into new seasons).

### Season
| Field | Notes |
|---|---|
| id | `<league>-<year>` |
| leagueId, year, name | |
| pointsSystem | id of a points system in `config/points/` |
| classification.minLapsPercent | classified-distance rule, default 75 |

Rounds are stored in their own collection and linked by `seasonId`; `race season show` and `GET /seasons/:id`
return them nested.

### Round
`id` (`<season>-r<number>`), `seasonId`, `number` (unique in the season), `name` (default: track name),
`trackId`, `date` (`YYYY-MM-DD`).

### Session
`id` (`<round>-<type>`), `roundId`, `type` (`practice` | `qualifying` | `race`), `laps` or `durationMin`
(not both; both may be null). Only `race` sessions count for points and standings.

### EntryList
One per season, `id` = season id:
```json
{ "id": "evening-cup-2026", "seasonId": "evening-cup-2026",
  "entries": [{ "driverId": "ada-quill", "teamId": "kestrel-motorsport", "classId": "gt3", "carNumber": 7 }] }
```
Drivers and car numbers are unique within a list.

### Result
One per session, `id` = session id. Rows are stored **after** classification:

| Row field | Notes |
|---|---|
| driverId | |
| position | finishing order, 1..n for every row |
| status | `finished`, `dnf`, `nc`, `dsq`, `dns` |
| classified | meets the status and distance rules |
| notClassifiedReason | `status` or `distance` when not classified |
| lapsCompleted | |
| totalTimeMs | null when unknown (DNF, lapped cars imported as "+1 Lap") |
| bestLapMs | |
| lapsLed | |
| gridPosition | null when unknown |

The record also keeps `minLapsPercent`, the rule used when it was classified.

JSON rows accepted by `POST /sessions/:id/results` and `resultsService.setRows`:
```json
[{ "driverId": "ada-quill", "status": "finished", "lapsCompleted": 20,
   "totalTime": "35:12.345", "bestLap": "1:44.100", "lapsLed": 15, "gridPosition": 2 }]
```
`totalTimeMs`/`bestLapMs` (integers) may be used instead of the text fields.

### TelemetrySession
| Field | Notes |
|---|---|
| id | `tel-<date>-<driver>` |
| driverId, trackId, date | |
| trackLengthM | track length used for the lap checks |
| sampleCount | |
| rawFile | name of the raw CSV next to the store |
| laps | lap summaries (no raw samples), see below |
| summary | session summary |
| importReport | accepted / skipped counts and the first problems |

Lap summary fields: `lap`, `startMs`, `endMs`, `timeMs`, `sampleCount`, `startDistM`, `endDistM`, `coveredM`,
`topSpeedKph`, `endSpeedKph`, `fuelStartMl`, `fuelEndMl`, `maxGapMs`, `hasNext`, `kind` (`out` | `flying` | `in`),
`complete`, `valid`, `issues`.

Summary fields: `lapCount`, `lapsCompleted`, `validLaps`, `invalidLaps`, `bestLap { lap, timeMs }`,
`averageValidLapMs`, `fuelPerLapMl { avg, max }`, `fuelUsedMl`, `topSpeedKph`, `totalDistanceM`, `durationMs`,
`sampleCount`.
