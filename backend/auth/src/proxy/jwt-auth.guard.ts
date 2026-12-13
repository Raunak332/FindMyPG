import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { FastifyRequest } from 'fastify';
import { getClientIp } from '../common/client-ip';
import { AUTHORIZATION_HEADER } from '../common/constants';
import { ErrorCode } from '../common/error-codes';
import { IS_PUBLIC_KEY } from '../common/public.decorator';
import { RedisService } from '../redis/redis.module';
import { AuthJwtService } from '../auth/jwt.service';

export interface AuthUser {
  userId: string;
  role: 'ADMIN' | 'CUSTOMER';
  jti: string;
  exp: number;
}

export interface AuthenticatedRequest extends FastifyRequest {
  user: AuthUser;
}

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly jwt: AuthJwtService,
    private readonly redis: RedisService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) {
      return true;
    }

    const request = context.switchToHttp().getRequest<FastifyRequest>();
    const path = request.url.split('?')[0] ?? '';

    if (this.isJwtExempt(path)) {
      return true;
    }

    if (path.startsWith('/health') || path === '/metrics') {
      return true;
    }

    const authHeader = request.headers[AUTHORIZATION_HEADER];
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new UnauthorizedException({
        code: ErrorCode.UNAUTHORIZED,
        message: 'Missing or invalid authorization token',
      });
    }

    const token = authHeader.slice(7);
    let payload;
    try {
      payload = this.jwt.verifyAccessToken(token);
    } catch {
      throw new UnauthorizedException({
        code: ErrorCode.UNAUTHORIZED,
        message: 'Invalid or expired token',
      });
    }

    if (await this.redis.isAccessRevoked(payload.jti, payload.userId)) {
      throw new UnauthorizedException({
        code: ErrorCode.UNAUTHORIZED,
        message: 'Token has been revoked',
      });
    }

    const clientIp = getClientIp(request);
    await this.redis.checkApiRateLimit(clientIp, payload.userId);

    (request as AuthenticatedRequest).user = payload;
    return true;
  }

  private isJwtExempt(path: string): boolean {
    return (
      path === '/v1/auth/otp/send' ||
      path === '/v1/auth/otp/verify' ||
      path === '/v1/auth/refresh'
    );
  }
}
