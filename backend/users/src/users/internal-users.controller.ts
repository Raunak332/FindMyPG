import {
  Controller,
  Delete,
  Headers,
  HttpCode,
  HttpStatus,
  UseGuards,
} from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import {
  CurrentUser,
  type AuthenticatedUser,
} from '../common/auth/current-user.decorator';
import { RolesGuard } from '../common/auth/roles.guard';
import { REQUEST_ID_HEADER } from '../common/constants';
import { UsersService } from './users.service';

/**
 * Internal-only routes, called by the Auth Service over S2S. The Auth proxy
 * never forwards `/internal/*`, so clients cannot reach these directly.
 */
@ApiExcludeController()
@Controller('internal/v1/users')
@UseGuards(RolesGuard)
export class InternalUsersController {
  constructor(private readonly usersService: UsersService) {}

  /**
   * Deletes the caller's profile as part of account deletion
   * (`DELETE /v1/users/me` on the Auth Service). Idempotent: 204 when the
   * profile does not exist.
   */
  @Delete('me')
  @HttpCode(HttpStatus.NO_CONTENT)
  async deleteMe(
    @CurrentUser() currentUser: AuthenticatedUser,
    @Headers(REQUEST_ID_HEADER) requestId?: string,
  ): Promise<void> {
    await this.usersService.deleteProfile(currentUser.userId, requestId);
  }
}
