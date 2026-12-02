# Module reference

Every source file, what it does and its main exports. Layers and the rules between them are in
[architecture.md](architecture.md). Folder by folder, from the bottom of the stack up.

## `src/util/` — shared helpers

| File | Purpose | Main exports |
|---|---|---|
| `errors.js` | Error classes with a stable `code`, CLI exit code and HTTP status | `RaceError`, `UsageError`, `ValidationError`, `NotFoundError`, `ConflictError`, `PayloadTooLargeError`, `UnsupportedMediaTypeError`, `EXIT`, `isRaceError`, `requireFound` |
| `validate.js` | Field checks that collect every problem before throwing | `Problems`, `checkString`, `checkInt`, `checkEnum`, `checkBoolean`, `checkDate`, `checkSlug`, `isIsoDate`, `isSlug`, `isHexColour`, `toInt`, `toNumber` |
| `args.js` | argv parser for the CLI | `parseArgv`, `requireOption`, `optionInt`, `optionChoice` |
| `rng.js` | Seeded random numbers (mulberry32) for the generators | `createRng(seed)` → `next`, `float`, `int`, `chance`, `pick`, `shuffle`, `normal`, `fork` |
| `clock.js` | Injected clock so logic never calls `Date.now()` | `systemClock`, `fixedClock`, `fileStamp` |

## `src/time/` — lap times and gaps (pure)

| File | Purpose | Main exports |
|---|---|---|
| `laptime.js` | Parse `1:23.456`, `83.456`, `1:02:03.004` to ms and format back | `parseLapTime`, `parseOptionalLapTime`, `formatLapTime`, `formatDelta`, `isLapTimeText` |
| `gaps.js` | Gap to the leader / car ahead, `+N Laps` | `gapBetween`, `computeGaps`, `formatGap`, `gapLabel` |
| `duration.js` | Race totals and session lengths (`45m`, `1h30m`) | `formatDuration`, `parseDuration`, `formatMinutes`, `averageMs` |

## `src/entities/` — master data (pure)

All functions take the current list and return `{ <list>, <record> }` without mutating the input.

| File | Purpose | Main exports |
|---|---|---|
| `ids.js` | Slug ids derived from names, numbered on clashes | `slugify`, `uniqueId`, `resolveId`, `isValidId` |
| `collection.js` | Generic list helpers for records with an `id` | `findById`, `getById`, `insert`, `replace`, `remove`, `idSet`, `sortBy` |
| `drivers.js` | Drivers: 3-letter code, unique active car numbers | `addDriver`, `updateDriver`, `listDrivers`, `lookupDriver`, `deriveShortName`, `validateDriverInput` |
| `teams.js` | Teams with a hex colour | `addTeam`, `updateTeam`, `listTeams`, `lookupTeam` |
| `cars.js` | Car classes | `addCarClass`, `listCarClasses`, `lookupCarClass` |
| `tracks.js` | Tracks with length and layout; `sectors` reserved | `addTrack`, `updateTrack`, `listTracks`, `trackLabel`, `lengthKm` |

`lookupDriver` / `lookupTeam` / `lookupCarClass` accept an id or a name (drivers also a unique 3-letter code); the
importers use them.

## `src/league/` — league structure (pure)

| File | Purpose | Main exports |
|---|---|---|
| `leagues.js` | Leagues and their default points system | `createLeague`, `updateLeague`, `listLeagues`, `DEFAULT_POINTS_SYSTEM` |
| `seasons.js` | Seasons: year, points system, classification percentage | `createSeason`, `updateSeason`, `seasonsOfLeague` |
| `rounds.js` | Rounds numbered per season, id `<season>-r<n>` | `addRound`, `updateRound`, `roundsOfSeason`, `nextRoundNumber` |
| `sessions.js` | Practice / qualifying / race sessions, laps or duration | `createSession`, `sessionsOfRound`, `raceSessionOf`, `parseSessionSpec`, `sessionLengthLabel`, `SESSION_TYPES` |
| `calendar.js` | Sorted calendar with issues: date clash, order mismatch, number gap, outside season | `buildCalendar`, `nextRound`, `describeIssue` |
| `entryList.js` | Season entry list: unique drivers and car numbers | `buildEntryList`, `addEntry`, `removeEntry`, `mergeEntries`, `entryForDriver`, `entryForCarNumber`, `emptyEntryList` |

## `src/results/` — classification (pure)

