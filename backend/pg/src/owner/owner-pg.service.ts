import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, RoomType } from '../generated/prisma';
import { ErrorCode } from '../common/error-codes';
import { USER_ROLE } from '../common/constants';
import { normalizeContactPhone } from '../common/phone.util';
import { MediaClient } from '../media/media.client';
import {
  PHOTOS_HELD_KEY,
  heldPhotoIds,
  holdPhotos,
  releasePhotos,
  withoutHoldMarker,
} from './held-photos';
import { PrismaService } from '../prisma/prisma.module';
import { RedisService } from '../redis/redis.module';
import { PgService, sortRooms, toRoomResponse } from '../pg/pg.service';
import type {
  OwnerAmenitiesUpdateDto,
  OwnerDetailsChangeDto,
  OwnerNewPgDto,
  OwnerRoomsUpdateDto,
} from './dto/owner.dto';
import { AUDIT_ACTION } from './owner.constants';
import { diffFields, type FieldChange, PgAuditService } from './pg-audit.service';

const SUMMARY_INCLUDE = {
  city: true,
  rooms: true,
  media: { orderBy: { sortOrder: 'asc' as const }, take: 1 },
  _count: {
    select: {
      owners: true,
      changeRequests: { where: { status: 'PENDING' as const } },
    },
  },
} satisfies Prisma.PgInclude;

type PgWithSummary = Prisma.PgGetPayload<{ include: typeof SUMMARY_INCLUDE }>;

/**
 * Everything an owner can do. Every method takes the ownerId that the Auth
 * gateway put in X-User-Id (from the owner JWT, never from the request body)
 * and scopes through `pg_owners`. A PG the owner is not assigned to behaves
 * exactly like a PG that does not exist (404).
 */
