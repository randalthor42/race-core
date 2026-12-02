// race serve [--port 3100] [--host 127.0.0.1]: start the HTTP API.

import { optionInt } from '../../util/args.js';
import { startServer } from '../../http/server.js';

export default {
  name: 'serve',
  summary: 'Start the HTTP JSON API',
  usage: ['race serve [--port 3100] [--host 127.0.0.1]'],
  async run(cli) {
    const ctx = await cli.context();
    const port = optionInt(cli.options, 'port', ctx.config.http.port);
    const host = cli.options.host ? String(cli.options.host) : ctx.config.http.host;
    const running = await startServer(ctx, {
      port,
      host,
      log: (err) => cli.err(`race serve: ${err.stack || err.message}`),
    });
    cli.out(`race-core API listening on ${running.url} (store ${ctx.store.path})`);
    // Tests pass onListening to get hold of the server and stop it.
    if (cli.onListening) await cli.onListening(running);
    return 0;
  },
};
