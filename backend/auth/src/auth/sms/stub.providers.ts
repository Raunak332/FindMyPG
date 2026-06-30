import { Injectable, Logger } from '@nestjs/common';
import { ServiceUnavailableException } from '@nestjs/common';
import { ErrorCode } from '../../common/error-codes';

@Injectable()
export class GupshupSmsProvider {
  private readonly logger = new Logger(GupshupSmsProvider.name);

  async sendOtp(_phoneNumber: string, _otp: string): Promise<void> {
    this.logger.error('Gupshup SMS provider not configured for V1');
    throw new ServiceUnavailableException({
      code: ErrorCode.SMS_PROVIDER_UNAVAILABLE,
      message: 'SMS provider unavailable',
    });
  }
}

@Injectable()
export class Msg91SmsProvider {
  private readonly logger = new Logger(Msg91SmsProvider.name);

  async sendOtp(_phoneNumber: string, _otp: string): Promise<void> {
    this.logger.error('MSG91 SMS provider not configured for V1');
    throw new ServiceUnavailableException({
      code: ErrorCode.SMS_PROVIDER_UNAVAILABLE,
      message: 'SMS provider unavailable',
    });
  }
}

@Injectable()
export class TwilioSmsProvider {
  private readonly logger = new Logger(TwilioSmsProvider.name);

  async sendOtp(_phoneNumber: string, _otp: string): Promise<void> {
    this.logger.error('Twilio SMS provider not configured for V1');
    throw new ServiceUnavailableException({
      code: ErrorCode.SMS_PROVIDER_UNAVAILABLE,
      message: 'SMS provider unavailable',
    });
  }
}
