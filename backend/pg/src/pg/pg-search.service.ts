import { BadRequestException, Injectable } from '@nestjs/common';
import { Prisma } from '../generated/prisma';
import { ErrorCode } from '../common/error-codes';
import { MAX_PG_AMENITIES, PG_LIST_SIZE } from '../common/constants';
import {
  PG_LIST_SORT,
  PG_LIST_SORT_DEFAULT,
  resolveSortClause,
} from '../common/pagination/sort-whitelist';
import {
  buildPageResponse,
  resolvePagination,
} from '../common/pagination/pagination.util';
import { pgListThumbnailMissingTotal } from '../common/metrics.interceptor';
import { MediaClient } from '../media/media.client';
import { PrismaService } from '../prisma/prisma.module';
import { RedisService } from '../redis/redis.module';
import type { PgListItemDto } from './dto/pg-response.dto';

export interface PgSearchFilters {
  cityId?: number;
  roomType?: string;
  minRent?: number;
  maxRent?: number;
  amenityIds?: number[];
  availability?: string;
}

export interface PgSearchQuery extends PgSearchFilters {
  page?: number;
  size?: number;
  sort?: string;
}

interface FilteredPgRow {
  pg_id: string;
  pg_name: string;
  city_id: number;
  address: string;
  created_at: Date;
  starting_rent: Prisma.Decimal | null;
  has_availability: boolean;
}

