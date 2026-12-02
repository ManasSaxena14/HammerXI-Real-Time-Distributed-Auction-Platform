import { type BeforeApplicationShutdown, Inject, Injectable, Logger } from '@nestjs/common';
import { ENV } from '../config/config.module.js';
import type { Env } from '../config/env.js';

type DrainStep = () => Promise<void> | void;

// Takes a node out of service in an order that drops nobody: readiness fails first so the load
// balancer stops sending new work, then, after a pause for it to notice, each part hands off what
// it holds (live connections reconnect to another node). Only after that does Nest close the HTTP
// server, stop the timers and flush the event stream.
@Injectable()
export class Lifecycle implements BeforeApplicationShutdown {
  private readonly logger = new Logger(Lifecycle.name);
  private readonly steps: DrainStep[] = [];
  private draining: Promise<void> | null = null;

  constructor(@Inject(ENV) private readonly env: Env) {}

  get isDraining(): boolean {
    return this.draining !== null;
  }

  onDrain(step: DrainStep): void {
    this.steps.push(step);
  }

  drain(reason = 'shutdown'): Promise<void> {
    this.draining ??= this.run(reason);
    return this.draining;
  }

  async beforeApplicationShutdown(signal?: string): Promise<void> {
    await this.drain(signal ?? 'shutdown');
  }

  private async run(reason: string): Promise<void> {
    this.logger.log(`Draining node ${this.env.NODE_ID} (${reason})`);
    if (this.env.SHUTDOWN_DRAIN_MS > 0) {
      await new Promise((resolve) => setTimeout(resolve, this.env.SHUTDOWN_DRAIN_MS));
    }
    for (const step of this.steps) {
      try {
        await step();
      } catch (error) {
        this.logger.warn(`Drain step failed: ${(error as Error).message}`);
      }
    }
  }
}
