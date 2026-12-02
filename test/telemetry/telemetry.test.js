import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { importSamples } from '../../src/telemetry/importSamples.js';
import { splitLaps, lapWithoutSamples, lineCrossingMs } from '../../src/telemetry/splitLaps.js';
import { classifyLaps, ISSUES, describeIssues } from '../../src/telemetry/lapValidity.js';
import { summarizeSession, deltasToBest } from '../../src/telemetry/summary.js';
import { analyzeTelemetry } from '../../src/telemetry/analyze.js';
import { TELEMETRY_HEADER, samplesToCsv, sampleToCsvLine } from '../../src/telemetry/schema.js';
import { ValidationError } from '../../src/util/errors.js';

const HEADER = TELEMETRY_HEADER.join(',');

/** Synthetic laps on a 1000 m track: each lap is `steps` samples at a fixed speed. */
function lapSamples({ laps = 3, lengthM = 1000, stepMs = 1000, speedKph = 180, startFuel = 10000 }) {
  const samples = [];
  const mps = speedKph / 3.6;
  let t = 0;
  let fuel = startFuel;
  for (let lap = 1; lap <= laps; lap++) {
    for (let d = 0; d < lengthM; d += (mps * stepMs) / 1000) {
      samples.push({ tMs: t, lap, distM: Math.round(d * 10) / 10, speedKph, throttle: 100, brake: 0, gear: 6, fuelMl: Math.round(fuel) });
      t += stepMs;
      fuel -= 10;
    }
  }
  return samples;
}

describe('schema helpers', () => {
  test('header and CSV round trip', () => {
    assert.equal(HEADER, 't_ms,lap,dist_m,speed_kph,throttle,brake,gear,fuel_ml');
    const s = { tMs: 0, lap: 1, distM: 1.5, speedKph: 100, throttle: 50, brake: 0, gear: 3, fuelMl: 100 };
    assert.equal(sampleToCsvLine(s), '0,1,1.5,100,50,0,3,100');
    const { samples } = importSamples(samplesToCsv([s, { ...s, tMs: 200 }]));
    assert.deepEqual(samples[0], s);
  });
});

describe('importSamples', () => {
  test('parses valid rows', () => {
    const csv = `${HEADER}\n0,1,0,50.5,100,0,2,5000\n200,1,3,52,100,0,2,4998\n`;
    const { samples, report } = importSamples(csv);
    assert.equal(samples.length, 2);
    assert.equal(report.accepted, 2);
    assert.equal(samples[1].speedKph, 52);
  });
  test('missing columns refuse the file', () => {
    assert.throws(() => importSamples('t_ms,lap\n0,1\n'), (err) => err instanceof ValidationError && /dist_m/.test(err.message));
  });
  test('row errors: ranges, types, time order, lap order', () => {
    const csv = [
      HEADER,
      '0,1,0,50,100,0,2,5000',
      '100,1,5,600,100,0,2,4999',
      '200,1,10,50,x,0,2,4998',
      '0,1,12,50,100,0,2,4997',
      '300,1,15,50,100,0,2.5,4996',
      '400,1,20,50,100,0,2,4995',
      '500,0,0,50,100,0,2,4994',
      '600,1,25,50,100,0,2,',
      '700,1,30,50,100,0,2',
      '800,2,0,50,100,0,2,4990',
    ].join('\n');
    const { samples, report } = importSamples(csv);
    assert.deepEqual(
      samples.map((s) => s.tMs),
      [0, 400, 800],
    );
    const reasons = report.errors.map((e) => `${e.row}:${e.column ?? ''}:${e.reason}`);
    assert.deepEqual(reasons, [
      '10::expected 8 fields, found 7',
      '3:speed_kph:must be between 0 and 500',
      '4:throttle:must be a number',
      '5:t_ms:time must increase (previous 0)',
      '6:gear:must be a whole number',
      '8:lap:lap number goes backwards (previous 1)',
      '9:fuel_ml:is empty',
    ]);
    assert.equal(report.skipped, 7);
  });
  test('strict mode refuses any problem', () => {
    const csv = `${HEADER}\n0,1,0,50,100,0,2,5000\n0,1,1,50,100,0,2,5000\n100,1,2,50,100,0,2,5000\n`;
    assert.throws(() => importSamples(csv, { strict: true }), /refused \(--strict\)/);
    assert.equal(importSamples(csv).samples.length, 2);
  });
  test('needs at least two good samples', () => {
    assert.throws(() => importSamples(`${HEADER}\n0,1,0,50,100,0,2,5000\n`), /at least 2/);
    assert.throws(() => importSamples(`${HEADER}\n`), /no usable rows/);
  });
  test('extra columns are warnings', () => {
    const { report } = importSamples(`${HEADER},rpm\n0,1,0,50,100,0,2,5000,6000\n100,1,1,50,100,0,2,4999,6100\n`);
    assert.deepEqual(report.warnings, [{ row: null, column: 'rpm', reason: 'column ignored' }]);
  });
});

