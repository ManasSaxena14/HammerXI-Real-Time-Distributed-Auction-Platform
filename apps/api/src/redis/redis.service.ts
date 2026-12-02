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

  // A separate connection for blocking reads and pub/sub, which would otherwise hold up every
  // other command. It has no command timeout, because a blocking read waits by design, and it
  // queues commands through an outage instead of failing them. Libraries that subscribe without
  // handling a rejection (the Socket.IO adapter) duplicate it, so the copies behave the same.
  connection(name: string): Redis {
    const client = new Redis({
      ...this.client.options,
      commandTimeout: undefined,
      maxRetriesPerRequest: null,
      connectionName: name,
    });
    client.on('error', () => undefined);
    for (const method of ['subscribe', 'publish'] as const) {
      const original = client[method].bind(client) as (...args: unknown[]) => Promise<unknown>;
      Object.assign(client, {
        [method]: (...args: unknown[]) => {
          const result = original(...args);
          result.catch(() => undefined);
          return result;
        },
      });
    }
    client.duplicate = () => this.connection(name);
    return client;
  }

  async ping(): Promise<void> {
    await this.client.ping();
  }

  async onApplicationShutdown(): Promise<void> {
    if (this.client.status === 'ready') await this.client.quit();
    else this.client.disconnect();
  }
}
