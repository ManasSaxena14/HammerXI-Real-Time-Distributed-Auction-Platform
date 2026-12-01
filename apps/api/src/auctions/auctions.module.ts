import { Module } from '@nestjs/common';
import { OrganizationGuard } from '../organizations/organization.guard.js';
import { AuctionCache } from './auction-cache.js';
import { AuctionsController } from './auctions.controller.js';
import { AuctionsService } from './auctions.service.js';
import { PresetsService } from './presets.service.js';

@Module({
  controllers: [AuctionsController],
  providers: [AuctionsService, AuctionCache, PresetsService, OrganizationGuard],
  exports: [AuctionCache],
})
export class AuctionsModule {}
