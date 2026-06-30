import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.module';
import {
  adminAuditWriteFailuresTotal,
  adminAuditWritesTotal,
} from '../common/metrics.interceptor';
import type { AdminAuditMapping } from '../proxy/route-config';

@Injectable()
export class AdminAuditService {
  private readonly logger = new Logger(AdminAuditService.name);

  constructor(private readonly prisma: PrismaService) {}

  async recordSuccess(
    adminId: string,
    mapping: AdminAuditMapping,
    method: string,
    path: string,
    status: number,
    responseBody: unknown,
    idempotencyKey?: string,
  ): Promise<void> {
    const entityId = mapping.extractEntityId(path, responseBody);
    if (!entityId) {
      this.logger.warn(`Could not extract entity_id for audit on ${path}`);
      return;
    }

    const payload = {
      method,
      path,
      status,
      ...(idempotencyKey ? { idempotencyKey } : {}),
    };

    try {
      await this.prisma.adminAuditLog.create({
        data: {
          adminId,
          action: mapping.action,
          entityType: mapping.entityType,
          entityId,
          payload,
        },
      });
      adminAuditWritesTotal.labels(mapping.action).inc();
    } catch (error) {
      adminAuditWriteFailuresTotal.labels(mapping.action).inc();
      this.logger.error(
        `Failed to write admin audit row: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }
}
