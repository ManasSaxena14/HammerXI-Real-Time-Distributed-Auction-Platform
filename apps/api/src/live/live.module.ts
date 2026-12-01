import { Module } from '@nestjs/common';
import { AuctionsModule } from '../auctions/auctions.module.js';
import { OrganizationGuard } from '../organizations/organization.guard.js';
import { HammerService } from './hammer.service.js';
import { LiveController } from './live.controller.js';
import { LiveGateway } from './live.gateway.js';
import { LiveHub } from './live-hub.js';
import { LiveStore } from './live-store.js';
import { LiveService } from './live.service.js';

@Module({
  imports: [AuctionsModule],
  controllers: [LiveController],
  providers: [LiveStore, LiveHub, LiveService, HammerService, LiveGateway, OrganizationGuard],
  exports: [LiveService],
})
export class LiveModule {}
