import { Injectable } from '@nestjs/common';
import { getEnv } from '../../common/config/env.schema';
import { MockSmsProvider } from './mock.provider';
import type { SmsProvider } from './sms-provider.interface';
import {
  GupshupSmsProvider,
  Msg91SmsProvider,
  TwilioSmsProvider,
} from './stub.providers';
import { WhatsAppCloudOtpProvider } from './whatsapp-cloud.provider';

/**
 * The one place that picks how OTPs are delivered, from SMS_PROVIDER.
 * Customer and owner login both send through this, so adding a provider
 * (e.g. MSG91 SMS) means implementing SmsProvider and adding one case here.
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
  ) {
    switch (getEnv().SMS_PROVIDER) {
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

  sendOtp(phoneNumber: string, otp: string): Promise<void> {
    return this.provider.sendOtp(phoneNumber, otp);
  }
}
