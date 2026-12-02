// Pure helpers over arrays of records with an `id`. They never mutate the
// input array; each returns a new array so services can save the result.

import { ConflictError, NotFoundError } from '../util/errors.js';

export function findById(list, id) {
  return list.find((item) => item.id === id);
}

export function getById(list, id, what = 'Record') {
  const item = findById(list, id);
  if (!item) throw new NotFoundError(`${what} not found: ${id}`, { kind: what.toLowerCase(), id });
  return item;
}

export function insert(list, record, what = 'Record') {
  if (findById(list, record.id)) {
    throw new ConflictError(`${what} already exists: ${record.id}`, { kind: what.toLowerCase(), id: record.id });
  }
  return [...list, record];
}

export function replace(list, record, what = 'Record') {
  const idx = list.findIndex((item) => item.id === record.id);
  if (idx === -1) throw new NotFoundError(`${what} not found: ${record.id}`, { kind: what.toLowerCase(), id: record.id });
  const out = list.slice();
  out[idx] = record;
  return out;
}

export function remove(list, id, what = 'Record') {
  getById(list, id, what);
  return list.filter((item) => item.id !== id);
}

export function idSet(list) {
  return new Set(list.map((item) => item.id));
}

/** Sort a copy by a key function, falling back to id so the order is stable. */
export function sortBy(list, keyFn) {
  return list.slice().sort((a, b) => {
    const ka = keyFn(a);
    const kb = keyFn(b);
    if (ka < kb) return -1;
    if (ka > kb) return 1;
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  });
}
