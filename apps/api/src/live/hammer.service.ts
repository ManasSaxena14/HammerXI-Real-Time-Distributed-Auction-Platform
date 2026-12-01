import {
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnApplicationShutdown,
} from '@nestjs/common';
import { LiveStore } from './live-store.js';
import { LiveService } from './live.service.js';

const TICK_MS = 100;

// Brings the hammer down when a lot's clock runs out. Every API node can run this: the close
// script is atomic, so when two nodes reach the same lot only one of them gets the result.
@Injectable()
export class HammerService implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger(HammerService.name);
  private timer: NodeJS.Timeout | null = null;
  private running = false;

  constructor(
    private readonly store: LiveStore,
    private readonly live: LiveService,
  ) {}

  onApplicationBootstrap(): void {
    this.timer = setInterval(() => void this.tick(), TICK_MS);
    this.timer.unref();
  }

  onApplicationShutdown(): void {
    if (this.timer) clearInterval(this.timer);
  }

  async tick(): Promise<void> {
    if (this.running) return;
    this.running = true;
    try {
      const due = await this.store.due(Date.now());
      await Promise.all(due.map((auctionId) => this.live.closeDue(auctionId)));
    } catch (error) {
      this.logger.warn(`Hammer tick failed: ${(error as Error).message}`);
    } finally {
      this.running = false;
    }
  }
}
