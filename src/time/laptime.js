// Lap times are integer milliseconds everywhere. This module turns the text
// forms people type ("1:23.456", "83.456", "1:02:03.004") into ms and back.

import { ValidationError } from '../util/errors.js';

const MS_PER_SECOND = 1000;
const MS_PER_MINUTE = 60 * MS_PER_SECOND;
const MS_PER_HOUR = 60 * MS_PER_MINUTE;

function fail(input, reason) {
  throw new ValidationError(`Invalid lap time "${input}": ${reason}`, { input, reason });
}

function parseSecondsPart(text, input) {
  const m = /^(\d+)(?:\.(\d{1,3}))?$/.exec(text);
  if (!m) {
    if (/\.\d{4,}$/.test(text)) fail(input, 'at most 3 decimal places (milliseconds)');
    fail(input, 'expected seconds like 23.456');
  }
  const whole = Number(m[1]);
  const frac = m[2] ? Number(m[2].padEnd(3, '0')) : 0;
  return { whole, frac };
}

/**
 * Parse a lap or race time into integer milliseconds.
 * Accepts "83.456", "1:23.456", "1:02:03.004", "83", "1:23.4" (= 1:23.400).
 */
export function parseLapTime(input) {
  if (typeof input === 'number') {
    if (!Number.isInteger(input) || input < 0) fail(input, 'numbers must be whole milliseconds >= 0');
    return input;
  }
  if (typeof input !== 'string') fail(input, 'expected text');
  const text = input.trim();
  if (!text) fail(input, 'empty');
  if (text.startsWith('-')) fail(input, 'negative times are not allowed');
  const parts = text.split(':');
  if (parts.length > 3) fail(input, 'too many ":" separators');
  for (const p of parts.slice(0, -1)) {
    if (!/^\d+$/.test(p)) fail(input, 'hours and minutes must be whole numbers');
  }
  const { whole: seconds, frac } = parseSecondsPart(parts[parts.length - 1], input);
  if (parts.length === 1) {
    return seconds * MS_PER_SECOND + frac;
  }
  if (seconds >= 60) fail(input, 'seconds must be below 60 when minutes are given');
  if (parts.length === 2) {
    const minutes = Number(parts[0]);
    return minutes * MS_PER_MINUTE + seconds * MS_PER_SECOND + frac;
  }
  const hours = Number(parts[0]);
  const minutes = Number(parts[1]);
  if (minutes >= 60) fail(input, 'minutes must be below 60 when hours are given');
  if (parts[1].length !== 2) fail(input, 'minutes must have two digits when hours are given');
  return hours * MS_PER_HOUR + minutes * MS_PER_MINUTE + seconds * MS_PER_SECOND + frac;
}

/** Like parseLapTime but returns null for blank input instead of throwing. */
export function parseOptionalLapTime(input) {
  if (input === undefined || input === null) return null;
  if (typeof input === 'string' && input.trim() === '') return null;
  return parseLapTime(input);
}

export function isLapTimeText(input) {
  try {
    parseLapTime(input);
    return true;
  } catch {
    return false;
  }
}

function pad(n, width) {
  return String(n).padStart(width, '0');
}

/**
 * Format milliseconds as "1:23.456" (or "1:02:03.004" past an hour).
 * With { compact: true } times under a minute drop the minutes: "59.123".
 */
export function formatLapTime(ms, { compact = false } = {}) {
  if (ms === null || ms === undefined) return '';
  if (!Number.isInteger(ms) || ms < 0) {
    throw new RangeError(`formatLapTime expects whole milliseconds >= 0, got ${ms}`);
  }
  const hours = Math.floor(ms / MS_PER_HOUR);
  const minutes = Math.floor((ms % MS_PER_HOUR) / MS_PER_MINUTE);
  const seconds = Math.floor((ms % MS_PER_MINUTE) / MS_PER_SECOND);
  const millis = ms % MS_PER_SECOND;
  if (hours > 0) return `${hours}:${pad(minutes, 2)}:${pad(seconds, 2)}.${pad(millis, 3)}`;
  if (compact && minutes === 0) return `${seconds}.${pad(millis, 3)}`;
  return `${minutes}:${pad(seconds, 2)}.${pad(millis, 3)}`;
}

/** Difference a - b formatted with a sign: "+0.412", "-1.050". */
export function formatDelta(ms) {
  if (ms === null || ms === undefined) return '';
  const sign = ms < 0 ? '-' : '+';
  return `${sign}${formatLapTime(Math.abs(ms), { compact: true })}`;
}

export const TIME_UNITS = Object.freeze({ MS_PER_SECOND, MS_PER_MINUTE, MS_PER_HOUR });
