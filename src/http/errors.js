// JSON responses and the error shape shared by every route:
//   { "error": { "code": "not_found", "message": "...", "details": { ... } } }

import { isRaceError } from '../util/errors.js';

export function sendJson(res, status, body, headers = {}) {
  const text = `${JSON.stringify(body, null, 2)}\n`;
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'content-length': Buffer.byteLength(text),
    'cache-control': 'no-store',
    ...headers,
  });
  res.end(text);
}

export function errorBody(code, message, details) {
  const error = { code, message };
  if (details !== undefined) error.details = details;
  return { error };
}

/** Map any thrown value to a status and the error body. */
export function toHttpError(err) {
  if (isRaceError(err)) {
    return { status: err.status, body: errorBody(err.code, err.message, err.details) };
  }
  if (err && err.httpStatus) {
    return { status: err.httpStatus, body: errorBody(err.code || 'error', err.message) };
  }
  return { status: 500, body: errorBody('internal', 'Internal server error') };
}

export function sendError(res, err, { log } = {}) {
  const { status, body } = toHttpError(err);
  if (status >= 500 && log) log(err);
  sendJson(res, status, body);
}
