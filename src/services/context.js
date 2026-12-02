// Wires config, store, clock and registries together and builds the services.
// CLI commands and HTTP routes only ever talk to `ctx.services`.

import { resolve } from 'node:path';
import { loadConfig } from '../config.js';
import { openFileStore } from '../store/fileStore.js';
import { createMemoryStore } from '../store/memoryStore.js';
import { loadMigrations } from '../store/migrate.js';
import { systemClock } from '../util/clock.js';
import { createEntityService } from './entityService.js';
import { createLeagueService } from './leagueService.js';
import { createResultsService } from './resultsService.js';
import { defaultStatuses } from '../results/statuses.js';

/** Build the service objects on top of an opened store. */
export function buildServices(ctx) {
  return {
    entities: createEntityService(ctx),
    leagues: createLeagueService(ctx),
    results: createResultsService(ctx),
  };
}

export async function createContext({
  config = loadConfig(),
  store,
  storePath,
  cwd = process.cwd(),
  clock = systemClock(),
  createStore = true,
} = {}) {
  let theStore = store;
  if (!theStore) {
    const file = resolve(cwd, storePath || config.storePath);
    theStore = await openFileStore(file, { clock, create: createStore });
  }
  const ctx = { config, store: theStore, clock, statuses: defaultStatuses() };
  ctx.services = buildServices(ctx);
  return ctx;
}

/** Context on a fresh in-memory store; used by tests, the demo and generators. */
export async function createMemoryContext({ config = loadConfig(), clock = systemClock(), initial } = {}) {
  const migrations = await loadMigrations();
  const store = createMemoryStore({ migrations, initial });
  return createContext({ config, store, clock });
}
