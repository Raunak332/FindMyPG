import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { RoomType } from '../generated/prisma';
import type { AuthenticatedUser } from '../common/auth/current-user.decorator';
import {
  IDEMPOTENCY_KEY_HEADER,
  MAX_PG_AMENITIES,
  MAX_PG_IMAGES,
} from '../common/constants';
import { ErrorCode } from '../common/error-codes';
import { pgDetailMediaMissingTotal } from '../common/metrics.interceptor';
import { normalizeContactPhone } from '../common/phone.util';
import { MediaClient } from '../media/media.client';
import { PrismaService } from '../prisma/prisma.module';
import { CreatePgDto } from './dto/create-pg.dto';
import { PatchPgRoomsDto } from './dto/patch-rooms.dto';
import type { PgDetailResponseDto } from './dto/pg-response.dto';
import { UpdatePgDto } from './dto/update-pg.dto';
import { PgIdempotencyService } from './pg-idempotency.service';
import { RedisService } from '../redis/redis.module';

@Injectable()
export class PgService {
  private readonly logger = new Logger(PgService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly mediaClient: MediaClient,
    private readonly idempotency: PgIdempotencyService,
    private readonly redis: RedisService,
  ) {}

  async createPg(
    admin: AuthenticatedUser,
    dto: CreatePgDto,
    idempotencyKey: string | undefined,
    requestId?: string,
  ): Promise<PgDetailResponseDto> {
    const key = this.idempotency.validateKey(idempotencyKey);
    const fingerprint = PgIdempotencyService.computeFingerprint(dto);
    const cached = await this.idempotency.begin(admin.userId, key, fingerprint);
    if (cached) {
      return cached.body as unknown as PgDetailResponseDto;
    }

    this.validateRooms(dto.rooms);
    await this.validateCityAndAmenities(dto.cityId, dto.amenityIds);
    const mediaIds = dto.mediaIds ?? [];
    if (mediaIds.length > MAX_PG_IMAGES) {
      throw new BadRequestException({
        code: ErrorCode.VALIDATION_ERROR,
        message: `Maximum ${MAX_PG_IMAGES} images per PG`,
      });
    }

    const linked: string[] = [];
    try {
      if (mediaIds.length > 0) {
        await this.mediaClient.validateAllExist(mediaIds, requestId);
        for (const mediaId of mediaIds) {
          await this.mediaClient.link(mediaId, requestId);
          linked.push(mediaId);
        }
      }

      const pg = await this.insertPg(dto, mediaIds);
      // New listings must show up in search now, not after the cache TTL.
      await this.redis.invalidateSearchCache();

      const response = await this.getDetail(pg.pgId, requestId, {
        includePaused: true,
      });
      await this.idempotency.complete(
        admin.userId,
        key,
        pg.pgId,
        201,
        response as unknown as Record<string, unknown>,
      );
      return response;
    } catch (error) {
      await this.idempotency.fail(admin.userId, key);
      for (const mediaId of linked) {
        await this.mediaClient.unlink(mediaId, requestId);
      }
      if (
        error instanceof BadRequestException ||
        error instanceof NotFoundException ||
        error instanceof ServiceUnavailableException
      ) {
        throw error;
      }
      throw new ServiceUnavailableException({
        code: ErrorCode.SERVICE_UNAVAILABLE,
        message: 'Failed to create PG listing',
      });
    }
  }

  /**
   * Validates and creates a PG without idempotency bookkeeping. Used when an
   * admin approves an owner's "new PG" request. Media must already be linked
   * by the caller (see `linkMedia`).
   */
  async createPgFromApprovedRequest(
    dto: CreatePgDto,
    requestId?: string,
  ): Promise<string> {
    this.validateRooms(dto.rooms);
    await this.validateCityAndAmenities(dto.cityId, dto.amenityIds);
    const mediaIds = dto.mediaIds ?? [];
    const linked: string[] = [];
    try {
      if (mediaIds.length > 0) {
        await this.mediaClient.validateAllExist(mediaIds, requestId);
        for (const mediaId of mediaIds) {
          await this.mediaClient.link(mediaId, requestId);
          linked.push(mediaId);
        }
      }
      const pg = await this.insertPg(dto, mediaIds);
      return pg.pgId;
    } catch (error) {
      for (const mediaId of linked) {
        await this.mediaClient.unlink(mediaId, requestId);
      }
      throw error;
    }
  }

