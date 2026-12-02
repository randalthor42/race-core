// GET /health

import { readFileSync } from 'node:fs';
import { repoPath } from '../../config.js';

const pkg = JSON.parse(readFileSync(repoPath('package.json'), 'utf8'));

export const routes = [
  {
    method: 'GET',
    path: '/health',
    handler: ({ ctx }) => {
      const doc = ctx.store.read();
      return {
        status: 'ok',
        name: pkg.name,
        version: pkg.version,
        schemaVersion: doc.schemaVersion,
        store: ctx.store.kind,
      };
    },
  },
];
