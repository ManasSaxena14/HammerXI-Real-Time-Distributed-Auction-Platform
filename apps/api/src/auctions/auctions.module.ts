import { Module } from '@nestjs/common';
import { OrganizationGuard } from '../organizations/organization.guard.js';
import { AuctionCache } from './auction-cache.js';
import { AuctionsController } from './auctions.controller.js';
import { PresetsController } from './presets.controller.js';
import { AuctionsService } from './auctions.service.js';
import { PresetsService } from './presets.service.js';
import { ReportsService } from './reports.service.js';
import { TeamSheetsService } from './team-sheets.service.js';

@Module({
  controllers: [AuctionsController, PresetsController],
  providers: [
    AuctionsService,
    AuctionCache,
    PresetsService,
    ReportsService,
    TeamSheetsService,
    OrganizationGuard,
  ],
  exports: [AuctionCache],
})
export class AuctionsModule {}
