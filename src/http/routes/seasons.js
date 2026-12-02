// Seasons, rounds, standings and entry lists.
//
// GET  /seasons/:id            POST /seasons
// GET  /seasons/:id/rounds     POST /seasons/:id/rounds
// GET  /seasons/:id/standings
// GET  /seasons/:id/entries

import { requireObject } from './leagues.js';

export const routes = [
  {
    method: 'POST',
    path: '/seasons',
    body: 'json',
    handler: async ({ ctx, body }) => {
      const season = await ctx.services.leagues.createSeason(requireObject(body));
      return { status: 201, body: season, headers: { location: `/seasons/${season.id}` } };
    },
  },
  {
    method: 'GET',
    path: '/seasons/:id',
    handler: ({ ctx, params }) => ctx.services.leagues.getSeason(params.id),
  },
  {
    method: 'GET',
    path: '/seasons/:id/rounds',
    handler: ({ ctx, params }) => ctx.services.leagues.listRounds(params.id),
  },
  {
    method: 'POST',
    path: '/seasons/:id/rounds',
    body: 'json',
    handler: async ({ ctx, params, body }) => {
      const round = await ctx.services.leagues.addRound(params.id, requireObject(body));
      return { status: 201, body: round };
    },
  },
  {
    method: 'GET',
    path: '/seasons/:id/standings',
    handler: ({ ctx, params }) => ctx.services.standings.seasonStandings(params.id),
  },
  {
    method: 'GET',
    path: '/seasons/:id/entries',
    handler: ({ ctx, params }) => ctx.services.leagues.getEntryList(params.id),
  },
];
