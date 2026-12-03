import { Controller, Get, Headers, HttpStatus, Inject, Res } from '@nestjs/common';
import type { FastifyReply } from 'fastify';
import { timingSafeEqual } from 'node:crypto';
import { Public } from '../common/decorators.js';
import { ENV } from '../config/config.module.js';
import type { Env } from '../config/env.js';
import { MetricsService } from './metrics.service.js';

const same = (a: string, b: string) =>
  a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

// Prometheus scrape target. With METRICS_TOKEN set it needs that bearer token; in production it
// stays off without one, since the numbers describe the system's internals.
@Public()
@Controller('metrics')
export class MetricsController {
  constructor(
    private readonly metrics: MetricsService,
    @Inject(ENV) private readonly env: Env,
  ) {}

  @Get()
  async scrape(
    @Headers('authorization') authorization: string | undefined,
    @Res({ passthrough: true }) reply: FastifyReply,
  ): Promise<string> {
    const token = this.env.METRICS_TOKEN;
    const allowed = token
      ? same(authorization ?? '', `Bearer ${token}`)
      : this.env.NODE_ENV !== 'production';
    if (!allowed) {
      void reply.status(token ? HttpStatus.UNAUTHORIZED : HttpStatus.NOT_FOUND);
      return '';
    }
    void reply
      .header('content-type', this.metrics.registry.contentType)
      .header('cache-control', 'no-store');
    return this.metrics.registry.metrics();
  }
}
