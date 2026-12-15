import { Module } from '@nestjs/common';
import { StorageModule } from '../storage/storage.module';
import { InternalMediaController, MediaController } from './media.controller';
import { MediaCleanupService } from './media-cleanup.service';
import { IdempotencyService } from './idempotency.service';
import { MediaService } from './media.service';
import { UploadQuotaService } from './upload-quota.service';

@Module({
  imports: [StorageModule],
  controllers: [MediaController, InternalMediaController],
  providers: [
    MediaService,
    IdempotencyService,
    MediaCleanupService,
    UploadQuotaService,
  ],
  exports: [MediaService, MediaCleanupService],
})
export class MediaModule {}
