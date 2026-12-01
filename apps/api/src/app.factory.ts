import 'reflect-metadata';
import fastifyHelmet from '@fastify/helmet';
import { NestFactory } from '@nestjs/core';
import { FastifyAdapter, type NestFastifyApplication } from '@nestjs/platform-fastify';
import { Logger } from 'nestjs-pino';
import { AppModule } from './app.module.js';
import type { Env } from './config/env.js';
import { REQUEST_ID_HEADER, resolveRequestId } from './logging/request-id.js';

export async function createApp(env: Env): Promise<NestFastifyApplication> {
  // Fastify assigns the ID, and the request logger picks up the same one
  const adapter = new FastifyAdapter({
    genReqId: resolveRequestId,
    trustProxy: env.TRUST_PROXY,
    // Large enough for a player CSV import; every body is still validated field by field
    bodyLimit: 1024 * 1024 + 64 * 1024,
  });
  adapter.getInstance().addHook('onRequest', (request, reply, done) => {
    void reply.header(REQUEST_ID_HEADER, request.id);
    done();
  });

  const app = await NestFactory.create<NestFastifyApplication>(AppModule.forRoot(env), adapter, {
    bufferLogs: true,
  });
  app.useLogger(app.get(Logger));
  app.setGlobalPrefix('api');

  // The API only returns JSON, so it can forbid everything a page would need
  await app.register(fastifyHelmet, {
    contentSecurityPolicy: { directives: { defaultSrc: ["'none'"], frameAncestors: ["'none'"] } },
    crossOriginResourcePolicy: { policy: 'same-origin' },
    referrerPolicy: { policy: 'no-referrer' },
  });
  return app;
}
