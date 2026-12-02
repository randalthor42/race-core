# Testing

Tests use only `node:test` and `node:assert/strict`. There is nothing to install.

```sh
npm test                       # node scripts/test.js all
node scripts/test.js domain    # pure logic
node scripts/test.js services  # services, samples, golden files, demo
node scripts/test.js api       # HTTP API and CLI
node scripts/test.js api --list
```

## Groups

Groups are built from the folders in `test/`, so a new folder is picked up without editing the runner:

| Group | Folders |
|---|---|
| `services` | `test/services`, `test/scripts` |
| `api` | `test/api`, `test/cli` |
| `domain` | every other folder (`time`, `entities`, `league`, `results`, `points`, `standings`, `telemetry`, `import`, `store`, `format`, `util`) |
| `all` | everything |

`test/helpers` (shared setup) and `test/fixtures` (golden files) are not test folders.

## Kinds of tests

- **Table-driven domain tests:** lap-time parsing and formatting, gaps, classification order and the distance rule,
  points per race, standings order, CSV parsing, lap splitting and lap validity.
- **Service tests** run on the in-memory store (`createMemoryContext`), with a small hand-made league in
  `test/helpers/league.js`.
- **File-store tests** write to a fresh folder under the OS temp dir and remove it afterwards.
- **API tests** start the real server on port 0 (a free port) and make real HTTP requests with `fetch`.
- **CLI tests** call `runCli(argv, io)` in-process and check the output and exit code.
- **Golden files:** `test/fixtures/*.golden.json` hold the round-1 results, round-1 points, season standings and the
  telemetry laps + summary of the seeded samples. `test/scripts/samples.test.js` compares them. After a deliberate
  change, run `node scripts/update-goldens.js` and review the diff.
- **Determinism:** the same seed gives byte-identical sample files; `samples/` must match the generators
  (`node scripts/check-samples.js`).

## Linux and Windows

The suite runs on Linux (Node 22) and Windows. To keep it that way:

- build every path with `node:path` (`join`, `resolve`), never with hard-coded separators or absolute POSIX paths;
- compare text after normalising line endings when a file could have been checked out with CRLF;
- do not assert on signal exit codes of child processes (they differ on Windows);
- `.gitattributes` forces LF line endings in the repository.

No test uses the network beyond `127.0.0.1`.