  private async insertPg(dto: CreatePgDto, mediaIds: string[]) {
    const phone = normalizeContactPhone(dto.contactPhone);
    return this.prisma.$transaction(async (tx) => {
      return tx.pg.create({
        data: {
          pgName: dto.pgName,
          pgDescription: dto.pgDescription,
          address: dto.address,
          cityId: dto.cityId,
          latitude: dto.latitude,
          longitude: dto.longitude,
          contactName: dto.contactName,
          contactPhone: phone,
          rooms: {
            create: dto.rooms.map((room) => ({
              roomType: room.roomType as RoomType,
              totalRooms: room.totalRooms,
              availableRooms: room.availableRooms,
              monthlyRent: room.monthlyRent,
              deposit: room.deposit,
            })),
          },
          amenities: {
            create: dto.amenityIds.map((amenityId) => ({ amenityId })),
          },
          media: {
            create: mediaIds.map((mediaId, index) => ({
              mediaId,
              sortOrder: index,
            })),
          },
        },
      });
    });
  }

  async updatePg(
    pgId: string,
    dto: UpdatePgDto,
    requestId?: string,
  ): Promise<PgDetailResponseDto> {
    await this.findActivePgOrThrow(pgId);

    if (dto.cityId !== undefined) {
      await this.validateCity(dto.cityId);
    }
    if (dto.amenityIds !== undefined) {
      if (dto.amenityIds.length > MAX_PG_AMENITIES) {
        throw new BadRequestException({
          code: ErrorCode.VALIDATION_ERROR,
          message: `Maximum ${MAX_PG_AMENITIES} amenities per PG`,
        });
      }
      await this.validateAmenities(dto.amenityIds);
    }
    if (dto.rooms) {
      this.validateRooms(dto.rooms);
    }

    const linked: string[] = [];
    const toUnlink: string[] = [];

    try {
      if (dto.images) {
        const add = dto.images.add ?? [];
        const remove = dto.images.remove ?? [];
        const overlap = add.filter((id) => remove.includes(id));
        if (overlap.length > 0) {
          throw new BadRequestException({
            code: ErrorCode.VALIDATION_ERROR,
            message: 'images.add and images.remove must not contain the same mediaId',
          });
        }
        if (add.length > 0) {
          await this.mediaClient.validateAllExist(add, requestId);
          for (const mediaId of add) {
            await this.mediaClient.link(mediaId, requestId);
            linked.push(mediaId);
          }
        }
        toUnlink.push(...remove);
      }

      const phone =
        dto.contactPhone !== undefined
          ? normalizeContactPhone(dto.contactPhone)
          : undefined;

      await this.prisma.$transaction(async (tx) => {
        if (dto.images?.remove?.length) {
          await tx.pgMedia.deleteMany({
            where: {
              pgId,
              mediaId: { in: dto.images.remove },
            },
          });
        }

        if (dto.images?.add?.length) {
          const maxSort = await tx.pgMedia.aggregate({
            where: { pgId },
            _max: { sortOrder: true },
          });
          let next = (maxSort._max.sortOrder ?? -1) + 1;
          const existing = await tx.pgMedia.findMany({
            where: { pgId, mediaId: { in: dto.images.add } },
            select: { mediaId: true },
          });
          const existingSet = new Set(existing.map((row) => row.mediaId));
          for (const mediaId of dto.images.add) {
            if (!existingSet.has(mediaId)) {
              await tx.pgMedia.create({
                data: { pgId, mediaId, sortOrder: next },
              });
              next += 1;
            }
          }
        }

        const mediaCount = await tx.pgMedia.count({ where: { pgId } });
        if (mediaCount > MAX_PG_IMAGES) {
          throw new BadRequestException({
            code: ErrorCode.VALIDATION_ERROR,
            message: `Maximum ${MAX_PG_IMAGES} images per PG`,
          });
        }

        if (dto.amenityIds) {
          await tx.pgAmenity.deleteMany({ where: { pgId } });
          await tx.pgAmenity.createMany({
            data: dto.amenityIds.map((amenityId) => ({ pgId, amenityId })),
          });
        }

        if (dto.rooms) {
          for (const room of dto.rooms) {
            await tx.pgRoom.upsert({
              where: {
                pgId_roomType: {
                  pgId,
                  roomType: room.roomType as RoomType,
                },
              },
              create: {
                pgId,
                roomType: room.roomType as RoomType,
                totalRooms: room.totalRooms,
                availableRooms: room.availableRooms,
                monthlyRent: room.monthlyRent,
                deposit: room.deposit,
              },
              update: {
                totalRooms: room.totalRooms,
                availableRooms: room.availableRooms,
                monthlyRent: room.monthlyRent,
                ...(room.deposit !== undefined ? { deposit: room.deposit } : {}),
              },
            });
          }
        }

        await tx.pg.update({
          where: { pgId },
          data: {
            pgName: dto.pgName,
            pgDescription: dto.pgDescription,
            address: dto.address,
            cityId: dto.cityId,
            latitude: dto.latitude,
            longitude: dto.longitude,
            contactName: dto.contactName,
            contactPhone: phone,
          },
        });
      });

      for (const mediaId of toUnlink) {
        await this.mediaClient.unlink(mediaId, requestId);
      }
      await this.redis.invalidateSearchCache();

      return this.getDetail(pgId, requestId, { includePaused: true });
    } catch (error) {
      for (const mediaId of linked) {
        await this.mediaClient.unlink(mediaId, requestId);
      }
      throw error;
    }
  }

