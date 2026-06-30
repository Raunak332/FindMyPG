import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import { FastifyRequest } from 'fastify';
import { Counter, Histogram } from 'prom-client';
import { Observable, tap } from 'rxjs';

export const httpRequestDuration = new Histogram({
  name: 'http_request_duration_seconds',
  help: 'HTTP request duration in seconds',
  labelNames: ['method', 'route', 'status'] as const,
  buckets: [0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5],
});

export const pgListThumbnailMissingTotal = new Counter({
  name: 'pg_list_thumbnail_missing_total',
  help: 'List/search items with missing thumbnail from media batch',
});

export const pgDetailMediaMissingTotal = new Counter({
  name: 'pg_detail_media_missing_total',
  help: 'Detail images omitted because mediaId was missing from batch response',
});

export const redisCacheBypassTotal = new Counter({
  name: 'redis_cache_bypass_total',
  help: 'Redis cache bypass events',
  labelNames: ['service'] as const,
});

@Injectable()
export class MetricsInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const start = process.hrtime.bigint();
    const request = context.switchToHttp().getRequest<FastifyRequest>();
    const method = request.method;
    const route = request.routeOptions?.url ?? request.url;

    return next.handle().pipe(
      tap({
        next: () => {
          const response = context.switchToHttp().getResponse<{ statusCode: number }>();
          this.record(start, method, route, response.statusCode);
        },
        error: (err: { status?: number }) => {
          const status = err?.status ?? 500;
          this.record(start, method, route, status);
        },
      }),
    );
  }

  private record(
    start: bigint,
    method: string,
    route: string,
    status: number,
  ): void {
    const durationNs = Number(process.hrtime.bigint() - start);
    const durationSec = durationNs / 1e9;
    httpRequestDuration
      .labels(method, route, String(status))
      .observe(durationSec);
  }
}
