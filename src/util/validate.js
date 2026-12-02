// Small validation toolkit. Validators collect field problems into a list so
// a caller can report every problem at once instead of the first one only.

import { ValidationError } from './errors.js';

export class Problems {
  constructor(context = 'input') {
    this.context = context;
    this.items = [];
  }

  add(field, reason) {
    this.items.push({ field, reason });
    return this;
  }

  get ok() {
    return this.items.length === 0;
  }

  throwIfAny(message) {
    if (!this.ok) {
      const summary = this.items.map((p) => `${p.field}: ${p.reason}`).join('; ');
      throw new ValidationError(message || `Invalid ${this.context}: ${summary}`, { problems: this.items });
    }
  }
}

export function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

export function isNonEmptyString(value) {
  return typeof value === 'string' && value.trim().length > 0;
}

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

export function isIsoDate(value) {
  if (typeof value !== 'string') return false;
  const m = ISO_DATE.exec(value);
  if (!m) return false;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  if (mo < 1 || mo > 12 || d < 1) return false;
  const daysInMonth = new Date(Date.UTC(y, mo, 0)).getUTCDate();
  return d <= daysInMonth;
}

export function isSlug(value) {
  return typeof value === 'string' && value.length <= 64 && /^[a-z0-9]+(?:[-_][a-z0-9]+)*$/.test(value);
}

export function isHexColour(value) {
  return typeof value === 'string' && /^#[0-9a-fA-F]{6}$/.test(value);
}

/** Parse an integer from a string or number. Returns NaN when not a clean integer. */
export function toInt(value) {
  if (typeof value === 'number') return Number.isInteger(value) ? value : NaN;
  if (typeof value !== 'string') return NaN;
  const t = value.trim();
  if (!/^[-+]?\d+$/.test(t)) return NaN;
  return Number(t);
}

/** Parse a finite decimal number from a string or number. Returns NaN otherwise. */
export function toNumber(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : NaN;
  if (typeof value !== 'string') return NaN;
  const t = value.trim();
  if (!/^[-+]?(\d+\.?\d*|\.\d+)([eE][-+]?\d+)?$/.test(t)) return NaN;
  return Number(t);
}

function isBlank(value) {
  return value === undefined || value === null || value === '';
}

export function checkString(problems, obj, field, { required = true, max = 200 } = {}) {
  const value = obj[field];
  if (isBlank(value)) {
    if (required) problems.add(field, 'is required');
    return undefined;
  }
  if (typeof value !== 'string') {
    problems.add(field, 'must be a string');
    return undefined;
  }
  const trimmed = value.trim();
  if (!trimmed) {
    if (required) problems.add(field, 'is required');
    return undefined;
  }
  if (trimmed.length > max) {
    problems.add(field, `must be at most ${max} characters`);
    return undefined;
  }
  return trimmed;
}

export function checkInt(problems, obj, field, { required = true, min = -Infinity, max = Infinity } = {}) {
  const raw = obj[field];
  if (isBlank(raw)) {
    if (required) problems.add(field, 'is required');
    return undefined;
  }
  const n = toInt(raw);
  if (Number.isNaN(n)) {
    problems.add(field, 'must be an integer');
    return undefined;
  }
  if (n < min || n > max) {
    problems.add(field, `must be between ${min} and ${max}`);
    return undefined;
  }
  return n;
}

export function checkEnum(problems, obj, field, allowed, { required = true } = {}) {
  const value = obj[field];
  if (isBlank(value)) {
    if (required) problems.add(field, 'is required');
    return undefined;
  }
  if (!allowed.includes(value)) {
    problems.add(field, `must be one of: ${allowed.join(', ')}`);
    return undefined;
  }
  return value;
}

export function checkBoolean(problems, obj, field, { required = false, fallback = undefined } = {}) {
  const value = obj[field];
  if (isBlank(value)) {
    if (required) problems.add(field, 'is required');
    return fallback;
  }
  if (typeof value === 'boolean') return value;
  if (value === 'true' || value === 'yes' || value === '1') return true;
  if (value === 'false' || value === 'no' || value === '0') return false;
  problems.add(field, 'must be true or false');
  return fallback;
}

export function checkDate(problems, obj, field, { required = true } = {}) {
  const value = obj[field];
  if (isBlank(value)) {
    if (required) problems.add(field, 'is required');
    return undefined;
  }
  if (!isIsoDate(value)) {
    problems.add(field, 'must be a date like 2026-03-14');
    return undefined;
  }
  return value;
}

export function checkSlug(problems, obj, field, { required = true } = {}) {
  const value = obj[field];
  if (isBlank(value)) {
    if (required) problems.add(field, 'is required');
    return undefined;
  }
  if (!isSlug(value)) {
    problems.add(field, 'must be lowercase letters, digits, "-" or "_"');
    return undefined;
  }
  return value;
}
