// Lap validity.
//
//   out-lap     first lap of a session with more than one lap
//   in-lap      last lap of a session that ends below pit-lane speed
//   incomplete  covered less than the track length minus the tolerance
//   distance    covered more than the track length plus the tolerance
//   sample-gap  a gap between samples longer than maxSampleGapMs
//
// A lap is valid only when it is a flying lap with none of these issues.

import { DEFAULT_TELEMETRY_SETTINGS } from './schema.js';

export const ISSUES = Object.freeze({
  OUT_LAP: 'out-lap',
  IN_LAP: 'in-lap',
  INCOMPLETE: 'incomplete',
  DISTANCE: 'distance-mismatch',
  SAMPLE_GAP: 'sample-gap',
});

export function classifyLaps(laps, { trackLengthM, ...settings } = {}) {
  if (!Number.isFinite(trackLengthM) || trackLengthM <= 0) {
    throw new RangeError('classifyLaps needs the track length in metres');
  }
  const { distanceTolerancePct, pitSpeedKph, maxSampleGapMs } = { ...DEFAULT_TELEMETRY_SETTINGS, ...settings };
  const minCovered = trackLengthM * (1 - distanceTolerancePct / 100);
  const maxCovered = trackLengthM * (1 + distanceTolerancePct / 100);

  return laps.map((lap, i) => {
    const issues = [];
    let kind = 'flying';
    if (i === 0 && laps.length > 1) {
      kind = 'out';
      issues.push(ISSUES.OUT_LAP);
    }
    const isLast = i === laps.length - 1;
    if (isLast && laps.length > 1 && lap.endSpeedKph < pitSpeedKph) {
      kind = 'in';
      issues.push(ISSUES.IN_LAP);
    }
    const complete = lap.coveredM >= minCovered;
    if (!complete) issues.push(ISSUES.INCOMPLETE);
    if (lap.coveredM > maxCovered) issues.push(ISSUES.DISTANCE);
    if (lap.maxGapMs > maxSampleGapMs) issues.push(ISSUES.SAMPLE_GAP);
    return { ...lap, kind, complete, valid: issues.length === 0, issues };
  });
}

export function describeIssues(issues) {
  return issues.join(', ');
}
