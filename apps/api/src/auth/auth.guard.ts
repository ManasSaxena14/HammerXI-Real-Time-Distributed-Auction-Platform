import { type CanActivate, type ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { FastifyRequest } from 'fastify';
import { AppError } from '../common/app-error.js';
import { IS_PUBLIC } from '../common/decorators.js';
import { UserSyncService } from '../users/user-sync.service.js';
import { NeonTokenVerifier } from './neon-token.verifier.js';

const BEARER = /^Bearer ([A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)$/;

// Every route requires a Neon Auth token unless it is explicitly marked @Public().
// Verification is local (signature and claims), so it adds no network call per request.
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly verifier: NeonTokenVerifier,
    private readonly users: UserSyncService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    const request = context.switchToHttp().getRequest<FastifyRequest>();
    const token = BEARER.exec(request.headers.authorization ?? '')?.[1];
    const identity = token ? await this.verifier.verify(token) : null;
    if (!identity) throw new AppError('unauthenticated', 'Please sign in to continue');

    await this.users.sync(identity);
    request.auth = {
      userId: identity.userId,
      email: identity.email,
      emailVerified: identity.emailVerified,
    };
    return true;
  }
}