  async softDelete(pgId: string): Promise<void> {
    await this.findActivePgOrThrow(pgId);
    await this.prisma.pg.update({
      where: { pgId },
      data: { isActive: false },
    });
    await this.redis.invalidateSearchCache();
  }

  async patchRooms(
    pgId: string,
    dto: PatchPgRoomsDto,
  ): Promise<PgDetailResponseDto['rooms']> {
    await this.findActivePgOrThrow(pgId);

    for (const room of dto.rooms) {
      const existing = await this.prisma.pgRoom.findUnique({
        where: {
          pgId_roomType: { pgId, roomType: room.roomType as RoomType },
        },
      });
      if (!existing) {
        throw new BadRequestException({
          code: ErrorCode.VALIDATION_ERROR,
          message: `Room type ${room.roomType} not found for PG`,
        });
      }
      if (room.availableRooms > existing.totalRooms) {
        throw new BadRequestException({
          code: ErrorCode.VALIDATION_ERROR,
          message: 'availableRooms cannot exceed totalRooms',
        });
      }
      await this.prisma.pgRoom.update({
        where: { roomId: existing.roomId },
        data: { availableRooms: room.availableRooms },
      });
    }

    await this.redis.invalidateSearchCache();
    const rooms = await this.prisma.pgRoom.findMany({ where: { pgId } });
    return rooms.map(toRoomResponse);
  }

  /**
   * Customer-facing callers must leave `includePaused` false so a paused
   * listing 404s exactly like a missing one. Admin and owner views pass true.
   */
  async getDetail(
    pgId: string,
    requestId?: string,
    options: { includePaused?: boolean } = {},
  ): Promise<PgDetailResponseDto> {
    const pg = await this.prisma.pg.findFirst({
      where: {
        pgId,
        isActive: true,
        ...(options.includePaused ? {} : { isPaused: false }),
      },
      include: {
        city: true,
        rooms: true,
        amenities: { include: { amenity: true }, orderBy: { amenity: { sortOrder: 'asc' } } },
        media: { orderBy: { sortOrder: 'asc' } },
      },
    });

    if (!pg) {
      throw new NotFoundException({
        code: ErrorCode.NOT_FOUND,
        message: 'PG not found',
      });
    }

    const mediaIds = pg.media.map((m) => m.mediaId);
    const batch =
      mediaIds.length > 0
        ? await this.mediaClient.fetchBatch(mediaIds, requestId)
        : [];
    const mediaMap = new Map(batch.map((item) => [item.mediaId, item.url]));

    const images = pg.media.flatMap((row) => {
      const url = mediaMap.get(row.mediaId);
      if (!url) {
        this.logger.warn(
          `Detail image ${row.mediaId} missing from batch for PG ${pgId}`,
        );
        pgDetailMediaMissingTotal.inc();
        return [];
      }
      return [
        {
          mediaId: row.mediaId,
          url,
          sortOrder: row.sortOrder,
        },
      ];
    });

    return {
      pgId: pg.pgId,
      pgName: pg.pgName,
      pgDescription: pg.pgDescription,
      address: pg.address,
      cityId: pg.cityId,
      cityName: pg.city.name,
      latitude: pg.latitude,
      longitude: pg.longitude,
      contactName: pg.contactName,
      contactPhone: pg.contactPhone,
      images,
      amenities: pg.amenities.map((row) => ({
        amenityId: row.amenityId,
        name: row.amenity.name,
      })),
      rooms: sortRooms(pg.rooms).map(toRoomResponse),
      isPaused: pg.isPaused,
      createdAt: pg.createdAt.toISOString(),
      updatedAt: pg.updatedAt.toISOString(),
    };
  }

