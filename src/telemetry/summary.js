// Session summary from classified laps: best and average valid lap, laps
// completed, fuel per lap, top speed.

import { averageMs } from '../time/duration.js';

function fuelUsed(lap) {
  if (!Number.isInteger(lap.fuelStartMl) || !Number.isInteger(lap.fuelEndMl)) return null;
  const used = lap.fuelStartMl - lap.fuelEndMl;
  return used >= 0 ? used : null;
}

export function summarizeSession(laps) {
  const valid = laps.filter((l) => l.valid);
  let best = null;
  for (const l of valid) {
    if (!best || l.timeMs < best.timeMs) best = { lap: l.lap, timeMs: l.timeMs };
  }
  const fuel = valid.map(fuelUsed).filter((v) => v !== null);
  const first = laps[0];
  const last = laps[laps.length - 1];
  return {
    lapCount: laps.length,
    lapsCompleted: laps.filter((l) => l.complete).length,
    validLaps: valid.length,
    invalidLaps: laps.length - valid.length,
    bestLap: best,
    averageValidLapMs: averageMs(valid.map((l) => l.timeMs)),
    fuelPerLapMl: {
      avg: fuel.length ? Math.round(fuel.reduce((a, b) => a + b, 0) / fuel.length) : null,
      max: fuel.length ? Math.max(...fuel) : null,
    },
    fuelUsedMl: first && last ? Math.max(0, first.fuelStartMl - last.fuelEndMl) : 0,
    topSpeedKph: laps.length ? Math.max(...laps.map((l) => l.topSpeedKph)) : null,
    totalDistanceM: Math.round(laps.reduce((sum, l) => sum + l.coveredM, 0)),
    durationMs: first && last ? last.endMs - first.startMs : 0,
    sampleCount: laps.reduce((sum, l) => sum + l.sampleCount, 0),
  };
}

/** Each valid lap compared to the best one. */
export function deltasToBest(laps) {
  const valid = laps.filter((l) => l.valid);
  if (!valid.length) return laps.map((l) => ({ lap: l.lap, deltaMs: null }));
  const best = Math.min(...valid.map((l) => l.timeMs));
  return laps.map((l) => ({ lap: l.lap, deltaMs: l.valid ? l.timeMs - best : null }));
}
