// Durations: race totals ("1:32:05.123"), session lengths ("45m", "1h30m").

import { ValidationError } from '../util/errors.js';
import { formatLapTime, TIME_UNITS } from './laptime.js';

const { MS_PER_SECOND, MS_PER_MINUTE, MS_PER_HOUR } = TIME_UNITS;

/** Race total: always shows hours when the race went past one hour. */
export function formatDuration(ms) {
  return formatLapTime(ms);
}

/**
 * Parse a human session length: "90m", "1h30m", "1h 30m", "45s", "2h", "90".
 * A bare number means minutes. Returns milliseconds.
 */
export function parseDuration(input) {
  if (typeof input === 'number') {
    if (!Number.isFinite(input) || input < 0) {
      throw new ValidationError(`Invalid duration: ${input}`, { input });
    }
    return Math.round(input * MS_PER_MINUTE);
  }
  if (typeof input !== 'string' || !input.trim()) {
    throw new ValidationError('Invalid duration: empty', { input });
  }
  const text = input.trim().toLowerCase().replace(/\s+/g, '');
  if (/^\d+$/.test(text)) return Number(text) * MS_PER_MINUTE;
  const re = /(\d+)(h|m|s)/g;
  let total = 0;
  let consumed = 0;
  let lastUnit = '';
  const order = { h: 0, m: 1, s: 2 };
  for (const m of text.matchAll(re)) {
    if (m.index !== consumed) break;
    const unit = m[2];
    if (lastUnit && order[unit] <= order[lastUnit]) {
      throw new ValidationError(`Invalid duration "${input}": units out of order`, { input });
    }
    lastUnit = unit;
    const n = Number(m[1]);
    total += unit === 'h' ? n * MS_PER_HOUR : unit === 'm' ? n * MS_PER_MINUTE : n * MS_PER_SECOND;
    consumed += m[0].length;
  }
  if (consumed !== text.length || consumed === 0) {
    throw new ValidationError(`Invalid duration "${input}": use forms like 45m, 1h30m or 90s`, { input });
  }
  return total;
}

/** Whole minutes as "45m", "1h", "1h 30m". */
export function formatMinutes(minutes) {
  if (!Number.isInteger(minutes) || minutes < 0) {
    throw new RangeError(`formatMinutes expects whole minutes >= 0, got ${minutes}`);
  }
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}m`;
}

/** Average of whole-ms values, rounded to the nearest ms. null for an empty list. */
export function averageMs(values) {
  const list = values.filter((v) => Number.isFinite(v));
  if (!list.length) return null;
  return Math.round(list.reduce((a, b) => a + b, 0) / list.length);
}
