import { createContext } from './context.ts';
import { createApp } from './app.ts';
import { q } from '../db/db.ts';
import { log } from './log.ts';

const ctx = createContext();
const app = createApp(ctx);
const port = Number(process.env.PORT || 8080);

const server = app.listen(port, () => {
  log.info({ msg: `LoopProof listening on :${port}`, public_base_url: ctx.publicBaseUrl });
});
// long-polls and SSE need generous timeouts
server.keepAliveTimeout = 65_000;
server.headersTimeout = 66_000;
server.requestTimeout = 0;

// Garbage-collect drill sessions after 24 h.
const gc = setInterval(() => {
  const n = q.deleteOldDrillSessions(ctx.db, new Date(Date.now() - 24 * 3600_000).toISOString());
  if (n) log.info({ msg: 'gc drill sessions', removed: n });
}, 3600_000);
gc.unref();

const shutdown = async () => {
  log.info('shutting down');
  server.close();
  await ctx.svc.close();
  process.exit(0);
};
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
