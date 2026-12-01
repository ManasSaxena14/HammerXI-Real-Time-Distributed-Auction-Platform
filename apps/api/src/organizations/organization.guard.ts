import { type CanActivate, type ExecutionContext, Injectable, SetMetadata } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { can, type Permission } from '@hammerxi/shared';
import { and, eq } from 'drizzle-orm';
import type { FastifyRequest } from 'fastify';
import { AppError } from '../common/app-error.js';
import { parseId } from '../common/parse.js';
import { DatabaseService } from '../database/database.service.js';
import { memberships } from '../database/schema.js';

const PERMISSION = 'hx:permission';
export const RequirePermission = (permission: Permission) => SetMetadata(PERMISSION, permission);

// Resolves :orgId to the caller's membership. Non-members get 404 rather than 403, so the
// existence of other organisations is never revealed.
@Injectable()
export class OrganizationGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly database: DatabaseService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const permission = this.reflector.get<Permission | undefined>(PERMISSION, context.getHandler());
    if (!permission) return true;

    const request = context.switchToHttp().getRequest<FastifyRequest>();
    const userId = request.auth?.userId;
    const params = request.params as { orgId?: string };
    if (!userId || !params.orgId) throw new AppError('not_found', 'Organisation not found');
    const orgId = parseId(params.orgId, 'Organisation');

    const [membership] = await this.database.withTenant({ userId, orgId }, (tx) =>
      tx
        .select({ role: memberships.role })
        .from(memberships)
        .where(and(eq(memberships.organizationId, orgId), eq(memberships.userId, userId))),
    );
    if (!membership) throw new AppError('not_found', 'Organisation not found');
    if (!can(membership.role, permission)) {
      throw new AppError('forbidden', 'Your role does not allow this');
    }
    request.membership = { orgId, role: membership.role };
    return true;
  }
}
