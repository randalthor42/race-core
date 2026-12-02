# HTTP API

`race serve` starts a `node:http` server (default `127.0.0.1:3100`, see `http` in `config/race-core.json`). All
responses are JSON (`application/json; charset=utf-8`) except static files.

## Endpoints

| Method | Path | Body | Response |
|---|---|---|---|
| GET | `/health` | | `{ status, name, version, schemaVersion, store }` |
| GET | `/leagues` | | `{ leagues: [...] }` |
| POST | `/leagues` | JSON league | 201, the league; `Location` header |
| GET | `/leagues/:id` | | league with `seasons` |
| POST | `/seasons` | JSON `{ leagueId, year, name?, pointsSystem?, minLapsPercent? }` | 201, the season |
| GET | `/seasons/:id` | | season with `rounds` (and their `sessions`) and `entryCount` |
| GET | `/seasons/:id/rounds` | | `{ rounds, issues }` (calendar) |
| POST | `/seasons/:id/rounds` | JSON `{ trackId, date, number?, name?, sessions?, raceLaps?, raceDurationMin? }` | 201, the round with sessions |
| GET | `/seasons/:id/entries` | | the entry list |
| GET | `/seasons/:id/standings` | | `{ seasonId, seasonName, pointsSystem, racesCounted, roundsTotal, rows }` |
| GET | `/sessions/:id/results` | | `{ session, round, seasonId, facts, rows }` |
| POST | `/sessions/:id/results` | CSV (`text/csv`) or JSON rows / `{ rows }` | 201, `{ sessionId, rows, classified, report }` |
| GET | `/sessions/:id/points` | | points per driver for that race |
| GET | `/drivers` (`?active=true\|false`), `/teams`, `/tracks`, `/classes` | | `{ drivers }` etc. |
| GET | `/points-systems` | | `{ pointsSystems }` |
| POST | `/telemetry?driver=<id>&track=<id>[&date=][&strict=true]` | CSV | 201, `{ id, summary, report }` |
| GET | `/telemetry` (`?driver=&track=`) | | `{ sessions }` |
| GET | `/telemetry/:id/laps` | | laps with `deltaToBestMs` |
| GET | `/telemetry/:id/summary` | | session summary |
| GET | `/*` | | static file from `public/` (empty in v1 → 404) |

`POST /sessions/:id/results?strict=true` refuses a CSV with any problem. A CSV body may use
`text/csv`, `text/plain` or `application/csv`.

## Errors

```json
{ "error": { "code": "validation", "message": "Invalid league: name: is required",
             "details": { "problems": [{ "field": "name", "reason": "is required" }] } } }
```

| Status | code | When |
|---|---|---|
| 400 | `validation`, `usage` | bad input, bad JSON, missing query parameters |
| 404 | `not_found` | unknown id, unknown path |
| 405 | `method_not_allowed` | path exists but not for that method (`Allow` header lists them) |
| 409 | `conflict` | duplicate id, car number already taken |
| 413 | `payload_too_large` | body over `http.bodyLimitBytes` (5 MiB by default) |
| 415 | `unsupported_media_type` | wrong `Content-Type` for the endpoint |
| 500 | `internal` | unexpected error (details are logged, not returned) |

## Example

```sh
curl -s -X POST localhost:3100/leagues -H 'content-type: application/json' -d '{"name":"Evening Cup"}'
curl -s -X POST localhost:3100/sessions/evening-cup-2026-r1-race/results -H 'content-type: text/csv' --data-binary @results.csv
curl -s localhost:3100/seasons/evening-cup-2026/standings
```

## Static files

Files in `public/` are served for `GET`/`HEAD` requests that match no route. Paths that leave the folder and hidden
files (`.gitkeep`) are never served; a folder serves its `index.html`. The folder is empty in v1: the web pages are a
roadmap item.
