// Injected clock. Domain code takes a clock instead of calling Date.now() so
// tests and generators stay deterministic.

export function systemClock() {
  return {
    now: () => new Date(),
    nowMs: () => Date.now(),
    today: () => new Date().toISOString().slice(0, 10),
  };
}

export function fixedClock(start = '2026-01-01T00:00:00.000Z') {
  let current = new Date(start).getTime();
  if (Number.isNaN(current)) throw new RangeError(`fixedClock: invalid start time ${start}`);
  return {
    now: () => new Date(current),
    nowMs: () => current,
    today: () => new Date(current).toISOString().slice(0, 10),
    advance(ms) {
      current += ms;
      return new Date(current);
    },
    set(iso) {
      const t = new Date(iso).getTime();
      if (Number.isNaN(t)) throw new RangeError(`fixedClock.set: invalid time ${iso}`);
      current = t;
    },
  };
}

/** Compact timestamp safe for file names on every platform: 20260102T030405Z. */
export function fileStamp(date) {
  return date.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
}
