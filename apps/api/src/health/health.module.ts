import { Module } from '@nestjs/common';
import { DatabaseModule } from '../database/database.module.js';
import { PostgresService } from '../database/postgres.service.js';
import { RedisModule } from '../redis/redis.module.js';
import { RedisService } from '../redis/redis.service.js';
import { HealthController } from './health.controller.js';
import { HEALTH_INDICATORS, HealthService, type HealthIndicators } from './health.service.js';

@Module({
  imports: [DatabaseModule, RedisModule],
  controllers: [HealthController],
  providers: [
    HealthService,
    {
      provide: HEALTH_INDICATORS,
      inject: [PostgresService, RedisService],
      useFactory: (postgres: PostgresService, redis: RedisService): HealthIndicators => ({
        postgres,
        redis,
      }),
    },
  ],
})
export class HealthModule {}
