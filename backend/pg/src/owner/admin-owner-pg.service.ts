import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { Prisma } from '../generated/prisma';
import { ErrorCode } from '../common/error-codes';
import { USER_ROLE } from '../common/constants';
import {
  buildPageResponse,
  resolvePagination,
} from '../common/pagination/pagination.util';
import { MediaClient } from '../media/media.client';
import { heldPhotoIds, releasePhotos } from './held-photos';
import { PrismaService } from '../prisma/prisma.module';
import { RedisService } from '../redis/redis.module';
import type { CreatePgDto } from '../pg/dto/create-pg.dto';
import type { UpdatePgDto } from '../pg/dto/update-pg.dto';
import { PgService } from '../pg/pg.service';
import type {
  AdminPgListQueryDto,
  ChangeRequestListQueryDto,
} from './dto/owner.dto';
import { ADMIN_LIST_SIZE, AUDIT_ACTION } from './owner.constants';
import {
  describeChanges,
  OwnerPgService,
  toChangeRequestResponse,
} from './owner-pg.service';
import { PgAuditService } from './pg-audit.service';

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Admin-only: owner ↔ PG assignments and review of owner change requests. */
@Injectable()
export class AdminOwnerPgService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly pgService: PgService,
    private readonly ownerPg: OwnerPgService,
    private readonly mediaClient: MediaClient,
    private readonly audit: PgAuditService,
    private readonly redis: RedisService,
  ) {}

  // ─── PG picker ──────────────────────────────────────────────────────────

  async listPgs(query: AdminPgListQueryDto, requestId?: string) {
    const pagination = resolvePagination(query.page, query.size, ADMIN_LIST_SIZE);
    const q = query.q?.trim();
    const where: Prisma.PgWhereInput = {
      isActive: true,
      ...(q
        ? {
            OR: [
              { pgName: { contains: q, mode: 'insensitive' } },
              { address: { contains: q, mode: 'insensitive' } },
            ],
          }
        : {}),
    };
    const [total, rows] = await Promise.all([
      this.prisma.pg.count({ where }),
      this.prisma.pg.findMany({
        where,
        include: OwnerPgService.summaryInclude(),
        orderBy: { pgName: 'asc' },
        skip: pagination.skip,
        take: pagination.size,
      }),
    ]);
    return buildPageResponse(
      await this.ownerPg.toSummaries(rows, requestId),
      pagination.page,
      pagination.size,
      total,
    );
  }

  // ─── Assignments ────────────────────────────────────────────────────────

  async listOwnerPgs(ownerId: string, requestId?: string) {
    const rows = await this.prisma.pg.findMany({
      where: { isActive: true, owners: { some: { ownerId } } },
      include: OwnerPgService.summaryInclude(),
      orderBy: { pgName: 'asc' },
    });
    return { items: await this.ownerPg.toSummaries(rows, requestId) };
  }

  async assign(adminId: string, ownerId: string, pgId: string) {
    const pg = await this.prisma.pg.findFirst({ where: { pgId, isActive: true } });
    if (!pg) {
      throw notFound('PG not found');
    }
    await this.prisma.$transaction(async (tx) => {
      const existing = await tx.pgOwner.findUnique({
        where: { pgId_ownerId: { pgId, ownerId } },
      });
      if (existing) {
        return;
      }
      await tx.pgOwner.create({ data: { pgId, ownerId, assignedBy: adminId } });
      await this.audit.record(
        {
          pgId,
          actorId: adminId,
          actorRole: USER_ROLE.ADMIN,
          action: AUDIT_ACTION.OWNER_ASSIGNED,
          fields: [],
          meta: { ownerId },
        },
        tx,
      );
    });
    return { pgId, ownerId, assigned: true };
  }

  async unassign(adminId: string, ownerId: string, pgId: string) {
    await this.prisma.$transaction(async (tx) => {
      const result = await tx.pgOwner.deleteMany({ where: { pgId, ownerId } });
      if (result.count === 0) {
        throw notFound('Assignment not found');
      }
      await this.audit.record(
        {
          pgId,
          actorId: adminId,
          actorRole: USER_ROLE.ADMIN,
          action: AUDIT_ACTION.OWNER_UNASSIGNED,
          fields: [],
          meta: { ownerId },
        },
        tx,
      );
    });
  }

  async summary(ownerIdsCsv: string) {
    const ownerIds = [
      ...new Set(
        ownerIdsCsv
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
      ),
    ];
    if (ownerIds.length > 100 || ownerIds.some((id) => !UUID_RE.test(id))) {
      throw new BadRequestException({
        code: ErrorCode.VALIDATION_ERROR,
        message: 'ownerIds must be up to 100 comma-separated UUIDs',
      });
    }
    const rows = await this.prisma.pgOwner.groupBy({
      by: ['ownerId'],
      where: { ownerId: { in: ownerIds }, pg: { isActive: true } },
      _count: { _all: true },
    });
    const counts = new Map(rows.map((r) => [r.ownerId, r._count._all]));
    return {
      items: ownerIds.map((ownerId) => ({
        ownerId,
        pgCount: counts.get(ownerId) ?? 0,
      })),
    };
  }

  // ─── Change requests ────────────────────────────────────────────────────

  async listChangeRequests(query: ChangeRequestListQueryDto, ownerScope?: string) {
    const pagination = resolvePagination(query.page, query.size, ADMIN_LIST_SIZE);
    const where: Prisma.PgChangeRequestWhereInput = {
      ...(query.status ? { status: query.status } : {}),
      ...(ownerScope
        ? { ownerId: ownerScope }
        : query.ownerId
          ? { ownerId: query.ownerId }
          : {}),
    };
    const [total, rows] = await Promise.all([
      this.prisma.pgChangeRequest.count({ where }),
      this.prisma.pgChangeRequest.findMany({
        where,
        include: { pg: { select: { pgName: true } } },
        orderBy: { createdAt: query.status === 'PENDING' ? 'asc' : 'desc' },
        skip: pagination.skip,
        take: pagination.size,
      }),
    ]);
    return buildPageResponse(
      rows.map((row) => ({
        ...toChangeRequestResponse(row),
        pgName:
          row.pg?.pgName ??
          ((row.payload as { pg?: { pgName?: string } })?.pg?.pgName ?? null),
      })),
      pagination.page,
      pagination.size,
      total,
    );
  }

  /** Detail with signed photo URLs so the reviewer can see new photos. */
  async getChangeRequest(id: string, requestId?: string) {
    const row = await this.prisma.pgChangeRequest.findUnique({
      where: { id },
      include: { pg: { select: { pgName: true } } },
    });
    if (!row) {
      throw notFound('Change request not found');
    }
    const payload = row.payload as {
      changes?: { images?: { add?: string[]; remove?: string[] } };
      pg?: { mediaIds?: string[]; pgName?: string };
    };
    const mediaIds = [
      ...(payload.changes?.images?.add ?? []),
      ...(payload.changes?.images?.remove ?? []),
      ...(payload.pg?.mediaIds ?? []),
    ];
    const batch = mediaIds.length
      ? await this.mediaClient.fetchBatch(mediaIds, requestId).catch(() => [])
      : [];
    return {
      ...toChangeRequestResponse(row),
      pgName: row.pg?.pgName ?? payload.pg?.pgName ?? null,
      mediaUrls: Object.fromEntries(batch.map((m) => [m.mediaId, m.url])),
    };
  }

  async approve(adminId: string, id: string, requestId?: string) {
    const row = await this.claim(id, adminId, 'APPROVED');
    try {
      const result =
        row.type === 'UPDATE_DETAILS'
          ? await this.applyDetailsChange(adminId, row, requestId)
          : await this.applyNewPg(adminId, row, requestId);
      await this.redis.invalidateSearchCache();
      // The listing now holds its own link to each photo.
      await releasePhotos(this.mediaClient, heldPhotoIds(row.payload), requestId);
      return result;
    } catch (error) {
      // Put it back so the admin can retry or reject.
      await this.prisma.pgChangeRequest.update({
        where: { id },
        data: { status: 'PENDING', reviewedBy: null, reviewedAt: null },
      });
      throw error;
    }
  }

  async reject(adminId: string, id: string, note?: string) {
    const row = await this.claim(id, adminId, 'REJECTED', note);
    await releasePhotos(this.mediaClient, heldPhotoIds(row.payload));
    if (row.pgId) {
      await this.audit.record({
        pgId: row.pgId,
        actorId: adminId,
        actorRole: USER_ROLE.ADMIN,
        action: AUDIT_ACTION.DETAILS_CHANGE_REJECTED,
        fields: [],
        meta: { changeRequestId: id, requestedBy: row.ownerId, note: note ?? null },
      });
    }
    return this.getChangeRequest(id);
  }

  getAudit(pgId: string, page?: number, size?: number) {
    return this.audit.list(pgId, page, size);
  }

  // ─── Internals ──────────────────────────────────────────────────────────

  /** Atomically moves PENDING → status so two reviewers can't both act. */
  private async claim(
    id: string,
    adminId: string,
    status: 'APPROVED' | 'REJECTED',
    note?: string,
  ) {
    const result = await this.prisma.pgChangeRequest.updateMany({
      where: { id, status: 'PENDING' },
      data: {
        status,
        reviewedBy: adminId,
        reviewedAt: new Date(),
        ...(note !== undefined ? { reviewNote: note } : {}),
      },
    });
    const row = await this.prisma.pgChangeRequest.findUnique({ where: { id } });
    if (!row) {
      throw notFound('Change request not found');
    }
    if (result.count === 0) {
      throw new ConflictException({
        code: ErrorCode.CHANGE_REQUEST_NOT_PENDING,
        message: `Change request is already ${row.status.toLowerCase()}`,
      });
    }
    return row;
  }

  private async applyDetailsChange(
    adminId: string,
    row: { id: string; pgId: string | null; ownerId: string; payload: unknown },
    requestId?: string,
  ) {
    if (!row.pgId) {
      throw notFound('PG not found');
    }
    const payload = row.payload as {
      changes: Record<string, unknown> & UpdatePgDto;
      previous: Record<string, unknown>;
    };
    const { images, ...scalar } = payload.changes;
    const dto: UpdatePgDto = { ...scalar };
    if (images) {
      // Drop photos that were already removed since the request was made.
      const remove = images.remove?.length
        ? (
            await this.prisma.pgMedia.findMany({
              where: { pgId: row.pgId, mediaId: { in: images.remove } },
              select: { mediaId: true },
            })
          ).map((m) => m.mediaId)
        : [];
      dto.images = { add: images.add ?? [], remove };
    }
    await this.pgService.updatePg(row.pgId, dto, requestId);
    await this.audit.record({
      pgId: row.pgId,
      actorId: adminId,
      actorRole: USER_ROLE.ADMIN,
      action: AUDIT_ACTION.DETAILS_CHANGE_APPROVED,
      fields: describeChanges(payload.changes, payload.previous ?? {}),
      meta: { changeRequestId: row.id, requestedBy: row.ownerId },
    });
    return this.getChangeRequest(row.id, requestId);
  }

  private async applyNewPg(
    adminId: string,
    row: { id: string; ownerId: string; payload: unknown },
    requestId?: string,
  ) {
    const payload = row.payload as { pg: CreatePgDto };
    const pgId = await this.pgService.createPgFromApprovedRequest(
      payload.pg,
      requestId,
    );
    await this.prisma.$transaction(async (tx) => {
      await tx.pgOwner.create({
        data: { pgId, ownerId: row.ownerId, assignedBy: adminId },
      });
      await tx.pgChangeRequest.update({ where: { id: row.id }, data: { pgId } });
      await this.audit.record(
        {
          pgId,
          actorId: adminId,
          actorRole: USER_ROLE.ADMIN,
          action: AUDIT_ACTION.PG_CREATED_FROM_REQUEST,
          fields: [],
          meta: { changeRequestId: row.id, requestedBy: row.ownerId },
        },
        tx,
      );
    });
    return this.getChangeRequest(row.id, requestId);
  }
}

function notFound(message: string) {
  return new NotFoundException({ code: ErrorCode.NOT_FOUND, message });
}
