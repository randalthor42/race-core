// Error types shared by every layer. Each carries a stable `code`, a CLI exit
// code and an HTTP status so the CLI and the server can map them without
// knowing which module threw.

export const EXIT = Object.freeze({
  OK: 0,
  USAGE: 1,
  VALIDATION: 2,
  NOT_FOUND: 3,
});

export class RaceError extends Error {
  constructor(message, { code = 'race_error', details = undefined, exitCode = 1, status = 500 } = {}) {
    super(message);
    this.name = this.constructor.name;
    this.code = code;
    this.details = details;
    this.exitCode = exitCode;
    this.status = status;
  }

  toJSON() {
    const out = { code: this.code, message: this.message };
    if (this.details !== undefined) out.details = this.details;
    return out;
  }
}

export class UsageError extends RaceError {
  constructor(message, details) {
    super(message, { code: 'usage', details, exitCode: EXIT.USAGE, status: 400 });
  }
}

export class ValidationError extends RaceError {
  constructor(message, details) {
    super(message, { code: 'validation', details, exitCode: EXIT.VALIDATION, status: 400 });
  }
}

export class NotFoundError extends RaceError {
  constructor(message, details) {
    super(message, { code: 'not_found', details, exitCode: EXIT.NOT_FOUND, status: 404 });
  }
}

export class ConflictError extends RaceError {
  constructor(message, details) {
    super(message, { code: 'conflict', details, exitCode: EXIT.VALIDATION, status: 409 });
  }
}

export class PayloadTooLargeError extends RaceError {
  constructor(message, details) {
    super(message, { code: 'payload_too_large', details, exitCode: EXIT.VALIDATION, status: 413 });
  }
}

export class UnsupportedMediaTypeError extends RaceError {
  constructor(message, details) {
    super(message, { code: 'unsupported_media_type', details, exitCode: EXIT.USAGE, status: 415 });
  }
}

export function isRaceError(err) {
  return err instanceof RaceError;
}

/** Throw NotFoundError when `value` is missing, otherwise return it. */
export function requireFound(value, what, id) {
  if (value === undefined || value === null) {
    throw new NotFoundError(`${what} not found: ${id}`, { kind: what.toLowerCase(), id });
  }
  return value;
}
