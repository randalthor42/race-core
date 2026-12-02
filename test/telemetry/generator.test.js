import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { generateTelemetry, speedProfile, SAMPLE_TRACK } from '../../src/samples/telemetryGenerator.js';
import { analyzeTelemetry } from '../../src/telemetry/analyze.js';
import { ISSUES } from '../../src/telemetry/lapValidity.js';

describe('telemetry generator', () => {
  const gen = generateTelemetry({ seed: 7 });
  const analysis = analyzeTelemetry(gen.csv, { trackLengthM: SAMPLE_TRACK.lengthM });

  test('same seed gives byte-identical CSV', () => {
    assert.equal(generateTelemetry({ seed: 7 }).csv, gen.csv);
  });
  test('different seed gives different data', () => {
    assert.notEqual(generateTelemetry({ seed: 8 }).csv, gen.csv);
  });
  test('15 laps with an out-lap, an in-lap and one incomplete lap', () => {
    assert.equal(analysis.laps.length, 15);
    assert.equal(analysis.laps[0].kind, 'out');
    assert.equal(analysis.laps[14].kind, 'in');
    const incomplete = analysis.laps.filter((l) => l.issues.includes(ISSUES.INCOMPLETE));
    assert.deepEqual(
      incomplete.map((l) => l.lap),
      [9],
    );
    assert.equal(analysis.summary.validLaps, 12);
  });
  test('the import report is clean', () => {
    assert.deepEqual(analysis.report.errors, []);
    assert.deepEqual(analysis.report.warnings, []);
  });
  test('valid laps are believable for a 4.2 km track', () => {
    for (const lap of analysis.laps.filter((l) => l.valid)) {
      assert.ok(lap.timeMs > 80000 && lap.timeMs < 95000, `lap ${lap.lap} ${lap.timeMs}`);
      assert.ok(lap.topSpeedKph > 230 && lap.topSpeedKph < 270);
      const fuel = lap.fuelStartMl - lap.fuelEndMl;
      assert.ok(fuel > 1500 && fuel < 2600, `fuel ${fuel}`);
    }
    assert.ok(analysis.laps[0].timeMs > analysis.summary.bestLap.timeMs);
  });
  test('samples are well formed', () => {
    let prev = -1;
    for (const s of gen.samples) {
      assert.ok(s.tMs > prev);
      prev = s.tMs;
      assert.ok(s.throttle >= 0 && s.throttle <= 100);
      assert.ok(s.brake >= 0 && s.brake <= 100);
      assert.ok(s.gear >= 1 && s.gear <= 7);
      assert.ok(s.distM >= 0 && s.distM < SAMPLE_TRACK.lengthM + 1);
    }
  });
  test('options are checked', () => {
    assert.throws(() => generateTelemetry({ laps: 2 }), RangeError);
    assert.throws(() => generateTelemetry({ laps: 5, incompleteLap: 5 }), RangeError);
    assert.throws(() => generateTelemetry({ laps: 5, incompleteLap: 1 }), RangeError);
  });
  test('a session without an incomplete lap', () => {
    const a = analyzeTelemetry(generateTelemetry({ seed: 3, laps: 4, incompleteLap: null }).csv, { trackLengthM: 4200 });
    assert.equal(a.summary.validLaps, 2);
    assert.equal(a.summary.lapsCompleted, 4);
  });
  test('speed profile slows for corners', () => {
    const p = speedProfile(SAMPLE_TRACK);
    const kph = (d) => p[d] * 3.6;
    assert.ok(Math.abs(kph(1350) - 70) < 0.01);
    assert.ok(kph(3150) > 200);
    assert.ok(kph(1300) < kph(1100));
    const slower = speedProfile(SAMPLE_TRACK, { paceFactor: 0.9 });
    assert.ok(slower[2000] < p[2000]);
  });
});
