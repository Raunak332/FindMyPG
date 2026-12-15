import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { LoggerModule } from 'nestjs-pino';
import { AccountModule } from './account/account.module';
import { AdminAuditModule } from './admin-audit/admin-audit.module';
import { AuthModule } from './auth/auth.module';
import { getEnv } from './common/config/env.schema';
import { MetricsInterceptor } from './common/metrics.interceptor';
import { HealthModule } from './health/health.module';
import { JwtAuthGuard } from './proxy/jwt-auth.guard';
import { ProxyModule } from './proxy/proxy.module';
import { OwnersModule } from './owners/owners.module';
import { OpenApiModule } from './openapi/openapi.module';
import { StripHeadersMiddleware } from './proxy/strip-headers.middleware';
import { PrismaModule } from './prisma/prisma.module';
import { RedisModule } from './redis/redis.module';

@Module({
  imports: [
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
    AuthModule,
    AdminAuditModule,
    AccountModule,
    OwnersModule,
    ProxyModule,
    OpenApiModule,
  ],
  providers: [
    {
      provide: APP_GUARD,
      useClass: JwtAuthGuard,
    },
    {
      provide: APP_INTERCEPTOR,
      useClass: MetricsInterceptor,
    },
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(StripHeadersMiddleware).forRoutes('*');
  }
}
