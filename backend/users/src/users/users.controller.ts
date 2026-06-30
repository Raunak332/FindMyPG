import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Put,
  UseGuards,
} from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import {
  CurrentUser,
  type AuthenticatedUser,
} from '../common/auth/current-user.decorator';
import { RolesGuard, assertOwnProfileOrAdmin } from '../common/auth/roles.guard';
import { REQUEST_ID_HEADER } from '../common/constants';
import { UuidPipe } from '../common/uuid.pipe';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { UserResponseDto } from './dto/user-response.dto';
import { UsersService } from './users.service';

@ApiTags('users')
@Controller('v1/users')
@UseGuards(RolesGuard)
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Create profile (Profile Details screen)' })
  @ApiResponse({ status: 201, type: UserResponseDto })
  async createProfile(
    @CurrentUser() currentUser: AuthenticatedUser,
    @Body() dto: CreateUserDto,
    @Headers(REQUEST_ID_HEADER) requestId?: string,
  ): Promise<UserResponseDto> {
    return this.usersService.createProfile(currentUser, dto, requestId);
  }

  @Get('me')
  @ApiOperation({ summary: 'Read own profile' })
  @ApiResponse({ status: 200, type: UserResponseDto })
  async getMe(
    @CurrentUser() currentUser: AuthenticatedUser,
    @Headers(REQUEST_ID_HEADER) requestId?: string,
  ): Promise<UserResponseDto> {
    return this.usersService.getProfile(currentUser.userId, requestId);
  }

  @Get(':userId')
  @ApiOperation({ summary: 'Read profile by userId' })
  @ApiResponse({ status: 200, type: UserResponseDto })
  async getProfile(
    @Param('userId', UuidPipe) userId: string,
    @CurrentUser() currentUser: AuthenticatedUser,
    @Headers(REQUEST_ID_HEADER) requestId?: string,
  ): Promise<UserResponseDto> {
    assertOwnProfileOrAdmin(userId, currentUser);
    return this.usersService.getProfile(userId, requestId);
  }

  @Put(':userId')
  @ApiOperation({ summary: 'Update profile' })
  @ApiResponse({ status: 200, type: UserResponseDto })
  async updateProfile(
    @Param('userId', UuidPipe) userId: string,
    @CurrentUser() currentUser: AuthenticatedUser,
    @Body() dto: UpdateUserDto,
    @Headers(REQUEST_ID_HEADER) requestId?: string,
  ): Promise<UserResponseDto> {
    assertOwnProfileOrAdmin(userId, currentUser);
    return this.usersService.updateProfile(userId, currentUser, dto, requestId);
  }
}
