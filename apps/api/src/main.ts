import { createApp } from './app.factory.js';
import { InvalidEnvError, loadEnv } from './config/env.js';

async function bootstrap(): Promise<void> {
  const env = loadEnv(process.env);
  const app = await createApp(env);
  app.enableShutdownHooks();
  await app.listen({ port: env.PORT, host: env.HOST });
}

bootstrap().catch((error: unknown) => {
  console.error(error instanceof InvalidEnvError ? error.message : error);
  process.exit(1);
});
