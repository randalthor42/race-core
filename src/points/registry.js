// Registry of points systems. Systems are JSON files in config/points/; adding
// a file adds a system, nothing else needs to change.

import { readdir, readFile } from 'node:fs/promises';
import { join, basename } from 'node:path';
import { validatePointsSystem } from './systems.js';
import { ConflictError, NotFoundError, ValidationError } from '../util/errors.js';
import { defaultStatuses } from '../results/statuses.js';

export function createPointsRegistry({ statuses = defaultStatuses() } = {}) {
  const systems = new Map();
  return {
    register(def, source) {
      const system = validatePointsSystem(def, { statuses, source });
      if (systems.has(system.id)) throw new ConflictError(`Points system already registered: ${system.id}`);
      systems.set(system.id, system);
      return system;
    },
    has(id) {
      return systems.has(id);
    },
    get(id) {
      const system = systems.get(id);
      if (!system) {
        throw new NotFoundError(`Unknown points system: ${id}. Known: ${[...systems.keys()].sort().join(', ')}`);
      }
      return system;
    },
    list() {
      return [...systems.values()].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
    },
    get size() {
      return systems.size;
    },
  };
}

/** Load every *.json file in `dir`. The file name must match the system id. */
export async function loadPointsDir(dir, options = {}) {
  const registry = createPointsRegistry(options);
  let files;
  try {
    files = (await readdir(dir)).filter((f) => f.endsWith('.json')).sort();
  } catch (err) {
    if (err.code === 'ENOENT') throw new NotFoundError(`Points folder not found: ${dir}`);
    throw err;
  }
  for (const file of files) {
    const text = await readFile(join(dir, file), 'utf8');
    let def;
    try {
      def = JSON.parse(text);
    } catch (err) {
      throw new ValidationError(`Points file ${file} is not valid JSON: ${err.message}`);
    }
    const expected = basename(file, '.json');
    if (def && def.id !== expected) {
      throw new ValidationError(`Points file ${file} has id "${def.id}"; it must match the file name ("${expected}")`);
    }
    registry.register(def, `points file ${file}`);
  }
  return registry;
}
