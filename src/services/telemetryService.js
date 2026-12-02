// Telemetry sessions: import a CSV, keep the raw samples as a file next to
// the store and the laps + summary in the store document.

import { analyzeTelemetry } from '../telemetry/analyze.js';
import { importSamples } from '../telemetry/importSamples.js';
import { deltasToBest } from '../telemetry/summary.js';
import { getById, idSet, sortBy } from '../entities/collection.js';
import { uniqueId } from '../entities/ids.js';
import { isIsoDate } from '../util/validate.js';
import { ValidationError } from '../util/errors.js';

export function createTelemetryService(ctx) {
  const { store, config, clock } = ctx;

  function settings() {
    return {
      distanceTolerancePct: config.telemetry.distanceTolerancePct,
      pitSpeedKph: config.telemetry.pitSpeedKph,
      maxSampleGapMs: config.telemetry.maxSampleGapMs,
    };
  }

  return {
    /**
     * Import telemetry CSV text for a driver on a track.
     * options: { driverId, trackId, date?, strict? }
     */
    async importCsv(text, { driverId, trackId, date, strict = false } = {}) {
      if (!driverId) throw new ValidationError('driverId is required for a telemetry import');
      if (!trackId) throw new ValidationError('trackId is required for a telemetry import');
      const day = date ?? clock.today();
      if (!isIsoDate(day)) throw new ValidationError(`Invalid date "${day}": use YYYY-MM-DD`);
      const before = store.read();
      getById(before.drivers, driverId, 'Driver');
      const track = getById(before.tracks, trackId, 'Track');
      const analysis = analyzeTelemetry(text, { trackLengthM: track.lengthM, strict, settings: settings() });

      return store.update(async (doc) => {
        const id = uniqueId(`tel-${day}-${driverId}`, idSet(doc.telemetry));
        const rawFile = `${id}.csv`;
        await store.writeRaw(rawFile, text);
        const record = {
          id,
          driverId,
          trackId,
          date: day,
          sampleCount: analysis.summary.sampleCount,
          trackLengthM: track.lengthM,
          rawFile,
          laps: analysis.laps,
          summary: analysis.summary,
          importReport: {
            accepted: analysis.report.accepted,
            skipped: analysis.report.skipped,
            errors: analysis.report.errors.slice(0, 100),
            warnings: analysis.report.warnings.slice(0, 100),
          },
        };
        doc.telemetry = [...doc.telemetry, record];
        return { session: record, report: analysis.report };
      });
    },
    listSessions({ driverId, trackId } = {}) {
      const list = store
        .read()
        .telemetry.filter((t) => (!driverId || t.driverId === driverId) && (!trackId || t.trackId === trackId))
        .map((t) => ({
          id: t.id,
          driverId: t.driverId,
          trackId: t.trackId,
          date: t.date,
          laps: t.summary.lapCount,
          validLaps: t.summary.validLaps,
          bestLapMs: t.summary.bestLap?.timeMs ?? null,
        }));
      return sortBy(list, (t) => t.date);
    },
    getSession(id) {
      return getById(store.read().telemetry, id, 'Telemetry session');
    },
    getLaps(id) {
      const session = getById(store.read().telemetry, id, 'Telemetry session');
      const deltas = new Map(deltasToBest(session.laps).map((d) => [d.lap, d.deltaMs]));
      return {
        id,
        driverId: session.driverId,
        trackId: session.trackId,
        laps: session.laps.map((l) => ({ ...l, deltaToBestMs: deltas.get(l.lap) })),
      };
    },
    getSummary(id) {
      const session = getById(store.read().telemetry, id, 'Telemetry session');
      return { id, driverId: session.driverId, trackId: session.trackId, date: session.date, ...session.summary };
    },
    /** Raw samples, re-read from the stored CSV file. */
    async getSamples(id, { lap } = {}) {
      const session = getById(store.read().telemetry, id, 'Telemetry session');
      const text = await store.readRaw(session.rawFile);
      const { samples } = importSamples(text);
      return lap === undefined ? samples : samples.filter((s) => s.lap === lap);
    },
  };
}
