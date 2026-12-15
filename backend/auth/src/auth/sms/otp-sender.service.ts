import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { KILL_SWITCH } from '../../common/constants';
import { ErrorCode } from '../../common/error-codes';
import { RedisService } from '../../redis/redis.module';
import { getEnv } from '../../common/config/env.schema';
import { MockSmsProvider } from './mock.provider';
import { NoneSmsProvider } from './none.provider';
import type { SmsProvider } from './sms-provider.interface';
import {
  GupshupSmsProvider,
  Msg91SmsProvider,
  TwilioSmsProvider,
} from './stub.providers';
import { TestNumbersService } from './test-numbers.service';
import { WhatsAppCloudOtpProvider } from './whatsapp-cloud.provider';

/**
 * The one place that picks how OTPs are delivered, from SMS_PROVIDER.
 * Customer and owner login both send through this, so adding a provider
 * (e.g. MSG91 SMS) means implementing SmsProvider and adding one case here.
 * Numbers in OTP_TEST_NUMBERS are never sent anything.
 *
 * Spending guards live here so no caller can skip them: every real message
 * first passes the `otp` kill switch and reserves one unit of the hourly and
 * daily message budget (SMS_HOURLY_CAP / SMS_DAILY_CAP). Test numbers cost
 * nothing and bypass both, so the admin can still log in during a lockdown.
 */
@Injectable()
export class OtpSenderService implements SmsProvider {
  private readonly provider: SmsProvider;

  constructor(
    mock: MockSmsProvider,
    whatsapp: WhatsAppCloudOtpProvider,
    gupshup: GupshupSmsProvider,
    msg91: Msg91SmsProvider,
    twilio: TwilioSmsProvider,
    none: NoneSmsProvider,
    private readonly testNumbers: TestNumbersService,
    private readonly redis: RedisService,
  ) {
    switch (getEnv().SMS_PROVIDER) {
      case 'none':
        this.provider = none;
        break;
      case 'whatsapp':
        this.provider = whatsapp;
        break;
      case 'gupshup':
        this.provider = gupshup;
        break;
      case 'msg91':
        this.provider = msg91;
        break;
      case 'twilio':
        this.provider = twilio;
        break;
      default:
        this.provider = mock;
    }
  }

  /** The code to issue: fixed for test numbers, random otherwise. */
  codeFor(phoneNumber: string, randomCode: () => string): string {
    return this.testNumbers.fixedCodeFor(phoneNumber) ?? randomCode();
  }

  async sendOtp(phoneNumber: string, otp: string): Promise<void> {
    if (this.testNumbers.fixedCodeFor(phoneNumber) !== undefined) return;
    if (await this.redis.isKillSwitchOn(KILL_SWITCH.OTP)) {
      throw new ServiceUnavailableException({
        code: ErrorCode.SMS_TEMPORARILY_UNAVAILABLE,
        message: 'SMS temporarily unavailable',
      });
    }
    await this.redis.reserveSmsBudget();
    return this.provider.sendOtp(phoneNumber, otp);
  }
}
