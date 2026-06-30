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

export const otpSendTotal = new Counter({
  name: 'otp_send_total',
  help: 'OTP send attempts',
  labelNames: ['intent', 'sms_sent'] as const,
});

export const captchaVerifyTotal = new Counter({
  name: 'captcha_verify_total',
  help: 'CAPTCHA verification results',
  labelNames: ['result'] as const,
});

export const smsGlobalBudgetBlockedTotal = new Counter({
  name: 'sms_global_budget_blocked_total',
  help: 'SMS sends blocked by global budget cap',
});

export const redisOperationErrorsTotal = new Counter({
  name: 'redis_operation_errors_total',
  help: 'Redis operation failures',
  labelNames: ['feature', 'operation'] as const,
});

export const adminAuditWriteFailuresTotal = new Counter({
  name: 'admin_audit_write_failures_total',
  help: 'Admin audit insert failures after downstream success',
  labelNames: ['action'] as const,
});

export const adminAuditWritesTotal = new Counter({
  name: 'admin_audit_writes_total',
  help: 'Successful admin audit writes',
  labelNames: ['action'] as const,
});

export const refreshTokenReuseDetectedTotal = new Counter({
  name: 'refresh_token_reuse_detected_total',
  help: 'Refresh token reuse detected events',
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
