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
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  CurrentUser,
  type AuthenticatedUser,
} from '../common/auth/current-user.decorator';
import { Roles } from '../common/auth/roles.decorator';
import { RolesGuard } from '../common/auth/roles.guard';
import { REQUEST_ID_HEADER, USER_ROLE } from '../common/constants';
import { PaginationQueryDto } from '../common/pagination/pagination.util';
import { UuidPipe } from '../common/uuid.pipe';
import {
  AdminPgListQueryDto,
  ChangeRequestListQueryDto,
  OwnerAmenitiesUpdateDto,
  OwnerDetailsChangeDto,
  OwnerIdsQueryDto,
  OwnerNewPgDto,
  OwnerPauseDto,
  OwnerRoomsUpdateDto,
  RejectChangeRequestDto,
} from './dto/owner.dto';
import { AdminOwnerPgService } from './admin-owner-pg.service';
import { OwnerPgService } from './owner-pg.service';

/**
 * Owner dashboard API. The gateway only lets owner-audience JWTs reach
 * /v1/owner/*, and sets X-User-Id to the ownerId from that token.
 */
@ApiTags('owner')
@Controller('v1/owner')
@UseGuards(RolesGuard)
@Roles(USER_ROLE.OWNER)
export class OwnerController {
  constructor(
    private readonly ownerPg: OwnerPgService,
    private readonly admin: AdminOwnerPgService,
  ) {}

  @Get('reference')
  @ApiOperation({ summary: 'Cities and amenities for owner forms' })
  reference() {
    return this.ownerPg.reference();
  }

  @Get('pgs')
  @ApiOperation({ summary: 'PGs assigned to the signed-in owner' })
  list(
    @CurrentUser() owner: AuthenticatedUser,
    @Headers(REQUEST_ID_HEADER) requestId?: string,
  ) {
    return this.ownerPg.listMyPgs(owner.userId, requestId);
  }

  @Get('pgs/:pgId')
  @ApiOperation({ summary: 'One of my PGs (404 if not assigned to me)' })
  get(
    @CurrentUser() owner: AuthenticatedUser,
    @Param('pgId', UuidPipe) pgId: string,
    @Headers(REQUEST_ID_HEADER) requestId?: string,
  ) {
    return this.ownerPg.getMyPg(owner.userId, pgId, requestId);
  }

  @Patch('pgs/:pgId/rooms')
  @ApiOperation({ summary: 'Update rent, deposit and availability (live)' })
  rooms(
    @CurrentUser() owner: AuthenticatedUser,
    @Param('pgId', UuidPipe) pgId: string,
    @Body() dto: OwnerRoomsUpdateDto,
    @Headers(REQUEST_ID_HEADER) requestId?: string,
  ) {
    return this.ownerPg.updateRooms(owner.userId, pgId, dto, requestId);
  }

  @Put('pgs/:pgId/amenities')
  @ApiOperation({ summary: 'Replace amenities (live)' })
  amenities(
    @CurrentUser() owner: AuthenticatedUser,
    @Param('pgId', UuidPipe) pgId: string,
    @Body() dto: OwnerAmenitiesUpdateDto,
    @Headers(REQUEST_ID_HEADER) requestId?: string,
  ) {
    return this.ownerPg.updateAmenities(owner.userId, pgId, dto, requestId);
  }

  @Put('pgs/:pgId/pause')
  @ApiOperation({ summary: 'Pause or unpause the listing (live)' })
  pause(
    @CurrentUser() owner: AuthenticatedUser,
    @Param('pgId', UuidPipe) pgId: string,
    @Body() dto: OwnerPauseDto,
    @Headers(REQUEST_ID_HEADER) requestId?: string,
  ) {
    return this.ownerPg.setPaused(owner.userId, pgId, dto.paused, requestId);
  }

  @Post('pgs/:pgId/change-requests')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Request a details/photos change (needs approval)' })
  requestChange(
    @CurrentUser() owner: AuthenticatedUser,
    @Param('pgId', UuidPipe) pgId: string,
    @Body() dto: OwnerDetailsChangeDto,
    @Headers(REQUEST_ID_HEADER) requestId?: string,
  ) {
    return this.ownerPg.submitDetailsChange(owner.userId, pgId, dto, requestId);
  }

  @Get('pgs/:pgId/audit')
  @ApiOperation({ summary: 'Change history for one of my PGs' })
  audit(
    @CurrentUser() owner: AuthenticatedUser,
    @Param('pgId', UuidPipe) pgId: string,
    @Query() query: PaginationQueryDto,
  ) {
    return this.ownerPg.getAudit(owner.userId, pgId, query.page, query.size);
  }

