// HTTP server (node:http). JSON API from the route files plus static files
// from /public. No network calls are ever made; it only listens.

import { createServer as createHttpServer } from 'node:http';
import { createRouter, loadRoutes } from './router.js';
import { readBody } from './body.js';
import { sendJson, sendError, errorBody } from './errors.js';
import { serveStatic } from './static.js';
import { repoPath } from '../config.js';

function queryObject(searchParams) {
  const out = {};
  for (const [k, v] of searchParams) out[k] = v;
  return out;
}

/**
 * Build the request handler. options: { routes, bodyLimitBytes, publicDir, log }
 */
export async function createHandler(ctx, options = {}) {
  const http = ctx.config.http;
  const routes = options.routes || (await loadRoutes());
  const router = createRouter(routes);
  const bodyLimit = options.bodyLimitBytes ?? http.bodyLimitBytes;
  const publicDir = options.publicDir ?? repoPath(http.publicDir);
  const log = options.log || (() => {});

  return async function handle(req, res) {
    let url;
    try {
      url = new URL(req.url, 'http://localhost');
    } catch {
      sendJson(res, 400, errorBody('bad_request', 'Malformed URL'));
      return;
    }
    try {
      const found = router.match(req.method, url.pathname);
      if (found?.route) {
        const { route, params } = found;
        let body;
        if (route.body) body = await readBody(req, route.body, bodyLimit);
        const out = await route.handler({ ctx, params, query: queryObject(url.searchParams), body, req });
        // A handler returns plain data (200) or { status: <number>, body, headers? }.
        const wrapped = out !== null && typeof out === 'object' && Number.isInteger(out.status) && 'body' in out;
        sendJson(res, wrapped ? out.status : 200, wrapped ? out.body : out, wrapped ? out.headers : undefined);
        return;
      }
      if (found?.allowed) {
        sendJson(res, 405, errorBody('method_not_allowed', `Use ${found.allowed.join(', ')} for ${url.pathname}`), {
          allow: found.allowed.join(', '),
        });
        return;
      }
      if ((req.method === 'GET' || req.method === 'HEAD') && (await serveStatic(req, res, publicDir, url.pathname))) {
        return;
      }
      sendJson(res, 404, errorBody('not_found', `No route or file for ${req.method} ${url.pathname}`));
    } catch (err) {
      sendError(res, err, { log });
    }
  };
}

export async function createServer(ctx, options = {}) {
  const handler = await createHandler(ctx, options);
  return createHttpServer((req, res) => {
    handler(req, res).catch((err) => {
      if (!res.headersSent) sendError(res, err);
      else res.destroy(err);
    });
  });
}

/** Start listening. Returns { server, url, port, close() }. Port 0 picks a free port. */
export async function startServer(ctx, { port = ctx.config.http.port, host = ctx.config.http.host, ...options } = {}) {
  const server = await createServer(ctx, options);
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, host, () => {
      server.off('error', reject);
      resolve();
    });
  });
  const address = server.address();
  const shownHost = address.family === 'IPv6' ? `[${address.address}]` : address.address;
  return {
    server,
    port: address.port,
    url: `http://${shownHost}:${address.port}`,
    close: () =>
      new Promise((resolve) => {
        server.close(() => resolve());
        server.closeAllConnections?.();
      }),
  };
}
