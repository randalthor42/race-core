#!/usr/bin/env node
// race-core CLI entry. Dispatches `race <command> [subcommand] [options]` to
// the auto-discovered command files in src/cli/commands/.
//
// Exit codes: 0 ok, 1 usage error, 2 validation error, 3 not found.

import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgv } from './util/args.js';
import { EXIT, UsageError, isRaceError } from './util/errors.js';
import { loadCommands } from './cli/registry.js';
import { loadConfig } from './config.js';
import { createContext } from './services/context.js';
import { systemClock } from './util/clock.js';

const GLOBAL_BOOLEANS = ['help', 'strict', 'force', 'all'];

function helpText(commands) {
  const lines = ['race-core: sim-racing league manager and lap-telemetry analyzer', '', 'Usage:'];
  for (const cmd of [...commands.values()].sort((a, b) => a.name.localeCompare(b.name))) {
    for (const u of cmd.usage || [`race ${cmd.name}`]) lines.push(`  ${u}`);
  }
  lines.push(
    '',
    'Global options:',
    '  --store <path>    store file (default from config/race-core.json)',
    '  --config <path>   config file',
    '  --format <fmt>    table | json | csv (where supported)',
    '',
    'Exit codes: 0 ok, 1 usage error, 2 validation error, 3 not found.',
  );
  return `${lines.join('\n')}\n`;
}

function commandHelp(cmd) {
  const lines = [`race ${cmd.name}: ${cmd.summary || ''}`.trimEnd(), '', 'Usage:'];
  for (const u of cmd.usage || [`race ${cmd.name}`]) lines.push(`  ${u}`);
  return `${lines.join('\n')}\n`;
}

/**
 * Run the CLI. Returns the exit code instead of exiting so tests can call it.
 * io: { stdout, stderr, cwd, clock, config, context }
 */
export async function runCli(argv, io = {}) {
  const stdout = io.stdout || ((text) => process.stdout.write(text));
  const stderr = io.stderr || ((text) => process.stderr.write(text));
  const cwd = io.cwd || process.cwd();
  const clock = io.clock || systemClock();
  let commands;
  try {
    commands = io.commands || (await loadCommands());
  } catch (err) {
    stderr(`race: failed to load commands: ${err.message}\n`);
    return EXIT.USAGE;
  }

  const allBooleans = new Set(GLOBAL_BOOLEANS);
  for (const cmd of commands.values()) for (const b of cmd.booleans || []) allBooleans.add(b);
  let parsed;
  try {
    parsed = parseArgv(argv, { booleans: [...allBooleans], aliases: { h: 'help' } });
  } catch (err) {
    stderr(`race: ${err.message}\n`);
    return EXIT.USAGE;
  }
  const [name, ...rest] = parsed.positionals;

  if (!name || name === 'help') {
    const target = rest[0] && commands.get(rest[0]);
    stdout(target ? commandHelp(target) : helpText(commands));
    return name || parsed.options.help ? EXIT.OK : EXIT.USAGE;
  }
  const cmd = commands.get(name);
  if (!cmd) {
    stderr(`race: unknown command "${name}". Run "race help" for the list.\n`);
    return EXIT.USAGE;
  }
  if (parsed.options.help) {
    stdout(commandHelp(cmd));
    return EXIT.OK;
  }

  let handler = cmd.run;
  let positionals = rest;
  if (cmd.subcommands) {
    const sub = rest[0];
    if (sub && cmd.subcommands[sub]) {
      handler = cmd.subcommands[sub];
      positionals = rest.slice(1);
    } else if (!cmd.run) {
      stderr(sub ? `race ${name}: unknown subcommand "${sub}"\n` : `race ${name}: missing subcommand\n`);
      stderr(commandHelp(cmd));
      return EXIT.USAGE;
    }
  }

  let ctxPromise = null;
  const cli = {
    name,
    positionals,
    options: parsed.options,
    cwd,
    clock,
    onListening: io.onListening,
    out: (text) => stdout(text.endsWith('\n') ? text : `${text}\n`),
    err: (text) => stderr(text.endsWith('\n') ? text : `${text}\n`),
    config() {
      if (io.config) return io.config;
      const configPath = parsed.options.config ? resolve(cwd, String(parsed.options.config)) : undefined;
      return loadConfig(configPath ? { path: configPath } : {});
    },
    storePath() {
      const opt = parsed.options.store;
      if (opt === true) throw new UsageError('--store needs a path');
      return resolve(cwd, opt ? String(opt) : io.env?.RACE_STORE || cli.config().storePath);
    },
    context({ create = false } = {}) {
      if (io.context) return Promise.resolve(io.context);
      if (!ctxPromise) {
        ctxPromise = createContext({
          config: cli.config(),
          storePath: cli.storePath(),
          cwd,
          clock,
          createStore: create,
        });
      }
      return ctxPromise;
    },
  };

  try {
    const code = await handler(cli);
    return Number.isInteger(code) ? code : EXIT.OK;
  } catch (err) {
    if (isRaceError(err)) {
      stderr(`race ${name}: ${err.message}\n`);
      const problems = err.details?.problems;
      if (Array.isArray(problems)) {
        for (const p of problems.slice(0, 20)) {
          const where = [p.row !== undefined ? `row ${p.row}` : null, p.field || p.column].filter(Boolean).join(', ');
          stderr(`  - ${where ? `${where}: ` : ''}${p.reason}\n`);
        }
        if (problems.length > 20) stderr(`  … and ${problems.length - 20} more\n`);
      }
      return err.exitCode;
    }
    stderr(`race ${name}: unexpected error: ${err.stack || err.message}\n`);
    return EXIT.USAGE;
  }
}

const invokedDirectly = process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href;
if (invokedDirectly) {
  runCli(process.argv.slice(2), { env: process.env }).then((code) => {
    process.exitCode = code;
  });
}
