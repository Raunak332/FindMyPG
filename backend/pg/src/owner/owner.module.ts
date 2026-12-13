import { Module } from '@nestjs/common';
import { MediaModule } from '../media/media.module';
import { PgModule } from '../pg/pg.module';
import { AdminOwnerPgService } from './admin-owner-pg.service';
import {
  AdminChangeRequestsController,
  AdminPgBrowseController,
  AdminPgOwnersController,
  OwnerController,
} from './owner.controller';
import { OwnerPgService } from './owner-pg.service';
import { PgAuditService } from './pg-audit.service';

@Module({
  imports: [MediaModule, PgModule],
  controllers: [
    OwnerController,
    AdminPgOwnersController,
    AdminChangeRequestsController,
    AdminPgBrowseController,
  ],
  providers: [OwnerPgService, AdminOwnerPgService, PgAuditService],
})
export class OwnerModule {}
