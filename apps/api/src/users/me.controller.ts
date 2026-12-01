import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post } from '@nestjs/common';
import {
  changePasswordRequestSchema,
  type CurrentUser,
  type SessionSummary,
  updateProfileRequestSchema,
} from '@hammerxi/shared';
import { SessionService } from '../auth/session.service.js';
import type { AuthContext } from '../common/request-context.js';
import { Auth, Client, type ClientInfo } from '../common/decorators.js';
import { parseId, parseInput } from '../common/parse.js';
import { RateLimit } from '../rate-limit/rate-limit.guard.js';
import { UsersService } from './users.service.js';

@Controller('me')
export class MeController {
  constructor(
    private readonly users: UsersService,
    private readonly sessions: SessionService,
  ) {}

  @Get()
  async me(@Auth() auth: AuthContext): Promise<{ user: CurrentUser }> {
    return { user: await this.users.getCurrent(auth.userId) };
  }

  @Patch()
  async update(@Auth() auth: AuthContext, @Body() body: unknown): Promise<{ user: CurrentUser }> {
    const { displayName } = parseInput(updateProfileRequestSchema, body);
    return { user: await this.users.updateProfile(auth.userId, displayName) };
  }

  @Post('password')
  @HttpCode(204)
  @RateLimit('password:user')
  async changePassword(
    @Auth() auth: AuthContext,
    @Body() body: unknown,
    @Client() client: ClientInfo,
  ): Promise<void> {
    const { currentPassword, newPassword } = parseInput(changePasswordRequestSchema, body);
    await this.users.changePassword(
      auth.userId,
      auth.sessionId,
      currentPassword,
      newPassword,
      client,
    );
  }

  @Get('sessions')
  async listSessions(@Auth() auth: AuthContext): Promise<{ sessions: SessionSummary[] }> {
    return { sessions: await this.sessions.list(auth.userId, auth.sessionId) };
  }

  @Delete('sessions/:sessionId')
  @HttpCode(204)
  async revokeSession(
    @Auth() auth: AuthContext,
    @Param('sessionId') sessionId: string,
    @Client() client: ClientInfo,
  ): Promise<void> {
    await this.users.revokeSession(auth.userId, parseId(sessionId, 'Session'), client);
  }

  @Delete('sessions')
  async revokeOthers(
    @Auth() auth: AuthContext,
    @Client() client: ClientInfo,
  ): Promise<{ revoked: number }> {
    return this.users.revokeOtherSessions(auth.userId, auth.sessionId, client);
  }
}
