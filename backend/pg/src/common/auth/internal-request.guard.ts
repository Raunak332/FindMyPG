import { BadRequestException, CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { FastifyRequest } from 'fastify';
import { getEnv } from '../config/env.schema';
import { ErrorCode } from '../error-codes';
import {
  INTERNAL_SERVICE_KEY_HEADER,
  USER_ID_HEADER,
  USER_ROLE_HEADER,
} from '../constants';
import { IS_PUBLIC_KEY } from './public.decorator';
import { safeEqual } from '../safe-equal';
import type { AuthenticatedUser } from './current-user.decorator';

export interface RequestWithUser extends FastifyRequest {
  user?: AuthenticatedUser | null;
}

@Injectable()
export class InternalRequestGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<RequestWithUser>();
    const path = request.url.split('?')[0] ?? request.url;

    const skipInternalKey =
      path === '/health' ||
      path.startsWith('/health/') ||
      path === '/metrics';

    if (!skipInternalKey) {
      const internalKey = request.headers[INTERNAL_SERVICE_KEY_HEADER];

      if (!safeEqual(internalKey, getEnv().INTERNAL_SERVICE_KEY)) {
        throw new UnauthorizedException({
          code: ErrorCode.UNAUTHORIZED,
          message: 'Invalid or missing internal service key',
        });
      }
    }

    const userId = request.headers[USER_ID_HEADER];
    const role = request.headers[USER_ROLE_HEADER];

    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    if (!skipInternalKey && !isPublic && (!userId || !role)) {
      throw new UnauthorizedException({
        code: ErrorCode.UNAUTHORIZED,
        message: 'Missing identity headers',
      });
    }

    if (userId && typeof userId !== 'string') {
      throw new BadRequestException({
        code: ErrorCode.VALIDATION_ERROR,
        message: 'Invalid X-User-Id header',
      });
    }

    request.user =
      userId && role
        ? {
            userId: String(userId),
            role: String(role) as AuthenticatedUser['role'],
          }
        : null;

    return true;
  }
}
