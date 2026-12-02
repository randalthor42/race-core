// Telemetry.
//
// POST /telemetry?driver=<id>&track=<id>[&date=YYYY-MM-DD][&strict=true]   CSV body
// GET  /telemetry
// GET  /telemetry/:id/laps
// GET  /telemetry/:id/summary

import { UsageError } from '../../util/errors.js';

export const routes = [
  {
    method: 'POST',
    path: '/telemetry',
    body: 'csv',
    handler: async ({ ctx, query, body }) => {
      if (!query.driver || !query.track) {
        throw new UsageError('Query parameters "driver" and "track" are required');
      }
      const { session, report } = await ctx.services.telemetry.importCsv(body.value, {
        driverId: query.driver,
        trackId: query.track,
        date: query.date,
        strict: query.strict === 'true' || query.strict === '1',
      });
      return {
        status: 201,
        body: {
          id: session.id,
          summary: session.summary,
          report: { accepted: report.accepted, skipped: report.skipped, errors: report.errors.slice(0, 50) },
        },
        headers: { location: `/telemetry/${session.id}/summary` },
      };
    },
  },
  {
    method: 'GET',
    path: '/telemetry',
    handler: ({ ctx, query }) => ({
      sessions: ctx.services.telemetry.listSessions({ driverId: query.driver, trackId: query.track }),
    }),
  },
  {
    method: 'GET',
    path: '/telemetry/:id/laps',
    handler: ({ ctx, params }) => ctx.services.telemetry.getLaps(params.id),
  },
  {
    method: 'GET',
    path: '/telemetry/:id/summary',
    handler: ({ ctx, params }) => ctx.services.telemetry.getSummary(params.id),
  },
];
