import {
  BadRequestException,
  HttpException,
  HttpStatus,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import type { FastifyRequest } from 'fastify';
import { getClientIp } from '../common/client-ip';
import { getEnv } from '../common/config/env.schema';
import {
  CAPTCHA_MOCK_TOKEN,
  OTP_TTL_SEC,
  OWNER_OTP_INTENT,
  OWNER_REFRESH_TOKEN_TTL_DAYS,
} from '../common/constants';
import { ErrorCode } from '../common/error-codes';
import { toE164, validateLocalPhone } from '../common/phone.util';
import { PrismaService } from '../prisma/prisma.module';
import { RedisService } from '../redis/redis.module';
import { AuthJwtService } from '../auth/jwt.service';
import { MockCaptchaProvider } from '../auth/captcha/mock.provider';
import { TurnstileCaptchaProvider } from '../auth/captcha/turnstile.provider';
import type { CaptchaProvider } from '../auth/captcha/captcha-provider.interface';
import { OtpSenderService } from '../auth/sms/otp-sender.service';
import type { OwnerOtpSendDto, OwnerOtpVerifyDto } from './owners.dto';

/**
 * Invite-only phone OTP login for the owner dashboard. An OTP is only sent to
 * a number an admin registered as an active owner. Tokens use a separate
 * audience, so they never work on customer APIs and vice versa.
 */
@Injectable()
export class OwnerAuthService {
  private readonly captcha: CaptchaProvider;

  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    private readonly jwt: AuthJwtService,
    mockCaptcha: MockCaptchaProvider,
    turnstileCaptcha: TurnstileCaptchaProvider,
    private readonly sms: OtpSenderService,
  ) {
    const env = getEnv();
    this.captcha =
      env.CAPTCHA_PROVIDER === 'turnstile' ? turnstileCaptcha : mockCaptcha;
  }

  async sendOtp(dto: OwnerOtpSendDto, req: FastifyRequest) {
    validateLocalPhone(dto.phoneNumber);
    const e164 = toE164(dto.phoneNumber);
    const clientIp = getClientIp(req);

    const captchaToken =
      dto.captchaToken ??
      (getEnv().CAPTCHA_PROVIDER === 'mock' ? CAPTCHA_MOCK_TOKEN : undefined);
    const captcha = captchaToken
      ? await this.captcha.verify(captchaToken, clientIp)
      : { success: false };
    if (!captcha.success) {
      throw new BadRequestException({
        code: ErrorCode.CAPTCHA_FAILED,
        message: 'CAPTCHA verification failed',
      });
    }

    // Rate-limit before revealing whether the number is an owner.
    await this.redis.checkSmsBudget();
    await this.redis.checkOtpSendRateLimit(e164, clientIp);

    const owner = await this.prisma.ownerAccount.findUnique({
      where: { phoneNumber: e164 },
    });
    if (!owner || !owner.isActive) {
      throw new NotFoundException({
        code: ErrorCode.OWNER_NOT_REGISTERED,
        message:
          'This number does not have owner access. Contact FindMyPG to get access.',
      });
    }

    const otp = this.sms.codeFor(e164, () => this.jwt.generateOtp());
    await this.redis.storeOtp(e164, OWNER_OTP_INTENT, this.jwt.hashOtp(otp));
    try {
      await this.sms.sendOtp(e164, otp);
    } catch (error) {
      if (error instanceof HttpException) {
        throw error;
      }
      throw new ServiceUnavailableException({
        code: ErrorCode.SMS_PROVIDER_UNAVAILABLE,
        message: 'SMS provider unavailable',
      });
    }
    return { message: 'OTP sent successfully', expiresInSeconds: OTP_TTL_SEC };
  }

  async verifyOtp(dto: OwnerOtpVerifyDto, req: FastifyRequest) {
    validateLocalPhone(dto.phoneNumber);
    const e164 = toE164(dto.phoneNumber);

    if (await this.redis.isOtpLocked(e164)) {
      throw lockout();
    }
    const record = await this.redis.getOtp(e164, OWNER_OTP_INTENT);
    if (!record) {
      throw new BadRequestException({
        code: ErrorCode.OTP_EXPIRED,
        message: 'OTP expired or not found',
      });
    }
    // Reserve the attempt before comparing, so parallel guesses are counted.
    const attempts = await this.redis.consumeOtpAttempt(e164, OWNER_OTP_INTENT);
    const max = this.redis.maxOtpAttempts;
    if (attempts > max) {
      await this.redis.deleteOtp(e164, OWNER_OTP_INTENT);
      await this.redis.setOtpLockout(e164);
      throw lockout();
    }
    if (!this.jwt.verifyOtp(dto.otp, record.hash)) {
      if (attempts >= max) {
        await this.redis.deleteOtp(e164, OWNER_OTP_INTENT);
        await this.redis.setOtpLockout(e164);
        throw lockout();
      }
      const remainingAttempts = max - attempts;
      throw new BadRequestException({
        code: ErrorCode.INVALID_OTP,
        message: `Invalid OTP (${remainingAttempts} attempts remaining)`,
        details: [{ field: 'otp', message: 'Invalid OTP', remainingAttempts }],
      });
    }

    await this.redis.deleteOtp(e164, OWNER_OTP_INTENT);

    // Re-check: access may have been revoked while the OTP was in flight.
    const owner = await this.prisma.ownerAccount.findUnique({
      where: { phoneNumber: e164 },
    });
    if (!owner || !owner.isActive) {
      throw new UnauthorizedException({
        code: ErrorCode.OWNER_INACTIVE,
        message: 'Owner access has been removed',
      });
    }
    await this.prisma.ownerAccount.update({
      where: { ownerId: owner.ownerId },
      data: { lastLoginAt: new Date() },
    });

    const ua = req.headers['user-agent'];
    const refreshToken = this.jwt.generateRefreshToken();
    const session = await this.prisma.ownerRefreshSession.create({
      data: {
        ownerId: owner.ownerId,
        tokenHash: this.jwt.hashRefreshToken(refreshToken),
        expiresAt: refreshExpiry(),
        userAgent: Array.isArray(ua) ? ua[0] : ua,
        lastUsedAt: new Date(),
      },
    });
    const { accessToken, expiresIn } = this.jwt.signOwnerAccessToken(owner.ownerId);
    return {
      ownerId: owner.ownerId,
      sessionId: session.sessionId,
      accessToken,
      refreshToken,
      expiresIn,
      owner: toOwnerProfile(owner),
    };
  }

  /** Rotates the refresh token; reuse of a rotated token revokes all sessions. */
  async refresh(refreshToken: string) {
    const tokenHash = this.jwt.hashRefreshToken(refreshToken);
    const active = await this.prisma.ownerRefreshSession.findFirst({
      where: { tokenHash, revokedAt: null, expiresAt: { gt: new Date() } },
      include: { owner: true },
    });

    if (!active) {
      const revoked = await this.prisma.ownerRefreshSession.findFirst({
        where: { tokenHash, revokedAt: { not: null } },
      });
      if (revoked) {
        await this.revokeAll(revoked.ownerId);
        throw new UnauthorizedException({
          code: ErrorCode.TOKEN_REUSE_DETECTED,
          message: 'Refresh token reuse detected',
        });
      }
      throw new UnauthorizedException({
        code: ErrorCode.UNAUTHORIZED,
        message: 'Invalid refresh token',
      });
    }
    if (!active.owner.isActive) {
      await this.revokeAll(active.ownerId);
      throw new UnauthorizedException({
        code: ErrorCode.OWNER_INACTIVE,
        message: 'Owner access has been removed',
      });
    }

    const newRefreshToken = this.jwt.generateRefreshToken();
    const session = await this.prisma.$transaction(async (tx) => {
      // Only one of two concurrent refreshes with the same token may win.
      const claimed = await tx.ownerRefreshSession.updateMany({
        where: { sessionId: active.sessionId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      if (claimed.count !== 1) {
        return null;
      }
      return tx.ownerRefreshSession.create({
        data: {
          ownerId: active.ownerId,
          tokenHash: this.jwt.hashRefreshToken(newRefreshToken),
          expiresAt: refreshExpiry(),
          userAgent: active.userAgent,
          lastUsedAt: new Date(),
        },
      });
    });
    if (!session) {
      throw new UnauthorizedException({
        code: ErrorCode.UNAUTHORIZED,
        message: 'Invalid refresh token',
      });
    }
    const { accessToken, expiresIn } = this.jwt.signOwnerAccessToken(active.ownerId);
    return {
      sessionId: session.sessionId,
      accessToken,
      refreshToken: newRefreshToken,
      expiresIn,
    };
  }

  async logout(owner: { userId: string; jti: string; exp: number }) {
    const ttl = Math.max(owner.exp - Math.floor(Date.now() / 1000), 1);
    await this.redis.blacklistJti(owner.jti, ttl);
    await this.revokeAll(owner.userId);
  }

  async me(ownerId: string) {
    const owner = await this.prisma.ownerAccount.findUnique({ where: { ownerId } });
    if (!owner) {
      throw new NotFoundException({ code: ErrorCode.NOT_FOUND, message: 'Owner not found' });
    }
    return toOwnerProfile(owner);
  }

  async revokeAll(ownerId: string) {
    await this.prisma.ownerRefreshSession.updateMany({
      where: { ownerId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }
}

export function toOwnerProfile(owner: {
  ownerId: string;
  phoneNumber: string;
  displayName: string | null;
  isActive: boolean;
  lastLoginAt: Date | null;
  createdAt: Date;
}) {
  return {
    ownerId: owner.ownerId,
    phoneNumber: owner.phoneNumber,
    displayName: owner.displayName,
    isActive: owner.isActive,
    lastLoginAt: owner.lastLoginAt?.toISOString() ?? null,
    createdAt: owner.createdAt.toISOString(),
  };
}

function refreshExpiry(): Date {
  return new Date(Date.now() + OWNER_REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000);
}

function lockout() {
  return new HttpException(
    { code: ErrorCode.OTP_LOCKOUT, message: 'Too many failed OTP attempts' },
    HttpStatus.TOO_MANY_REQUESTS,
  );
}
