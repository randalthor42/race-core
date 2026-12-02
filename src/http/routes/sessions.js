// Session results and points.
//
// GET  /sessions/:id/results
// POST /sessions/:id/results   CSV body (text/csv) or JSON { rows: [...] } / [...]
// GET  /sessions/:id/points

import { ValidationError } from '../../util/errors.js';

function truthy(value) {
  return value === 'true' || value === '1' || value === 'yes';
}

export const routes = [
  {
    method: 'GET',
    path: '/sessions/:id/results',
    handler: ({ ctx, params }) => ctx.services.results.showResult(params.id),
  },
  {
    method: 'POST',
    path: '/sessions/:id/results',
    body: 'json-or-csv',
    handler: async ({ ctx, params, body, query }) => {
      let out;
      if (body.type === 'csv') {
        out = await ctx.services.results.importCsv(params.id, body.value, { strict: truthy(query.strict) });
      } else {
        const rows = Array.isArray(body.value) ? body.value : body.value?.rows;
        if (!Array.isArray(rows)) throw new ValidationError('JSON body must be a list of rows or { "rows": [...] }');
        out = await ctx.services.results.setRows(params.id, rows);
      }
      return {
        status: 201,
        body: {
          sessionId: params.id,
          rows: out.result.rows.length,
          classified: out.result.rows.filter((r) => r.classified).length,
          report: out.report,
        },
        headers: { location: `/sessions/${params.id}/results` },
      };
    },
  },
  {
    method: 'GET',
    path: '/sessions/:id/points',
    handler: ({ ctx, params }) => ctx.services.points.racePoints(params.id),
  },
];
