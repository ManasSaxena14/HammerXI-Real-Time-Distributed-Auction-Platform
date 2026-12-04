import {
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnApplicationShutdown,
} from '@nestjs/common';
import { BotService } from './bots.js';
import { LiveStore } from './live-store.js';
import { LiveService } from './live.service.js';

const TICK_MS = 100;
// The auctioneer's presence is checked less often than the hammer; it is measured in seconds
const WATCH_EVERY = 5;
// Bots answer within a couple of hundred milliseconds of their thinking time being up
const BOTS_EVERY = 2;

// Brings the hammer down when a lot's clock runs out, brings the next player up when the pause
// between lots is over, lets bot teams bid, and watches that someone running each room is still
// there. Every API node runs this: closing is atomic and opening is claimed, so when two nodes
// reach the same room only one acts.
@Injectable()
export class HammerService implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger(HammerService.name);
  private timer: NodeJS.Timeout | null = null;
  private running = false;
  private ticks = 0;

  constructor(
    private readonly store: LiveStore,
    private readonly live: LiveService,
    private readonly bots: BotService,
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
      const now = Date.now();
      const due = await this.store.due(now);
      await Promise.all(due.map((auctionId) => this.live.closeDue(auctionId)));
      const next = await this.store.nextDue(now);
      await Promise.all(next.map((auctionId) => this.live.autoNext(auctionId)));
      const tick = ++this.ticks;
      if (tick % BOTS_EVERY === 0 || tick % WATCH_EVERY === 0) {
        const rooms = await this.store.activeAuctions();
        if (tick % BOTS_EVERY === 0) {
          await Promise.all(rooms.map((auctionId) => this.bots.tick(auctionId)));
        }
        if (tick % WATCH_EVERY === 0) {
          const serverNow = await this.store.now();
          await Promise.all(rooms.map((auctionId) => this.live.watchHost(auctionId, serverNow)));
        }
      }
    } catch (error) {
      this.logger.warn(`Hammer tick failed: ${(error as Error).message}`);
    } finally {
      this.running = false;
    }
  }
}
