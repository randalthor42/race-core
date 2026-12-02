// Drivers: name, 3-letter short name, preferred car number, country code.

import { Problems, checkString, checkInt, checkBoolean, isPlainObject } from '../util/validate.js';
import { ConflictError, ValidationError } from '../util/errors.js';
import { resolveId } from './ids.js';
import { insert, replace, getById, sortBy, idSet } from './collection.js';

export const DRIVER_NUMBER_MIN = 0;
export const DRIVER_NUMBER_MAX = 999;

/** Default short name: first three letters of the last word of the name. */
export function deriveShortName(name) {
  const words = String(name).trim().split(/\s+/);
  const last = words[words.length - 1] || '';
  const letters = last.normalize('NFKD').replace(/[^A-Za-z]/g, '');
  return letters.slice(0, 3).toUpperCase().padEnd(3, 'X');
}

export function validateDriverInput(input, { partial = false } = {}) {
  if (!isPlainObject(input)) throw new ValidationError('Driver must be an object');
  const p = new Problems('driver');
  const out = {};
  const name = checkString(p, input, 'name', { required: !partial, max: 80 });
  if (name !== undefined) out.name = name;
  if (input.shortName !== undefined && input.shortName !== '') {
    if (typeof input.shortName !== 'string' || !/^[A-Za-z]{3}$/.test(input.shortName.trim())) {
      p.add('shortName', 'must be exactly 3 letters');
    } else {
      out.shortName = input.shortName.trim().toUpperCase();
    }
  }
  const number = checkInt(p, input, 'number', { required: false, min: DRIVER_NUMBER_MIN, max: DRIVER_NUMBER_MAX });
  if (number !== undefined) out.number = number;
  if (input.country !== undefined && input.country !== '') {
    if (typeof input.country !== 'string' || !/^[A-Za-z]{2}$/.test(input.country.trim())) {
      p.add('country', 'must be a 2-letter country code like GB');
    } else {
      out.country = input.country.trim().toUpperCase();
    }
  }
  const active = checkBoolean(p, input, 'active');
  if (active !== undefined) out.active = active;
  p.throwIfAny();
  return out;
}

export function addDriver(drivers, input) {
  const fields = validateDriverInput(input);
  const { id, clash } = resolveId(input.id, fields.name, idSet(drivers));
  if (clash) throw new ConflictError(`Driver already exists: ${id}`, { kind: 'driver', id });
  if (fields.number !== undefined) {
    const holder = drivers.find((d) => d.active !== false && d.number === fields.number);
    if (holder) {
      throw new ConflictError(`Car number ${fields.number} is already used by ${holder.name}`, {
        field: 'number',
        holder: holder.id,
      });
    }
  }
  const driver = {
    id,
    name: fields.name,
    shortName: fields.shortName ?? deriveShortName(fields.name),
    number: fields.number ?? null,
    country: fields.country ?? null,
    active: fields.active ?? true,
  };
  return { drivers: insert(drivers, driver, 'Driver'), driver };
}

export function updateDriver(drivers, id, patch) {
  const current = getById(drivers, id, 'Driver');
  const fields = validateDriverInput(patch, { partial: true });
  if (fields.number !== undefined && fields.number !== current.number) {
    const holder = drivers.find((d) => d.id !== id && d.active !== false && d.number === fields.number);
    if (holder) {
      throw new ConflictError(`Car number ${fields.number} is already used by ${holder.name}`, {
        field: 'number',
        holder: holder.id,
      });
    }
  }
  const driver = { ...current, ...fields };
  return { drivers: replace(drivers, driver, 'Driver'), driver };
}

export function listDrivers(drivers, { active } = {}) {
  const filtered = active === undefined ? drivers : drivers.filter((d) => (d.active !== false) === active);
  return sortBy(filtered, (d) => d.name.toLowerCase());
}

/**
 * Find a driver by id, short name, car number or exact name (case-insensitive).
 * Used by importers where a CSV may name drivers in any of those ways.
 */
export function lookupDriver(drivers, ref) {
  if (ref === undefined || ref === null) return undefined;
  const text = String(ref).trim();
  if (!text) return undefined;
  const byId = drivers.find((d) => d.id === text);
  if (byId) return byId;
  const lower = text.toLowerCase();
  const byName = drivers.filter((d) => d.name.toLowerCase() === lower);
  if (byName.length === 1) return byName[0];
  if (/^[A-Za-z]{3}$/.test(text)) {
    const byShort = drivers.filter((d) => d.shortName === text.toUpperCase());
    if (byShort.length === 1) return byShort[0];
  }
  return undefined;
}
