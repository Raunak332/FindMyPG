import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { Prisma, User } from '../generated/prisma';
import type { AuthenticatedUser } from '../common/auth/current-user.decorator';
import { ErrorCode } from '../common/error-codes';
import { ADMIN_USER_LIST_SIZE } from '../common/constants';
import {
  buildPageResponse,
  resolvePagination,
} from '../common/pagination/pagination.util';
import {
  ADMIN_USER_LIST_SORT,
  ADMIN_USER_LIST_SORT_DEFAULT,
  resolveSortKey,
  toAdminUserOrderBy,
} from '../common/pagination/sort-whitelist';
import { MediaClient } from '../media/media.client';
import { PrismaService } from '../prisma/prisma.module';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import type { AdminUserListQueryDto } from './dto/admin-user-list-query.dto';
import type {
  AdminUserListItemDto,
  UserResponseDto,
} from './dto/user-response.dto';

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly mediaClient: MediaClient,
  ) {}

  async createProfile(
    currentUser: AuthenticatedUser,
    dto: CreateUserDto,
    requestId?: string,
  ): Promise<UserResponseDto> {
    const existing = await this.prisma.user.findUnique({
      where: { userId: currentUser.userId },
    });
    if (existing) {
      throw new ConflictException({
        code: ErrorCode.PROFILE_ALREADY_EXISTS,
        message: 'Profile already exists for this user',
      });
    }

    let linkedMediaId: string | undefined;
    if (dto.profilePhotoMediaId) {
      await this.mediaClient.validateOwnership(
        dto.profilePhotoMediaId,
        currentUser.userId,
        requestId,
      );
      await this.mediaClient.link(dto.profilePhotoMediaId, requestId);
      linkedMediaId = dto.profilePhotoMediaId;
    }

    try {
      const user = await this.prisma.user.create({
        data: {
          userId: currentUser.userId,
          fullName: dto.fullName,
          age: dto.age,
          profilePhotoMediaId: dto.profilePhotoMediaId ?? null,
        },
      });
      return this.toUserResponse(user, requestId);
    } catch (error) {
      if (linkedMediaId) {
        await this.mediaClient.unlink(linkedMediaId, requestId);
      }
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException({
          code: ErrorCode.PROFILE_ALREADY_EXISTS,
          message: 'Profile already exists for this user',
        });
      }
      throw new ServiceUnavailableException({
        code: ErrorCode.SERVICE_UNAVAILABLE,
        message: 'Failed to create profile',
      });
    }
  }

  async getProfile(
    userId: string,
    requestId?: string,
  ): Promise<UserResponseDto> {
    const user = await this.findProfileOrThrow(userId);
    return this.toUserResponse(user, requestId);
  }

  async updateProfile(
    pathUserId: string,
    currentUser: AuthenticatedUser,
    dto: UpdateUserDto,
    requestId?: string,
  ): Promise<UserResponseDto> {
    const existing = await this.findProfileOrThrow(pathUserId);
    const ownerId = currentUser.role === 'ADMIN' ? pathUserId : currentUser.userId;

    const hasPhotoField = Object.prototype.hasOwnProperty.call(
      dto,
      'profilePhotoMediaId',
    );
    const newPhotoId = hasPhotoField ? dto.profilePhotoMediaId : undefined;
    const oldPhotoId = existing.profilePhotoMediaId;
    const photoChanging =
      hasPhotoField && (newPhotoId ?? null) !== (oldPhotoId ?? null);

    let linkedNewMediaId: string | undefined;

    if (photoChanging && newPhotoId) {
      await this.mediaClient.validateOwnership(newPhotoId, ownerId, requestId);
      await this.mediaClient.link(newPhotoId, requestId);
      linkedNewMediaId = newPhotoId;
    }

    const updateData: Prisma.UserUpdateInput = {};
    if (dto.fullName !== undefined) {
      updateData.fullName = dto.fullName;
    }
    if (dto.age !== undefined) {
      updateData.age = dto.age;
    }
    if (hasPhotoField) {
      updateData.profilePhotoMediaId = newPhotoId ?? null;
    }

    try {
      const user = await this.prisma.user.update({
        where: { userId: pathUserId },
        data: updateData,
      });

      if (photoChanging && oldPhotoId) {
        await this.mediaClient.unlink(oldPhotoId, requestId);
      }

      return this.toUserResponse(user, requestId);
    } catch (error) {
      if (linkedNewMediaId) {
        await this.mediaClient.unlink(linkedNewMediaId, requestId);
      }
      throw new ServiceUnavailableException({
        code: ErrorCode.SERVICE_UNAVAILABLE,
        message:
          error instanceof Error ? error.message : 'Failed to update profile',
      });
    }
  }

  /**
   * Account deletion: removes the profile row, then unlinks the profile photo
   * (unlink-after-commit, §4.7). With `link_count` back to 0 the Media
   * Service's orphan cleanup deletes the S3 object. Idempotent.
   */
  async deleteProfile(userId: string, requestId?: string): Promise<void> {
    const existing = await this.prisma.user.findUnique({ where: { userId } });
    if (!existing) {
      return;
    }

    try {
      await this.prisma.user.delete({ where: { userId } });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2025'
      ) {
        return;
      }
      throw new ServiceUnavailableException({
        code: ErrorCode.SERVICE_UNAVAILABLE,
        message: 'Failed to delete profile',
      });
    }

    if (existing.profilePhotoMediaId) {
      await this.mediaClient.unlink(existing.profilePhotoMediaId, requestId);
    }
  }

  async listAdminUsers(query: AdminUserListQueryDto) {
    const pagination = resolvePagination(query.page, query.size, {
      min: ADMIN_USER_LIST_SIZE.min,
      max: ADMIN_USER_LIST_SIZE.max,
      default: ADMIN_USER_LIST_SIZE.default,
    });

    if (
      !Number.isInteger(pagination.page) ||
      pagination.page < 0 ||
      !Number.isInteger(pagination.size) ||
      pagination.size < ADMIN_USER_LIST_SIZE.min ||
      pagination.size > ADMIN_USER_LIST_SIZE.max
    ) {
      throw new BadRequestException({
        code: ErrorCode.VALIDATION_ERROR,
        message: 'Invalid pagination parameters',
      });
    }

    const sortKey = resolveSortKey(
      query.sort,
      ADMIN_USER_LIST_SORT,
      ADMIN_USER_LIST_SORT_DEFAULT,
    );
    const orderBy = toAdminUserOrderBy(sortKey);

    const where: Prisma.UserWhereInput = {};

    const [users, totalElements] = await Promise.all([
      this.prisma.user.findMany({
        where,
        orderBy,
        skip: pagination.skip,
        take: pagination.size,
      }),
      this.prisma.user.count({ where }),
    ]);

    const content: AdminUserListItemDto[] = users.map((user) =>
      this.toAdminListItem(user),
    );

    return buildPageResponse(
      content,
      pagination.page,
      pagination.size,
      totalElements,
    );
  }

  private async findProfileOrThrow(userId: string): Promise<User> {
    const user = await this.prisma.user.findUnique({ where: { userId } });
    if (!user) {
      throw new NotFoundException({
        code: ErrorCode.PROFILE_NOT_FOUND,
        message: 'Profile not found',
      });
    }
    return user;
  }

  private async toUserResponse(
    user: User,
    requestId?: string,
  ): Promise<UserResponseDto> {
    const profilePhotoUrl = await this.mediaClient.resolveUrl(
      user.profilePhotoMediaId,
      requestId,
    );

    return {
      userId: user.userId,
      fullName: user.fullName,
      age: user.age,
      profilePhotoMediaId: user.profilePhotoMediaId,
      ...(profilePhotoUrl ? { profilePhotoUrl } : {}),
      createdAt: user.createdAt.toISOString(),
      updatedAt: user.updatedAt.toISOString(),
    };
  }

  private toAdminListItem(user: User): AdminUserListItemDto {
    return {
      userId: user.userId,
      fullName: user.fullName,
      age: user.age,
      profilePhotoMediaId: user.profilePhotoMediaId,
      createdAt: user.createdAt.toISOString(),
      updatedAt: user.updatedAt.toISOString(),
    };
  }
}
