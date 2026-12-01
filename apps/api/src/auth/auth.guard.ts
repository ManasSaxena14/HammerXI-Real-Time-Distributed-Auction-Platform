import { type CanActivate, type ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { FastifyRequest } from 'fastify';
import { AppError } from '../common/app-error.js';
import { IS_PUBLIC } from '../common/decorators.js';
import { AccessTokenService } from './access-token.service.js';
import { ACCESS_COOKIE } from './auth.constants.js';
import { SessionService } from './session.service.js';

// Every route requires a signed-in user unless it is explicitly marked @Public()
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly accessTokens: AccessTokenService,
    private readonly sessions: SessionService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    const request = context.switchToHttp().getRequest<FastifyRequest>();
    const token = request.cookies[ACCESS_COOKIE];
    const claims = token ? await this.accessTokens.verify(token) : null;
    if (!claims || !(await this.sessions.isActive(claims.sessionId))) {
      throw new AppError('unauthenticated', 'Please sign in to continue');
    }
    request.auth = claims;
    return true;
  }
}
