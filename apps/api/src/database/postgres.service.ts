import {
  Inject,
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnApplicationShutdown,
} from '@nestjs/common';
import pg from 'pg';
import { ENV } from '../config/config.module.js';
import type { Env } from '../config/env.js';

@Injectable()
export class PostgresService implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger(PostgresService.name);
  readonly pool: pg.Pool;

  constructor(@Inject(ENV) env: Env) {
    this.pool = new pg.Pool({
      connectionString: env.DATABASE_URL,
      // A free-tier database that has been suspended takes a few seconds to wake; the first
      // connection is allowed that long, while each query keeps its own shorter limit
      connectionTimeoutMillis: env.DB_CONNECT_TIMEOUT_MS,
    });
    // Without a listener, a dropped idle connection would crash the process
    this.pool.on('error', (error) => {
      this.logger.error(`Idle PostgreSQL connection failed: ${error.message}`);
    });
  }

  // Opens the first connection while the server finishes starting, so the first request after a
  // cold start does not also wait for the database to wake. Not awaited: boot never waits on it.
  onApplicationBootstrap(): void {
    const started = Date.now();
    this.pool
      .query('SELECT 1')
      .then(() => this.logger.log(`PostgreSQL ready in ${Date.now() - started} ms`))
      .catch((error: Error) => this.logger.warn(`PostgreSQL not reachable yet: ${error.message}`));
  }

  async ping(): Promise<void> {
    await this.pool.query('SELECT 1');
  }

  async onApplicationShutdown(): Promise<void> {
    await this.pool.end();
  }
}
