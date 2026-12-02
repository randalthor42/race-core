// Auto-discovers CLI commands: every .js file in src/cli/commands exports a
// default command object. Adding a command means adding a file; src/cli.js
// never changes.
//
// Command shape:
//   export default {
//     name: 'driver',
//     summary: 'Add and list drivers',
//     usage: ['race driver add --name <name>', 'race driver list'],
//     booleans: ['strict'],            // options that take no value
//     needsStore: true,                // default true
//     subcommands: { add: async (cli) => 0, list: async (cli) => 0 },
//     // or: run: async (cli) => 0
//   };

import { readdir } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const COMMANDS_DIR = join(dirname(fileURLToPath(import.meta.url)), 'commands');

export function checkCommand(cmd, file) {
  if (!cmd || typeof cmd !== 'object') throw new Error(`Command file ${file} has no default export`);
  if (typeof cmd.name !== 'string' || !/^[a-z][a-z-]*$/.test(cmd.name)) {
    throw new Error(`Command in ${file} needs a lowercase name`);
  }
  const hasRun = typeof cmd.run === 'function';
  const hasSubs = cmd.subcommands && typeof cmd.subcommands === 'object';
  if (!hasRun && !hasSubs) throw new Error(`Command ${cmd.name} needs run() or subcommands`);
  if (hasSubs) {
    for (const [sub, fn] of Object.entries(cmd.subcommands)) {
      if (typeof fn !== 'function') throw new Error(`Subcommand ${cmd.name} ${sub} is not a function`);
    }
  }
  return cmd;
}

export async function loadCommands(dir = COMMANDS_DIR) {
  const files = (await readdir(dir)).filter((f) => f.endsWith('.js')).sort();
  const commands = new Map();
  for (const file of files) {
    const mod = await import(pathToFileURL(join(dir, file)).href);
    const list = Array.isArray(mod.default) ? mod.default : [mod.default];
    for (const cmd of list) {
      checkCommand(cmd, file);
      if (commands.has(cmd.name)) throw new Error(`Duplicate command name: ${cmd.name}`);
      commands.set(cmd.name, cmd);
    }
  }
  return commands;
}
