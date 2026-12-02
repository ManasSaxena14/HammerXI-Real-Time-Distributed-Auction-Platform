import { createApp } from './app.factory.js';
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
}

bootstrap().catch((error: unknown) => {
  console.error(error instanceof InvalidEnvError ? error.message : error);
  process.exit(1);
});
