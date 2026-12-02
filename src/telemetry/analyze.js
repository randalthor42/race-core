// One call from raw CSV text to laps + summary. Used by the service and the
// sample scripts so both go through the same steps.

import { importSamples } from './importSamples.js';
import { splitLaps, lapWithoutSamples } from './splitLaps.js';
import { classifyLaps } from './lapValidity.js';
import { summarizeSession } from './summary.js';

export function analyzeTelemetry(text, { trackLengthM, strict = false, settings = {} }) {
  const { samples, report } = importSamples(text, { strict });
  const laps = classifyLaps(splitLaps(samples), { trackLengthM, ...settings });
  const summary = summarizeSession(laps);
  return { samples, report, laps: laps.map(lapWithoutSamples), summary };
}
