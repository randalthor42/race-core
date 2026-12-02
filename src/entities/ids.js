// Ids are short readable slugs ("northfield-circuit", "summer-cup-2026-r3").
// They are derived from names so the same input always gives the same id.

import { ValidationError } from '../util/errors.js';
import { isSlug } from '../util/validate.js';

const ACCENTS = /[̀-ͯ]/g;

export function slugify(text, { max = 48 } = {}) {
  if (typeof text !== 'string') return '';
  const slug = text
    .normalize('NFKD')
    .replace(ACCENTS, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  if (slug.length <= max) return slug;
  return slug.slice(0, max).replace(/-+$/g, '');
}

/** First free id among base, base-2, base-3 … given a Set (or array) of taken ids. */
export function uniqueId(base, taken) {
  const used = taken instanceof Set ? taken : new Set(taken);
  if (!base) throw new ValidationError('Cannot build an id from an empty name');
  if (!used.has(base)) return base;
  for (let n = 2; n < 10000; n++) {
    const candidate = `${base}-${n}`;
    if (!used.has(candidate)) return candidate;
  }
  throw new ValidationError(`No free id left for ${base}`);
}

/** Use the given id (validated) or derive one from the name. */
export function resolveId(input, name, taken) {
  if (input !== undefined && input !== null && input !== '') {
    if (!isSlug(input)) {
      throw new ValidationError(`Invalid id "${input}": use lowercase letters, digits, "-" or "_"`, {
        problems: [{ field: 'id', reason: 'invalid slug' }],
      });
    }
    const used = taken instanceof Set ? taken : new Set(taken);
    if (used.has(input)) return { id: input, clash: true };
    return { id: input, clash: false };
  }
  return { id: uniqueId(slugify(name), taken), clash: false };
}

export function isValidId(value) {
  return isSlug(value);
}
