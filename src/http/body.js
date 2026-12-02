// Request bodies: size limit (413), content type (415), JSON parsing (400).

import { PayloadTooLargeError, UnsupportedMediaTypeError, ValidationError } from '../util/errors.js';

export function mediaType(req) {
  const raw = req.headers['content-type'] || '';
  return raw.split(';')[0].trim().toLowerCase();
}

export const CSV_TYPES = Object.freeze(['text/csv', 'text/plain', 'application/csv']);
export const JSON_TYPES = Object.freeze(['application/json']);

/** Read the raw body as UTF-8 text, refusing anything over `limit` bytes. */
export function readText(req, limit) {
  return new Promise((resolve, reject) => {
    const declared = Number(req.headers['content-length']);
    if (Number.isFinite(declared) && declared > limit) {
      req.resume();
      reject(new PayloadTooLargeError(`Request body is larger than ${limit} bytes`, { limit }));
      return;
    }
    const chunks = [];
    let size = 0;
    let failed = false;
    req.on('data', (chunk) => {
      if (failed) return;
      size += chunk.length;
      if (size > limit) {
        failed = true;
        reject(new PayloadTooLargeError(`Request body is larger than ${limit} bytes`, { limit }));
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (!failed) resolve(Buffer.concat(chunks).toString('utf8'));
    });
    req.on('error', (err) => {
      if (!failed) reject(err);
    });
  });
}

/**
 * Read a body of one of the accepted kinds.
 * kind: 'json' | 'csv' | 'json-or-csv'. Returns { type: 'json'|'csv', value }.
 */
export async function readBody(req, kind, limit) {
  const type = mediaType(req);
  const allowJson = kind === 'json' || kind === 'json-or-csv';
  const allowCsv = kind === 'csv' || kind === 'json-or-csv';
  const isJson = JSON_TYPES.includes(type);
  const isCsv = CSV_TYPES.includes(type);
  if (!((allowJson && isJson) || (allowCsv && isCsv))) {
    const accepted = [...(allowJson ? JSON_TYPES : []), ...(allowCsv ? CSV_TYPES : [])];
    req.resume();
    throw new UnsupportedMediaTypeError(`Content-Type must be one of: ${accepted.join(', ')}`, {
      received: type || null,
      accepted,
    });
  }
  const text = await readText(req, limit);
  if (isCsv) return { type: 'csv', value: text };
  if (!text.trim()) throw new ValidationError('Request body is empty');
  try {
    return { type: 'json', value: JSON.parse(text) };
  } catch (err) {
    throw new ValidationError(`Request body is not valid JSON: ${err.message}`);
  }
}
