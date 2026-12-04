import { Injectable, Logger, type OnApplicationBootstrap } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { PostgresService } from './postgres.service.js';
import * as schema from './schema.js';

export type Database = NodePgDatabase<typeof schema>;
export type Transaction = Parameters<Parameters<Database['transaction']>[0]>[0];
export type Executor = Database | Transaction;

export interface TenantContext {
  userId?: string;
  orgId?: string;
  invitationTokenHash?: string;
  // A room's share code, which lets its holder read that one auction
  roomCode?: string;
}

@Injectable()
export class DatabaseService implements OnApplicationBootstrap {
  private readonly logger = new Logger(DatabaseService.name);
  readonly db: Database;

  constructor(postgres: PostgresService) {
    this.db = drizzle(postgres.pool, { schema });
  }

  // Runs fn in a transaction whose row-level security context is the given tenant. The settings
  // are transaction-local, so they never leak to the next user of the pooled connection.
  async withTenant<T>(context: TenantContext, fn: (tx: Transaction) => Promise<T>): Promise<T> {
    return this.db.transaction(async (tx) => {
      await this.setTenant(tx, context);
      return fn(tx);
    });
  }

  async setTenant(tx: Transaction, context: TenantContext): Promise<void> {
    await tx.execute(sql`
      SELECT set_config('app.user_id', ${context.userId ?? ''}, true),
             set_config('app.org_id', ${context.orgId ?? ''}, true),
             set_config('app.invitation_token', ${context.invitationTokenHash ?? ''}, true),
             set_config('app.room_code', ${context.roomCode ?? ''}, true)
    `);
  }

  async onApplicationBootstrap(): Promise<void> {
    try {
      const { rows } = await this.db.execute<{ bypasses: boolean }>(
        sql`SELECT rolsuper OR rolbypassrls AS bypasses FROM pg_roles WHERE rolname = current_user`,
      );
      if (rows[0]?.bypasses) {
        this.logger.warn(
          'The database role bypasses row-level security. Connect as a non-superuser role so tenant policies apply.',
        );
      }
    } catch {
      // Readiness reports an unreachable database; startup does not depend on it
    }
  }
}
