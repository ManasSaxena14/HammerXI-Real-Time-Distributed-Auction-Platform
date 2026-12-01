import { Injectable } from '@nestjs/common';
import type { Executor } from '../database/database.service.js';
import { auditEvents } from '../database/schema.js';

export interface AuditEvent {
  action: string;
  actorUserId: string | null;
  organizationId?: string | null;
  targetType?: string;
  targetId?: string;
  metadata?: Record<string, unknown>;
  ip?: string | null;
}

@Injectable()
export class AuditService {
  // Written inside the caller's transaction, so the record exists exactly when the change does
  async record(executor: Executor, event: AuditEvent): Promise<void> {
    await executor.insert(auditEvents).values({
      action: event.action,
      actorUserId: event.actorUserId,
      organizationId: event.organizationId ?? null,
      targetType: event.targetType ?? null,
      targetId: event.targetId ?? null,
      metadata: event.metadata ?? {},
      ipAddress: event.ip ?? null,
    });
  }
}
