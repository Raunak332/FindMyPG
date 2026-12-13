import {
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { ACCESS_TOKEN_TTL_SEC, USER_ROLE } from '../common/constants';
import { ErrorCode } from '../common/error-codes';
import { PrismaService } from '../prisma/prisma.module';
import { RedisService } from '../redis/redis.module';
import { UsersClient } from '../users/users.client';

export interface DeletingUser {
  userId: string;
  jti: string;
  exp: number;
}

/**
 * Self-service account deletion (`DELETE /v1/users/me`), required by Google
 * Play and the App Store for apps with account creation, and by DPDP erasure.
 *
 * Order matters so a failure part-way is always safe to retry:
 * 1. User Service deletes the profile and unlinks the profile photo
 *    (idempotent; Media orphan cleanup then removes the S3 object).
 * 2. Auth deletes `user_auth`; `refresh_sessions` cascade. The phone number
 *    is released, so signing up again creates a brand-new account.
 * 3. Redis revokes every outstanding access token for the user until they
 *    would have expired anyway (≤ ACCESS_TOKEN_TTL_SEC).
 */
@Injectable()
export class AccountService {
  private readonly logger = new Logger(AccountService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    private readonly usersClient: UsersClient,
  ) {}

  async deleteAccount(user: DeletingUser, requestId?: string): Promise<void> {
    const authUser = await this.prisma.userAuth.findUnique({
      where: { userId: user.userId },
    });
    if (!authUser) {
      throw new NotFoundException({
        code: ErrorCode.USER_NOT_FOUND,
        message: 'Account not found',
      });
    }

    // Admins own audit-log rows (FK, kept for accountability). An admin must be
    // demoted before their account can be deleted.
    if (authUser.role === USER_ROLE.ADMIN) {
      throw new ForbiddenException({
        code: ErrorCode.ADMIN_ACCOUNT_DELETION_FORBIDDEN,
        message: 'Admin accounts cannot be self-deleted; ask another admin to demote you first',
      });
    }

    await this.usersClient.deleteProfile(user.userId, authUser.role, requestId);

    await this.prisma.userAuth.deleteMany({ where: { userId: user.userId } });

    try {
      const remaining = Math.max(user.exp - Math.floor(Date.now() / 1000), 1);
      await this.redis.blacklistJti(user.jti, remaining);
      await this.redis.markUserDeleted(user.userId, ACCESS_TOKEN_TTL_SEC);
    } catch (error) {
      // The account is already gone; refresh tokens are deleted, so the worst
      // case is other devices keeping a read-only token for ≤ 15 minutes.
      this.logger.error(
        `Account ${user.userId} deleted but access-token revocation failed: ${error instanceof Error ? error.message : String(error)}`,
      );
    }

    this.logger.log(`Account ${user.userId} deleted by user request`);
  }
}
