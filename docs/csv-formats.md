# CSV formats

All CSV input goes through one RFC 4180 parser (`src/import/csv.js`):

- comma-separated, a header row is required
- quoted fields may contain commas, newlines and doubled quotes (`"say ""hi"""`)
- CRLF, LF or CR line endings; a UTF-8 BOM is ignored; the final newline is optional
- blank lines are skipped; cells are trimmed
- header names are matched case-insensitively, with spaces and dashes read as `_` (`Best Lap` = `best_lap`)

Every import produces a **report**: rows accepted, rows skipped, and each problem with its line number, column and
reason. Without `--strict`, bad rows are skipped and the rest is imported (an import that keeps nothing is refused).
With `--strict`, any problem refuses the whole file and nothing is saved.

Columns can be renamed with `--map field=Column,...` (CLI), for example `--map driver=Pilot,laps=Rounds`.

## Results CSV

| Field | Accepted column names | Notes |
|---|---|---|
| position | `position`, `pos`, `p`, `finish`, `place` | optional; only used to read rows in order for gaps |
| driver | `driver`, `driver_id`, `driver_name`, `name`, `code` | id, full name or unique 3-letter code |
| car | `car`, `car_number`, `number`, `no`, `#` | looked up in the season entry list |
| status | `status`, `result`, `state` | optional, default `finished` |
| laps | `laps`, `laps_completed`, `lap_count` | **required** |
| time | `time`, `total_time`, `race_time`, `total`, `gap` | total `1:02:03.004`, gap `+5.123`, or `+1 Lap` / `+2 Laps` |
| bestLap | `best_lap`, `fastest_lap`, `best`, `fastest`, `best_lap_time` | `1:23.456` or `83.456` |
| lapsLed | `laps_led`, `led` | optional |
| grid | `grid`, `grid_position`, `start`, `start_position`, `starting_position` | optional |

A driver or car column is required. When both are given they must agree. Gaps are added to the time of the first
finisher. Status text is matched through the status registry: `Finished`, `Running`, `Ret`, `DNF`, `NC`,
`DQ`, `DSQ`, `DNS` and others all work.

```csv
pos,car,driver,status,laps,time,best_lap,laps_led,grid
1,7,Ada Quill,Finished,20,35:12.345,1:44.100,15,2
2,8,Bo Tran,Finished,20,+3.210,1:44.050,5,1
3,10,Dee Okafor,Finished,19,+1 Lap,1:45.900,,5
4,9,Cy Marlow,Ret,9,,1:45.000,,3
5,11,Eli Varga,DNS,0,,,,4
```

Warnings (not errors): unknown columns, drivers missing from the season entry list.

## Entry-list CSV

| Field | Accepted column names | Notes |
|---|---|---|
| driver | `driver`, `driver_id`, `driver_name`, `name` | **required**; id or full name |
| team | `team`, `team_id`, `team_name` | optional; id or name |
| class | `class`, `class_id`, `car_class`, `category` | optional; id or name |
| carNumber | `car_number`, `car`, `number`, `no`, `#` | **required**, 0-999, unique |

Drivers, teams and classes must exist (add them first with `race driver add` etc.). An import replaces the season
entry list unless `--append` is given (then entries are merged by driver).

```csv
driver,team,class,car_number
Ada Quill,Kestrel Motorsport,GT3,7
Bo Tran,Kestrel Motorsport,GT3,8
```

## Telemetry CSV

race-core has its own documented format. It does not read any specific sim's files; convert to this format first.

```csv
t_ms,lap,dist_m,speed_kph,throttle,brake,gear,fuel_ml
0,1,0,60.5,55,0,3,60000
200,1,3.3,59.6,49,0,2,59996
```

| Column | Type | Range | Meaning |
|---|---|---|---|
| `t_ms` | integer | 0 - 86 400 000 | session time in ms; must strictly increase |
| `lap` | integer | 0 - 10 000 | lap number; must never decrease |
| `dist_m` | number | 0 - 30 000 | distance into the current lap, metres |
| `speed_kph` | number | 0 - 500 | km/h |
| `throttle` | number | 0 - 100 | pedal % |
| `brake` | number | 0 - 100 | pedal % |
| `gear` | integer | -1 - 10 | -1 reverse, 0 neutral |
| `fuel_ml` | integer | 0 - 500 000 | fuel left, millilitres |

All eight columns are required; extra columns are ignored with a warning. Rows out of range, out of order or with
the wrong number of fields are skipped (or refuse the file with `--strict`). At least two good samples are needed.

### How laps are checked

- **Lap time** runs from the line crossing at the start of the lap to the crossing at the start of the next. The
  crossing time is estimated from the first sample of a lap by going back `dist_m` at the sampled speed, which is much
  more accurate than the sample interval. The last lap ends at its last sample.
- **out-lap:** the first lap of a session with more than one lap.
- **in-lap:** the last lap, when the car ends it below pit-lane speed (default 80 km/h).
- **incomplete:** the lap covered less than the track length minus the tolerance (default 3 %).
- **distance-mismatch:** the lap covered more than the track length plus the tolerance.
- **sample-gap:** a gap between samples longer than 2000 ms (including the gap to the next lap's first sample).

A lap is **valid** only when it is a flying lap with none of these issues. The settings live under `telemetry` in
`config/race-core.json`.
