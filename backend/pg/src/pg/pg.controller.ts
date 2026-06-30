import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { Roles } from '../common/auth/roles.decorator';
import { RolesGuard } from '../common/auth/roles.guard';
import {
  CurrentUser,
  type AuthenticatedUser,
} from '../common/auth/current-user.decorator';
import { USER_ROLE, REQUEST_ID_HEADER } from '../common/constants';
import { UuidPipe } from '../common/uuid.pipe';
import { CreatePgDto } from './dto/create-pg.dto';
import { PatchPgRoomsDto } from './dto/patch-rooms.dto';
import {
  PgSearchQueryDto,
  parseAmenityIds,
} from './dto/pg-search-query.dto';
import { UpdatePgDto } from './dto/update-pg.dto';
import { PgDetailResponseDto } from './dto/pg-response.dto';
import { PgSearchService } from './pg-search.service';
import { PgService } from './pg.service';

@ApiTags('pg')
@Controller('v1/pgs')
@UseGuards(RolesGuard)
export class PgController {
  constructor(
    private readonly searchService: PgSearchService,
    private readonly pgService: PgService,
  ) {}

  @Get()
  @ApiOperation({ summary: 'Browse PG listings' })
  @ApiResponse({ status: 200, description: 'Paginated PG list' })
  browse(
    @Query() query: PgSearchQueryDto,
    @Headers(REQUEST_ID_HEADER) requestId?: string,
  ) {
    return this.searchService.listOrSearch(
      {
        page: query.page,
        size: query.size,
        sort: query.sort,
      },
      requestId,
    );
  }

  @Get('search')
  @ApiOperation({ summary: 'Search PG listings' })
  @ApiResponse({ status: 200, description: 'Paginated search results' })
  search(
    @Query() query: PgSearchQueryDto,
    @Headers(REQUEST_ID_HEADER) requestId?: string,
  ) {
    return this.searchService.listOrSearch(
      {
        cityId: query.cityId,
        roomType: query.roomType,
        minRent: query.minRent,
        maxRent: query.maxRent,
        amenityIds: parseAmenityIds(query.amenityIds),
        availability: query.availability,
        page: query.page,
        size: query.size,
        sort: query.sort,
      },
      requestId,
    );
  }

  @Get(':pgId')
  @ApiOperation({ summary: 'PG detail' })
  @ApiResponse({ status: 200, type: PgDetailResponseDto })
  getById(
    @Param('pgId', UuidPipe) pgId: string,
    @Headers(REQUEST_ID_HEADER) requestId?: string,
  ) {
    return this.pgService.getDetail(pgId, requestId);
  }
}

@ApiTags('admin-pg')
@Controller('v1/admin/pg')
@UseGuards(RolesGuard)
@Roles(USER_ROLE.ADMIN)
export class AdminPgController {
  constructor(private readonly pgService: PgService) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Create PG listing' })
  @ApiResponse({ status: 201, type: PgDetailResponseDto })
  create(
    @CurrentUser() admin: AuthenticatedUser,
    @Body() dto: CreatePgDto,
    @Headers() headers: Record<string, string | string[] | undefined>,
    @Headers(REQUEST_ID_HEADER) requestId?: string,
  ) {
    return this.pgService.createPg(
      admin,
      dto,
      this.pgService.getIdempotencyHeader(headers),
      requestId,
    );
  }

  @Put(':pgId')
  @ApiOperation({ summary: 'Update PG listing' })
  @ApiResponse({ status: 200, type: PgDetailResponseDto })
  update(
    @Param('pgId', UuidPipe) pgId: string,
    @Body() dto: UpdatePgDto,
    @Headers(REQUEST_ID_HEADER) requestId?: string,
  ) {
    return this.pgService.updatePg(pgId, dto, requestId);
  }

  @Delete(':pgId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Soft delete PG listing' })
  async remove(@Param('pgId', UuidPipe) pgId: string): Promise<void> {
    await this.pgService.softDelete(pgId);
  }

  @Patch(':pgId/rooms')
  @ApiOperation({ summary: 'Patch room availability' })
  @ApiResponse({ status: 200, type: PgDetailResponseDto })
  patchRooms(
    @Param('pgId', UuidPipe) pgId: string,
    @Body() dto: PatchPgRoomsDto,
  ) {
    return this.pgService.patchRooms(pgId, dto);
  }
}
