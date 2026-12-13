import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { FastifyRequest } from 'fastify';
import { Public } from '../common/public.decorator';
import type { AuthenticatedRequest } from '../proxy/jwt-auth.guard';
import { AdminOwnersService } from './admin-owners.service';
import { OwnerAuthService } from './owner-auth.service';
import {
  CreateOwnerDto,
  ListOwnersQueryDto,
  OwnerOtpSendDto,
  OwnerOtpVerifyDto,
  OwnerRefreshDto,
  UpdateOwnerDto,
} from './owners.dto';

@ApiTags('owner-auth')
@Controller('v1/owner-auth')
export class OwnerAuthController {
  constructor(private readonly ownerAuth: OwnerAuthService) {}

  @Public()
  @Post('otp/send')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Send an owner-dashboard OTP (registered owners only)' })
  send(@Body() dto: OwnerOtpSendDto, @Req() req: FastifyRequest) {
    return this.ownerAuth.sendOtp(dto, req);
  }

  @Public()
  @Post('otp/verify')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Verify OTP and issue owner-dashboard tokens' })
  verify(@Body() dto: OwnerOtpVerifyDto, @Req() req: FastifyRequest) {
    return this.ownerAuth.verifyOtp(dto, req);
  }

  @Public()
  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Rotate owner refresh token' })
  refresh(@Body() dto: OwnerRefreshDto) {
    return this.ownerAuth.refresh(dto.refreshToken);
  }

  @Post('logout')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Log out of the owner dashboard everywhere' })
  async logout(@Req() req: AuthenticatedRequest): Promise<void> {
    await this.ownerAuth.logout(req.user);
  }

  @Get('me')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Signed-in owner profile' })
  me(@Req() req: AuthenticatedRequest) {
    return this.ownerAuth.me(req.user.userId);
  }
}

@ApiTags('admin-owners')
@ApiBearerAuth()
@Controller('v1/admin/owners')
export class AdminOwnersController {
  constructor(private readonly owners: AdminOwnersService) {}

  @Post()
  @ApiOperation({ summary: 'Register a mobile number as a PG owner' })
  create(@Req() req: AuthenticatedRequest, @Body() dto: CreateOwnerDto) {
    this.owners.assertAdmin(req.user.role);
    return this.owners.create(req.user.userId, dto);
  }

  @Get()
  @ApiOperation({ summary: 'List / search owners by number or name' })
  list(@Req() req: AuthenticatedRequest, @Query() query: ListOwnersQueryDto) {
    this.owners.assertAdmin(req.user.role);
    return this.owners.list(query);
  }

  @Get(':ownerId')
  @ApiOperation({ summary: 'Owner detail' })
  get(
    @Req() req: AuthenticatedRequest,
    @Param('ownerId', new ParseUUIDPipe()) ownerId: string,
  ) {
    this.owners.assertAdmin(req.user.role);
    return this.owners.get(ownerId);
  }

  @Patch(':ownerId')
  @ApiOperation({ summary: 'Rename, deactivate or reactivate an owner' })
  update(
    @Req() req: AuthenticatedRequest,
    @Param('ownerId', new ParseUUIDPipe()) ownerId: string,
    @Body() dto: UpdateOwnerDto,
  ) {
    this.owners.assertAdmin(req.user.role);
    return this.owners.update(req.user.userId, ownerId, dto);
  }
}
