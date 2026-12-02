// Minimal argv parser for the CLI: positionals plus --name value / --name=value
// / --flag. Option names listed in `booleans` never consume the next word.

import { UsageError } from './errors.js';

export function parseArgv(argv, { booleans = [], aliases = {} } = {}) {
  const positionals = [];
  const options = {};
  const boolSet = new Set(booleans);
  for (let i = 0; i < argv.length; i++) {
    const word = argv[i];
    if (word === '--') {
      positionals.push(...argv.slice(i + 1));
      break;
    }
    if (word.startsWith('--') && word.length > 2) {
      const eq = word.indexOf('=');
      let optName = eq === -1 ? word.slice(2) : word.slice(2, eq);
      optName = aliases[optName] || optName;
      if (eq !== -1) {
        options[optName] = word.slice(eq + 1);
      } else if (boolSet.has(optName)) {
        options[optName] = true;
      } else if (i + 1 < argv.length && !argv[i + 1].startsWith('--')) {
        options[optName] = argv[i + 1];
        i++;
      } else {
        options[optName] = true;
      }
      continue;
    }
    if (word.startsWith('-') && word.length === 2 && aliases[word.slice(1)]) {
      const optName = aliases[word.slice(1)];
      if (boolSet.has(optName)) {
        options[optName] = true;
      } else if (i + 1 < argv.length) {
        options[optName] = argv[i + 1];
        i++;
      } else {
        throw new UsageError(`Option ${word} needs a value`);
      }
      continue;
    }
    positionals.push(word);
  }
  return { positionals, options };
}

export function requireOption(options, optName, usage) {
  const value = options[optName];
  if (value === undefined || value === true || value === '') {
    throw new UsageError(`Missing --${optName}${usage ? `\nUsage: ${usage}` : ''}`);
  }
  return String(value);
}

export function optionInt(options, optName, fallback) {
  const value = options[optName];
  if (value === undefined) return fallback;
  if (value === true || !/^\d+$/.test(String(value))) {
    throw new UsageError(`--${optName} must be a whole number`);
  }
  return Number(value);
}

export function optionChoice(options, optName, choices, fallback) {
  const value = options[optName];
  if (value === undefined) return fallback;
  if (!choices.includes(value)) {
    throw new UsageError(`--${optName} must be one of: ${choices.join(', ')}`);
  }
  return value;
}
