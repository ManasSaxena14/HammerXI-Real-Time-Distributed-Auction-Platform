import { Injectable, Logger } from '@nestjs/common';
import type { SessionSummary } from '@hammerxi/shared';
import { and, desc, eq, gt, isNull, ne, sql } from 'drizzle-orm';
import { AuditService } from '../audit/audit.service.js';
import { AppError } from '../common/app-error.js';
import { hashToken, randomToken } from '../common/crypto.js';
import type { ClientInfo } from '../common/decorators.js';
import { DatabaseService, type Executor } from '../database/database.service.js';
import { refreshTokens, sessions } from '../database/schema.js';
import { RedisService } from '../redis/redis.service.js';
import { AccessTokenService } from './access-token.service.js';
import {
  ACCESS_TOKEN_TTL_SECONDS,
  REFRESH_REUSE_GRACE_MS,
  SESSION_ABSOLUTE_TTL_MS,
  SESSION_IDLE_TTL_MS,
  SESSION_STATUS_CACHE_SECONDS,
} from './auth.constants.js';

export interface IssuedSession {
  userId: string;
  sessionId: string;
  accessToken: string;
  refreshToken: string;
  refreshExpiresAt: Date;
}

const statusKey = (sessionId: string) => `session:${sessionId}`;

@Injectable()
export class SessionService {
  private readonly logger = new Logger(SessionService.name);

  constructor(
    private readonly database: DatabaseService,
    private readonly redis: RedisService,
    private readonly accessTokens: AccessTokenService,
    private readonly audit: AuditService,
  ) {}

  async create(executor: Executor, userId: string, client: ClientInfo): Promise<IssuedSession> {
    const now = Date.now();
    const absoluteExpiresAt = new Date(now + SESSION_ABSOLUTE_TTL_MS);
    const idleExpiresAt = new Date(now + SESSION_IDLE_TTL_MS);
    const [session] = await executor
      .insert(sessions)
      .values({
        userId,
        userAgent: client.userAgent,
        ipAddress: client.ip,
        idleExpiresAt,
        absoluteExpiresAt,
      })
      .returning({ id: sessions.id });
    const refreshToken = randomToken();
    await executor
      .insert(refreshTokens)
      .values({ sessionId: session!.id, tokenHash: hashToken(refreshToken) });

    return {
      userId,
      sessionId: session!.id,
      accessToken: await this.accessTokens.sign({ userId, sessionId: session!.id }),
      refreshToken,
      refreshExpiresAt: idleExpiresAt,
    };
  }

  // Rotation: every refresh token works once. Presenting a spent token outside the grace window
  // means it was copied, so the whole session is revoked and both holders must sign in again.
  async rotate(presented: string, client: ClientInfo): Promise<IssuedSession> {
    const outcome = await this.database.db.transaction(async (tx) => {
      const [row] = await tx
        .select({
          tokenId: refreshTokens.id,
          usedAt: refreshTokens.usedAt,
          sessionId: sessions.id,
          userId: sessions.userId,
          revokedAt: sessions.revokedAt,
          idleExpiresAt: sessions.idleExpiresAt,
          absoluteExpiresAt: sessions.absoluteExpiresAt,
        })
        .from(refreshTokens)
        .innerJoin(sessions, eq(sessions.id, refreshTokens.sessionId))
        .where(eq(refreshTokens.tokenHash, hashToken(presented)))
        .for('update');

      const now = new Date();
      if (!row || row.revokedAt || row.idleExpiresAt <= now || row.absoluteExpiresAt <= now) {
        return { kind: 'expired' as const };
      }
      if (row.usedAt) {
        if (now.getTime() - row.usedAt.getTime() < REFRESH_REUSE_GRACE_MS) {
          return { kind: 'racing' as const };
        }
        await this.revokeWhere(tx, eq(sessions.id, row.sessionId), 'refresh_token_reuse');
        await this.audit.record(tx, {
          action: 'auth.refresh_token_reused',
          actorUserId: row.userId,
          targetType: 'session',
          targetId: row.sessionId,
          ip: client.ip,
        });
        return { kind: 'reused' as const, sessionId: row.sessionId };
      }

      const refreshToken = randomToken();
      const idleExpiresAt = new Date(
        Math.min(now.getTime() + SESSION_IDLE_TTL_MS, row.absoluteExpiresAt.getTime()),
      );
      await tx.update(refreshTokens).set({ usedAt: now }).where(eq(refreshTokens.id, row.tokenId));
      await tx
        .insert(refreshTokens)
        .values({ sessionId: row.sessionId, tokenHash: hashToken(refreshToken) });
      await tx
        .update(sessions)
        .set({ lastUsedAt: now, idleExpiresAt, ipAddress: client.ip, userAgent: client.userAgent })
        .where(eq(sessions.id, row.sessionId));
      return { kind: 'rotated' as const, row, refreshToken, idleExpiresAt };
    });

    if (outcome.kind === 'racing') {
      throw new AppError('refresh_in_progress', 'Your session is being refreshed. Try again.');
    }
    if (outcome.kind === 'reused') await this.markRevoked([outcome.sessionId]);
    if (outcome.kind !== 'rotated') {
      throw new AppError('session_expired', 'Your session has ended. Please sign in again.');
    }

    const { row, refreshToken, idleExpiresAt } = outcome;
    return {
      userId: row.userId,
      sessionId: row.sessionId,
      accessToken: await this.accessTokens.sign({ userId: row.userId, sessionId: row.sessionId }),
      refreshToken,
      refreshExpiresAt: idleExpiresAt,
    };
  }

