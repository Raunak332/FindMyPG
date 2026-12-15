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
import { rateLimitIpKey } from '../common/client-ip';
import {
  type KillSwitch,
  OTP_LOCKOUT_SEC,
  OTP_MAX_ATTEMPTS,
  OTP_SEND_IP_PER_DAY,
  OTP_SEND_IP_PER_MIN,
  OTP_SEND_LIMIT_PER_PHONE,
  OTP_SEND_PHONE_PER_DAY,
  OTP_SEND_WINDOW_SEC,
  OTP_TTL_SEC,
  UPLOAD_IP_PER_MIN,
  UPLOAD_USER_PER_HOUR,
  UPLOAD_USER_PER_MIN,
} from '../common/constants';
import { redisOperationErrorsTotal } from '../common/metrics.interceptor';

/**
 * INCR + EXPIRE in one round trip. A plain INCR followed by EXPIRE can leave a
 * counter without a TTL (if the second call fails), which would rate-limit
 * that phone or IP forever.
 */
const INCR_WITH_TTL = `
local count = redis.call('INCR', KEYS[1])
if count == 1 or redis.call('TTL', KEYS[1]) < 0 then
  redis.call('EXPIRE', KEYS[1], ARGV[1])
end
return count
`;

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

  private async incrWithTtl(key: string, ttlSec: number): Promise<number> {
    return Number(await this.client.eval(INCR_WITH_TTL, 1, key, ttlSec));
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
      await this.client
        .multi()
        .set(key, JSON.stringify(record), 'EX', OTP_TTL_SEC)
        .del(`otp-attempts:${e164Phone}:${intent}`)
        .exec();
    } catch {
      this.failClosed('otp', 'set');
    }
  }

  /**
   * Reserves one verify attempt for the current OTP and returns how many have
   * been used, atomically. Callers check the count *before* comparing the
   * code, so parallel guesses can never exceed OTP_MAX_ATTEMPTS.
   */
  async consumeOtpAttempt(e164Phone: string, intent: string): Promise<number> {
    try {
      return await this.incrWithTtl(
        `otp-attempts:${e164Phone}:${intent}`,
        OTP_TTL_SEC,
      );
    } catch {
      this.failClosed('otp', 'attempts');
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
      const phoneCount = await this.incrWithTtl(phoneKey, OTP_SEND_WINDOW_SEC);
      if (phoneCount > OTP_SEND_LIMIT_PER_PHONE) {
        throw new HttpException(
          {
            code: ErrorCode.OTP_RATE_LIMIT_EXCEEDED,
            message: 'Too many OTP send requests for this phone',
          },
          HttpStatus.TOO_MANY_REQUESTS,
        );
      }

      const phoneDayKey = `ratelimit:otp-send:phone:${e164Phone}:day`;
      const phoneDayCount = await this.incrWithTtl(phoneDayKey, 86400);
      if (phoneDayCount > OTP_SEND_PHONE_PER_DAY) {
        throw new HttpException(
          {
            code: ErrorCode.OTP_RATE_LIMIT_EXCEEDED,
            message: 'Daily OTP limit reached for this phone',
          },
          HttpStatus.TOO_MANY_REQUESTS,
        );
      }

      const ip = rateLimitIpKey(clientIp);
      const ipMinKey = `ratelimit:otp-send:ip:${ip}:min`;
      const ipMinCount = await this.incrWithTtl(ipMinKey, 60);
      if (ipMinCount > OTP_SEND_IP_PER_MIN) {
        throw new HttpException(
          {
            code: ErrorCode.OTP_RATE_LIMIT_EXCEEDED,
            message: 'Too many OTP send requests from this IP',
          },
          HttpStatus.TOO_MANY_REQUESTS,
        );
      }

      const ipDayKey = `ratelimit:otp-send:ip:${ip}:day`;
      const ipDayCount = await this.incrWithTtl(ipDayKey, 86400);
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
      // Rate-limit (429) and budget (503) errors must reach the client as-is;
      // only Redis failures fail closed with "Redis unavailable".
      if (error instanceof HttpException) {
        throw error;
      }
      this.failClosed('otp-send-rate', 'incr');
    }
  }

  private smsBudgetKeys(): { hourKey: string; dayKey: string } {
    const stamp = new Date().toISOString(); // 2026-12-15T15:04:05.000Z
    const day = stamp.slice(0, 10).replace(/-/g, '');
    const hour = stamp.slice(11, 13);
    return {
      hourKey: `sms:count:hour:${day}${hour}`,
      dayKey: `sms:count:day:${day}`,
    };
  }

  private smsBudgetExhausted(): HttpException {
    this.logger.warn('Login message budget reached; OTP sending paused');
    return new ServiceUnavailableException({
      code: ErrorCode.SMS_TEMPORARILY_UNAVAILABLE,
      message: 'SMS temporarily unavailable',
    });
  }

  /** Cheap early refusal once a cap is hit (before CAPTCHA-checked work). */
  async checkSmsBudget(): Promise<void> {
    try {
      const { hourKey, dayKey } = this.smsBudgetKeys();
      const [hourCount, dayCount] = (
        await this.client.mget(hourKey, dayKey)
      ).map((v) => Number(v ?? 0));
      if (hourCount >= this.hourlyCap || dayCount >= this.dailyCap) {
        throw this.smsBudgetExhausted();
      }
    } catch (error) {
      // Rate-limit (429) and budget (503) errors must reach the client as-is;
      // only Redis failures fail closed with "Redis unavailable".
      if (error instanceof HttpException) {
        throw error;
      }
      this.failClosed('sms-budget', 'get');
    }
  }

  /**
   * Counts one message against the hourly and daily caps *before* it is
   * sent, atomically, so parallel requests can never overshoot a cap (a
   * check-then-increment lets every in-flight request through).
   */
  async reserveSmsBudget(): Promise<void> {
    try {
      const { hourKey, dayKey } = this.smsBudgetKeys();
      const hourCount = await this.incrWithTtl(hourKey, 7200);
      const dayCount = await this.incrWithTtl(dayKey, 172800);
      if (hourCount > this.hourlyCap || dayCount > this.dailyCap) {
        throw this.smsBudgetExhausted();
      }
    } catch (error) {
      if (error instanceof HttpException) {
        throw error;
      }
      this.failClosed('sms-budget', 'incr');
    }
  }

  /**
   * Emergency stop for anything that costs money, flipped at runtime with
   * deploy/kill-switch.sh (no restart). Fails closed: if Redis can't answer,
   * the feature is treated as switched off.
   */
  async isKillSwitchOn(feature: KillSwitch): Promise<boolean> {
    try {
      return (await this.client.exists(`killswitch:${feature}`)) === 1;
    } catch {
      redisOperationErrorsTotal.labels('kill-switch', 'exists').inc();
      return true;
    }
  }

  /** Photo uploads write to Cloudflare R2, which bills past its free tier. */
  async checkUploadRateLimit(clientIp: string, userId: string): Promise<void> {
    try {
      const limits: Array<[string, number, number]> = [
        [`ratelimit:upload:user:${userId}:min`, 60, UPLOAD_USER_PER_MIN],
        [`ratelimit:upload:user:${userId}:hour`, 3600, UPLOAD_USER_PER_HOUR],
        [
          `ratelimit:upload:ip:${rateLimitIpKey(clientIp)}:min`,
          60,
          UPLOAD_IP_PER_MIN,
        ],
      ];
      for (const [key, ttl, max] of limits) {
        if ((await this.incrWithTtl(key, ttl)) > max) {
          throw new HttpException(
            {
              code: ErrorCode.RATE_LIMIT_EXCEEDED,
              message: 'Too many uploads. Please wait a bit.',
            },
            HttpStatus.TOO_MANY_REQUESTS,
          );
        }
      }
    } catch (error) {
      if (error instanceof HttpException) {
        throw error;
      }
      this.failClosed('upload-rate', 'incr');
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
      const ipKey = `ratelimit:api:ip:${rateLimitIpKey(clientIp)}`;
      const ipCount = await this.incrWithTtl(ipKey, 60);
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
        const userCount = await this.incrWithTtl(userKey, 60);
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
      // Rate-limit (429) and budget (503) errors must reach the client as-is;
      // only Redis failures fail closed with "Redis unavailable".
      if (error instanceof HttpException) {
        throw error;
      }
      this.failClosed('api-rate', 'incr');
    }
  }

  /**
   * Per-IP limit for unauthenticated auth endpoints (OTP verify, refresh).
   * These never reach checkApiRateLimit because they carry no access token.
   */
  async checkPublicAuthRateLimit(
    bucket: string,
    clientIp: string,
    limitPerMin: number,
  ): Promise<void> {
    try {
      const count = await this.incrWithTtl(
        `ratelimit:public:${bucket}:${rateLimitIpKey(clientIp)}`,
        60,
      );
      if (count > limitPerMin) {
        throw new HttpException(
          {
            code: ErrorCode.RATE_LIMIT_EXCEEDED,
            message: 'Too many requests',
          },
          HttpStatus.TOO_MANY_REQUESTS,
        );
      }
    } catch (error) {
      if (error instanceof HttpException) {
        throw error;
      }
      this.failClosed('public-auth-rate', 'incr');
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
