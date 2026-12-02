// Router with auto-discovered route files. Each file in src/http/routes/
// exports `routes`: [{ method, path: '/seasons/:id', body?, handler }].
// Adding an endpoint means adding (or extending) a route file; this file
// never changes.

import { readdir } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const ROUTES_DIR = join(dirname(fileURLToPath(import.meta.url)), 'routes');

const METHODS = new Set(['GET', 'POST', 'PUT', 'PATCH', 'DELETE']);

export function compilePath(path) {
  if (!path.startsWith('/')) throw new Error(`Route path must start with "/": ${path}`);
  const names = [];
  const pattern = path
    .split('/')
    .map((part) => {
      if (part.startsWith(':')) {
        names.push(part.slice(1));
        return '([^/]+)';
      }
      return part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    })
    .join('/');
  return { regex: new RegExp(`^${pattern}/?$`), names };
}

export function checkRoute(route, file = '?') {
  if (!route || !METHODS.has(route.method)) throw new Error(`Route in ${file} has a bad method: ${route?.method}`);
  if (typeof route.path !== 'string') throw new Error(`Route in ${file} has no path`);
  if (typeof route.handler !== 'function') throw new Error(`Route ${route.method} ${route.path} has no handler`);
  if (route.body !== undefined && !['json', 'csv', 'json-or-csv'].includes(route.body)) {
    throw new Error(`Route ${route.method} ${route.path} has a bad body kind: ${route.body}`);
  }
  return route;
}

export function createRouter(routes) {
  const compiled = routes.map((r) => ({ ...checkRoute(r), ...compilePath(r.path) }));
  const seen = new Set();
  for (const r of compiled) {
    const routeId = `${r.method} ${r.path}`;
    if (seen.has(routeId)) throw new Error(`Duplicate route: ${routeId}`);
    seen.add(routeId);
  }
  return {
    routes: compiled,
    /**
     * Find the route for a method and path.
     * Returns { route, params } | { allowed: [methods] } (path known, wrong method) | null.
     */
    match(method, pathname) {
      const allowed = [];
      for (const r of compiled) {
        const m = r.regex.exec(pathname);
        if (!m) continue;
        if (r.method === method || (method === 'HEAD' && r.method === 'GET')) {
          const params = {};
          r.names.forEach((n, i) => {
            params[n] = decodeURIComponent(m[i + 1]);
          });
          return { route: r, params };
        }
        allowed.push(r.method);
      }
      return allowed.length ? { allowed } : null;
    },
  };
}

export async function loadRoutes(dir = ROUTES_DIR) {
  const files = (await readdir(dir)).filter((f) => f.endsWith('.js')).sort();
  const all = [];
  for (const file of files) {
    const mod = await import(pathToFileURL(join(dir, file)).href);
    if (!Array.isArray(mod.routes)) throw new Error(`Route file ${file} must export a "routes" list`);
    for (const r of mod.routes) all.push(checkRoute(r, file));
  }
  return all;
}
