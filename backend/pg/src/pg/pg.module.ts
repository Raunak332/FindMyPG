import { Module } from '@nestjs/common';
import { MediaModule } from '../media/media.module';
import { AdminPgController, PgController } from './pg.controller';
import { PgCleanupService } from './pg-cleanup.service';
import { PgIdempotencyService } from './pg-idempotency.service';
import { PgSearchService } from './pg-search.service';
import { PgService } from './pg.service';

@Module({
  imports: [MediaModule],
  controllers: [PgController, AdminPgController],
  providers: [
    PgService,
    PgSearchService,
    PgIdempotencyService,
    PgCleanupService,
  ],
  exports: [PgService, PgCleanupService],
})
export class PgModule {}
