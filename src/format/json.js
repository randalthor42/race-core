// JSON output. Pretty-printed with a trailing newline so files diff cleanly.
// stableStringify sorts object keys, which golden files rely on.

export function toJson(value) {
  return `${JSON.stringify(value, null, 2)}\n`;
}

function sortKeys(value) {
  if (Array.isArray(value)) return value.map(sortKeys);
  if (value && typeof value === 'object' && value.constructor === Object) {
    const out = {};
    for (const k of Object.keys(value).sort()) out[k] = sortKeys(value[k]);
    return out;
  }
  return value;
}

export function stableStringify(value) {
  return `${JSON.stringify(sortKeys(value), null, 2)}\n`;
}

export function parseJson(text, what = 'JSON') {
  try {
    return JSON.parse(text);
  } catch (err) {
    const e = new SyntaxError(`${what} is not valid JSON: ${err.message}`);
    e.cause = err;
    throw e;
  }
}
