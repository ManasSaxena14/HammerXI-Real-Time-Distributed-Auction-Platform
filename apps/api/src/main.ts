import module from 'node:module';
import { createApp } from './app.factory.js';
import { PresetsService } from './auctions/presets.service.js';
import { InvalidEnvError, loadEnv } from './config/env.js';

async function bootstrap(): Promise<void> {
  const env = loadEnv(process.env);
  const app = await createApp(env);
  app.enableShutdownHooks();
  // A clean shutdown drains first; if something hangs, the deadline still ends the process so an
  // orchestrator can replace it
  for (const signal of ['SIGTERM', 'SIGINT'] as const) {
    process.once(signal, () => {
      setTimeout(() => {
        console.error(`Shutdown took longer than ${env.SHUTDOWN_TIMEOUT_MS} ms; exiting`);
        process.exit(1);
      }, env.SHUTDOWN_TIMEOUT_MS).unref();
    });
  }
  await app.listen({ port: env.PORT, host: env.HOST });
  // The first page a visitor opens lists the ready-made auctions. Reading them now, once the
  // server already answers, keeps that cost off the first request after a cold start.
  setImmediate(() => app.get(PresetsService).catalogue());
}

// Build step for fast cold starts: every module is already loaded by this point, so Node can write
// its compile cache (NODE_COMPILE_CACHE) and stop before connecting to anything
if (process.env.HX_PRECOMPILE === '1') {
  module.flushCompileCache();
  process.exit(0);
}

bootstrap().catch((error: unknown) => {
  console.error(error instanceof InvalidEnvError ? error.message : error);
  process.exit(1);
});
