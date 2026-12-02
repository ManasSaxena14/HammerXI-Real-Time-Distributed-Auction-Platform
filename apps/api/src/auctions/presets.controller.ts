import { Controller, Get } from '@nestjs/common';
import { PresetsService } from './presets.service.js';

// The catalogue of ready-made auctions, for the home page and the create page. It is the same for
// everyone who is signed in, so it is not tied to an organisation.
@Controller('auction-presets')
export class PresetsController {
  constructor(private readonly presets: PresetsService) {}

  @Get()
  catalogue() {
    return this.presets.catalogue();
  }
}
