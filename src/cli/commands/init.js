// race init [--store path]: create an empty store (or report the existing one).

import { initFileStore } from '../../store/fileStore.js';

export default {
  name: 'init',
  summary: 'Create an empty store file',
  usage: ['race init [--store path]'],
  async run(cli) {
    const path = cli.storePath();
    const { created, store } = await initFileStore(path, { clock: cli.clock });
    const doc = store.read();
    if (created) {
      cli.out(`Created store ${path} (schema version ${doc.schemaVersion})`);
    } else {
      cli.out(`Store already exists: ${path} (schema version ${doc.schemaVersion})`);
      if (store.backupPath) cli.out(`Migrated; backup written to ${store.backupPath}`);
    }
    return 0;
  },
};
