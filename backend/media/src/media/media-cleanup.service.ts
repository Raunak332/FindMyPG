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

  // Hourly, so abandoned uploads (never attached to a profile or PG) leave
  // the bucket soon after they turn RETENTION_HOURS old.
  @Cron('17 * * * *')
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
      const purged =
        await this.mediaService.purgeOldIdempotencyKeys(RETENTION_HOURS);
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
    // Deleted rows drop out of the query, so only rows that failed to delete
    // are skipped on the next page. (Advancing by the full batch size would
    // skip a whole page of orphans every time and leave them in the bucket.)
    let skip = 0;
    let deleted = 0;
    let batch: Awaited<ReturnType<MediaService['findOrphansOlderThanHours']>>;

    do {
      batch = await this.mediaService.findOrphansOlderThanHours(
        RETENTION_HOURS,
        ORPHAN_BATCH_SIZE,
        skip,
      );

      for (const media of batch) {
        try {
          await this.mediaService.deleteMediaRow(media);
          deleted += 1;
        } catch (error) {
          skip += 1;
          this.logger.error(
            `Failed to delete orphan ${media.mediaId}: ${error instanceof Error ? error.message : String(error)}`,
          );
        }
      }
    } while (batch.length === ORPHAN_BATCH_SIZE);

    if (deleted > 0) {
      this.logger.log(`Deleted ${deleted} unused uploads`);
    }
  }
}
