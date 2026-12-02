# Architecture

```
            ┌──────────────┐     ┌──────────────┐
            │   CLI        │     │  HTTP server │  node:http, JSON API, static /public
            └──────┬───────┘     └──────┬───────┘
                   └────────┬───────────┘
                     ┌──────▼──────┐
                     │  services   │  entities, leagues, results, points, standings, telemetry
                     └──────┬──────┘
        ┌───────────────────┼─────────────────────┐
  ┌─────▼─────┐      ┌──────▼──────┐       ┌──────▼──────┐
  │  domain   │      │   import    │       │   store     │
  │ time,     │      │ CSV parser, │       │ JSON file,  │
  │ results,  │      │ importers,  │       │ migrations, │
  │ points…   │      │ report      │       │ atomic write│
  └───────────┘      └─────────────┘       └─────────────┘
```

## Layers

| Layer | Folders | Rules |
|---|---|---|
| Domain | `src/time`, `src/entities`, `src/league`, `src/results`, `src/points`, `src/standings`, `src/telemetry` | Pure functions. No I/O, no clock, no randomness. All the racing rules live here and are tested directly. Functions take arrays and return new arrays; they never mutate their input. |
| Import | `src/import` | RFC 4180 CSV parser, the results and entry-list importers, and the import report. Pure as well. |
| Store | `src/store` | One JSON document on disk, written atomically (temp file + rename). Migrations run on open; a backup is written before an old store is migrated. `memoryStore.js` has the same interface for tests. |
| Services | `src/services` | Load from the store → call the domain → save. Thin. `context.js` wires config, store, clock, status registry and points registry together. |
| Front ends | `src/cli.js`, `src/cli/`, `src/http/` | Parse input → call services → format output. No racing rules here. |
| Formatting | `src/format` | Text tables, JSON, CSV output. |
| Utilities | `src/util` | Errors, validation helpers, argv parser, seeded RNG, injected clock. |

## Determinism

- No `Date.now()` or `Math.random()` in logic. The clock is injected (`util/clock.js`); tests use `fixedClock()`.
- Generators take a seed (`util/rng.js`, mulberry32). The same seed gives byte-identical files on every platform.
- Ids are derived from names (`slugify`) and round numbers, never random.

## Registries

- **Finish statuses** (`results/statuses.js`): finished, DNF, NC, DSQ, DNS with their sort rank, whether they can be
  classified and whether they may score. Each has aliases so CSV text like "Ret" or "DQ" is understood. New statuses
  are registered, not hard-coded in the classification.
- **Points systems** (`points/registry.js`): every JSON file in `config/points/` is a system. Adding a file adds a
  system.

## Extension points

Each new feature should add files instead of editing shared ones:

- **CLI commands** live in `src/cli/commands/<name>.js` and are discovered at start-up (`src/cli/registry.js`). A file
  exports one command or a list of commands. `src/cli.js` never needs editing to add one.
- **HTTP routes** live in `src/http/routes/<name>.js`, each exporting `routes = [{ method, path, body?, handler }]`.
  `router.js` never needs editing.
- **Store migrations** are named by date and feature (`2026-12-02-telemetry.js`), not numbered. Each feature keeps its
  own top-level collection in the store, so two new migrations do not collide. Applied ids are recorded in
  `doc.migrations`.
- **Test groups** pick up new folders under `test/` automatically (`scripts/test.js`).

## Errors

All errors that reach a user are `RaceError` subclasses (`util/errors.js`) with a stable `code`, a CLI exit code and
an HTTP status:

| Class | code | exit | HTTP |
|---|---|---|---|
| `UsageError` | `usage` | 1 | 400 |
| `ValidationError` | `validation` | 2 | 400 |
| `NotFoundError` | `not_found` | 3 | 404 |
| `ConflictError` | `conflict` | 2 | 409 |
| `PayloadTooLargeError` | `payload_too_large` | 2 | 413 |
| `UnsupportedMediaTypeError` | `unsupported_media_type` | 1 | 415 |

Validation errors carry `details.problems: [{ field|row, reason }]` so every problem is reported at once.

## Configuration

`config/race-core.json` holds the defaults: store path, points folder, HTTP port/host/body limit/public folder,
the default classification percentage and the telemetry lap-check settings. `--config <path>` points the CLI at
another file; `--store <path>` or `RACE_STORE` overrides the store path.
