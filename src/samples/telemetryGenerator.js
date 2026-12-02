// Seeded fake telemetry: one session on a made-up 4.2 km track with an
// out-lap, an in-lap and one incomplete lap (a spin followed by a reset).
// Same seed -> byte-identical CSV on every platform.
//
// The speed profile is a simple lap-sim envelope: each corner has an apex
// speed; the car brakes into it and accelerates out of it at fixed rates.

import { createRng } from '../util/rng.js';
import { samplesToCsv } from '../telemetry/schema.js';

export const SAMPLE_TRACK = Object.freeze({
  id: 'northfield-circuit',
  name: 'Northfield Circuit',
  lengthM: 4200,
  corners: Object.freeze([
    { at: 350, apexKph: 85 },
    { at: 900, apexKph: 140 },
    { at: 1350, apexKph: 70 },
    { at: 1900, apexKph: 180 },
    { at: 2400, apexKph: 110 },
    { at: 2850, apexKph: 95 },
    { at: 3400, apexKph: 150 },
    { at: 3900, apexKph: 75 },
  ]),
});

const KPH = 1 / 3.6;
const BRAKE_MS2 = 11;
const ACCEL_MS2 = 4.5;
const VMAX_KPH = 255;
const PIT_LIMIT_KPH = 60;

/** Speed limit (m/s) at each whole metre of the lap for a given pace factor. */
export function speedProfile(track, { paceFactor = 1 } = {}) {
  const n = track.lengthM;
  const vmax = VMAX_KPH * KPH * paceFactor;
  const profile = new Float64Array(n);
  for (let d = 0; d < n; d++) {
    let v = vmax;
    for (const c of track.corners) {
      const apex = c.apexKph * KPH * paceFactor;
      // distance to the corner ahead (wrapping) and from the corner behind
      const ahead = (c.at - d + n) % n;
      const behind = (d - c.at + n) % n;
      v = Math.min(v, Math.sqrt(apex * apex + 2 * BRAKE_MS2 * ahead), Math.sqrt(apex * apex + 2 * ACCEL_MS2 * behind));
    }
    profile[d] = v;
  }
  return profile;
}

function gearFor(kph) {
  if (kph < 5) return 1;
  if (kph < 60) return 2;
  if (kph < 95) return 3;
  if (kph < 130) return 4;
  if (kph < 170) return 5;
  if (kph < 210) return 6;
  return 7;
}

function round1(n) {
  return Math.round(n * 10) / 10;
}

/**
 * Generate a telemetry session. Returns { samples, csv, track, plan }.
 * options: { seed, laps, sampleMs, outLap, inLap, incompleteLap }
 */
export function generateTelemetry({
  seed = 7,
  laps = 15,
  sampleMs = 200,
  incompleteLap = 9,
  track = SAMPLE_TRACK,
  startFuelMl = 60000,
} = {}) {
  if (!Number.isInteger(laps) || laps < 3) throw new RangeError('generateTelemetry needs at least 3 laps');
  if (incompleteLap !== null && (incompleteLap <= 1 || incompleteLap >= laps)) {
    throw new RangeError('incompleteLap must be between the out-lap and the in-lap');
  }
  const rng = createRng(seed);
  const dt = sampleMs / 1000;
  const L = track.lengthM;
  const samples = [];
  let t = 0;
  let fuel = startFuelMl;
  // distance already past the line when a lap starts (samples rarely land on it)
  let carry = 0;
  let lapSpeed = null;

  for (let lap = 1; lap <= laps; lap++) {
    const isOut = lap === 1;
    const isIn = lap === laps;
    const isIncomplete = lap === incompleteLap;
    // out-lap on cold tyres is slower; every lap varies a little
    const pace = (isOut ? 0.93 : 1) * (1 + rng.normal(0, 0.006));
    const profile = speedProfile(track, { paceFactor: pace });
    const stopAt = isIncomplete ? Math.floor(L * rng.float(0.45, 0.65)) : null;
    let d = carry;
    carry = 0;
    let spun = false;
    let stoppedFor = 0;
    let speed = profile[0];
    if (isOut) speed = PIT_LIMIT_KPH * KPH;
    else if (lapSpeed !== null) speed = lapSpeed;

    while (d < L) {
      const idx = Math.min(L - 1, Math.floor(d));
      let target = profile[idx];
      if (isOut && d < 400) target = Math.min(target, PIT_LIMIT_KPH * KPH);
      if (isIn && d > L - 500) target = Math.min(target, PIT_LIMIT_KPH * KPH);
      if (stopAt !== null && d >= stopAt) spun = true;
      if (spun) target = 0;

      // follow the target within the car's braking / acceleration limits
      let throttle;
      let brake;
      if (target > speed) {
        speed = Math.min(target, speed + ACCEL_MS2 * dt);
        throttle = speed >= VMAX_KPH * KPH * pace - 0.5 ? 85 : 100;
        brake = 0;
      } else if (target < speed - 0.3) {
        const decel = spun ? BRAKE_MS2 * 0.6 : BRAKE_MS2;
        speed = Math.max(target, speed - decel * dt);
        throttle = 0;
        brake = spun ? 40 : Math.min(100, Math.round(60 + 40 * rng.next()));
      } else {
        speed = target;
        throttle = Math.round(35 + 20 * rng.next());
        brake = 0;
      }
      const kph = Math.max(0, speed / KPH + (speed > 1 ? rng.normal(0, 0.4) : 0));
      samples.push({
        tMs: Math.round(t * 1000),
        lap,
        distM: round1(d),
        speedKph: round1(kph),
        throttle: Math.round(throttle),
        brake: Math.round(brake),
        gear: gearFor(kph),
        fuelMl: Math.round(fuel),
      });
      fuel = Math.max(0, fuel - (8 + 22 * (throttle / 100)) * dt);
      t += dt;
      d += speed * dt;

      if (d >= L) {
        carry = d - L;
        lapSpeed = speed;
      }
      if (spun && speed <= 0) {
        stoppedFor += dt;
        if (stoppedFor >= 3) {
          // sim "reset to track": nothing is recorded for a while, the car
          // comes back at the start line on the next lap
          t += 20 + rng.float(0, 5);
          lapSpeed = null;
          break;
        }
      }
    }
  }
  return { samples, csv: samplesToCsv(samples), track, plan: { laps, incompleteLap, sampleMs, seed } };
}
