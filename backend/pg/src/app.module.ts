import { Module } from '@nestjs/common';
import { APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { ScheduleModule } from '@nestjs/schedule';
import { LoggerModule } from 'nestjs-pino';
import { InternalRequestGuard } from './common/auth/internal-request.guard';
import { getEnv } from './common/config/env.schema';
import { MetricsInterceptor } from './common/metrics.interceptor';
import { HealthModule } from './health/health.module';
import { PgModule } from './pg/pg.module';
import { OwnerModule } from './owner/owner.module';
import { PrismaModule } from './prisma/prisma.module';
import { RedisModule } from './redis/redis.module';
import { ReferenceModule } from './reference/reference.module';

@Module({
  imports: [
    ScheduleModule.forRoot(),
    LoggerModule.forRoot({
      pinoHttp: {
        level: getEnv().LOG_LEVEL,
        transport:
          getEnv().NODE_ENV === 'development'
            ? { target: 'pino-pretty', options: { colorize: true } }
            : undefined,
        // Never write bearer tokens or the service key to logs.
        redact: {
          paths: [
            'req.headers.authorization',
            'req.headers["x-internal-service-key"]',
            'req.headers.cookie',
          ],
          censor: '[redacted]',
        },
        customProps: (req) => ({
          requestId: req.headers['x-request-id'],
        }),
      },
    }),
    PrismaModule,
    RedisModule,
    HealthModule,
    ReferenceModule,
    PgModule,
    OwnerModule,
  ],
  providers: [
    {
      provide: APP_GUARD,
      useClass: InternalRequestGuard,
    },
    {
      provide: APP_INTERCEPTOR,
      useClass: MetricsInterceptor,
    },
  ],
})
export class AppModule {}
