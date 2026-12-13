import {
  Global,
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
  Module,
  OnModuleDestroy,
  OnModuleInit,
  ServiceUnavailableException,
} from '@nestjs/common';
import Redis from 'ioredis';
import { getEnv } from '../common/config/env.schema';
import { ErrorCode } from '../common/error-codes';
import {
  OTP_LOCKOUT_SEC,
  OTP_MAX_ATTEMPTS,
  OTP_SEND_IP_PER_DAY,
  OTP_SEND_IP_PER_MIN,
  OTP_SEND_LIMIT_PER_PHONE,
  OTP_SEND_WINDOW_SEC,
  OTP_TTL_SEC,
} from '../common/constants';
import { redisOperationErrorsTotal } from '../common/metrics.interceptor';

export interface OtpRecord {
  hash: string;
  attempts: number;
  intent: string;
  expiresAt: string;
}

@Injectable()
export class RedisService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(RedisService.name);
  private readonly client: Redis;
  private readonly hourlyCap: number;
  private readonly dailyCap: number;

  constructor() {
    const env = getEnv();
    this.client = new Redis(env.REDIS_URL, {
      maxRetriesPerRequest: 1,
      connectTimeout: 100,
      commandTimeout: 100,
      lazyConnect: true,
    });
    this.hourlyCap = env.SMS_HOURLY_CAP;
    this.dailyCap = env.SMS_DAILY_CAP;
  }

  async onModuleInit(): Promise<void> {
    try {
      await this.client.connect();
    } catch (error) {
      this.logger.warn(
        `Redis connect failed at startup: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }

  async onModuleDestroy(): Promise<void> {
    await this.client.quit().catch(() => undefined);
  }

  async ping(): Promise<boolean> {
    try {
      return (await this.client.ping()) === 'PONG';
    } catch {
      return false;
    }
  }

  private failClosed(feature: string, operation: string): never {
    redisOperationErrorsTotal.labels(feature, operation).inc();
    throw new ServiceUnavailableException({
      code: ErrorCode.SERVICE_UNAVAILABLE,
      message: 'Redis unavailable',
    });
  }

  async storeOtp(
    e164Phone: string,
    intent: string,
    hash: string,
  ): Promise<void> {
    const key = `otp:${e164Phone}:${intent}`;
    const record: OtpRecord = {
      hash,
      attempts: 0,
      intent,
      expiresAt: new Date(Date.now() + OTP_TTL_SEC * 1000).toISOString(),
    };
    try {
      await this.client.set(key, JSON.stringify(record), 'EX', OTP_TTL_SEC);
    } catch {
      this.failClosed('otp', 'set');
    }
  }

  async getOtp(e164Phone: string, intent: string): Promise<OtpRecord | null> {
    const key = `otp:${e164Phone}:${intent}`;
    try {
      const raw = await this.client.get(key);
      if (!raw) {
        return null;
      }
      return JSON.parse(raw) as OtpRecord;
    } catch {
      this.failClosed('otp', 'get');
    }
  }

  async updateOtpAttempts(
    e164Phone: string,
    intent: string,
    record: OtpRecord,
  ): Promise<void> {
    const key = `otp:${e164Phone}:${intent}`;
    try {
      const ttl = await this.client.ttl(key);
      if (ttl > 0) {
        await this.client.set(key, JSON.stringify(record), 'EX', ttl);
      }
    } catch {
      this.failClosed('otp', 'update');
    }
  }

  async deleteOtp(e164Phone: string, intent: string): Promise<void> {
    const key = `otp:${e164Phone}:${intent}`;
    try {
      await this.client.del(key);
    } catch {
      this.failClosed('otp', 'del');
    }
  }

  async isOtpLocked(e164Phone: string): Promise<boolean> {
    const key = `otp-lockout:${e164Phone}`;
    try {
      const exists = await this.client.exists(key);
      return exists === 1;
    } catch {
      this.failClosed('otp-lockout', 'exists');
    }
  }

  async setOtpLockout(e164Phone: string): Promise<void> {
    const key = `otp-lockout:${e164Phone}`;
    try {
      await this.client.set(key, '1', 'EX', OTP_LOCKOUT_SEC);
    } catch {
      this.failClosed('otp-lockout', 'set');
    }
  }

  async checkOtpSendRateLimit(
    e164Phone: string,
    clientIp: string,
  ): Promise<void> {
    try {
      const phoneKey = `ratelimit:otp-send:phone:${e164Phone}`;
      const phoneCount = await this.client.incr(phoneKey);
      if (phoneCount === 1) {
        await this.client.expire(phoneKey, OTP_SEND_WINDOW_SEC);
      }
      if (phoneCount > OTP_SEND_LIMIT_PER_PHONE) {
        throw new HttpException(
          {
            code: ErrorCode.OTP_RATE_LIMIT_EXCEEDED,
            message: 'Too many OTP send requests for this phone',
          },
          HttpStatus.TOO_MANY_REQUESTS,
        );
      }

      const ipMinKey = `ratelimit:otp-send:ip:${clientIp}:min`;
      const ipMinCount = await this.client.incr(ipMinKey);
      if (ipMinCount === 1) {
        await this.client.expire(ipMinKey, 60);
      }
      if (ipMinCount > OTP_SEND_IP_PER_MIN) {
        throw new HttpException(
          {
            code: ErrorCode.OTP_RATE_LIMIT_EXCEEDED,
            message: 'Too many OTP send requests from this IP',
          },
          HttpStatus.TOO_MANY_REQUESTS,
        );
      }

      const ipDayKey = `ratelimit:otp-send:ip:${clientIp}:day`;
      const ipDayCount = await this.client.incr(ipDayKey);
      if (ipDayCount === 1) {
        await this.client.expire(ipDayKey, 86400);
      }
      if (ipDayCount > OTP_SEND_IP_PER_DAY) {
        throw new HttpException(
          {
            code: ErrorCode.OTP_RATE_LIMIT_EXCEEDED,
            message: 'Daily OTP send limit exceeded for this IP',
          },
          HttpStatus.TOO_MANY_REQUESTS,
        );
      }
    } catch (error) {
      if (error instanceof ServiceUnavailableException) {
        throw error;
      }
      this.failClosed('otp-send-rate', 'incr');
    }
  }

  async checkSmsBudget(): Promise<void> {
    try {
      const now = new Date();
      const hourKey = `sms:count:hour:${now.getUTCFullYear()}${String(now.getUTCMonth() + 1).padStart(2, '0')}${String(now.getUTCDate()).padStart(2, '0')}${String(now.getUTCHours()).padStart(2, '0')}`;
      const dayKey = `sms:count:day:${now.getUTCFullYear()}${String(now.getUTCMonth() + 1).padStart(2, '0')}${String(now.getUTCDate()).padStart(2, '0')}`;

      const hourCount = Number((await this.client.get(hourKey)) ?? 0);
      const dayCount = Number((await this.client.get(dayKey)) ?? 0);

      if (hourCount >= this.hourlyCap || dayCount >= this.dailyCap) {
        throw new ServiceUnavailableException({
          code: ErrorCode.SMS_TEMPORARILY_UNAVAILABLE,
          message: 'SMS temporarily unavailable',
        });
      }
    } catch (error) {
      if (error instanceof ServiceUnavailableException) {
        throw error;
      }
      this.failClosed('sms-budget', 'get');
    }
  }

  async incrementSmsBudget(): Promise<void> {
    try {
      const now = new Date();
      const hourKey = `sms:count:hour:${now.getUTCFullYear()}${String(now.getUTCMonth() + 1).padStart(2, '0')}${String(now.getUTCDate()).padStart(2, '0')}${String(now.getUTCHours()).padStart(2, '0')}`;
      const dayKey = `sms:count:day:${now.getUTCFullYear()}${String(now.getUTCMonth() + 1).padStart(2, '0')}${String(now.getUTCDate()).padStart(2, '0')}`;

      const hourCount = await this.client.incr(hourKey);
      if (hourCount === 1) {
        await this.client.expire(hourKey, 7200);
      }
      const dayCount = await this.client.incr(dayKey);
      if (dayCount === 1) {
        await this.client.expire(dayKey, 172800);
      }
    } catch {
      this.failClosed('sms-budget', 'incr');
    }
  }

  async blacklistJti(jti: string, ttlSec: number): Promise<void> {
    const key = `jwt:blacklist:${jti}`;
    try {
      await this.client.set(key, '1', 'EX', Math.max(ttlSec, 1));
    } catch {
      this.failClosed('jwt-blacklist', 'set');
    }
  }

  async isJtiBlacklisted(jti: string): Promise<boolean> {
    const key = `jwt:blacklist:${jti}`;
    try {
      const exists = await this.client.exists(key);
      return exists === 1;
    } catch {
      this.failClosed('jwt-blacklist', 'exists');
    }
  }

  /** Marks every access token of a deleted account as revoked until they expire. */
  async markUserDeleted(userId: string, ttlSec: number): Promise<void> {
    const key = `auth:deleted-user:${userId}`;
    try {
      await this.client.set(key, '1', 'EX', Math.max(ttlSec, 1));
    } catch {
      this.failClosed('jwt-blacklist', 'set');
    }
  }

  /** True when the token's `jti` is blacklisted or its user deleted their account. */
  async isAccessRevoked(jti: string, userId: string): Promise<boolean> {
    try {
      const count = await this.client.exists(
        `jwt:blacklist:${jti}`,
        `auth:deleted-user:${userId}`,
      );
      return count > 0;
    } catch {
      this.failClosed('jwt-blacklist', 'exists');
    }
  }

  async checkApiRateLimit(clientIp: string, userId?: string): Promise<void> {
    try {
      const ipKey = `ratelimit:api:ip:${clientIp}`;
      const ipCount = await this.client.incr(ipKey);
      if (ipCount === 1) {
        await this.client.expire(ipKey, 60);
      }
      if (ipCount > 100) {
        throw new HttpException(
          {
            code: ErrorCode.RATE_LIMIT_EXCEEDED,
            message: 'Too many requests',
          },
          HttpStatus.TOO_MANY_REQUESTS,
        );
      }

      if (userId) {
        const userKey = `ratelimit:api:user:${userId}`;
        const userCount = await this.client.incr(userKey);
        if (userCount === 1) {
          await this.client.expire(userKey, 60);
        }
        if (userCount > 300) {
          throw new HttpException(
            {
              code: ErrorCode.RATE_LIMIT_EXCEEDED,
              message: 'Too many requests',
            },
            HttpStatus.TOO_MANY_REQUESTS,
          );
        }
      }
    } catch (error) {
      if (error instanceof ServiceUnavailableException) {
        throw error;
      }
      this.failClosed('api-rate', 'incr');
    }
  }

  get maxOtpAttempts(): number {
    return OTP_MAX_ATTEMPTS;
  }
}

@Global()
@Module({
  providers: [RedisService],
  exports: [RedisService],
})
export class RedisModule {}
