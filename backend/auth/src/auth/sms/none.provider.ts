import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { ErrorCode } from '../../common/error-codes';

/** SMS_PROVIDER=none: delivers nothing, so only OTP_TEST_NUMBERS can log in. */
@Injectable()
export class NoneSmsProvider {
  async sendOtp(_phoneNumber: string, _otp: string): Promise<void> {
    throw new ServiceUnavailableException({
      code: ErrorCode.SMS_PROVIDER_UNAVAILABLE,
      message: 'Login codes cannot be sent right now',
    });
  }
}
