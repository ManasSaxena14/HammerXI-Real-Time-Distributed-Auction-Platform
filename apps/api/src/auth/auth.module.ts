import { Global, Module } from '@nestjs/common';
import { MeController } from '../users/me.controller.js';
import { UsersService } from '../users/users.service.js';
import { AccessTokenService } from './access-token.service.js';
import { AuthController } from './auth.controller.js';
import { AuthGuard } from './auth.guard.js';
import { AuthService } from './auth.service.js';
import { GoogleAuthService } from './google-auth.service.js';
import { PasswordService } from './password.service.js';
import { SessionService } from './session.service.js';

@Global()
@Module({
  controllers: [AuthController, MeController],
  providers: [
    AccessTokenService,
    AuthGuard,
    AuthService,
    GoogleAuthService,
    PasswordService,
    SessionService,
    UsersService,
  ],
  exports: [AuthGuard, SessionService, UsersService],
})
export class AuthModule {}