  async findByRefreshToken(
    presented: string,
  ): Promise<{ sessionId: string; userId: string } | null> {
    const [row] = await this.database.db
      .select({ sessionId: sessions.id, userId: sessions.userId })
      .from(refreshTokens)
      .innerJoin(sessions, eq(sessions.id, refreshTokens.sessionId))
      .where(eq(refreshTokens.tokenHash, hashToken(presented)));
    return row ?? null;
  }

  // Cache-aside: each API node asks Redis first and falls back to PostgreSQL, the source of truth.
  // Revocation overwrites the cached value, so a signed-out session stops working everywhere at once.
  async isActive(sessionId: string): Promise<boolean> {
    try {
      const cached = await this.redis.client.get(statusKey(sessionId));
      if (cached) return cached === 'active';
    } catch {
      // Redis is an optimisation here; the database answer below is authoritative
    }

    const [row] = await this.database.db
      .select({ id: sessions.id })
      .from(sessions)
      .where(
        and(
          eq(sessions.id, sessionId),
          isNull(sessions.revokedAt),
          gt(sessions.idleExpiresAt, sql`now()`),
          gt(sessions.absoluteExpiresAt, sql`now()`),
        ),
      );
    const active = Boolean(row);
    await this.redis.client
      .set(statusKey(sessionId), active ? 'active' : 'revoked', 'EX', SESSION_STATUS_CACHE_SECONDS)
      .catch(() => undefined);
    return active;
  }

  async revoke(
    executor: Executor,
    userId: string,
    sessionId: string,
    reason: string,
  ): Promise<boolean> {
    const ids = await this.revokeWhere(
      executor,
      and(eq(sessions.id, sessionId), eq(sessions.userId, userId)),
      reason,
    );
    return ids.length > 0;
  }

  async revokeAllForUser(
    executor: Executor,
    userId: string,
    reason: string,
    exceptSessionId?: string,
  ): Promise<string[]> {
    return this.revokeWhere(
      executor,
      and(
        eq(sessions.userId, userId),
        exceptSessionId ? ne(sessions.id, exceptSessionId) : undefined,
      ),
      reason,
    );
  }

  // Call after the revoking transaction commits
  async markRevoked(sessionIds: string[]): Promise<void> {
    if (sessionIds.length === 0) return;
    try {
      const pipeline = this.redis.client.pipeline();
      for (const id of sessionIds) {
        pipeline.set(statusKey(id), 'revoked', 'EX', ACCESS_TOKEN_TTL_SECONDS + 60);
      }
      await pipeline.exec();
    } catch (error) {
      // Cached entries expire within SESSION_STATUS_CACHE_SECONDS, bounding the delay
      this.logger.warn(`Could not publish session revocation: ${(error as Error).message}`);
    }
  }

  async list(userId: string, currentSessionId: string): Promise<SessionSummary[]> {
    const rows = await this.database.db
      .select()
      .from(sessions)
      .where(
        and(
          eq(sessions.userId, userId),
          isNull(sessions.revokedAt),
          gt(sessions.idleExpiresAt, sql`now()`),
          gt(sessions.absoluteExpiresAt, sql`now()`),
        ),
      )
      .orderBy(desc(sessions.lastUsedAt));
    return rows.map((row) => ({
      id: row.id,
      userAgent: row.userAgent,
      ipAddress: row.ipAddress,
      createdAt: row.createdAt.toISOString(),
      lastUsedAt: row.lastUsedAt.toISOString(),
      current: row.id === currentSessionId,
    }));
  }

  private async revokeWhere(
    executor: Executor,
    condition: ReturnType<typeof and>,
    reason: string,
  ): Promise<string[]> {
    const rows = await executor
      .update(sessions)
      .set({ revokedAt: new Date(), revokedReason: reason })
      .where(and(condition, isNull(sessions.revokedAt)))
      .returning({ id: sessions.id });
    return rows.map((row) => row.id);
  }
}
