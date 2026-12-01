import type { FastifyReply } from 'fastify';
import type { Env } from '../config/env.js';
import { ACCESS_COOKIE, ACCESS_TOKEN_TTL_SECONDS, REFRESH_COOKIE } from './auth.constants.js';

const base = (env: Env) => ({
  httpOnly: true,
  sameSite: 'lax' as const,
  secure: env.APP_ORIGIN.startsWith('https://'),
});

export function setSessionCookies(
  reply: FastifyReply,
  env: Env,
  tokens: { accessToken: string; refreshToken: string; refreshExpiresAt: Date },
): void {
  void reply.setCookie(ACCESS_COOKIE, tokens.accessToken, {
    ...base(env),
    path: '/api',
    maxAge: ACCESS_TOKEN_TTL_SECONDS,
  });
  // Sent only to the auth endpoints, never with ordinary API calls
  void reply.setCookie(REFRESH_COOKIE, tokens.refreshToken, {
    ...base(env),
    path: '/api/auth',
    expires: tokens.refreshExpiresAt,
  });
}

export function clearSessionCookies(reply: FastifyReply, env: Env): void {
  void reply.clearCookie(ACCESS_COOKIE, { ...base(env), path: '/api' });
  void reply.clearCookie(REFRESH_COOKIE, { ...base(env), path: '/api/auth' });
}
