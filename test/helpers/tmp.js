// Temp folders for tests that touch the file system. Always under os.tmpdir()
// and built with node:path so they work on Linux and Windows.

import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export async function makeTempDir(prefix = 'race-core-test-') {
  return mkdtemp(join(tmpdir(), prefix));
}

export async function removeDir(dir) {
  await rm(dir, { recursive: true, force: true });
}

/** Run `fn(dir)` with a fresh temp dir that is removed afterwards. */
export async function withTempDir(fn) {
  const dir = await makeTempDir();
  try {
    return await fn(dir);
  } finally {
    await removeDir(dir);
  }
}

/** Collects CLI output for runCli tests. */
export function captureIo() {
  const io = { stdoutText: '', stderrText: '' };
  io.stdout = (t) => {
    io.stdoutText += t;
  };
  io.stderr = (t) => {
    io.stderrText += t;
  };
  return io;
}
