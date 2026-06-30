import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ErrorCode } from '../error-codes';
import { USER_ROLE } from '../constants';
import type { RequestWithUser } from './internal-request.guard';
import { ROLES_KEY } from './roles.decorator';
import type { UserRole } from '../constants';

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const requiredRoles = this.reflector.getAllAndOverride<UserRole[]>(
      ROLES_KEY,
      [context.getHandler(), context.getClass()],
    );

    if (!requiredRoles || requiredRoles.length === 0) {
      return true;
    }

    const request = context.switchToHttp().getRequest<RequestWithUser>();
    const user = request.user;

    if (!user || !requiredRoles.includes(user.role)) {
      throw new ForbiddenException({
        code: ErrorCode.FORBIDDEN,
        message: 'Insufficient role',
      });
    }

    return true;
  }
}

export function assertOwnProfileOrAdmin(
  pathUserId: string,
  currentUser: { userId: string; role: UserRole },
): void {
  if (
    currentUser.role !== USER_ROLE.ADMIN &&
    pathUserId !== currentUser.userId
  ) {
    throw new ForbiddenException({
      code: ErrorCode.FORBIDDEN,
      message: 'Cannot access another user profile',
    });
  }
}