  @Post('change-requests')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Submit a new PG for approval' })
  requestNewPg(
    @CurrentUser() owner: AuthenticatedUser,
    @Body() dto: OwnerNewPgDto,
    @Headers(REQUEST_ID_HEADER) requestId?: string,
  ) {
    return this.ownerPg.submitNewPg(owner.userId, dto, requestId);
  }

  @Get('change-requests')
  @ApiOperation({ summary: 'My change requests' })
  myRequests(
    @CurrentUser() owner: AuthenticatedUser,
    @Query() query: ChangeRequestListQueryDto,
  ) {
    return this.admin.listChangeRequests(query, owner.userId);
  }

  @Delete('change-requests/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Cancel one of my pending requests' })
  async cancel(
    @CurrentUser() owner: AuthenticatedUser,
    @Param('id', UuidPipe) id: string,
  ): Promise<void> {
    await this.ownerPg.cancelChangeRequest(owner.userId, id);
  }
}

@ApiTags('admin-owners')
@Controller('v1/admin/pg-owners')
@UseGuards(RolesGuard)
@Roles(USER_ROLE.ADMIN)
export class AdminPgOwnersController {
  constructor(private readonly admin: AdminOwnerPgService) {}

  @Get('summary')
  @ApiOperation({ summary: 'PG count per owner' })
  summary(@Query() query: OwnerIdsQueryDto) {
    return this.admin.summary(query.ownerIds);
  }

  @Get(':ownerId/pgs')
  @ApiOperation({ summary: 'PGs assigned to an owner' })
  list(
    @Param('ownerId', UuidPipe) ownerId: string,
    @Headers(REQUEST_ID_HEADER) requestId?: string,
  ) {
    return this.admin.listOwnerPgs(ownerId, requestId);
  }

  @Put(':ownerId/pgs/:pgId')
  @ApiOperation({ summary: 'Assign a PG to an owner (idempotent)' })
  assign(
    @CurrentUser() admin: AuthenticatedUser,
    @Param('ownerId', UuidPipe) ownerId: string,
    @Param('pgId', UuidPipe) pgId: string,
  ) {
    return this.admin.assign(admin.userId, ownerId, pgId);
  }

  @Delete(':ownerId/pgs/:pgId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Remove a PG from an owner' })
  async unassign(
    @CurrentUser() admin: AuthenticatedUser,
    @Param('ownerId', UuidPipe) ownerId: string,
    @Param('pgId', UuidPipe) pgId: string,
  ): Promise<void> {
    await this.admin.unassign(admin.userId, ownerId, pgId);
  }
}

@ApiTags('admin-owners')
@Controller('v1/admin/pg-change-requests')
@UseGuards(RolesGuard)
@Roles(USER_ROLE.ADMIN)
export class AdminChangeRequestsController {
  constructor(private readonly admin: AdminOwnerPgService) {}

  @Get()
  @ApiOperation({ summary: 'List owner change requests' })
  list(@Query() query: ChangeRequestListQueryDto) {
    return this.admin.listChangeRequests(query);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Change request detail' })
  get(
    @Param('id', UuidPipe) id: string,
    @Headers(REQUEST_ID_HEADER) requestId?: string,
  ) {
    return this.admin.getChangeRequest(id, requestId);
  }

  @Post(':id/approve')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Approve and apply a change request' })
  approve(
    @CurrentUser() admin: AuthenticatedUser,
    @Param('id', UuidPipe) id: string,
    @Headers(REQUEST_ID_HEADER) requestId?: string,
  ) {
    return this.admin.approve(admin.userId, id, requestId);
  }

  @Post(':id/reject')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Reject a change request' })
  reject(
    @CurrentUser() admin: AuthenticatedUser,
    @Param('id', UuidPipe) id: string,
    @Body() dto: RejectChangeRequestDto,
  ) {
    return this.admin.reject(admin.userId, id, dto.note);
  }
}

@ApiTags('admin-pg')
@Controller('v1/admin/pg')
@UseGuards(RolesGuard)
@Roles(USER_ROLE.ADMIN)
export class AdminPgBrowseController {
  constructor(private readonly admin: AdminOwnerPgService) {}

  @Get()
  @ApiOperation({ summary: 'Search all PGs (including paused) for the owner picker' })
  list(
    @Query() query: AdminPgListQueryDto,
    @Headers(REQUEST_ID_HEADER) requestId?: string,
  ) {
    return this.admin.listPgs(query, requestId);
  }

  @Get(':pgId/audit')
  @ApiOperation({ summary: 'Change history of a PG' })
  audit(
    @Param('pgId', UuidPipe) pgId: string,
    @Query() query: PaginationQueryDto,
  ) {
    return this.admin.getAudit(pgId, query.page, query.size);
  }
}
