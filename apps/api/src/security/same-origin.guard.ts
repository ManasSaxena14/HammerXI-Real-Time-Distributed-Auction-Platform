import { type CanActivate, type ExecutionContext, Inject, Injectable } from '@nestjs/common';
import type { FastifyRequest } from 'fastify';
import { AppError } from '../common/app-error.js';
import { ENV } from '../config/config.module.js';
import type { Env } from '../config/env.js';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

// Cookie-authenticated APIs must refuse state changes started by other sites. Browsers send
// Sec-Fetch-Site or Origin on every cross-site write; clients that send neither are not browsers.
@Injectable()
export class SameOriginGuard implements CanActivate {
  constructor(@Inject(ENV) private readonly env: Env) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<FastifyRequest>();
    if (SAFE_METHODS.has(request.method)) return true;

    const fetchSite = request.headers['sec-fetch-site'];
    if (typeof fetchSite === 'string') {
      if (fetchSite === 'same-origin' || fetchSite === 'none') return true;
      throw this.rejected();
    }

    const origin = request.headers.origin;
    if (origin === undefined || origin === this.env.APP_ORIGIN) return true;
    throw this.rejected();
  }

  private rejected(): AppError {
    return new AppError('cross_site_request', 'Cross-site requests are not allowed');
  }
}
