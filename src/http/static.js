// Static files from /public. v1 ships an empty folder (the web pages are a
// roadmap item), so every request ends in 404 until files are added.

import { stat, readFile } from 'node:fs/promises';
import { join, normalize, extname, sep, resolve } from 'node:path';

export const CONTENT_TYPES = Object.freeze({
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
  '.csv': 'text/csv; charset=utf-8',
  '.woff2': 'font/woff2',
});

/**
 * Map a URL path to a file inside `root`, or null when it would escape the
 * folder or names a hidden file (".gitkeep" and the like are never served).
 */
export function resolveStaticPath(root, urlPath) {
  let decoded;
  try {
    decoded = decodeURIComponent(urlPath);
  } catch {
    return null;
  }
  if (decoded.includes('\0')) return null;
  const parts = decoded.split(/[\\/]+/).filter(Boolean);
  if (parts.some((p) => p === '..' || p.startsWith('.'))) return null;
  const base = resolve(root);
  const full = normalize(join(base, ...parts));
  if (full !== base && !full.startsWith(base + sep)) return null;
  return full;
}

/** Serve a GET/HEAD request from `root`. Returns true when a file was sent. */
export async function serveStatic(req, res, root, pathname) {
  let file = resolveStaticPath(root, pathname);
  if (!file) return false;
  let info;
  try {
    info = await stat(file);
    if (info.isDirectory()) {
      file = join(file, 'index.html');
      info = await stat(file);
    }
  } catch {
    return false;
  }
  if (!info.isFile()) return false;
  const body = await readFile(file);
  res.writeHead(200, {
    'content-type': CONTENT_TYPES[extname(file).toLowerCase()] || 'application/octet-stream',
    'content-length': body.length,
  });
  res.end(req.method === 'HEAD' ? undefined : body);
  return true;
}
