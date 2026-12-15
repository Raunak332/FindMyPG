import { ServiceUnavailableException } from '@nestjs/common';
import { resetEnvCache } from '../../common/config/env.schema';
import { MockSmsProvider } from './mock.provider';
import { NoneSmsProvider } from './none.provider';
import { OtpSenderService } from './otp-sender.service';
import {
  GupshupSmsProvider,
  Msg91SmsProvider,
  TwilioSmsProvider,
} from './stub.providers';
import { TestNumbersService } from './test-numbers.service';
import type { WhatsAppCloudOtpProvider } from './whatsapp-cloud.provider';

describe('OtpSenderService with SMS_PROVIDER=none and test numbers', () => {
  const savedEnv = process.env;
  let sender: OtpSenderService;

  beforeEach(() => {
    process.env = {
      ...savedEnv,
      DATABASE_URL: 'postgresql://x@localhost/x',
      INTERNAL_SERVICE_KEY: 'k',
      JWT_SECRET: 'j'.repeat(32),
      OTP_HMAC_SECRET: 'o'.repeat(32),
      NODE_ENV: 'test',
      SMS_PROVIDER: 'none',
      OTP_TEST_NUMBERS: '9876543210:482913',
    };
    resetEnvCache();
    sender = new OtpSenderService(
      new MockSmsProvider(),
      {} as WhatsAppCloudOtpProvider,
      new GupshupSmsProvider(),
      new Msg91SmsProvider(),
      new TwilioSmsProvider(),
      new NoneSmsProvider(),
      new TestNumbersService(),
    );
  });

  afterEach(() => {
    process.env = savedEnv;
    resetEnvCache();
  });

  it('issues the fixed code to a test number and sends nothing', async () => {
    expect(sender.codeFor('+919876543210', () => '000000')).toBe('482913');
    await expect(sender.sendOtp('+919876543210', '482913')).resolves.toBeUndefined();
  });

  it('issues a random code to other numbers and refuses to deliver it', async () => {
    expect(sender.codeFor('+919123456780', () => '765432')).toBe('765432');
    await expect(sender.sendOtp('+919123456780', '765432')).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
  });
});
