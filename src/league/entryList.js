// Entry list of a season: which drivers race, for which team, in which class
// and with which car number. Car numbers and drivers are unique per season.

import { Problems, toInt, isPlainObject } from '../util/validate.js';
import { ConflictError, NotFoundError, ValidationError } from '../util/errors.js';

export const CAR_NUMBER_MIN = 0;
export const CAR_NUMBER_MAX = 999;

/** Check one entry against known drivers/teams/classes; returns the clean entry. */
export function validateEntry(input, { drivers, teams, classes }, problems = new Problems('entry'), where = '') {
  if (!isPlainObject(input)) {
    problems.add(`${where}entry`, 'must be an object');
    return null;
  }
  const driverIds = new Set(drivers.map((d) => d.id));
  const teamIds = new Set(teams.map((t) => t.id));
  const classIds = new Set(classes.map((c) => c.id));
  const entry = { driverId: null, teamId: null, classId: null, carNumber: null };
  if (!input.driverId) problems.add(`${where}driverId`, 'is required');
  else if (!driverIds.has(input.driverId)) problems.add(`${where}driverId`, `unknown driver ${input.driverId}`);
  else entry.driverId = input.driverId;
  if (input.teamId) {
    if (!teamIds.has(input.teamId)) problems.add(`${where}teamId`, `unknown team ${input.teamId}`);
    else entry.teamId = input.teamId;
  }
  if (input.classId) {
    if (!classIds.has(input.classId)) problems.add(`${where}classId`, `unknown class ${input.classId}`);
    else entry.classId = input.classId;
  }
  const n = toInt(input.carNumber);
  if (input.carNumber === undefined || input.carNumber === null || input.carNumber === '') {
    problems.add(`${where}carNumber`, 'is required');
  } else if (Number.isNaN(n) || n < CAR_NUMBER_MIN || n > CAR_NUMBER_MAX) {
    problems.add(`${where}carNumber`, `must be a whole number from ${CAR_NUMBER_MIN} to ${CAR_NUMBER_MAX}`);
  } else {
    entry.carNumber = n;
  }
  return entry;
}

/** Problems with duplicates across a list of entries. */
export function findDuplicates(entries) {
  const problems = [];
  const seenDriver = new Map();
  const seenNumber = new Map();
  entries.forEach((e, i) => {
    if (e.driverId) {
      if (seenDriver.has(e.driverId)) {
        problems.push({ field: `entries[${i}].driverId`, reason: `driver ${e.driverId} is entered twice` });
      } else seenDriver.set(e.driverId, i);
    }
    if (e.carNumber !== null && e.carNumber !== undefined) {
      if (seenNumber.has(e.carNumber)) {
        problems.push({ field: `entries[${i}].carNumber`, reason: `car number ${e.carNumber} is used twice` });
      } else seenNumber.set(e.carNumber, i);
    }
  });
  return problems;
}

export function buildEntryList(seasonId, entries, refs) {
  if (!Array.isArray(entries)) throw new ValidationError('entries must be a list');
  const problems = new Problems('entry list');
  const clean = entries.map((e, i) => validateEntry(e, refs, problems, `entries[${i}].`));
  for (const d of findDuplicates(clean.filter(Boolean))) problems.add(d.field, d.reason);
  problems.throwIfAny();
  return { id: seasonId, seasonId, entries: sortEntries(clean) };
}

export function sortEntries(entries) {
  return entries.slice().sort((a, b) => a.carNumber - b.carNumber);
}

export function addEntry(list, input, refs) {
  const problems = new Problems('entry');
  const entry = validateEntry(input, refs, problems);
  problems.throwIfAny();
  if (list.entries.some((e) => e.driverId === entry.driverId)) {
    throw new ConflictError(`Driver ${entry.driverId} is already entered`, { field: 'driverId' });
  }
  const holder = list.entries.find((e) => e.carNumber === entry.carNumber);
  if (holder) {
    throw new ConflictError(`Car number ${entry.carNumber} is already used by ${holder.driverId}`, { field: 'carNumber' });
  }
  return { ...list, entries: sortEntries([...list.entries, entry]) };
}

export function removeEntry(list, driverId) {
  if (!list.entries.some((e) => e.driverId === driverId)) {
    throw new NotFoundError(`Driver ${driverId} is not on the entry list`);
  }
  return { ...list, entries: list.entries.filter((e) => e.driverId !== driverId) };
}

/** Merge new entries into an existing list; entries for the same driver are replaced. */
export function mergeEntries(list, incoming) {
  const byDriver = new Map(list.entries.map((e) => [e.driverId, e]));
  for (const e of incoming) byDriver.set(e.driverId, e);
  const merged = [...byDriver.values()];
  const dups = findDuplicates(merged);
  if (dups.length) {
    throw new ConflictError(`Merged entry list has duplicates: ${dups.map((d) => d.reason).join('; ')}`, {
      problems: dups,
    });
  }
  return { ...list, entries: sortEntries(merged) };
}

export function entryForDriver(list, driverId) {
  return list?.entries.find((e) => e.driverId === driverId);
}

export function entryForCarNumber(list, carNumber) {
  const n = toInt(carNumber);
  if (Number.isNaN(n)) return undefined;
  return list?.entries.find((e) => e.carNumber === n);
}

export function emptyEntryList(seasonId) {
  return { id: seasonId, seasonId, entries: [] };
}
