import { Global, Injectable, Logger, Module, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import Redis from 'ioredis';
import { getEnv } from '../common/config/env.schema';
import { redisCacheBypassTotal } from '../common/metrics.interceptor';

@Injectable()
export class RedisService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(RedisService.name);
  private readonly client: Redis;
  private readonly ttlSec: number;

  constructor() {
    const env = getEnv();
    this.client = new Redis(env.REDIS_URL, {
      maxRetriesPerRequest: 1,
      connectTimeout: 100,
      commandTimeout: 100,
      lazyConnect: true,
    });
    this.ttlSec = env.SEARCH_CACHE_TTL_SEC;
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
      const result = await this.client.ping();
      return result === 'PONG';
    } catch {
      return false;
    }
  }

  async getCache(key: string): Promise<string | null> {
    try {
      return await this.client.get(key);
    } catch (error) {
      this.logger.warn(
        `Redis GET failed: ${error instanceof Error ? error.message : String(error)}`,
      );
      redisCacheBypassTotal.labels('pg').inc();
      return null;
    }
  }

  async setCache(key: string, value: string): Promise<void> {
    try {
      await this.client.set(key, value, 'EX', this.ttlSec);
    } catch (error) {
      this.logger.warn(
        `Redis SET failed: ${error instanceof Error ? error.message : String(error)}`,
      );
      redisCacheBypassTotal.labels('pg').inc();
    }
  }

  /**
   * Drops every cached search page so owner edits (pause, rent, availability)
   * show up for customers right away instead of after SEARCH_CACHE_TTL_SEC.
   * Best effort: on Redis errors the cache simply expires on its own.
   */
  async invalidateSearchCache(): Promise<void> {
    try {
      let cursor = '0';
      do {
        const [next, keys] = await this.client.scan(
          cursor,
          'MATCH',
          'search:cache:*',
          'COUNT',
          500,
        );
        cursor = next;
        if (keys.length > 0) {
          await this.client.del(...keys);
        }
      } while (cursor !== '0');
    } catch (error) {
      this.logger.warn(
        `Search cache invalidation failed: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }

  buildSearchCacheKey(params: Record<string, unknown>): string {
    const normalized = JSON.stringify(params, Object.keys(params).sort());
    const hash = Buffer.from(normalized).toString('base64url');
    return `search:cache:${hash}`;
  }
}

@Global()
@Module({
  providers: [RedisService],
  exports: [RedisService],
})
export class RedisModule {}
