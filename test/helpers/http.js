// Start the API on port 0 (a free port) against a context and make real
// HTTP requests with fetch.

import { startServer } from '../../src/http/server.js';

export async function withServer(ctx, fn, options = {}) {
  const running = await startServer(ctx, { port: 0, host: '127.0.0.1', ...options });
  try {
    return await fn(makeClient(running.url));
  } finally {
    await running.close();
  }
}

export function makeClient(base) {
  async function request(method, path, { json, text, type, headers = {} } = {}) {
    const init = { method, headers: { ...headers } };
    if (json !== undefined) {
      init.body = JSON.stringify(json);
      init.headers['content-type'] = type || 'application/json';
    } else if (text !== undefined) {
      init.body = text;
      init.headers['content-type'] = type || 'text/csv';
    }
    const res = await fetch(`${base}${path}`, init);
    const raw = await res.text();
    let body = raw;
    if ((res.headers.get('content-type') || '').includes('application/json') && raw) body = JSON.parse(raw);
    return { status: res.status, headers: res.headers, body, raw };
  }
  return {
    base,
    get: (path, opts) => request('GET', path, opts),
    post: (path, opts) => request('POST', path, opts),
    put: (path, opts) => request('PUT', path, opts),
    del: (path, opts) => request('DELETE', path, opts),
    head: (path, opts) => request('HEAD', path, opts),
  };
}
