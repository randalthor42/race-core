// Import report: what was accepted, what was skipped and why. Every importer
// (results, entry list, telemetry) fills one of these.

import { ValidationError } from '../util/errors.js';

export function createReport(kind) {
  return { kind, accepted: 0, skipped: 0, errors: [], warnings: [] };
}

/** Record a problem with a row. `row` is the CSV line number (or null for file-level). */
export function addError(report, { row = null, column = null, reason }) {
  report.errors.push({ row, column, reason });
  return report;
}

export function addWarning(report, { row = null, column = null, reason }) {
  report.warnings.push({ row, column, reason });
  return report;
}

export function hasErrors(report) {
  return report.errors.length > 0;
}

/** Errors as validation "problems" (the shape the CLI and API print). */
export function reportProblems(report) {
  return report.errors.map((e) => ({ row: e.row ?? undefined, field: e.column ?? undefined, reason: e.reason }));
}

/**
 * In strict mode any error refuses the whole import. Otherwise bad rows are
 * skipped, but an import that keeps nothing is refused too.
 */
export function enforce(report, { strict = false } = {}) {
  if (strict && hasErrors(report)) {
    throw new ValidationError(`${report.kind} import refused (--strict): ${report.errors.length} problem(s)`, {
      problems: reportProblems(report),
      report,
    });
  }
  if (report.accepted === 0) {
    throw new ValidationError(`${report.kind} import has no usable rows`, {
      problems: reportProblems(report),
      report,
    });
  }
  return report;
}

function where(item) {
  const parts = [];
  if (item.row !== null && item.row !== undefined) parts.push(`line ${item.row}`);
  if (item.column) parts.push(item.column);
  return parts.length ? `${parts.join(', ')}: ` : '';
}

/** Human-readable report for the CLI. */
export function formatReport(report, { maxItems = 20 } = {}) {
  const lines = [`${report.kind}: ${report.accepted} accepted, ${report.skipped} skipped`];
  const section = (title, items) => {
    if (!items.length) return;
    lines.push(`${title} (${items.length}):`);
    for (const item of items.slice(0, maxItems)) lines.push(`  - ${where(item)}${item.reason}`);
    if (items.length > maxItems) lines.push(`  … and ${items.length - maxItems} more`);
  };
  section('Errors', report.errors);
  section('Warnings', report.warnings);
  return `${lines.join('\n')}\n`;
}
