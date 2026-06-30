import { HttpService } from '@nestjs/axios';
import { Injectable, Logger } from '@nestjs/common';
import { firstValueFrom } from 'rxjs';
import { getEnv } from '../../common/config/env.schema';
import type {
  CaptchaProvider,
  CaptchaVerifyResult,
} from './captcha-provider.interface';

@Injectable()
export class TurnstileCaptchaProvider implements CaptchaProvider {
  private readonly logger = new Logger(TurnstileCaptchaProvider.name);
  private readonly secretKey: string;

  constructor(private readonly http: HttpService) {
    const env = getEnv();
    this.secretKey = env.TURNSTILE_SECRET_KEY ?? '';
  }

  async verify(
    token: string,
    remoteIp?: string,
  ): Promise<CaptchaVerifyResult> {
    if (!this.secretKey) {
      this.logger.error('TURNSTILE_SECRET_KEY not configured');
      return { success: false };
    }
    try {
      const params = new URLSearchParams({
        secret: this.secretKey,
        response: token,
      });
      if (remoteIp) {
        params.set('remoteip', remoteIp);
      }
      const response = await firstValueFrom(
        this.http.post<{ success: boolean }>(
          'https://challenges.cloudflare.com/turnstile/v0/siteverify',
          params.toString(),
          {
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            timeout: 5000,
          },
        ),
      );
      return { success: response.data.success === true };
    } catch (error) {
      this.logger.error(
        `Turnstile verify failed: ${error instanceof Error ? error.message : String(error)}`,
      );
      return { success: false };
    }
  }
}