describe('splitLaps', () => {
  const samples = lapSamples({ laps: 3 });
  const laps = splitLaps(samples);
  test('one entry per lap with timing', () => {
    assert.equal(laps.length, 3);
    assert.deepEqual(
      laps.map((l) => l.lap),
      [1, 2, 3],
    );
    assert.equal(laps[0].sampleCount, 20);
    assert.equal(laps[0].timeMs, 20000);
    assert.equal(laps[0].hasNext, true);
    assert.equal(laps[2].hasNext, false);
    assert.equal(laps[2].timeMs, 19000);
  });
  test('distance, speed and fuel figures', () => {
    assert.equal(laps[1].coveredM, 950);
    assert.equal(laps[1].topSpeedKph, 180);
    assert.equal(laps[1].fuelStartMl - laps[1].fuelEndMl, 200);
    assert.equal(laps[0].maxGapMs, 1000);
  });
  test('lapWithoutSamples drops the raw samples only', () => {
    const slim = lapWithoutSamples(laps[0]);
    assert.equal(slim.samples, undefined);
    assert.equal(slim.lap, 1);
  });
  test('line crossing is interpolated back from the first sample', () => {
    assert.equal(lineCrossingMs({ tMs: 10000, distM: 10, speedKph: 36 }), 9000);
    assert.equal(lineCrossingMs({ tMs: 10000, distM: 0, speedKph: 36 }), 10000);
    assert.equal(lineCrossingMs({ tMs: 10000, distM: 500, speedKph: 36 }), 10000);
    assert.equal(lineCrossingMs({ tMs: 10000, distM: 5, speedKph: 0 }), 10000);
    assert.equal(lineCrossingMs({ tMs: 100, distM: 50, speedKph: 36 }), 0);
  });
  test('interpolated lap times', () => {
    const s = [
      { tMs: 0, lap: 1, distM: 0, speedKph: 36, throttle: 0, brake: 0, gear: 1, fuelMl: 10 },
      { tMs: 1000, lap: 2, distM: 5, speedKph: 36, throttle: 0, brake: 0, gear: 1, fuelMl: 9 },
      { tMs: 2000, lap: 3, distM: 2, speedKph: 36, throttle: 0, brake: 0, gear: 1, fuelMl: 8 },
      { tMs: 2500, lap: 3, distM: 7, speedKph: 36, throttle: 0, brake: 0, gear: 1, fuelMl: 8 },
    ];
    const l = splitLaps(s);
    assert.deepEqual(
      l.map((x) => [x.startMs, x.endMs, x.timeMs]),
      [
        [0, 500, 500],
        [500, 1800, 1300],
        [1800, 2500, 700],
      ],
    );
  });
  test('empty input', () => assert.deepEqual(splitLaps([]), []));
});

