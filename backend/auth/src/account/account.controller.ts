import {
  Controller,
  Delete,
  HttpCode,
  HttpStatus,
  Req,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { REQUEST_ID_HEADER } from '../common/constants';
import type { AuthenticatedRequest } from '../proxy/jwt-auth.guard';
import { AccountService } from './account.service';

/**
 * Handled by Auth itself (not proxied): deletion spans Auth and User data.
 * Fastify matches this static route ahead of the proxy's `v1/users/*` wildcard.
 */
@ApiTags('account')
@Controller('v1/users')
export class AccountController {
  constructor(private readonly accountService: AccountService) {}

  @Delete('me')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Permanently delete own account',
    description:
      'Deletes the profile (and unlinks its photo), the login record and every session, and revokes outstanding access tokens. The phone number can then sign up again as a new account. Admin accounts get 403 ADMIN_ACCOUNT_DELETION_FORBIDDEN.',
  })
  @ApiResponse({ status: 204, description: 'Account deleted' })
  @ApiResponse({ status: 403, description: 'Admin accounts cannot self-delete' })
  @ApiResponse({ status: 503, description: 'User Service unavailable; nothing in Auth was changed, safe to retry' })
  async deleteMe(@Req() req: AuthenticatedRequest): Promise<void> {
    const requestId = req.headers[REQUEST_ID_HEADER];
    await this.accountService.deleteAccount(
      { userId: req.user.userId, jti: req.user.jti, exp: req.user.exp },
      typeof requestId === 'string' ? requestId : undefined,
    );
  }
}
