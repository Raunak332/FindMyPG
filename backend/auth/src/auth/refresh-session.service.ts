import { Injectable } from '@nestjs/common';
import { UserRole } from '../generated/prisma';
import { REFRESH_TOKEN_TTL_DAYS } from '../common/constants';
import { AuthJwtService } from './jwt.service';
import { PrismaService } from '../prisma/prisma.module';

@Injectable()
export class RefreshSessionService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: AuthJwtService,
  ) {}

  async createSession(
    userId: string,
    userAgent?: string,
  ): Promise<{ sessionId: string; refreshToken: string }> {
    const refreshToken = this.jwt.generateRefreshToken();
    const tokenHash = this.jwt.hashRefreshToken(refreshToken);
    const expiresAt = new Date(
      Date.now() + REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000,
    );

    const session = await this.prisma.refreshSession.create({
      data: {
        userId,
        tokenHash,
        expiresAt,
        userAgent,
        lastUsedAt: new Date(),
      },
    });

    return { sessionId: session.sessionId, refreshToken };
  }

  async rotateSession(
    refreshToken: string,
  ): Promise<{
    userId: string;
    role: UserRole;
    sessionId: string;
    newRefreshToken: string;
  } | 'reuse' | 'invalid'> {
    const tokenHash = this.jwt.hashRefreshToken(refreshToken);

    const active = await this.prisma.refreshSession.findFirst({
      where: {
        tokenHash,
        revokedAt: null,
        expiresAt: { gt: new Date() },
      },
      include: { user: true },
    });

    if (active) {
      const newRefreshToken = this.jwt.generateRefreshToken();
      const newHash = this.jwt.hashRefreshToken(newRefreshToken);
      const expiresAt = new Date(
        Date.now() + REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000,
      );

      const newSession = await this.prisma.$transaction(async (tx) => {
        // Claim the old session atomically: of two concurrent refreshes with
        // the same token, only one may mint a new session.
        const claimed = await tx.refreshSession.updateMany({
          where: { sessionId: active.sessionId, revokedAt: null },
          data: { revokedAt: new Date() },
        });
        if (claimed.count !== 1) {
          return null;
        }
        return tx.refreshSession.create({
          data: {
            userId: active.userId,
            tokenHash: newHash,
            expiresAt,
            userAgent: active.userAgent,
            lastUsedAt: new Date(),
          },
        });
      });
      if (!newSession) {
        return 'invalid';
      }

      return {
        userId: active.userId,
        role: active.user.role,
        sessionId: newSession.sessionId,
        newRefreshToken,
      };
    }

    const revoked = await this.prisma.refreshSession.findFirst({
      where: { tokenHash, revokedAt: { not: null } },
    });

    if (revoked) {
      await this.prisma.refreshSession.updateMany({
        where: { userId: revoked.userId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      return 'reuse';
    }

    return 'invalid';
  }

  async revokeAllForUser(userId: string): Promise<void> {
    await this.prisma.refreshSession.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  async revokeSession(userId: string, sessionId: string): Promise<boolean> {
    const result = await this.prisma.refreshSession.updateMany({
      where: { sessionId, userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    return result.count > 0;
  }

  async listActiveSessions(userId: string) {
    return this.prisma.refreshSession.findMany({
      where: {
        userId,
        revokedAt: null,
        expiresAt: { gt: new Date() },
      },
      orderBy: { createdAt: 'desc' },
    });
  }
}
