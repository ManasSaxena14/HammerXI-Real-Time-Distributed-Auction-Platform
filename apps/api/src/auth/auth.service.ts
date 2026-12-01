import { Inject, Injectable } from '@nestjs/common';
import type { CurrentUser, RegisterRequest } from '@hammerxi/shared';
import { and, desc, eq, gt, isNull, sql } from 'drizzle-orm';
import { AuditService } from '../audit/audit.service.js';
import { AppError } from '../common/app-error.js';
import { hashToken, randomToken } from '../common/crypto.js';
import type { ClientInfo } from '../common/decorators.js';
import { ENV } from '../config/config.module.js';
import type { Env } from '../config/env.js';
import { DatabaseService, type Executor } from '../database/database.service.js';
import { users, userTokens } from '../database/schema.js';
import { OutboxService } from '../email/outbox.service.js';
import { templates } from '../email/templates.js';
import { toCurrentUser } from '../users/user.mapper.js';
import { RESET_PASSWORD_TTL_MS, VERIFY_EMAIL_TTL_MS } from './auth.constants.js';
import { PasswordService } from './password.service.js';
import { type IssuedSession, SessionService } from './session.service.js';

export interface SignedIn {
  user: CurrentUser;
  session: IssuedSession;
}

type Purpose = 'verify_email' | 'reset_password';

@Injectable()
export class AuthService {
  constructor(
    private readonly database: DatabaseService,
    private readonly passwords: PasswordService,
    private readonly sessions: SessionService,
    private readonly outbox: OutboxService,
    private readonly audit: AuditService,
    @Inject(ENV) private readonly env: Env,
  ) {}

  // Always answers the same way, so it cannot be used to discover which emails have accounts.
  // The password travels with the verification token and is applied only when the inbox owner
  // follows the link, so registering someone else's address first gains nothing.
  async register(input: RegisterRequest, client: ClientInfo): Promise<void> {
    const pendingPasswordHash = await this.passwords.hash(input.password);

    await this.database.db.transaction(async (tx) => {
      const [existing] = await tx.select().from(users).where(eq(users.email, input.email));

      if (existing?.emailVerifiedAt) {
        await this.outbox.enqueue(
          tx,
          existing.email,
          templates.accountExists(
            existing.displayName,
            this.link('/sign-in'),
            this.link('/forgot-password'),
          ),
        );
        return;
      }

      const user =
        existing ??
        (await tx
          .insert(users)
          .values({ email: input.email, displayName: input.displayName })
          .returning()
          .then((rows) => rows[0]))!;

      const token = await this.issueToken(tx, user.id, 'verify_email', { pendingPasswordHash });
      await this.outbox.enqueue(
        tx,
        user.email,
        templates.verifyEmail(input.displayName, this.link('/verify-email', token)),
      );
      if (!existing) {
        await this.audit.record(tx, {
          action: 'user.registered',
          actorUserId: user.id,
          targetType: 'user',
          targetId: user.id,
          ip: client.ip,
        });
      }
    });
    this.outbox.notify();
  }

  async resendVerification(email: string): Promise<void> {
    await this.database.db.transaction(async (tx) => {
      const [user] = await tx.select().from(users).where(eq(users.email, email));
      if (!user || user.emailVerifiedAt) return;
      const [latest] = await tx
        .select()
        .from(userTokens)
        .where(this.openToken(user.id, 'verify_email'))
        .orderBy(desc(userTokens.createdAt))
        .limit(1);
      if (!latest?.pendingPasswordHash) return;
      const token = await this.issueToken(tx, user.id, 'verify_email', {
        pendingPasswordHash: latest.pendingPasswordHash,
      });
      await this.outbox.enqueue(
        tx,
        user.email,
        templates.verifyEmail(user.displayName, this.link('/verify-email', token)),
      );
    });
    this.outbox.notify();
  }

  async verifyEmail(token: string, client: ClientInfo): Promise<SignedIn> {
    const signedIn = await this.database.db.transaction(async (tx) => {
      const record = await this.consumeToken(tx, token, 'verify_email');
      const [user] = await tx
        .update(users)
        .set({
          emailVerifiedAt: sql`coalesce(${users.emailVerifiedAt}, now())`,
          passwordHash: sql`coalesce(${record.pendingPasswordHash}, ${users.passwordHash})`,
          updatedAt: new Date(),
        })
        .where(eq(users.id, record.userId))
        .returning();
      // Older links carry passwords chosen earlier; none of them may be used now
      await tx
        .update(userTokens)
        .set({ consumedAt: new Date() })
        .where(this.openToken(record.userId, 'verify_email'));
      await this.audit.record(tx, {
        action: 'user.email_verified',
        actorUserId: record.userId,
        targetType: 'user',
        targetId: record.userId,
        ip: client.ip,
      });
      const session = await this.sessions.create(tx, user!.id, client);
      return { user: toCurrentUser(user!), session };
    });
    return signedIn;
  }