@Injectable()
export class OwnerPgService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly pgService: PgService,
    private readonly mediaClient: MediaClient,
    private readonly audit: PgAuditService,
    private readonly redis: RedisService,
  ) {}

  // ─── Reads ──────────────────────────────────────────────────────────────

  async listMyPgs(ownerId: string, requestId?: string) {
    const pgs = await this.prisma.pg.findMany({
      where: { isActive: true, owners: { some: { ownerId } } },
      include: SUMMARY_INCLUDE,
      orderBy: { pgName: 'asc' },
    });
    return { items: await this.toSummaries(pgs, requestId) };
  }

  async getMyPg(ownerId: string, pgId: string, requestId?: string) {
    await this.assertOwns(ownerId, pgId);
    const detail = await this.pgService.getDetail(pgId, requestId, {
      includePaused: true,
    });
    const pending = await this.prisma.pgChangeRequest.findFirst({
      where: { pgId, status: 'PENDING', type: 'UPDATE_DETAILS' },
    });
    return {
      ...detail,
      pendingChangeRequest: pending ? toChangeRequestResponse(pending) : null,
    };
  }

  async getAudit(ownerId: string, pgId: string, page?: number, size?: number) {
    await this.assertOwns(ownerId, pgId);
    return this.audit.list(pgId, page, size);
  }

  async reference() {
    const [cities, amenities] = await Promise.all([
      this.prisma.city.findMany({
        where: { isActive: true },
        orderBy: { sortOrder: 'asc' },
      }),
      this.prisma.amenity.findMany({
        where: { isActive: true },
        orderBy: { sortOrder: 'asc' },
      }),
    ]);
    return {
      cities: cities.map((c) => ({ cityId: c.cityId, name: c.name })),
      amenities: amenities.map((a) => ({ amenityId: a.amenityId, name: a.name })),
    };
  }

  // ─── Live edits ─────────────────────────────────────────────────────────

  async updateRooms(
    ownerId: string,
    pgId: string,
    dto: OwnerRoomsUpdateDto,
    requestId?: string,
  ) {
    await this.assertOwns(ownerId, pgId);
    const types = dto.rooms.map((r) => r.roomType);
    if (new Set(types).size !== types.length) {
      throw validation('Each roomType may appear only once');
    }

    await this.prisma.$transaction(async (tx) => {
      const fields: FieldChange[] = [];
      for (const room of dto.rooms) {
        const existing = await tx.pgRoom.findUnique({
          where: { pgId_roomType: { pgId, roomType: room.roomType as RoomType } },
        });

        if (!existing) {
          if (
            room.monthlyRent === undefined ||
            room.totalRooms === undefined ||
            room.availableRooms === undefined
          ) {
            throw validation(
              `${room.roomType} is a new room type: monthlyRent, totalRooms and availableRooms are required`,
            );
          }
          if (room.availableRooms > room.totalRooms) {
            throw validation('availableRooms cannot exceed totalRooms');
          }
          await tx.pgRoom.create({
            data: {
              pgId,
              roomType: room.roomType as RoomType,
              monthlyRent: room.monthlyRent,
              deposit: room.deposit ?? null,
              totalRooms: room.totalRooms,
              availableRooms: room.availableRooms,
            },
          });
          fields.push({
            field: `${room.roomType}`,
            old: null,
            new: {
              monthlyRent: room.monthlyRent,
              deposit: room.deposit ?? null,
              totalRooms: room.totalRooms,
              availableRooms: room.availableRooms,
            },
          });
          continue;
        }

        const before = {
          monthlyRent: Math.round(Number(existing.monthlyRent)),
          deposit:
            existing.deposit === null ? null : Math.round(Number(existing.deposit)),
          totalRooms: existing.totalRooms,
          availableRooms: existing.availableRooms,
        };
        const after = {
          monthlyRent: room.monthlyRent ?? before.monthlyRent,
          deposit: room.deposit === undefined ? before.deposit : room.deposit,
          totalRooms: room.totalRooms ?? before.totalRooms,
          availableRooms: room.availableRooms ?? before.availableRooms,
        };
        if (after.availableRooms > after.totalRooms) {
          throw validation(
            `${room.roomType}: availableRooms cannot exceed totalRooms`,
          );
        }
        const changed = diffFields(before, after, `${room.roomType}.`);
        if (changed.length === 0) {
          continue;
        }
        await tx.pgRoom.update({
          where: { roomId: existing.roomId },
          data: after,
        });
        fields.push(...changed);
      }

      if (fields.length > 0) {
        await tx.pg.update({ where: { pgId }, data: { updatedAt: new Date() } });
        await this.audit.record(
          {
            pgId,
            actorId: ownerId,
            actorRole: USER_ROLE.OWNER,
            action: AUDIT_ACTION.ROOMS_UPDATED,
            fields,
          },
          tx,
        );
      }
    });

    await this.redis.invalidateSearchCache();
    return this.getMyPg(ownerId, pgId, requestId);
  }

  async updateAmenities(
    ownerId: string,
    pgId: string,
    dto: OwnerAmenitiesUpdateDto,
    requestId?: string,
  ) {
    await this.assertOwns(ownerId, pgId);
    await this.pgService.validateAmenities(dto.amenityIds);

    await this.prisma.$transaction(async (tx) => {
      const current = await tx.pgAmenity.findMany({
        where: { pgId },
        include: { amenity: true },
      });
      const before = current.map((a) => a.amenityId).sort((a, b) => a - b);
      const after = [...dto.amenityIds].sort((a, b) => a - b);
      if (JSON.stringify(before) === JSON.stringify(after)) {
        return;
      }
      const names = await tx.amenity.findMany({
        where: { amenityId: { in: after } },
      });
      await tx.pgAmenity.deleteMany({ where: { pgId } });
      await tx.pgAmenity.createMany({
        data: after.map((amenityId) => ({ pgId, amenityId })),
      });
      await tx.pg.update({ where: { pgId }, data: { updatedAt: new Date() } });
      await this.audit.record(
        {
          pgId,
          actorId: ownerId,
          actorRole: USER_ROLE.OWNER,
          action: AUDIT_ACTION.AMENITIES_UPDATED,
          fields: [
            {
              field: 'amenities',
              old: current.map((a) => a.amenity.name),
              new: names.map((a) => a.name),
            },
          ],
        },
        tx,
      );
    });

    await this.redis.invalidateSearchCache();
    return this.getMyPg(ownerId, pgId, requestId);
  }

  async setPaused(
    ownerId: string,
    pgId: string,
    paused: boolean,
    requestId?: string,
  ) {
    const pg = await this.assertOwns(ownerId, pgId);
    if (pg.isPaused !== paused) {
      await this.prisma.$transaction(async (tx) => {
        await tx.pg.update({ where: { pgId }, data: { isPaused: paused } });
        await this.audit.record(
          {
            pgId,
            actorId: ownerId,
            actorRole: USER_ROLE.OWNER,
            action: paused
              ? AUDIT_ACTION.LISTING_PAUSED
              : AUDIT_ACTION.LISTING_UNPAUSED,
            fields: [{ field: 'isPaused', old: !paused, new: paused }],
          },
          tx,
        );
      });
      await this.redis.invalidateSearchCache();
    }
    return this.getMyPg(ownerId, pgId, requestId);
  }

  // ─── Changes that need approval ─────────────────────────────────────────

  async submitDetailsChange(
    ownerId: string,
    pgId: string,
    dto: OwnerDetailsChangeDto,
    requestId?: string,
  ) {
    const pg = await this.assertOwns(ownerId, pgId);

    const { images, note, ...scalar } = dto;
    if (scalar.cityId !== undefined) {
      await this.pgService.validateCity(scalar.cityId);
    }
    if (scalar.contactPhone !== undefined) {
      scalar.contactPhone = normalizeContactPhone(scalar.contactPhone);
    }

    const previous: Record<string, unknown> = {
      pgName: pg.pgName,
      pgDescription: pg.pgDescription,
      address: pg.address,
      cityId: pg.cityId,
      latitude: pg.latitude,
      longitude: pg.longitude,
      contactName: pg.contactName,
      contactPhone: pg.contactPhone,
    };
    const fields = diffFields(previous, scalar);
    const changes: Record<string, unknown> = Object.fromEntries(
      fields.map((f) => [f.field, f.new]),
    );

    const add = images?.add ?? [];
    const remove = images?.remove ?? [];
    if (add.some((id) => remove.includes(id))) {
      throw validation('images.add and images.remove must not overlap');
    }
    if (add.length > 0) {
      await this.mediaClient.validateAllExist(add, requestId);
    }
    if (remove.length > 0) {
      const owned = await this.prisma.pgMedia.count({
        where: { pgId, mediaId: { in: remove } },
      });
      if (owned !== remove.length) {
        throw validation('images.remove contains photos that are not on this PG');
      }
    }
    if (add.length > 0 || remove.length > 0) {
      changes.images = { add, remove };
    }

    if (Object.keys(changes).length === 0) {
      throw validation('Nothing to change: every field matches the live listing');
    }

    const pickedPrevious = Object.fromEntries(
      Object.keys(changes)
        .filter((k) => k !== 'images')
        .map((k) => [k, previous[k] ?? null]),
    );

    // Keep new photos from being cleaned up as unused while the request waits.
    await holdPhotos(this.mediaClient, add, requestId);
    try {
      const created = await this.prisma.$transaction(async (tx) => {
        const row = await tx.pgChangeRequest.create({
          data: {
            pgId,
            ownerId,
            type: 'UPDATE_DETAILS',
            payload: {
              changes,
              previous: pickedPrevious,
              ...(note ? { note } : {}),
              ...(add.length > 0 ? { [PHOTOS_HELD_KEY]: true } : {}),
            } as Prisma.InputJsonValue,
          },
        });
        await this.audit.record(
          {
            pgId,
            actorId: ownerId,
            actorRole: USER_ROLE.OWNER,
            action: AUDIT_ACTION.DETAILS_CHANGE_REQUESTED,
            fields: describeChanges(changes, pickedPrevious),
            meta: { changeRequestId: row.id },
          },
          tx,
        );
        return row;
      });
      return toChangeRequestResponse(created);
    } catch (error) {
      await releasePhotos(this.mediaClient, add, requestId);
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw pendingConflict();
      }
      throw error;
    }
  }

  async submitNewPg(ownerId: string, dto: OwnerNewPgDto, requestId?: string) {
    const { note, ...pg } = dto;
    this.pgService.validateRoomsPublic(pg.rooms);
    const types = pg.rooms.map((r) => r.roomType);
    if (new Set(types).size !== types.length) {
      throw validation('Each roomType may appear only once');
    }
    await this.pgService.validateCity(pg.cityId);
    await this.pgService.validateAmenities(pg.amenityIds);
    pg.contactPhone = normalizeContactPhone(pg.contactPhone);
    if (pg.mediaIds?.length) {
      await this.mediaClient.validateAllExist(pg.mediaIds, requestId);
    }
    const photos = pg.mediaIds ?? [];
    await holdPhotos(this.mediaClient, photos, requestId);
    try {
      const row = await this.prisma.pgChangeRequest.create({
        data: {
          ownerId,
          type: 'NEW_PG',
          payload: {
            pg,
            ...(note ? { note } : {}),
            ...(photos.length > 0 ? { [PHOTOS_HELD_KEY]: true } : {}),
          } as unknown as Prisma.InputJsonValue,
        },
      });
      return toChangeRequestResponse(row);
    } catch (error) {
      await releasePhotos(this.mediaClient, photos, requestId);
      throw error;
    }
  }

  async cancelChangeRequest(ownerId: string, id: string) {
    const result = await this.prisma.pgChangeRequest.updateMany({
      where: { id, ownerId, status: 'PENDING' },
      data: { status: 'CANCELLED' },
    });
    if (result.count === 1) {
      const row = await this.prisma.pgChangeRequest.findUnique({ where: { id } });
      await releasePhotos(this.mediaClient, heldPhotoIds(row?.payload));
    }
    if (result.count === 0) {
      const exists = await this.prisma.pgChangeRequest.findFirst({
        where: { id, ownerId },
      });
      if (!exists) {
        throw notFound('Change request not found');
      }
      throw new ConflictException({
        code: ErrorCode.CHANGE_REQUEST_NOT_PENDING,
        message: 'Only pending requests can be cancelled',
      });
    }
  }

  // ─── Helpers ────────────────────────────────────────────────────────────

  /** 404 unless `ownerId` is assigned to an active PG `pgId`. */
  async assertOwns(ownerId: string, pgId: string) {
    const pg = await this.prisma.pg.findFirst({
      where: { pgId, isActive: true, owners: { some: { ownerId } } },
    });
    if (!pg) {
      throw notFound('PG not found');
    }
    return pg;
  }

  async toSummaries(pgs: PgWithSummary[], requestId?: string) {
    const mediaIds = pgs.flatMap((pg) => pg.media.map((m) => m.mediaId));
    const batch =
      mediaIds.length > 0
        ? await this.mediaClient.fetchBatch(mediaIds, requestId).catch(() => [])
        : [];
    const urls = new Map(batch.map((m) => [m.mediaId, m.url]));
    return pgs.map((pg) => {
      const rooms = sortRooms(pg.rooms).map(toRoomResponse);
      const rents = rooms.map((r) => r.monthlyRent);
      return {
        pgId: pg.pgId,
        pgName: pg.pgName,
        address: pg.address,
        cityId: pg.cityId,
        cityName: pg.city.name,
        isPaused: pg.isPaused,
        thumbnailUrl: pg.media[0] ? (urls.get(pg.media[0].mediaId) ?? null) : null,
        startingRent: rents.length ? Math.min(...rents) : null,
        totalRooms: rooms.reduce((n, r) => n + r.totalRooms, 0),
        availableRooms: rooms.reduce((n, r) => n + r.availableRooms, 0),
        rooms,
        ownerCount: pg._count.owners,
        pendingChangeRequests: pg._count.changeRequests,
        updatedAt: pg.updatedAt.toISOString(),
      };
    });
  }

  static summaryInclude() {
    return SUMMARY_INCLUDE;
  }
}

