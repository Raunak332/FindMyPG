import { Controller, Get, Header } from '@nestjs/common';
import {
  HealthCheck,
  HealthCheckError,
  HealthCheckService,
  HealthIndicatorResult,
  PrismaHealthIndicator,
} from '@nestjs/terminus';
import { Public } from '../common/auth/public.decorator';
import { PrismaService } from '../prisma/prisma.module';
import { S3Service } from '../storage/s3.service';
import { register } from 'prom-client';

@Controller()
export class HealthController {
  constructor(
    private readonly health: HealthCheckService,
    private readonly prismaHealth: PrismaHealthIndicator,
    private readonly prisma: PrismaService,
    private readonly s3: S3Service,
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
      () => this.checkS3(),
    ]);
  }

  @Get('metrics')
  @Public()
  @Header('Content-Type', register.contentType)
  async metrics(): Promise<string> {
    return register.metrics();
  }

  private async checkS3(): Promise<HealthIndicatorResult> {
    try {
      await this.s3.pingBucket();
      return { s3: { status: 'up' } };
    } catch (error) {
      const message = error instanceof Error ? error.message : 'S3 unavailable';
      throw new HealthCheckError('S3 check failed', {
        s3: { status: 'down', message },
      });
    }
  }
}
