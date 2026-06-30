import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { MediaService } from './media.service';

const ORPHAN_BATCH_SIZE = 500;
const RETENTION_HOURS = 24;

@Injectable()
export class MediaCleanupService {
  private readonly logger = new Logger(MediaCleanupService.name);
  private running = false;

  constructor(private readonly mediaService: MediaService) {}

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
      await this.cleanupOrphans();
      const purged = await this.mediaService.purgeOldIdempotencyKeys(
        RETENTION_HOURS,
      );
      this.logger.log(`Purged ${purged} idempotency key rows`);
    } catch (error) {
      this.logger.error(
        `Cleanup failed: ${error instanceof Error ? error.message : String(error)}`,
      );
    } finally {
      this.running = false;
    }
  }

  private async cleanupOrphans(): Promise<void> {
    let offset = 0;
    let batch: Awaited<
      ReturnType<MediaService['findOrphansOlderThanHours']>
    >;

    do {
      batch = await this.mediaService.findOrphansOlderThanHours(
        RETENTION_HOURS,
        ORPHAN_BATCH_SIZE,
        offset,
      );

      for (const media of batch) {
        try {
          await this.mediaService.deleteMediaRow(media);
        } catch (error) {
          this.logger.error(
            `Failed to delete orphan ${media.mediaId}: ${error instanceof Error ? error.message : String(error)}`,
          );
        }
      }

      offset += batch.length;
    } while (batch.length === ORPHAN_BATCH_SIZE);
  }
}
