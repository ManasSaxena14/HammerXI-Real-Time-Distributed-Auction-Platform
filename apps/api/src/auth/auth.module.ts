import { Global, Module } from '@nestjs/common';
import { MeController } from '../users/me.controller.js';
import { UserSyncService } from '../users/user-sync.service.js';
import { AuthGuard } from './auth.guard.js';
import { NeonTokenVerifier } from './neon-token.verifier.js';

@Global()
@Module({
  controllers: [MeController],
  providers: [AuthGuard, NeonTokenVerifier, UserSyncService],
  exports: [AuthGuard, NeonTokenVerifier, UserSyncService],
})
export class AuthModule {}
