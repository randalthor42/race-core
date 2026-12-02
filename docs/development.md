# Development guide

How to work on race-core: setup, conventions, and step-by-step recipes for the usual kinds of change.
Background: [architecture.md](architecture.md) (layers) and [modules.md](modules.md) (every file).

## Setup

- Node.js 22.2 or newer. There are no dependencies, so there is nothing to install.
- Clone, then run `npm test`. All groups should pass on Linux and Windows.
- Runtime data goes to `runtime/` (ignored by git). Use `--store <path>` to work on a scratch store.

```sh
npm test                 # everything
npm run test:domain      # fast loop while changing pure logic
npm run demo             # end-to-end run on generated data
npm run race -- help     # the CLI
npm run serve            # the API on 127.0.0.1:3100
```

## Conventions

- **ES modules**, 2-space indent, LF line endings (`.editorconfig`, `.gitattributes`).
- **Domain code is pure.** No `fs`, no `Date.now()`, no `Math.random()` under `time/`, `entities/`, `league/`,
  `results/`, `points/`, `standings/`, `telemetry/`, `import/`. Pass a clock or an rng in when needed.
- **Never mutate inputs.** Domain functions return new arrays/objects (`{ drivers, driver }` style).
- **Units:** times in whole milliseconds, distances in metres, fuel in millilitres.
- **Ids** are slugs derived from names (`slugify` + `uniqueId`), never random.
- **Errors:** throw the `RaceError` subclasses from `util/errors.js`. Collect field problems with `Problems` so the
  user sees all of them at once; CSV problems carry the line number as `row`.
- **No rules in the front ends.** CLI commands and HTTP routes parse input, call one service method and format the
  result.
- **Made-up data only** in tests, samples and docs: invented names, generic track names, no real people.
- **Cross-platform tests:** build paths with `node:path`, use temp dirs from `test/helpers/tmp.js`, normalise CRLF
  when comparing files, no assertions on child-process signal exit codes.

## Recipes

### Add a CLI command

1. Create `src/cli/commands/<name>.js` exporting a command (or a list of them):
   ```js
   import { printList } from '../output.js';
   import { requireOption } from '../../util/args.js';

   const usage = ['race example rounds --season <id> [--format table|json|csv]'];

   export default {
     name: 'example',
     summary: 'One line for race help',
     usage,
     booleans: [],                       // options that take no value
     subcommands: {
       async rounds(cli) {
         const ctx = await cli.context();
         const seasonId = requireOption(cli.options, 'season', usage[0]);
         const { rounds } = ctx.services.leagues.listRounds(seasonId);
         return printList(cli, rounds, [
           { key: 'number', header: 'Rd', align: 'right' },
           { key: 'name', header: 'Event' },
         ]);
       },
     },
   };
   ```
2. Nothing else: `src/cli/registry.js` discovers the file. `race help` lists its `usage` lines.
3. Add a test under `test/cli/` using `runCli(argv, io)` and `captureIo()`; check output and exit code.
4. Document it in [cli.md](cli.md).

`cli` gives you `positionals`, `options`, `out()`, `err()`, `context()`, `config()`, `storePath()`, `cwd`, `clock`.
Return an exit code (0 by default); thrown `RaceError`s are printed and mapped to exit codes for you.

### Add an HTTP endpoint

1. Add a route to an existing file in `src/http/routes/` or create a new file exporting `routes`:
   ```js
   export const routes = [
     { method: 'GET', path: '/seasons/:id/example', handler: ({ ctx, params, query }) => ({ ... }) },
     { method: 'POST', path: '/example', body: 'json', handler: async ({ ctx, body }) => ({ status: 201, body: {...} }) },
   ];
   ```
   `body` is `'json'`, `'csv'` or `'json-or-csv'`; the server checks the content type (415), size (413) and JSON (400)
   before the handler runs. Return plain data for 200, or `{ status, body, headers? }`.
2. Nothing else: `router.js` discovers the file; duplicate method + path pairs are refused at start-up.
3. Add a test under `test/api/` with `withServer(ctx, async (api) => …)` from `test/helpers/http.js`.
4. Document it in [http-api.md](http-api.md).

### Add a service method

Services live in `src/services/`. Reads use `store.read()`; writes use `store.update(async (doc) => …)`, which works
on a copy and only saves when the callback succeeds (and passes `checkDocument`). A new service is registered in
`buildServices()` in `context.js`. Test it on `createMemoryContext()` or the helper league in
`test/helpers/league.js`.

### Add a store collection or change the store shape

1. Create `src/store/migrations/<YYYY-MM-DD>-<feature>.js`:
   ```js
   export const id = '2026-12-10-example';     // must equal the file name without .js
   export const description = 'example records';
   export function up(doc) {
     if (!Array.isArray(doc.examples)) doc.examples = [];
     return doc;
   }
   ```
2. Give each feature its own top-level collection instead of reshaping another feature's records.
3. Migrations run in file-name order when a store is opened; an existing store is backed up first. Update
   `CORE_COLLECTIONS` in `store/schema.js` and the store tests (they list the expected migrations).
4. Document the new records in [data-model.md](data-model.md).

### Add a points system

Drop a JSON file into `config/points/` (file name = `id`). It is validated on load; see
[points-systems.md](points-systems.md) for the fields. Update the registry test that lists the bundled systems.

### Add a finish status

Register it in `BUILTIN_STATUSES` in `src/results/statuses.js` (or with `createStatusRegistry([...])` for a custom
registry). Set `rank` (0 = ran in the race, higher goes to the back), `finished`, `classifiable`, `canScore` and
`aliases` for CSV text. Classification and scoring read these flags; they do not need changing.

### Add or rename a CSV column alias

Edit `RESULT_COLUMN_ALIASES` in `src/import/resultsCsv.js` or `ENTRY_COLUMN_ALIASES` in
`src/import/entryListCsv.js`, add a test in `test/import/`, and update [csv-formats.md](csv-formats.md).

### Change output that golden files cover

Results, points, standings and telemetry output of the seeded samples are pinned in `test/fixtures/*.golden.json`.
After a deliberate change:

```sh
node scripts/update-goldens.js
git diff test/fixtures        # review every change
```

### Change a generator

Generators must stay deterministic (seeded rng only, no clock). After a change:

```sh
npm run samples               # regenerate samples/
npm run check:samples
node scripts/update-goldens.js
```

## Tests

- Put the test file in the folder that matches the module (`test/results/…` for `src/results/…`). New folders join
  the `domain` group automatically; `services`/`scripts` are the services group and `api`/`cli` the api group.
- Prefer table-driven tests for rules: a list of `[input, expected]` cases with one `test()` per case.
- Shared setup lives in `test/helpers/` (`tmp.js`, `league.js`, `http.js`); fixtures in `test/fixtures/`.
- Full details: [testing.md](testing.md).

## Git

- Branch per feature or fix: `feature/<name>`, `fix/<name>`, from `master`.
- Short commit messages with a prefix: `feature: …`, `fix: …`, `docs: …`, `test: …`, `chore: …`.
- Merge into `master` only when `npm test` passes.
