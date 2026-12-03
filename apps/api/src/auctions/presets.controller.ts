import { Controller, Get, Header } from '@nestjs/common';
import { Public } from '../common/decorators.js';
import { PresetsService } from './presets.service.js';

// The catalogue of ready-made auctions, for the landing page, the home page and the create page.
// It is the same for everyone and holds nothing from any league, so it is public; starting an
// auction from it still needs a signed-in user.
@Public()
@Controller('auction-presets')
export class PresetsController {
  constructor(private readonly presets: PresetsService) {}

  @Get()
  @Header('Cache-Control', 'public, max-age=300')
  catalogue() {
    return this.presets.catalogue();
  }
}
