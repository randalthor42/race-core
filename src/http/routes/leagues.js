// GET/POST /leagues, GET /leagues/:id

import { ValidationError } from '../../util/errors.js';
import { isPlainObject } from '../../util/validate.js';

export function requireObject(body) {
  if (!isPlainObject(body?.value)) throw new ValidationError('Request body must be a JSON object');
  return body.value;
}

export const routes = [
  {
    method: 'GET',
    path: '/leagues',
    handler: ({ ctx }) => ({ leagues: ctx.services.leagues.listLeagues() }),
  },
  {
    method: 'POST',
    path: '/leagues',
    body: 'json',
    handler: async ({ ctx, body }) => {
      const league = await ctx.services.leagues.createLeague(requireObject(body));
      return { status: 201, body: league, headers: { location: `/leagues/${league.id}` } };
    },
  },
  {
    method: 'GET',
    path: '/leagues/:id',
    handler: ({ ctx, params }) => ctx.services.leagues.getLeague(params.id),
  },
];