export function toChangeRequestResponse(row: {
  id: string;
  pgId: string | null;
  ownerId: string;
  type: string;
  status: string;
  payload: unknown;
  reviewNote: string | null;
  reviewedBy: string | null;
  reviewedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}) {
  return {
    id: row.id,
    pgId: row.pgId,
    ownerId: row.ownerId,
    type: row.type,
    status: row.status,
    payload: withoutHoldMarker(row.payload),
    reviewNote: row.reviewNote,
    reviewedBy: row.reviewedBy,
    reviewedAt: row.reviewedAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export function describeChanges(
  changes: Record<string, unknown>,
  previous: Record<string, unknown>,
): FieldChange[] {
  return Object.entries(changes).map(([field, value]) => ({
    field,
    old: field === 'images' ? null : (previous[field] ?? null),
    new: value,
  }));
}

function validation(message: string) {
  return new BadRequestException({ code: ErrorCode.VALIDATION_ERROR, message });
}

function notFound(message: string) {
  return new NotFoundException({ code: ErrorCode.NOT_FOUND, message });
}

function pendingConflict() {
  return new ConflictException({
    code: ErrorCode.CHANGE_REQUEST_PENDING,
    message:
      'This PG already has a change waiting for approval. Cancel it or wait for review.',
  });
}
