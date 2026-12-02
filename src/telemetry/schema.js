// race-core telemetry CSV format (see docs/csv-formats.md):
//
//   t_ms,lap,dist_m,speed_kph,throttle,brake,gear,fuel_ml
//
// t_ms       session time in ms, strictly increasing
// lap        lap number, never decreasing
// dist_m     distance into the current lap in metres
// speed_kph  speed in km/h
// throttle   pedal 0-100 (%)
// brake      pedal 0-100 (%)
// gear       -1 reverse, 0 neutral, 1-10
// fuel_ml    fuel left in millilitres

export const TELEMETRY_COLUMNS = Object.freeze([
  { name: 't_ms', field: 'tMs', integer: true, min: 0, max: 86_400_000 },
  { name: 'lap', field: 'lap', integer: true, min: 0, max: 10_000 },
  { name: 'dist_m', field: 'distM', integer: false, min: 0, max: 30_000 },
  { name: 'speed_kph', field: 'speedKph', integer: false, min: 0, max: 500 },
  { name: 'throttle', field: 'throttle', integer: false, min: 0, max: 100 },
  { name: 'brake', field: 'brake', integer: false, min: 0, max: 100 },
  { name: 'gear', field: 'gear', integer: true, min: -1, max: 10 },
  { name: 'fuel_ml', field: 'fuelMl', integer: true, min: 0, max: 500_000 },
]);

export const TELEMETRY_HEADER = TELEMETRY_COLUMNS.map((c) => c.name);

export const DEFAULT_TELEMETRY_SETTINGS = Object.freeze({
  distanceTolerancePct: 3,
  pitSpeedKph: 80,
  maxSampleGapMs: 2000,
});

/** Turn a sample object back into a CSV line (used by the generator and tests). */
export function sampleToCsvLine(sample) {
  return TELEMETRY_COLUMNS.map((c) => sample[c.field]).join(',');
}

export function samplesToCsv(samples) {
  return `${[TELEMETRY_HEADER.join(','), ...samples.map(sampleToCsvLine)].join('\n')}\n`;
}
