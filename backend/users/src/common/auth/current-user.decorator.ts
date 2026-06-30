import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import type { UserRole } from '../constants';
import type { RequestWithUser } from './internal-request.guard';

export interface AuthenticatedUser {
  userId: string;
  role: UserRole;
}

export const CurrentUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): AuthenticatedUser => {
    const request = ctx.switchToHttp().getRequest<RequestWithUser>();
    if (!request.user) {
      throw new Error('CurrentUser used without identity headers');
    }
    return request.user;
  },
);