  async login(email: string, password: string, client: ClientInfo): Promise<SignedIn> {
    const [user] = await this.database.db.select().from(users).where(eq(users.email, email));
    const valid = await this.passwords.verify(user?.passwordHash, password);

    if (!user || !valid) {
      if (user && !user.emailVerifiedAt && (await this.matchesPendingPassword(user.id, password))) {
        throw new AppError(
          'email_not_verified',
          'Confirm your email address first. We sent you a link.',
        );
      }
      if (user) {
        await this.audit.record(this.database.db, {
          action: 'auth.sign_in_failed',
          actorUserId: user.id,
          ip: client.ip,
        });
      }
      throw new AppError('invalid_credentials', 'Incorrect email or password');
    }

    return this.database.db.transaction(async (tx) => {
      const session = await this.sessions.create(tx, user.id, client);
      await this.audit.record(tx, {
        action: 'auth.signed_in',
        actorUserId: user.id,
        targetType: 'session',
        targetId: session.sessionId,
        metadata: { method: 'password' },
        ip: client.ip,
      });
      return { user: toCurrentUser(user), session };
    });
  }

  async forgotPassword(email: string): Promise<void> {
    await this.database.db.transaction(async (tx) => {
      const [user] = await tx.select().from(users).where(eq(users.email, email));
      if (!user?.emailVerifiedAt) return;
      // Only the newest reset link works
      await tx
        .update(userTokens)
        .set({ consumedAt: new Date() })
        .where(this.openToken(user.id, 'reset_password'));
      const token = await this.issueToken(tx, user.id, 'reset_password');
      await this.outbox.enqueue(
        tx,
        user.email,
        templates.resetPassword(user.displayName, this.link('/reset-password', token)),
      );
    });
    this.outbox.notify();
  }

  async resetPassword(token: string, password: string, client: ClientInfo): Promise<void> {
    const passwordHash = await this.passwords.hash(password);
    const revoked = await this.database.db.transaction(async (tx) => {
      const record = await this.consumeToken(tx, token, 'reset_password');
      const [user] = await tx
        .update(users)
        .set({ passwordHash, updatedAt: new Date() })
        .where(eq(users.id, record.userId))
        .returning();
      const ids = await this.sessions.revokeAllForUser(tx, record.userId, 'password_reset');
      await this.audit.record(tx, {
        action: 'auth.password_reset',
        actorUserId: record.userId,
        targetType: 'user',
        targetId: record.userId,
        ip: client.ip,
      });
      await this.outbox.enqueue(tx, user!.email, templates.passwordChanged(user!.displayName));
      return ids;
    });
    await this.sessions.markRevoked(revoked);
    this.outbox.notify();
  }

  async signOut(refreshToken: string | undefined, client: ClientInfo): Promise<void> {
    if (!refreshToken) return;
    const found = await this.sessions.findByRefreshToken(refreshToken);
    if (!found) return;
    await this.database.db.transaction(async (tx) => {
      await this.sessions.revoke(tx, found.userId, found.sessionId, 'signed_out');
      await this.audit.record(tx, {
        action: 'auth.signed_out',
        actorUserId: found.userId,
        targetType: 'session',
        targetId: found.sessionId,
        ip: client.ip,
      });
    });
    await this.sessions.markRevoked([found.sessionId]);
  }

  async issueToken(
    executor: Executor,
    userId: string,
    purpose: Purpose,
    extra: { pendingPasswordHash?: string } = {},
  ): Promise<string> {
    const token = randomToken();
    const ttl = purpose === 'verify_email' ? VERIFY_EMAIL_TTL_MS : RESET_PASSWORD_TTL_MS;
    await executor.insert(userTokens).values({
      userId,
      purpose,
      tokenHash: hashToken(token),
      pendingPasswordHash: extra.pendingPasswordHash ?? null,
      expiresAt: new Date(Date.now() + ttl),
    });
    return token;
  }

  private async consumeToken(executor: Executor, token: string, purpose: Purpose) {
    const [record] = await executor
      .update(userTokens)
      .set({ consumedAt: new Date() })
      .where(
        and(
          eq(userTokens.tokenHash, hashToken(token)),
          eq(userTokens.purpose, purpose),
          isNull(userTokens.consumedAt),
          gt(userTokens.expiresAt, sql`now()`),
        ),
      )
      .returning();
    if (!record) {
      throw new AppError('invalid_token', 'This link has expired or was already used');
    }
    return record;
  }

  private openToken(userId: string, purpose: Purpose) {
    return and(
      eq(userTokens.userId, userId),
      eq(userTokens.purpose, purpose),
      isNull(userTokens.consumedAt),
      gt(userTokens.expiresAt, sql`now()`),
    );
  }

  private async matchesPendingPassword(userId: string, password: string): Promise<boolean> {
    const pending = await this.database.db
      .select({ hash: userTokens.pendingPasswordHash })
      .from(userTokens)
      .where(this.openToken(userId, 'verify_email'))
      .orderBy(desc(userTokens.createdAt))
      .limit(3);
    for (const { hash } of pending) {
      if (hash && (await this.passwords.verify(hash, password))) return true;
    }
    return false;
  }

  // Tokens ride in the URL fragment, which browsers never send to servers or in Referer headers
  private link(path: string, token?: string): string {
    return `${this.env.APP_ORIGIN}${path}${token ? `#token=${token}` : ''}`;
  }
}