  async validateCity(cityId: number): Promise<void> {
    const city = await this.prisma.city.findFirst({
      where: { cityId, isActive: true },
    });
    if (!city) {
      throw new BadRequestException({
        code: ErrorCode.VALIDATION_ERROR,
        message: 'cityId is invalid or inactive',
        details: [{ field: 'cityId', message: 'Unknown or inactive city' }],
      });
    }
  }

  validateRoomsPublic(
    rooms: { totalRooms: number; availableRooms: number }[],
  ): void {
    this.validateRooms(rooms);
  }

  private async findActivePgOrThrow(pgId: string) {
    const pg = await this.prisma.pg.findFirst({
      where: { pgId, isActive: true },
    });
    if (!pg) {
      throw new NotFoundException({
        code: ErrorCode.NOT_FOUND,
        message: 'PG not found',
      });
    }
    return pg;
  }

  private validateRooms(
    rooms: { totalRooms: number; availableRooms: number }[],
  ): void {
    if (!rooms.length) {
      throw new BadRequestException({
        code: ErrorCode.VALIDATION_ERROR,
        message: 'At least one room type is required',
      });
    }
    for (const room of rooms) {
      if (room.availableRooms > room.totalRooms) {
        throw new BadRequestException({
          code: ErrorCode.VALIDATION_ERROR,
          message: 'availableRooms cannot exceed totalRooms',
        });
      }
    }
  }

  private async validateCityAndAmenities(
    cityId: number,
    amenityIds: number[],
  ): Promise<void> {
    await this.validateCity(cityId);
    await this.validateAmenities(amenityIds);
  }

  async validateAmenities(amenityIds: number[]): Promise<void> {
    if (amenityIds.length > MAX_PG_AMENITIES) {
      throw new BadRequestException({
        code: ErrorCode.VALIDATION_ERROR,
        message: `Maximum ${MAX_PG_AMENITIES} amenities per PG`,
      });
    }
    const unique = new Set(amenityIds);
    if (unique.size !== amenityIds.length) {
      throw new BadRequestException({
        code: ErrorCode.VALIDATION_ERROR,
        message: 'amenityIds must not contain duplicates',
      });
    }
    const count = await this.prisma.amenity.count({
      where: { amenityId: { in: amenityIds }, isActive: true },
    });
    if (count !== amenityIds.length) {
      throw new BadRequestException({
        code: ErrorCode.VALIDATION_ERROR,
        message: 'One or more amenityIds are invalid or inactive',
      });
    }
  }

  headerValue(
    headers: Record<string, string | string[] | undefined>,
    name: string,
  ): string | undefined {
    const value = headers[name];
    if (Array.isArray(value)) {
      return value[0];
    }
    return value;
  }

  getIdempotencyHeader(
    headers: Record<string, string | string[] | undefined>,
  ): string | undefined {
    return this.headerValue(headers, IDEMPOTENCY_KEY_HEADER);
  }
}

const ROOM_ORDER: Record<string, number> = { SINGLE: 0, DOUBLE: 1, TRIPLE: 2 };

export function sortRooms<T extends { roomType: string }>(rooms: T[]): T[] {
  return [...rooms].sort(
    (a, b) => (ROOM_ORDER[a.roomType] ?? 9) - (ROOM_ORDER[b.roomType] ?? 9),
  );
}

export function toRoomResponse(room: {
  roomId: string;
  roomType: string;
  totalRooms: number;
  availableRooms: number;
  monthlyRent: unknown;
  deposit: unknown;
}) {
  return {
    roomId: room.roomId,
    roomType: room.roomType as PgDetailResponseDto['rooms'][number]['roomType'],
    totalRooms: room.totalRooms,
    availableRooms: room.availableRooms,
    monthlyRent: Math.round(Number(room.monthlyRent)),
    deposit:
      room.deposit === null || room.deposit === undefined
        ? null
        : Math.round(Number(room.deposit)),
  };
}
