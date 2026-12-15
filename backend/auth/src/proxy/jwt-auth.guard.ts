import {
  BadRequestException,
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
import { AuthJwtService, type VerifiedAccessToken } from '../auth/jwt.service';
import { PrismaService } from '../prisma/prisma.module';

/**
 * Per-IP limits for unauthenticated auth endpoints. OTP send has its own
 * phone + IP limits in AuthService; these cap guessing and refresh abuse.
 */
const PUBLIC_AUTH_LIMITS: Record<string, { bucket: string; perMin: number }> = {
  '/v1/auth/otp/verify': { bucket: 'otp-verify', perMin: 20 },
  '/v1/auth/refresh': { bucket: 'refresh', perMin: 30 },
  '/v1/owner-auth/otp/verify': { bucket: 'otp-verify', perMin: 20 },
  '/v1/owner-auth/refresh': { bucket: 'refresh', perMin: 30 },
};

/** True for plain paths: no percent-encoding, dot segments or empty segments. */
export function isCanonicalPath(path: string): boolean {
  if (!path.startsWith('/') || /[%\\]/.test(path) || path.includes('//')) {
    return false;
  }
  return !path.split('/').some((seg) => seg === '.' || seg === '..');
}

/** Which kind of access token a path accepts. */
export type TokenScope = 'owner' | 'customer' | 'either';

/**
 * Owner-dashboard paths take only owner-audience tokens; every other path
 * takes only customer/admin tokens. The one shared route is photo upload,
 * which owners need for listing photos.
 */
export function tokenScopeFor(method: string, path: string): TokenScope {
  if (
    path === '/v1/owner' ||
    path.startsWith('/v1/owner/') ||
    path.startsWith('/v1/owner-auth/')
  ) {
    return 'owner';
  }
  if (method === 'POST' && path === '/v1/media/upload') {
    return 'either';
  }
  return 'customer';
}

export interface AuthUser {
  userId: string;
  role: 'ADMIN' | 'CUSTOMER' | 'OWNER';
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
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<FastifyRequest>();
    const path = request.url.split('?')[0] ?? '';

    // Route checks below compare raw path prefixes. Refuse paths that a
    // downstream router would read differently (`%61dmin`, `/../`, `//`).
    if (!isCanonicalPath(path)) {
      throw new BadRequestException({
        code: ErrorCode.VALIDATION_ERROR,
        message: 'Malformed request path',
      });
    }

    const publicLimit = PUBLIC_AUTH_LIMITS[path];
    if (publicLimit) {
      await this.redis.checkPublicAuthRateLimit(
        publicLimit.bucket,
        getClientIp(request),
        publicLimit.perMin,
      );
    }

    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) {
      return true;
    }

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
    const scope = tokenScopeFor(request.method, path);
    const payload = this.verify(token, scope);
    if (!payload) {
      throw new UnauthorizedException({
        code: ErrorCode.UNAUTHORIZED,
        message: 'Invalid or expired token',
      });
    }

    if (payload.role === 'OWNER') {
      // Deactivation by the admin takes effect on the very next request.
      const owner = await this.prisma.ownerAccount.findUnique({
        where: { ownerId: payload.userId },
        select: { isActive: true },
      });
      if (!owner?.isActive) {
        throw new UnauthorizedException({
          code: ErrorCode.OWNER_INACTIVE,
          message: 'Owner access has been removed',
        });
      }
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

  private verify(token: string, scope: TokenScope): VerifiedAccessToken | null {
    const attempts =
      scope === 'owner'
        ? [() => this.jwt.verifyOwnerAccessToken(token)]
        : scope === 'customer'
          ? [() => this.jwt.verifyAccessToken(token)]
          : [
              () => this.jwt.verifyAccessToken(token),
              () => this.jwt.verifyOwnerAccessToken(token),
            ];
    for (const attempt of attempts) {
      try {
        return attempt();
      } catch {
        // try the next accepted token kind
      }
    }
    return null;
  }

  private isJwtExempt(path: string): boolean {
    return (
      path === '/v1/auth/otp/send' ||
      path === '/v1/auth/otp/verify' ||
      path === '/v1/auth/refresh'
    );
  }
}
