import {
  BadRequestException,
  ConflictException,
  HttpException,
  HttpStatus,
  Injectable,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import type { FastifyRequest } from 'fastify';
import { getClientIp } from '../common/client-ip';
import {
  CAPTCHA_MOCK_TOKEN,
  OTP_INTENT,
  OTP_TTL_SEC,
} from '../common/constants';
import { ErrorCode } from '../common/error-codes';
import {
  captchaVerifyTotal,
  otpSendTotal,
  refreshTokenReuseDetectedTotal,
} from '../common/metrics.interceptor';
import { toE164, validateLocalPhone } from '../common/phone.util';
import { getEnv } from '../common/config/env.schema';
import { RedisService } from '../redis/redis.module';
import { PrismaService } from '../prisma/prisma.module';
import { MockCaptchaProvider } from './captcha/mock.provider';
import { TurnstileCaptchaProvider } from './captcha/turnstile.provider';
import type { CaptchaProvider } from './captcha/captcha-provider.interface';
import { AuthJwtService } from './jwt.service';
import { RefreshSessionService } from './refresh-session.service';
import { MockSmsProvider } from './sms/mock.provider';
import {
  GupshupSmsProvider,
  Msg91SmsProvider,
  TwilioSmsProvider,
} from './sms/stub.providers';
import type { SmsProvider } from './sms/sms-provider.interface';
import type {
  LogoutDto,
  OtpSendDto,
  OtpVerifyDto,
  RefreshTokenDto,
} from './dto/auth.dto';

@Injectable()
export class AuthService {
  private readonly captcha: CaptchaProvider;
  private readonly sms: SmsProvider;

  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    private readonly jwt: AuthJwtService,
    private readonly sessions: RefreshSessionService,
    private readonly mockCaptcha: MockCaptchaProvider,
    private readonly turnstileCaptcha: TurnstileCaptchaProvider,
    private readonly mockSms: MockSmsProvider,
    private readonly gupshupSms: GupshupSmsProvider,
    private readonly msg91Sms: Msg91SmsProvider,
    private readonly twilioSms: TwilioSmsProvider,
  ) {
    const env = getEnv();
    this.captcha =
      env.CAPTCHA_PROVIDER === 'turnstile'
        ? this.turnstileCaptcha
        : this.mockCaptcha;
    switch (env.SMS_PROVIDER) {
      case 'gupshup':
        this.sms = this.gupshupSms;
        break;
      case 'msg91':
        this.sms = this.msg91Sms;
        break;
      case 'twilio':
        this.sms = this.twilioSms;
        break;
      default:
        this.sms = this.mockSms;
    }
  }

  async sendOtp(dto: OtpSendDto, req: FastifyRequest) {
    validateLocalPhone(dto.phoneNumber);
    const e164 = toE164(dto.phoneNumber);
    const clientIp = getClientIp(req);

    const captchaToken =
      dto.captchaToken ??
      (getEnv().CAPTCHA_PROVIDER === 'mock' ? CAPTCHA_MOCK_TOKEN : undefined);

    if (!captchaToken) {
      throw new BadRequestException({
        code: ErrorCode.CAPTCHA_FAILED,
        message: 'CAPTCHA token required',
      });
    }

    const captchaResult = await this.captcha.verify(captchaToken, clientIp);
    captchaVerifyTotal
      .labels(captchaResult.success ? 'success' : 'failed')
      .inc();
    if (!captchaResult.success) {
      throw new BadRequestException({
        code: ErrorCode.CAPTCHA_FAILED,
        message: 'CAPTCHA verification failed',
      });
    }

    await this.redis.checkSmsBudget();
    await this.redis.checkOtpSendRateLimit(e164, clientIp);

    const existing = await this.prisma.userAuth.findUnique({
      where: { phoneNumber: e164 },
    });

    let shouldSendSms = false;
    if (dto.intent === OTP_INTENT.SIGNUP) {
      shouldSendSms = !existing;
    } else if (dto.intent === OTP_INTENT.LOGIN) {
      shouldSendSms = !!existing;
    } else {
      throw new BadRequestException({
        code: ErrorCode.VALIDATION_ERROR,
        message: 'Invalid intent',
      });
    }

    if (shouldSendSms) {
      const otp = this.jwt.generateOtp();
      const hash = this.jwt.hashOtp(otp);
      await this.redis.storeOtp(e164, dto.intent, hash);
      try {
        await this.sms.sendOtp(e164, otp);
        await this.redis.incrementSmsBudget();
        otpSendTotal.labels(dto.intent, 'true').inc();
      } catch (error) {
        otpSendTotal.labels(dto.intent, 'false').inc();
        if (error instanceof ServiceUnavailableException) {
          throw error;
        }
        throw new ServiceUnavailableException({
          code: ErrorCode.SMS_PROVIDER_UNAVAILABLE,
          message: 'SMS provider unavailable',
        });
      }
    } else {
      otpSendTotal.labels(dto.intent, 'false').inc();
    }

    return {
      message: 'OTP sent successfully',
      expiresInSeconds: OTP_TTL_SEC,
    };
  }

  async verifyOtp(dto: OtpVerifyDto, req: FastifyRequest) {
    validateLocalPhone(dto.phoneNumber);
    const e164 = toE164(dto.phoneNumber);

    if (await this.redis.isOtpLocked(e164)) {
      throw new HttpException(
        {
          code: ErrorCode.OTP_LOCKOUT,
          message: 'Too many failed OTP attempts',
        },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    const record = await this.redis.getOtp(e164, dto.intent);
    if (!record) {
      throw new BadRequestException({
        code: ErrorCode.OTP_EXPIRED,
        message: 'OTP expired or not found',
      });
    }

    if (!this.jwt.verifyOtp(dto.otp, record.hash)) {
      record.attempts += 1;
      if (record.attempts >= this.redis.maxOtpAttempts) {
        await this.redis.deleteOtp(e164, dto.intent);
        await this.redis.setOtpLockout(e164);
        throw new HttpException(
          {
            code: ErrorCode.OTP_LOCKOUT,
            message: 'Too many failed OTP attempts',
          },
          HttpStatus.TOO_MANY_REQUESTS,
        );
      }
      await this.redis.updateOtpAttempts(e164, dto.intent, record);
      throw new BadRequestException({
        code: ErrorCode.INVALID_OTP,
        message: `Invalid OTP (${this.redis.maxOtpAttempts - record.attempts} attempts remaining)`,
      });
    }

    await this.redis.deleteOtp(e164, dto.intent);
    const userAgent = req.headers['user-agent'];

    if (dto.intent === OTP_INTENT.SIGNUP) {
      const existing = await this.prisma.userAuth.findUnique({
        where: { phoneNumber: e164 },
      });
      if (existing) {
        throw new ConflictException({
          code: ErrorCode.PHONE_ALREADY_REGISTERED,
          message: 'Phone already registered',
        });
      }

      const user = await this.prisma.userAuth.create({
        data: { phoneNumber: e164 },
      });
      const tokens = await this.issueTokens(user.userId, user.role, userAgent);
      return { status: 201 as const, body: { ...tokens, profileComplete: false } };
    }

    const user = await this.prisma.userAuth.findUnique({
      where: { phoneNumber: e164 },
    });
    if (!user) {
      throw new UnauthorizedException({
        code: ErrorCode.USER_NOT_FOUND,
        message: 'User not found',
      });
    }

    const tokens = await this.issueTokens(user.userId, user.role, userAgent);
    return { status: 200 as const, body: tokens };
  }

  async refresh(dto: RefreshTokenDto) {
    const result = await this.sessions.rotateSession(dto.refreshToken);
    if (result === 'reuse') {
      refreshTokenReuseDetectedTotal.inc();
      throw new UnauthorizedException({
        code: ErrorCode.TOKEN_REUSE_DETECTED,
        message: 'Refresh token reuse detected',
      });
    }
    if (result === 'invalid') {
      throw new UnauthorizedException({
        code: ErrorCode.UNAUTHORIZED,
        message: 'Invalid refresh token',
      });
    }

    const { accessToken, expiresIn } = this.jwt.signAccessToken(
      result.userId,
      result.role,
    );

    return {
      sessionId: result.sessionId,
      accessToken,
      refreshToken: result.newRefreshToken,
      expiresIn,
    };
  }

  async logout(
    dto: LogoutDto,
    user: { userId: string; jti: string; exp: number },
  ) {
    validateLocalPhone(dto.phoneNumber);
    const e164 = toE164(dto.phoneNumber);

    const authUser = await this.prisma.userAuth.findUnique({
      where: { userId: user.userId },
    });
    if (!authUser || authUser.phoneNumber !== e164) {
      throw new HttpException(
        {
          code: ErrorCode.PHONE_MISMATCH,
          message: 'Phone number does not match authenticated user',
        },
        HttpStatus.FORBIDDEN,
      );
    }

    const ttlSec = Math.max(user.exp - Math.floor(Date.now() / 1000), 1);
    await this.redis.blacklistJti(user.jti, ttlSec);
    await this.sessions.revokeAllForUser(user.userId);
  }

  async listSessions(userId: string, currentSessionId?: string) {
    const sessions = await this.sessions.listActiveSessions(userId);
    return {
      sessions: sessions.map((s) => ({
        sessionId: s.sessionId,
        deviceLabel: s.deviceLabel,
        userAgent: s.userAgent,
        createdAt: s.createdAt.toISOString(),
        lastUsedAt: s.lastUsedAt?.toISOString() ?? null,
        expiresAt: s.expiresAt.toISOString(),
        current: currentSessionId === s.sessionId,
      })),
    };
  }

  async revokeSession(userId: string, sessionId: string) {
    const revoked = await this.sessions.revokeSession(userId, sessionId);
    if (!revoked) {
      throw new HttpException(
        {
          code: ErrorCode.SESSION_NOT_FOUND,
          message: 'Session not found',
        },
        HttpStatus.NOT_FOUND,
      );
    }
  }

  async findUserIdByPhone(phoneNumber: string): Promise<string | null> {
    validateLocalPhone(phoneNumber);
    const e164 = toE164(phoneNumber);
    const user = await this.prisma.userAuth.findUnique({
      where: { phoneNumber: e164 },
      select: { userId: true },
    });
    return user?.userId ?? null;
  }

  private async issueTokens(
    userId: string,
    role: 'ADMIN' | 'CUSTOMER',
    userAgent?: string | string[],
  ) {
    const ua = Array.isArray(userAgent) ? userAgent[0] : userAgent;
    const { sessionId, refreshToken } = await this.sessions.createSession(
      userId,
      ua,
    );
    const { accessToken, expiresIn } = this.jwt.signAccessToken(userId, role);
    return {
      userId,
      sessionId,
      accessToken,
      refreshToken,
      expiresIn,
      role,
    };
  }
}