| File | Purpose | Main exports |
|---|---|---|
| `statuses.js` | Status registry (finished, DNF, NC, DSQ, DNS) with aliases like "Ret", "DQ" | `createStatusRegistry`, `defaultStatuses`, `BUILTIN_STATUSES`, `NEVER_SCORE` |
| `classify.js` | Finishing order and the classified-distance rule | `classify`, `compareRows`, `requiredLaps`, `classificationSummary` |
| `results.js` | Validate raw rows, build the stored result, build the display view | `buildResult`, `normaliseRow`, `resultFacts`, `resultView` |
| `positions.js` | Places gained/lost from the grid | `positionChange`, `formatChange`, `movers` |
| `fastestLap.js` | Fastest lap of a race | `fastestLap`, `deltaToFastest` |
| `lapsLed.js` | Laps-led checks and leaders | `checkLapsLed`, `mostLapsLed`, `lapsLedShare` |

## `src/points/` — points per race (pure, plus file loading in the registry)

| File | Purpose | Main exports |
|---|---|---|
| `systems.js` | Validate a points-system definition; table lookups | `validatePointsSystem`, `pointsForPlace`, `tableLabel` |
| `registry.js` | Registry loaded from `config/points/*.json` | `createPointsRegistry`, `loadPointsDir` |
| `scoring.js` | Score one classified race, with a reason per row | `scoreRace`, `totalPoints`, `describeReason`, `REASONS` |

Rules are described in [points-systems.md](points-systems.md).

## `src/standings/` — season table (pure)

| File | Purpose | Main exports |
|---|---|---|
| `drivers.js` | Driver standings: points, then wins, then name | `computeDriverStandings`, `compareStandings`, `withGaps` |

## `src/telemetry/` — lap telemetry (pure)

| File | Purpose | Main exports |
|---|---|---|
| `schema.js` | Column definitions and ranges of the telemetry CSV | `TELEMETRY_COLUMNS`, `TELEMETRY_HEADER`, `DEFAULT_TELEMETRY_SETTINGS`, `samplesToCsv` |
| `importSamples.js` | Parse and validate samples with an import report | `importSamples` |
| `splitLaps.js` | Group samples into laps; line-crossing interpolation for lap times | `splitLaps`, `lineCrossingMs`, `lapWithoutSamples` |
| `lapValidity.js` | out-lap, in-lap, incomplete, distance mismatch, sample gap | `classifyLaps`, `ISSUES` |
| `summary.js` | Session summary and deltas to the best lap | `summarizeSession`, `deltasToBest` |
| `analyze.js` | CSV text → laps + summary in one call | `analyzeTelemetry` |

## `src/import/` — CSV input (pure)

| File | Purpose | Main exports |
|---|---|---|
| `csv.js` | RFC 4180 parser, header normalising, column aliases and mapping | `parseCsv`, `parseCsvTable`, `resolveColumns`, `normaliseHeader`, `parseMappingOption` |
| `report.js` | Import report (accepted, skipped, errors, warnings) and strict mode | `createReport`, `addError`, `addWarning`, `enforce`, `formatReport`, `reportProblems` |
| `resultsCsv.js` | Results sheet → raw result rows | `importResultsCsv`, `RESULT_COLUMN_ALIASES` |
| `entryListCsv.js` | Entry-list CSV → entries | `importEntryListCsv`, `ENTRY_COLUMN_ALIASES` |

Formats: [csv-formats.md](csv-formats.md).

## `src/store/` — persistence

| File | Purpose | Main exports |
|---|---|---|
| `schema.js` | Store document shape and checks | `blankDocument`, `checkDocument`, `CORE_COLLECTIONS`, `STORE_FORMAT` |
| `migrate.js` | Discover and run migrations by file name | `loadMigrations`, `runMigrations`, `pendingMigrations`, `MIGRATIONS_DIR` |
| `migrations/*.js` | One migration per feature: `id`, `description`, `up(doc)` | |
| `atomicWrite.js` | Temp file + fsync + rename | `writeFileAtomic` |
| `fileStore.js` | JSON file store, backup before migrating, raw files folder, serialised updates | `openFileStore`, `initFileStore` |
| `memoryStore.js` | Same interface in memory (tests, demo, generators) | `createMemoryStore` |

Store interface (both kinds): `read()` (deep copy), `update(async (draft) => result)`, `writeRaw(name, text)`,
`readRaw(name)`, plus `kind`, `path`, `rawDir`, `backupPath`.

## `src/services/` — use cases

