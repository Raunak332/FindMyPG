import { HttpService } from '@nestjs/axios';
import {
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { isAxiosError } from 'axios';
import { firstValueFrom } from 'rxjs';
import { getEnv } from '../../common/config/env.schema';
import { ErrorCode } from '../../common/error-codes';
import type { SmsProvider } from './sms-provider.interface';

interface WhatsAppErrorBody {
  error?: { message?: string; code?: number; error_subcode?: number };
}

/**
 * Sends the OTP as a WhatsApp authentication template (copy-code button)
 * through Meta's WhatsApp Cloud API.
 *
 * The template must be an approved AUTHENTICATION template with a copy-code
 * button. Meta requires the code twice: once for the body {{1}} and once for
 * the button (which Meta stores as a URL button at index 0).
 */
@Injectable()
export class WhatsAppCloudOtpProvider implements SmsProvider {
  private readonly logger = new Logger(WhatsAppCloudOtpProvider.name);

  constructor(private readonly http: HttpService) {}

  async sendOtp(phoneNumber: string, otp: string): Promise<void> {
    const env = getEnv();
    const token = env.WHATSAPP_ACCESS_TOKEN;
    const phoneNumberId = env.WHATSAPP_PHONE_NUMBER_ID;
    if (!token || !phoneNumberId) {
      this.logger.error(
        'WhatsApp OTP provider selected but WHATSAPP_ACCESS_TOKEN / WHATSAPP_PHONE_NUMBER_ID are not set',
      );
      throw this.unavailable();
    }

    const url = `https://graph.facebook.com/${env.WHATSAPP_API_VERSION}/${phoneNumberId}/messages`;
    const body = {
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      // Cloud API wants digits only, with country code and no '+'.
      to: phoneNumber.replace(/^\+/, ''),
      type: 'template',
      template: {
        name: env.WHATSAPP_OTP_TEMPLATE_NAME,
        language: { code: env.WHATSAPP_OTP_TEMPLATE_LANGUAGE },
        components: [
          { type: 'body', parameters: [{ type: 'text', text: otp }] },
          {
            type: 'button',
            sub_type: 'url',
            index: '0',
            parameters: [{ type: 'text', text: otp }],
          },
        ],
      },
    };

    try {
      await firstValueFrom(
        this.http.post(url, body, {
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
          timeout: 8000,
        }),
      );
    } catch (error) {
      // Never log the OTP or the token; only Meta's error details.
      if (isAxiosError<WhatsAppErrorBody>(error)) {
        const metaError = error.response?.data?.error;
        this.logger.error(
          `WhatsApp OTP send failed: status=${error.response?.status ?? 'none'} code=${metaError?.code ?? 'n/a'} subcode=${metaError?.error_subcode ?? 'n/a'} message=${metaError?.message ?? error.message}`,
        );
      } else {
        this.logger.error(
          `WhatsApp OTP send failed: ${error instanceof Error ? error.message : String(error)}`,
        );
      }
      throw this.unavailable();
    }
  }

  private unavailable(): ServiceUnavailableException {
    return new ServiceUnavailableException({
      code: ErrorCode.SMS_PROVIDER_UNAVAILABLE,
      message: 'OTP provider unavailable',
    });
  }
}
