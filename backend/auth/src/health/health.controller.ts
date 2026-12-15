import { Controller, Get, Header, Headers, NotFoundException } from '@nestjs/common';
import {
  HealthCheck,
  HealthCheckService,
  PrismaHealthIndicator,
} from '@nestjs/terminus';
import { register } from 'prom-client';
import { Public } from '../common/public.decorator';
import { getEnv } from '../common/config/env.schema';
import { safeEqual } from '../common/safe-equal';
import { PrismaService } from '../prisma/prisma.module';
import { RedisHealthIndicator } from './redis.health';

@Controller()
export class HealthController {
  constructor(
    private readonly health: HealthCheckService,
    private readonly prismaHealth: PrismaHealthIndicator,
    private readonly redisHealth: RedisHealthIndicator,
    private readonly prisma: PrismaService,
  ) {}

  @Get('health')
  @Public()
  healthCheck() {
    return { status: 'ok' };
  }

  @Get('health/live')
  @Public()
  liveness() {
    return { status: 'ok' };
  }

  @Get('health/ready')
  @Public()
  @HealthCheck()
  readiness() {
    return this.health.check([
      () => this.prismaHealth.pingCheck('database', this.prisma),
      () => this.redisHealth.pingCheck('redis'),
    ]);
  }

  @Get('metrics')
  @Public()
  @Header('Content-Type', register.contentType)
  async metrics(
    @Headers('x-metrics-token') token?: string,
  ): Promise<string> {
    // The gateway is public: in production, metrics are only served to a
    // scraper that sends METRICS_TOKEN (and not at all when it is unset).
    const env = getEnv();
    if (
      env.NODE_ENV === 'production' &&
      (!env.METRICS_TOKEN || !safeEqual(token, env.METRICS_TOKEN))
    ) {
      throw new NotFoundException();
    }
    return register.metrics();
  }
}
