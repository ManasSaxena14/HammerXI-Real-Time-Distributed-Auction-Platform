import { Controller, Get, Header, HttpStatus, Res } from '@nestjs/common';
import type { LivenessReport, ReadinessReport } from '@hammerxi/shared';
import type { FastifyReply } from 'fastify';
import { Public } from '../common/decorators.js';
import { HealthService } from './health.service.js';

@Public()
@Controller('health')
export class HealthController {
  constructor(private readonly health: HealthService) {}

  // Answers as long as the process can serve requests
  @Get('live')
  @Header('Cache-Control', 'no-store')
  live(): LivenessReport {
    return { status: 'ok', uptimeSeconds: Math.floor(process.uptime()) };
  }

  // Fails while a dependency is down, so traffic can be routed elsewhere
  @Get('ready')
  @Header('Cache-Control', 'no-store')
  async ready(@Res({ passthrough: true }) reply: FastifyReply): Promise<ReadinessReport> {
    const report = await this.health.checkReadiness();
    void reply.status(report.status === 'ok' ? HttpStatus.OK : HttpStatus.SERVICE_UNAVAILABLE);
    return report;
  }
}
