import { Body, Controller, Get, HttpCode, Inject, Post, Req, Res } from '@nestjs/common';
import {
  type AuthProviders,
  type CurrentUser,
  emailOnlyRequestSchema,
  loginRequestSchema,
  registerRequestSchema,
  resetPasswordRequestSchema,
  tokenRequestSchema,
} from '@hammerxi/shared';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { AppError } from '../common/app-error.js';
import { Client, type ClientInfo, Public } from '../common/decorators.js';
import { parseInput } from '../common/parse.js';
import { ENV } from '../config/config.module.js';
import type { Env } from '../config/env.js';
import { RateLimit } from '../rate-limit/rate-limit.guard.js';
import { REFRESH_COOKIE } from './auth.constants.js';
import { AuthService } from './auth.service.js';
import { clearSessionCookies, setSessionCookies } from './cookies.js';
import { GoogleAuthService } from './google-auth.service.js';
import { SessionService } from './session.service.js';
import { UsersService } from '../users/users.service.js';

@Public()
@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly sessions: SessionService,
    private readonly users: UsersService,
    private readonly google: GoogleAuthService,
    @Inject(ENV) private readonly env: Env,
  ) {}

  @Get('providers')
  providers(): AuthProviders {
    return { google: this.google.enabled };
  }

  @Post('register')
  @HttpCode(202)
  @RateLimit('register:ip', 'email:address')
  async register(@Body() body: unknown, @Client() client: ClientInfo): Promise<void> {
    await this.auth.register(parseInput(registerRequestSchema, body), client);
  }

  @Post('resend-verification')
  @HttpCode(202)
  @RateLimit('email:ip', 'email:address')
  async resendVerification(@Body() body: unknown): Promise<void> {
    await this.auth.resendVerification(parseInput(emailOnlyRequestSchema, body).email);
  }

  @Post('verify-email')
  @HttpCode(200)
  @RateLimit('token:ip')
  async verifyEmail(
    @Body() body: unknown,
    @Client() client: ClientInfo,
    @Res({ passthrough: true }) reply: FastifyReply,
  ): Promise<{ user: CurrentUser }> {
    const { token } = parseInput(tokenRequestSchema, body);
    const { user, session } = await this.auth.verifyEmail(token, client);
    setSessionCookies(reply, this.env, session);
    return { user };
  }

  @Post('login')
  @HttpCode(200)
  @RateLimit('login:ip', 'login:email')
  async login(
    @Body() body: unknown,
    @Client() client: ClientInfo,
    @Res({ passthrough: true }) reply: FastifyReply,
  ): Promise<{ user: CurrentUser }> {
    const { email, password } = parseInput(loginRequestSchema, body);
    const { user, session } = await this.auth.login(email, password, client);
    setSessionCookies(reply, this.env, session);
    return { user };
  }

  @Post('refresh')
  @HttpCode(200)
  @RateLimit('refresh:ip')
  async refresh(
    @Req() request: FastifyRequest,
    @Client() client: ClientInfo,
    @Res({ passthrough: true }) reply: FastifyReply,
  ): Promise<{ user: CurrentUser }> {
    const presented = request.cookies[REFRESH_COOKIE];
    if (!presented) throw new AppError('session_expired', 'Please sign in again.');
    try {
      const session = await this.sessions.rotate(presented, client);
      setSessionCookies(reply, this.env, session);
      return { user: await this.users.getCurrent(session.userId) };
    } catch (error) {
      if (error instanceof AppError && error.code === 'session_expired') {
        clearSessionCookies(reply, this.env);
      }
      throw error;
    }
  }

  @Post('logout')
  @HttpCode(204)
  async logout(
    @Req() request: FastifyRequest,
    @Client() client: ClientInfo,
    @Res({ passthrough: true }) reply: FastifyReply,
  ): Promise<void> {
    await this.auth.signOut(request.cookies[REFRESH_COOKIE], client);
    clearSessionCookies(reply, this.env);
  }

  @Post('forgot-password')
  @HttpCode(202)
  @RateLimit('email:ip', 'email:address')
  async forgotPassword(@Body() body: unknown): Promise<void> {
    await this.auth.forgotPassword(parseInput(emailOnlyRequestSchema, body).email);
  }

  @Post('reset-password')
  @HttpCode(204)
  @RateLimit('token:ip')
  async resetPassword(@Body() body: unknown, @Client() client: ClientInfo): Promise<void> {
    const { token, password } = parseInput(resetPasswordRequestSchema, body);
    await this.auth.resetPassword(token, password, client);
  }

  @Get('google/start')
  @RateLimit('oauth:ip')
  async googleStart(@Res() reply: FastifyReply): Promise<void> {
    void reply.redirect(await this.google.authorizationUrl(), 302);
  }

  @Get('google/callback')
  @RateLimit('oauth:ip')
  async googleCallback(
    @Req() request: FastifyRequest,
    @Client() client: ClientInfo,
    @Res() reply: FastifyReply,
  ): Promise<void> {
    const { code, state } = request.query as { code?: unknown; state?: unknown };
    try {
      if (typeof code !== 'string' || typeof state !== 'string') throw new Error('Missing code');
      const session = await this.google.complete(state, code, client);
      setSessionCookies(reply, this.env, session);
      void reply.redirect(`${this.env.APP_ORIGIN}/`, 302);
    } catch {
      void reply.redirect(`${this.env.APP_ORIGIN}/sign-in?error=google`, 302);
    }
  }
}
