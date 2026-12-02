// Read-only lists: GET /drivers /teams /tracks /classes /points-systems

export const routes = [
  {
    method: 'GET',
    path: '/drivers',
    handler: ({ ctx, query }) => {
      const filter = {};
      if (query.active !== undefined) filter.active = query.active !== 'false';
      return { drivers: ctx.services.entities.listDrivers(filter) };
    },
  },
  {
    method: 'GET',
    path: '/teams',
    handler: ({ ctx }) => ({ teams: ctx.services.entities.listTeams() }),
  },
  {
    method: 'GET',
    path: '/tracks',
    handler: ({ ctx }) => ({ tracks: ctx.services.entities.listTracks() }),
  },
  {
    method: 'GET',
    path: '/classes',
    handler: ({ ctx }) => ({ classes: ctx.services.entities.listCarClasses() }),
  },
  {
    method: 'GET',
    path: '/points-systems',
    handler: ({ ctx }) => ({ pointsSystems: ctx.services.points.listSystems() }),
  },
];
