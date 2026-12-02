// Car classes ("GT3", "LMP2"). v1 classifies all classes together; per-class
// results are on the roadmap, but entries already carry their class.

import { Problems, checkString, isPlainObject } from '../util/validate.js';
import { ConflictError, ValidationError } from '../util/errors.js';
import { resolveId } from './ids.js';
import { insert, sortBy, idSet } from './collection.js';

export function validateClassInput(input) {
  if (!isPlainObject(input)) throw new ValidationError('Car class must be an object');
  const p = new Problems('car class');
  const name = checkString(p, input, 'name', { max: 40 });
  p.throwIfAny();
  return { name };
}

export function addCarClass(classes, input) {
  const { name } = validateClassInput(input);
  const { id, clash } = resolveId(input.id, name, idSet(classes));
  if (clash) throw new ConflictError(`Car class already exists: ${id}`, { kind: 'class', id });
  const carClass = { id, name };
  return { classes: insert(classes, carClass, 'Car class'), carClass };
}

export function listCarClasses(classes) {
  return sortBy(classes, (c) => c.name.toLowerCase());
}

export function lookupCarClass(classes, ref) {
  if (ref === undefined || ref === null) return undefined;
  const text = String(ref).trim();
  if (!text) return undefined;
  return classes.find((c) => c.id === text) || classes.find((c) => c.name.toLowerCase() === text.toLowerCase());
}