describe('classifyLaps', () => {
  const settings = { trackLengthM: 1000, distanceTolerancePct: 3, pitSpeedKph: 80, maxSampleGapMs: 2000 };
  const lap = (n, patch = {}) => ({
    lap: n,
    coveredM: 990,
    endSpeedKph: 180,
    maxGapMs: 200,
    timeMs: 60000,
    ...patch,
  });
  test('out, flying and in laps', () => {
    const out = classifyLaps([lap(1), lap(2), lap(3, { endSpeedKph: 60 })], settings);
    assert.deepEqual(
      out.map((l) => [l.kind, l.valid, l.issues]),
      [
        ['out', false, [ISSUES.OUT_LAP]],
        ['flying', true, []],
        ['in', false, [ISSUES.IN_LAP]],
      ],
    );
  });
  test('last lap at racing speed is a flying lap', () => {
    const out = classifyLaps([lap(1), lap(2)], settings);
    assert.equal(out[1].kind, 'flying');
    assert.equal(out[1].valid, true);
  });
  test('single-lap session is neither out nor in', () => {
    const out = classifyLaps([lap(1, { endSpeedKph: 10 })], settings);
    assert.equal(out[0].kind, 'flying');
  });
  const issueCases = [
    ['short lap is incomplete', { coveredM: 900 }, [ISSUES.INCOMPLETE]],
    ['just inside tolerance is fine', { coveredM: 970 }, []],
    ['too long is a distance mismatch', { coveredM: 1040 }, [ISSUES.DISTANCE]],
    ['sample gap', { maxGapMs: 5000 }, [ISSUES.SAMPLE_GAP]],
    ['several issues', { coveredM: 500, maxGapMs: 9000 }, [ISSUES.INCOMPLETE, ISSUES.SAMPLE_GAP]],
  ];
  for (const [name, patch, issues] of issueCases) {
    test(name, () => {
      const out = classifyLaps([lap(1), lap(2, patch), lap(3)], settings);
      assert.deepEqual(out[1].issues, issues);
      assert.equal(out[1].valid, issues.length === 0);
      assert.equal(out[1].complete, !issues.includes(ISSUES.INCOMPLETE));
    });
  }
  test('needs a track length', () => {
    assert.throws(() => classifyLaps([lap(1)], {}), RangeError);
  });
  test('describeIssues', () => assert.equal(describeIssues(['a', 'b']), 'a, b'));
});

describe('summary', () => {
  const laps = [
    { lap: 1, valid: false, complete: true, timeMs: 70000, fuelStartMl: 10000, fuelEndMl: 9700, topSpeedKph: 200, coveredM: 990, startMs: 0, endMs: 70000, sampleCount: 70 },
    { lap: 2, valid: true, complete: true, timeMs: 60500, fuelStartMl: 9700, fuelEndMl: 9400, topSpeedKph: 230, coveredM: 995, startMs: 70000, endMs: 130500, sampleCount: 60 },
    { lap: 3, valid: true, complete: true, timeMs: 60000, fuelStartMl: 9400, fuelEndMl: 9080, topSpeedKph: 231.5, coveredM: 996, startMs: 130500, endMs: 190500, sampleCount: 60 },
    { lap: 4, valid: false, complete: false, timeMs: 30000, fuelStartMl: 9080, fuelEndMl: 8950, topSpeedKph: 180, coveredM: 400, startMs: 190500, endMs: 220500, sampleCount: 30 },
  ];
  test('figures', () => {
    assert.deepEqual(summarizeSession(laps), {
      lapCount: 4,
      lapsCompleted: 3,
      validLaps: 2,
      invalidLaps: 2,
      bestLap: { lap: 3, timeMs: 60000 },
      averageValidLapMs: 60250,
      fuelPerLapMl: { avg: 310, max: 320 },
      fuelUsedMl: 1050,
      topSpeedKph: 231.5,
      totalDistanceM: 3381,
      durationMs: 220500,
      sampleCount: 220,
    });
  });
  test('no valid laps', () => {
    const s = summarizeSession([laps[0]]);
    assert.equal(s.bestLap, null);
    assert.equal(s.averageValidLapMs, null);
    assert.deepEqual(s.fuelPerLapMl, { avg: null, max: null });
  });
  test('empty session', () => {
    const s = summarizeSession([]);
    assert.equal(s.lapCount, 0);
    assert.equal(s.topSpeedKph, null);
    assert.equal(s.durationMs, 0);
  });
  test('deltasToBest', () => {
    assert.deepEqual(deltasToBest(laps), [
      { lap: 1, deltaMs: null },
      { lap: 2, deltaMs: 500 },
      { lap: 3, deltaMs: 0 },
      { lap: 4, deltaMs: null },
    ]);
    assert.deepEqual(deltasToBest([laps[0]]), [{ lap: 1, deltaMs: null }]);
  });
});

describe('analyzeTelemetry', () => {
  test('end to end on synthetic data', () => {
    const csv = samplesToCsv(lapSamples({ laps: 4 }));
    const result = analyzeTelemetry(csv, { trackLengthM: 960 });
    assert.equal(result.laps.length, 4);
    assert.equal(result.laps[0].kind, 'out');
    assert.equal(result.laps[0].samples, undefined);
    assert.equal(result.summary.validLaps, 3);
    assert.equal(result.summary.sampleCount, 80);
    assert.equal(result.report.accepted, 80);
  });
});