@Injectable()
export class PgSearchService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    private readonly mediaClient: MediaClient,
  ) {}

  async listOrSearch(
    query: PgSearchQuery,
    requestId?: string,
  ) {
    const normalizedQuery = this.coerceQueryNumbers(query);
    this.validateSearchParams(normalizedQuery);
    await this.validateSearchFilters(normalizedQuery);
    const pagination = resolvePagination(query.page, query.size, PG_LIST_SIZE);
    if (
      pagination.size < PG_LIST_SIZE.min ||
      pagination.size > PG_LIST_SIZE.max ||
      pagination.page < 0
    ) {
      throw new BadRequestException({
        code: ErrorCode.VALIDATION_ERROR,
        message: `size must be between ${PG_LIST_SIZE.min} and ${PG_LIST_SIZE.max}`,
      });
    }

    const cacheKey = this.redis.buildSearchCacheKey({
      ...normalizedQuery,
      page: pagination.page,
      size: pagination.size,
    });
    const cached = await this.redis.getCache(cacheKey);
    if (cached) {
      return JSON.parse(cached) as ReturnType<typeof buildPageResponse<PgListItemDto>>;
    }

    const filters = this.normalizeFilters(normalizedQuery);
    const orderClause = resolveSortClause(
      normalizedQuery.sort,
      PG_LIST_SORT,
      PG_LIST_SORT_DEFAULT,
    );

    const totalElements = await this.countFiltered(filters);
    const rows = await this.fetchPage(
      filters,
      orderClause,
      pagination.size,
      pagination.skip,
    );

    const content = await this.enrichListItems(rows, requestId);
    const response = buildPageResponse(
      content,
      pagination.page,
      pagination.size,
      totalElements,
    );

    await this.redis.setCache(cacheKey, JSON.stringify(response));
    return response;
  }

  private coerceQueryNumbers(query: PgSearchQuery): PgSearchQuery {
    return {
      ...query,
      cityId: query.cityId !== undefined ? Number(query.cityId) : undefined,
      minRent: query.minRent !== undefined ? Number(query.minRent) : undefined,
      maxRent: query.maxRent !== undefined ? Number(query.maxRent) : undefined,
    };
  }

  private validateSearchParams(query: PgSearchQuery): void {
    if (
      query.minRent !== undefined &&
      query.maxRent !== undefined &&
      !Number.isNaN(query.minRent) &&
      !Number.isNaN(query.maxRent) &&
      query.minRent > query.maxRent
    ) {
      throw new BadRequestException({
        code: ErrorCode.VALIDATION_ERROR,
        message: 'minRent must be less than or equal to maxRent',
        details: [
          { field: 'minRent', message: 'Must be <= maxRent' },
        ],
      });
    }

    const amenityIds = query.amenityIds ?? [];
    if (amenityIds.length > MAX_PG_AMENITIES) {
      throw new BadRequestException({
        code: ErrorCode.VALIDATION_ERROR,
        message: `amenityIds must contain at most ${MAX_PG_AMENITIES} values`,
        details: [{ field: 'amenityIds', message: 'Too many amenity IDs' }],
      });
    }
    if (amenityIds.some((id) => !Number.isInteger(id) || id <= 0)) {
      throw new BadRequestException({
        code: ErrorCode.VALIDATION_ERROR,
        message: 'Each amenityId must be a positive integer',
        details: [{ field: 'amenityIds', message: 'Invalid amenity ID' }],
      });
    }
    const uniqueAmenities = new Set(amenityIds);
    if (uniqueAmenities.size !== amenityIds.length) {
      throw new BadRequestException({
        code: ErrorCode.VALIDATION_ERROR,
        message: 'amenityIds must not contain duplicates',
        details: [{ field: 'amenityIds', message: 'Duplicate amenity ID' }],
      });
    }
  }

  private async validateSearchFilters(query: PgSearchQuery): Promise<void> {
    if (query.cityId !== undefined) {
      const city = await this.prisma.city.findFirst({
        where: { cityId: query.cityId, isActive: true },
      });
      if (!city) {
        throw new BadRequestException({
          code: ErrorCode.VALIDATION_ERROR,
          message: 'cityId is invalid or inactive',
          details: [{ field: 'cityId', message: 'Unknown or inactive city' }],
        });
      }
    }

    const amenityIds = query.amenityIds ?? [];
    if (amenityIds.length === 0) {
      return;
    }

    const count = await this.prisma.amenity.count({
      where: { amenityId: { in: amenityIds }, isActive: true },
    });
    if (count !== amenityIds.length) {
      throw new BadRequestException({
        code: ErrorCode.VALIDATION_ERROR,
        message: 'One or more amenityIds are invalid or inactive',
        details: [{ field: 'amenityIds', message: 'Unknown or inactive amenity' }],
      });
    }
  }

  private normalizeFilters(query: PgSearchQuery) {
    const amenityIds = query.amenityIds ?? [];
    return {
      cityId: query.cityId ?? null,
      roomType: query.roomType ?? null,
      minRent: query.minRent ?? null,
      maxRent: query.maxRent ?? null,
      amenityIds,
      amenityCount: amenityIds.length,
      availability: query.availability ?? null,
    };
  }

  private async countFiltered(
    filters: ReturnType<PgSearchService['normalizeFilters']>,
  ): Promise<number> {
    const result = await this.prisma.$queryRaw<[{ count: bigint }]>`
      WITH pg_agg AS (
        SELECT
          p.pg_id,
          p.pg_name,
          p.city_id,
          p.address,
          p.created_at,
          MIN(r.monthly_rent) AS starting_rent,
          BOOL_OR(r.available_rooms > 0) AS has_availability
        FROM pg p
        INNER JOIN pg_rooms r ON r.pg_id = p.pg_id
        WHERE p.is_active = TRUE
          AND p.is_paused = FALSE
          AND (${filters.cityId}::int IS NULL OR p.city_id = ${filters.cityId})
        GROUP BY p.pg_id, p.pg_name, p.city_id, p.address, p.created_at
      ),
      filtered_pgs AS (
        SELECT pa.pg_id
        FROM pg_agg pa
        WHERE
          (
            (${filters.minRent}::numeric IS NULL AND ${filters.maxRent}::numeric IS NULL)
            OR EXISTS (
              SELECT 1 FROM pg_rooms r
              WHERE r.pg_id = pa.pg_id
                AND (${filters.minRent}::numeric IS NULL OR r.monthly_rent >= ${filters.minRent})
                AND (${filters.maxRent}::numeric IS NULL OR r.monthly_rent <= ${filters.maxRent})
            )
          )
          AND (
            ${filters.roomType}::text IS NULL
            OR EXISTS (
              SELECT 1 FROM pg_rooms r
              WHERE r.pg_id = pa.pg_id AND r.room_type = ${filters.roomType}::room_type
            )
          )
          AND (
            ${filters.availability}::text IS NULL
            OR (${filters.availability} = 'AVAILABLE' AND pa.has_availability = TRUE)
            OR (${filters.availability} = 'FULL' AND pa.has_availability = FALSE)
          )
          AND (
            ${filters.amenityCount} = 0
            OR (
              SELECT COUNT(DISTINCT pa2.amenity_id)
              FROM pg_amenities pa2
              WHERE pa2.pg_id = pa.pg_id
                AND pa2.amenity_id = ANY(${filters.amenityIds}::int[])
            ) = ${filters.amenityCount}
          )
      )
      SELECT COUNT(*)::bigint AS count FROM filtered_pgs
    `;
    return Number(result[0]?.count ?? 0);
  }

  private async fetchPage(
    filters: ReturnType<PgSearchService['normalizeFilters']>,
    orderClause: string,
    size: number,
    skip: number,
  ): Promise<FilteredPgRow[]> {
    return this.prisma.$queryRawUnsafe<FilteredPgRow[]>(
      `
      WITH pg_agg AS (
        SELECT
          p.pg_id,
          p.pg_name,
          p.city_id,
          p.address,
          p.created_at,
          MIN(r.monthly_rent) AS starting_rent,
          BOOL_OR(r.available_rooms > 0) AS has_availability
        FROM pg p
        INNER JOIN pg_rooms r ON r.pg_id = p.pg_id
        WHERE p.is_active = TRUE
          AND p.is_paused = FALSE
          AND ($1::int IS NULL OR p.city_id = $1)
        GROUP BY p.pg_id, p.pg_name, p.city_id, p.address, p.created_at
      ),
      filtered_pgs AS (
        SELECT pa.pg_id, pa.pg_name, pa.city_id, pa.address, pa.created_at, pa.starting_rent, pa.has_availability
        FROM pg_agg pa
        WHERE
          (
            ($2::numeric IS NULL AND $3::numeric IS NULL)
            OR EXISTS (
              SELECT 1 FROM pg_rooms r
              WHERE r.pg_id = pa.pg_id
                AND ($2::numeric IS NULL OR r.monthly_rent >= $2)
                AND ($3::numeric IS NULL OR r.monthly_rent <= $3)
            )
          )
          AND (
            $4::text IS NULL
            OR EXISTS (
              SELECT 1 FROM pg_rooms r
              WHERE r.pg_id = pa.pg_id AND r.room_type = $4::room_type
            )
          )
          AND (
            $5::text IS NULL
            OR ($5 = 'AVAILABLE' AND pa.has_availability = TRUE)
            OR ($5 = 'FULL' AND pa.has_availability = FALSE)
          )
          AND (
            $6 = 0
            OR (
              SELECT COUNT(DISTINCT pa2.amenity_id)
              FROM pg_amenities pa2
              WHERE pa2.pg_id = pa.pg_id
                AND pa2.amenity_id = ANY($7::int[])
            ) = $6
          )
      )
      SELECT fp.pg_id, fp.pg_name, fp.city_id, fp.address, fp.created_at, fp.starting_rent, fp.has_availability
      FROM filtered_pgs fp
      ORDER BY ${orderClause}
      LIMIT $8 OFFSET $9
      `,
      filters.cityId,
      filters.minRent,
      filters.maxRent,
      filters.roomType,
      filters.availability,
      filters.amenityCount,
      filters.amenityIds,
      size,
      skip,
    );
  }

  private async enrichListItems(
    rows: FilteredPgRow[],
    requestId?: string,
  ): Promise<PgListItemDto[]> {
    if (rows.length === 0) {
      return [];
    }

    const pgIds = rows.map((r) => r.pg_id);
    const cities = await this.prisma.city.findMany({
      where: { cityId: { in: rows.map((r) => r.city_id) } },
    });
    const cityMap = new Map(cities.map((c) => [c.cityId, c.name]));

    const amenityRows = await this.prisma.pgAmenity.findMany({
      where: { pgId: { in: pgIds } },
      include: { amenity: true },
      orderBy: { amenity: { sortOrder: 'asc' } },
    });
    const amenitiesByPg = new Map<string, { amenityId: number; name: string }[]>();
    for (const row of amenityRows) {
      const list = amenitiesByPg.get(row.pgId) ?? [];
      list.push({ amenityId: row.amenityId, name: row.amenity.name });
      amenitiesByPg.set(row.pgId, list);
    }

    const thumbRows = await this.prisma.$queryRaw<
      { pg_id: string; media_id: string }[]
    >`
      SELECT DISTINCT ON (pg_id) pg_id, media_id
      FROM pg_media
      WHERE pg_id = ANY(${pgIds}::uuid[])
      ORDER BY pg_id, sort_order ASC
    `;
    const mediaByPg = new Map(
      thumbRows.map((row) => [row.pg_id, row.media_id]),
    );
    const mediaIds = [...new Set(thumbRows.map((r) => r.media_id))];
    const mediaItems =
      mediaIds.length > 0
        ? await this.mediaClient.fetchBatch(mediaIds, requestId)
        : [];
    const mediaMap = new Map(mediaItems.map((m) => [m.mediaId, m.url]));

    return rows.map((row) => {
      const mediaId = mediaByPg.get(row.pg_id);
      let thumbnailUrl: string | undefined;
      if (mediaId) {
        thumbnailUrl = mediaMap.get(mediaId);
        if (!thumbnailUrl) {
          pgListThumbnailMissingTotal.inc();
        }
      }
      return {
        pgId: row.pg_id,
        pgName: row.pg_name,
        cityId: row.city_id,
        cityName: cityMap.get(row.city_id) ?? '',
        address: row.address,
        thumbnailUrl,
        startingRent: row.starting_rent
          ? Math.round(Number(row.starting_rent))
          : 0,
        amenities: amenitiesByPg.get(row.pg_id) ?? [],
        hasAvailability: row.has_availability,
      };
    });
  }
}
