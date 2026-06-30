import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { PgIdempotencyService } from './pg-idempotency.service';

const RETENTION_HOURS = 24;

@Injectable()
export class PgCleanupService {
  private readonly logger = new Logger(PgCleanupService.name);
  private running = false;

  constructor(private readonly idempotency: PgIdempotencyService) {}

  @Cron('0 2 * * *')
  async scheduledCleanup(): Promise<void> {
    await this.runCleanup();
  }

  async runCleanup(): Promise<void> {
    if (this.running) {
      return;
    }
    this.running = true;
    try {
      const purged = await this.idempotency.purgeOlderThanHours(RETENTION_HOURS);
      this.logger.log(`Purged ${purged} PG idempotency key rows`);
    } catch (error) {
      this.logger.error(
        `Cleanup failed: ${error instanceof Error ? error.message : String(error)}`,
      );
    } finally {
      this.running = false;
    }
  }
}
