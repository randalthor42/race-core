// Atomic file write: write a temp file next to the target, flush it, then
// rename over the target. A crash mid-write leaves the old file intact.

import { open, rename, unlink, mkdir } from 'node:fs/promises';
import { dirname, basename, join } from 'node:path';

let counter = 0;

export async function writeFileAtomic(target, data, { encoding = 'utf8' } = {}) {
  const dir = dirname(target);
  await mkdir(dir, { recursive: true });
  counter += 1;
  const temp = join(dir, `.${basename(target)}.${process.pid}.${counter}.tmp`);
  let handle;
  try {
    handle = await open(temp, 'w');
    await handle.writeFile(data, { encoding });
    await handle.sync();
    await handle.close();
    handle = undefined;
    await rename(temp, target);
  } catch (err) {
    if (handle) await handle.close().catch(() => {});
    await unlink(temp).catch(() => {});
    throw err;
  }
}
