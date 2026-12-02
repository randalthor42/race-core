// Telemetry sessions get their own collection. Raw samples are kept as CSV
// files next to the store, only summaries live in the JSON document.

export const id = '2026-12-02-telemetry';
export const description = 'telemetry session summaries';

export function up(doc) {
  if (!Array.isArray(doc.telemetry)) doc.telemetry = [];
  return doc;
}
