import { HttpService } from '@nestjs/axios';
import { Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { firstValueFrom } from 'rxjs';
import { getEnv } from '../common/config/env.schema';
import {
  INTERNAL_SERVICE_KEY_HEADER,
  REQUEST_ID_HEADER,
  USER_ID_HEADER,
  USER_ROLE_HEADER,
} from '../common/constants';
import { ErrorCode } from '../common/error-codes';

@Injectable()
export class UsersClient {
  private readonly logger = new Logger(UsersClient.name);
  private readonly baseUrl: string;
  private readonly internalKey: string;

  constructor(private readonly http: HttpService) {
    const env = getEnv();
    this.baseUrl = env.USER_SERVICE_URL.replace(/\/$/, '');
    this.internalKey = env.INTERNAL_SERVICE_KEY;
  }

  /** Returns true when User Service has a profile row for the authenticated user. */
  async hasCompleteProfile(
    userId: string,
    role: string,
    requestId?: string,
  ): Promise<boolean> {
    const headers: Record<string, string> = {
      [INTERNAL_SERVICE_KEY_HEADER]: this.internalKey,
      [USER_ID_HEADER]: userId,
      [USER_ROLE_HEADER]: role,
    };
    if (requestId) {
      headers[REQUEST_ID_HEADER] = requestId;
    }

    try {
      const response = await firstValueFrom(
        this.http.get(`${this.baseUrl}/v1/users/me`, {
          headers,
          validateStatus: () => true,
          timeout: 5000,
        }),
      );

      if (response.status === 200) {
        return true;
      }
      if (response.status === 404) {
        return false;
      }

      this.logger.warn(
        `Profile gate check unexpected status ${response.status} for user ${userId}`,
      );
      throw new ServiceUnavailableException({
        code: ErrorCode.SERVICE_UNAVAILABLE,
        message: 'Unable to verify profile status',
      });
    } catch (error) {
      if (error instanceof ServiceUnavailableException) {
        throw error;
      }
      this.logger.error(
        `Profile gate check failed: ${error instanceof Error ? error.message : String(error)}`,
      );
      throw new ServiceUnavailableException({
        code: ErrorCode.SERVICE_UNAVAILABLE,
        message: 'User service unavailable during profile check',
      });
    }
  }

  /**
   * Deletes the user's profile in User Service (account deletion). Idempotent
   * on the User side; any non-204 response is surfaced as 503 so the caller
   * can retry without having touched Auth data.
   */
  async deleteProfile(
    userId: string,
    role: string,
    requestId?: string,
  ): Promise<void> {
    const headers: Record<string, string> = {
      [INTERNAL_SERVICE_KEY_HEADER]: this.internalKey,
      [USER_ID_HEADER]: userId,
      [USER_ROLE_HEADER]: role,
    };
    if (requestId) {
      headers[REQUEST_ID_HEADER] = requestId;
    }

    let status: number;
    try {
      const response = await firstValueFrom(
        this.http.delete(`${this.baseUrl}/internal/v1/users/me`, {
          headers,
          validateStatus: () => true,
          timeout: 10000,
        }),
      );
      status = response.status;
    } catch (error) {
      this.logger.error(
        `Profile deletion failed: ${error instanceof Error ? error.message : String(error)}`,
      );
      throw new ServiceUnavailableException({
        code: ErrorCode.SERVICE_UNAVAILABLE,
        message: 'User service unavailable during account deletion',
      });
    }

    if (status !== 204 && status !== 200) {
      this.logger.warn(
        `Profile deletion unexpected status ${status} for user ${userId}`,
      );
      throw new ServiceUnavailableException({
        code: ErrorCode.SERVICE_UNAVAILABLE,
        message: 'Unable to delete profile',
      });
    }
  }
}
