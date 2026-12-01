import { Inject, Injectable, Logger, type OnApplicationShutdown } from '@nestjs/common';
import { Redis } from 'ioredis';
import { ENV } from '../config/config.module.js';
import type { Env } from '../config/env.js';

const MAX_RECONNECT_DELAY_MS = 2000;

@Injectable()
export class RedisService implements OnApplicationShutdown {
  private readonly logger = new Logger(RedisService.name);
  private connectionLost = false;
  readonly client: Redis;

  constructor(@Inject(ENV) env: Env) {
    this.client = new Redis(env.REDIS_URL, {
      keyPrefix: env.REDIS_KEY_PREFIX,
      connectTimeout: env.DEPENDENCY_TIMEOUT_MS,
      commandTimeout: env.DEPENDENCY_TIMEOUT_MS,
      maxRetriesPerRequest: 1,
      retryStrategy: (attempt) => Math.min(attempt * 200, MAX_RECONNECT_DELAY_MS),
    });

    // Log each outage once instead of on every reconnect attempt
    this.client.on('error', (error: Error) => {
      if (this.connectionLost) return;
      this.connectionLost = true;
      this.logger.error(`Redis connection failed: ${error.message || error.name}`);
    });
    this.client.on('ready', () => {
      if (this.connectionLost) this.logger.log('Redis connection restored');
      this.connectionLost = false;
    });
  }

  async ping(): Promise<void> {
    await this.client.ping();
  }

  async onApplicationShutdown(): Promise<void> {
    if (this.client.status === 'ready') await this.client.quit();
    else this.client.disconnect();
  }
}
