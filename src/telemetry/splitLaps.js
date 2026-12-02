// Split a sample stream into laps by the lap column. A lap's time runs from
// its first sample to the first sample of the next lap; the last lap of a
// session ends at its last sample.

function round1(n) {
  return Math.round(n * 10) / 10;
}

/** Only samples this close to the line are used to estimate the crossing time. */
export const LINE_WINDOW_M = 100;

/**
 * Estimated time the car crossed the start/finish line at the start of a
 * lap. Samples are taken every few hundred ms, so the first sample of a lap
 * is a little past the line; going back distM at the sampled speed gives a
 * much better lap time than sample-to-sample.
 */
export function lineCrossingMs(first) {
  const mps = first.speedKph / 3.6;
  if (first.distM <= 0 || first.distM > LINE_WINDOW_M || mps < 1) return first.tMs;
  return Math.max(0, first.tMs - Math.round((first.distM / mps) * 1000));
}

export function splitLaps(samples) {
  const groups = [];
  for (const s of samples) {
    const current = groups[groups.length - 1];
    if (!current || current.lap !== s.lap) groups.push({ lap: s.lap, samples: [s] });
    else current.samples.push(s);
  }
  return groups.map((g, i) => {
    const first = g.samples[0];
    const lastSample = g.samples[g.samples.length - 1];
    const next = groups[i + 1]?.samples[0] ?? null;
    const startMs = i === 0 ? first.tMs : lineCrossingMs(first);
    const endMs = next ? lineCrossingMs(next) : lastSample.tMs;
    let maxGapMs = 0;
    let topSpeedKph = 0;
    let minDist = Infinity;
    let maxDist = -Infinity;
    for (let k = 0; k < g.samples.length; k++) {
      const s = g.samples[k];
      if (k > 0) maxGapMs = Math.max(maxGapMs, s.tMs - g.samples[k - 1].tMs);
      topSpeedKph = Math.max(topSpeedKph, s.speedKph);
      minDist = Math.min(minDist, s.distM);
      maxDist = Math.max(maxDist, s.distM);
    }
    if (next) maxGapMs = Math.max(maxGapMs, next.tMs - lastSample.tMs);
    return {
      lap: g.lap,
      samples: g.samples,
      sampleCount: g.samples.length,
      startMs,
      endMs,
      timeMs: Math.max(0, endMs - startMs),
      hasNext: Boolean(next),
      startDistM: round1(first.distM),
      endDistM: round1(lastSample.distM),
      coveredM: round1(maxDist - minDist),
      topSpeedKph: round1(topSpeedKph),
      endSpeedKph: round1(lastSample.speedKph),
      fuelStartMl: first.fuelMl,
      fuelEndMl: next ? next.fuelMl : lastSample.fuelMl,
      maxGapMs,
    };
  });
}

/** Lap without its raw samples, for storing and printing. */
export function lapWithoutSamples(lap) {
  const { samples, ...rest } = lap;
  return rest;
}