Each service is created from the context and is the only thing the CLI and HTTP layers call.

| File | Service on `ctx.services` | Main methods |
|---|---|---|
| `context.js` | builds `ctx` | `createContext`, `createMemoryContext`, `buildServices` |
| `entityService.js` | `entities` | `addDriver`, `updateDriver`, `listDrivers`, `getDriver`, `addTeam`, `listTeams`, `addCarClass`, `addTrack`, `listTracks`, … |
| `leagueService.js` | `leagues` | `createLeague`, `getLeague`, `createSeason`, `updateSeason`, `getSeason`, `addRound`, `listRounds`, `getRound`, `addSession`, `getEntryList`, `addEntry`, `removeEntry`, `importEntryListCsv` |
| `resultsService.js` | `results` | `importCsv`, `setRows`, `getResult`, `showResult`, `deleteResult`, `seasonRaceResults` |
| `pointsService.js` | `points` | `listSystems`, `getSystem`, `racePoints` |
| `standingsService.js` | `standings` | `seasonStandings` |
| `telemetryService.js` | `telemetry` | `importCsv`, `listSessions`, `getSession`, `getLaps`, `getSummary`, `getSamples` |

`ctx` holds `config`, `store`, `clock`, `statuses` (status registry), `points` (points registry) and `services`.

## `src/cli.js` and `src/cli/` — command line

| File | Purpose |
|---|---|
| `cli.js` | Entry point; `runCli(argv, io)` parses options, dispatches, maps errors to exit codes |
| `cli/registry.js` | Discovers command files in `cli/commands/` |
| `cli/output.js` | `printList` / `printRecord` for table, JSON and CSV output |
| `cli/input.js` | `readInputFile`, `pickOptions` |
| `cli/commands/init.js` | `race init` |
| `cli/commands/entities.js` | `race driver`, `team`, `track`, `class` |
| `cli/commands/league.js` | `race league`, `season`, `round` |
| `cli/commands/entry.js` | `race entry` |
| `cli/commands/results.js` | `race results` |
| `cli/commands/points.js` | `race points` |
| `cli/commands/standings.js` | `race standings` |
| `cli/commands/telemetry.js` | `race telemetry` |
| `cli/commands/serve.js` | `race serve` |

Command reference: [cli.md](cli.md).

## `src/http/` — JSON API

| File | Purpose |
|---|---|
| `server.js` | `createHandler`, `createServer`, `startServer`; routes first, then static files, then 404 |
| `router.js` | Path patterns with `:params`, 405 detection, route-file discovery |
| `body.js` | Body reading with size limit (413), content-type check (415), JSON parsing (400) |
| `errors.js` | `sendJson`, `sendError`, `toHttpError`, the error body shape |
| `static.js` | Safe static file serving from `public/` |
| `routes/*.js` | `health`, `leagues`, `seasons`, `sessions`, `entities`, `telemetry` |

Endpoint reference: [http-api.md](http-api.md).

## `src/format/` — output

| File | Purpose |
|---|---|
| `table.js` | `renderTable`, `renderDetails` for the terminal |
| `json.js` | `toJson`, `stableStringify` (sorted keys, used by golden files), `parseJson` |
| `csvOut.js` | `toCsv`, `csvField`, `csvLine` (RFC 4180 quoting, LF endings) |

## `src/samples/` — generators

| File | Purpose |
|---|---|
| `leagueGenerator.js` | Seeded season: made-up drivers, teams, tracks; lap-by-lap race simulation; results sheets; `loadLeagueInto(ctx, data)` |
| `telemetryGenerator.js` | Seeded telemetry session from a corner-based speed profile, with out-lap, in-lap and an incomplete lap |
| `sampleFiles.js` | Builds every file under `samples/` in memory (used by the make, check and golden scripts) |

## `src/config.js`

Loads `config/race-core.json`, merges overrides, validates values. Exports `loadConfig`, `checkConfig`, `repoPath`,
`REPO_ROOT`, `BUILTIN_DEFAULTS`.

## `scripts/`

| Script | Purpose |
|---|---|
| `test.js` | Test runner with groups `all`, `domain`, `services`, `api` |
| `make-league.js` | Write `samples/league/` |
| `make-telemetry.js` | Write `samples/telemetry-session.csv` |
| `check-samples.js` | Confirm `samples/` matches the generators |
| `update-goldens.js` | Rewrite `test/fixtures/*.golden.json` |
| `demo.js` | In-memory end-to-end demo |
