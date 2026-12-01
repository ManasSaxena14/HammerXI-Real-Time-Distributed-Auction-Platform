import { Global, Module } from '@nestjs/common';
import { DatabaseService } from './database.service.js';
import { PostgresService } from './postgres.service.js';

@Global()
@Module({
  providers: [PostgresService, DatabaseService],
  exports: [PostgresService, DatabaseService],
})
export class DatabaseModule {}
