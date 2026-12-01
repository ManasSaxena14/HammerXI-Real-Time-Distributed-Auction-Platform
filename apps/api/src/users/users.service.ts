import { Injectable } from '@nestjs/common';
import type { CurrentUser } from '@hammerxi/shared';
import { eq } from 'drizzle-orm';
import { AuditService } from '../audit/audit.service.js';
import { AppError } from '../common/app-error.js';
import type { ClientInfo } from '../common/decorators.js';
import { DatabaseService } from '../database/database.service.js';
import { users } from '../database/schema.js';
import { OutboxService } from '../email/outbox.service.js';
import { templates } from '../email/templates.js';
import { PasswordService } from '../auth/password.service.js';
import { SessionService } from '../auth/session.service.js';
import { toCurrentUser } from './user.mapper.js';

@Injectable()
export class UsersService {
  constructor(
    private readonly database: DatabaseService,
    private readonly passwords: PasswordService,
    private readonly sessions: SessionService,
    private readonly outbox: OutboxService,
    private readonly audit: AuditService,
  ) {}

  async getCurrent(userId: string): Promise<CurrentUser> {
    const [user] = await this.database.db.select().from(users).where(eq(users.id, userId));
    if (!user) throw new AppError('unauthenticated', 'Please sign in to continue');
    return toCurrentUser(user);
  }

  async updateProfile(userId: string, displayName: string): Promise<CurrentUser> {
    const [user] = await this.database.db
      .update(users)
      .set({ displayName, updatedAt: new Date() })
      .where(eq(users.id, userId))
      .returning();
    if (!user) throw new AppError('unauthenticated', 'Please sign in to continue');
    return toCurrentUser(user);
  }

  // Signs out every other device, so a password change also evicts whoever knew the old one
  async changePassword(
    userId: string,
    sessionId: string,
    currentPassword: string,
    newPassword: string,
    client: ClientInfo,
  ): Promise<void> {
    const [user] = await this.database.db.select().from(users).where(eq(users.id, userId));
    if (!user?.passwordHash || !(await this.passwords.verify(user.passwordHash, currentPassword))) {
      throw new AppError('validation_failed', 'Check the highlighted fields', {
        currentPassword: 'Your current password is incorrect',
      });
    }
    const passwordHash = await this.passwords.hash(newPassword);
    const revoked = await this.database.db.transaction(async (tx) => {
      await tx
        .update(users)
        .set({ passwordHash, updatedAt: new Date() })
        .where(eq(users.id, userId));
      const ids = await this.sessions.revokeAllForUser(tx, userId, 'password_changed', sessionId);
      await this.audit.record(tx, {
        action: 'auth.password_changed',
        actorUserId: userId,
        targetType: 'user',
        targetId: userId,
        ip: client.ip,
      });
      await this.outbox.enqueue(tx, user.email, templates.passwordChanged(user.displayName));
      return ids;
    });
    await this.sessions.markRevoked(revoked);
    this.outbox.notify();
  }

  async revokeSession(userId: string, sessionId: string, client: ClientInfo): Promise<void> {
    const found = await this.database.db.transaction(async (tx) => {
      const revoked = await this.sessions.revoke(tx, userId, sessionId, 'revoked_by_user');
      if (revoked) {
        await this.audit.record(tx, {
          action: 'session.revoked',
          actorUserId: userId,
          targetType: 'session',
          targetId: sessionId,
          ip: client.ip,
        });
      }
      return revoked;
    });
    if (!found) throw new AppError('not_found', 'Session not found');
    await this.sessions.markRevoked([sessionId]);
  }

  async revokeOtherSessions(userId: string, currentSessionId: string, client: ClientInfo) {
    const revoked = await this.database.db.transaction(async (tx) => {
      const ids = await this.sessions.revokeAllForUser(
        tx,
        userId,
        'revoked_by_user',
        currentSessionId,
      );
      if (ids.length > 0) {
        await this.audit.record(tx, {
          action: 'session.revoked_others',
          actorUserId: userId,
          metadata: { count: ids.length },
          ip: client.ip,
        });
      }
      return ids;
    });
    await this.sessions.markRevoked(revoked);
    return { revoked: revoked.length };
  }
}
