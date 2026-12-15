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
import type { RedisService } from '../../redis/redis.module';

function fakeRedis(overrides: Partial<Record<'killed' | 'budgetFull', boolean>> = {}) {
  const calls = { reserve: 0 };
  const redis = {
    isKillSwitchOn: async () => overrides.killed ?? false,
    reserveSmsBudget: async () => {
      calls.reserve += 1;
      if (overrides.budgetFull) {
        throw new ServiceUnavailableException({ code: 'SMS_TEMPORARILY_UNAVAILABLE' });
      }
    },
  } as unknown as RedisService;
  return { redis, calls };
}

function buildSender(redis: RedisService, mock = new MockSmsProvider()) {
  return new OtpSenderService(
    mock,
    {} as WhatsAppCloudOtpProvider,
    new GupshupSmsProvider(),
    new Msg91SmsProvider(),
    new TwilioSmsProvider(),
    new NoneSmsProvider(),
    new TestNumbersService(),
    redis,
  );
}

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
    sender = buildSender(fakeRedis().redis);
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

describe('OtpSenderService spending guards', () => {
  const savedEnv = process.env;

  beforeEach(() => {
    process.env = {
      ...savedEnv,
      DATABASE_URL: 'postgresql://x@localhost/x',
      INTERNAL_SERVICE_KEY: 'k',
      JWT_SECRET: 'j'.repeat(32),
      OTP_HMAC_SECRET: 'o'.repeat(32),
      NODE_ENV: 'test',
      SMS_PROVIDER: 'mock',
      OTP_TEST_NUMBERS: '9876543210:482913',
    };
    resetEnvCache();
  });

  afterEach(() => {
    process.env = savedEnv;
    resetEnvCache();
  });

  it('reserves budget before each real message', async () => {
    const { redis, calls } = fakeRedis();
    const mock = new MockSmsProvider();
    const send = jest.spyOn(mock, 'sendOtp');
    await buildSender(redis, mock).sendOtp('+919123456780', '765432');
    expect(calls.reserve).toBe(1);
    expect(send).toHaveBeenCalledTimes(1);
  });

  it('sends nothing when the budget is used up', async () => {
    const { redis } = fakeRedis({ budgetFull: true });
    const mock = new MockSmsProvider();
    const send = jest.spyOn(mock, 'sendOtp');
    await expect(buildSender(redis, mock).sendOtp('+919123456780', '1')).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
    expect(send).not.toHaveBeenCalled();
  });

  it('sends nothing when the otp kill switch is on, but test numbers still work', async () => {
    const { redis, calls } = fakeRedis({ killed: true });
    const mock = new MockSmsProvider();
    const send = jest.spyOn(mock, 'sendOtp');
    const sender = buildSender(redis, mock);
    await expect(sender.sendOtp('+919123456780', '1')).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
    await expect(sender.sendOtp('+919876543210', '482913')).resolves.toBeUndefined();
    expect(send).not.toHaveBeenCalled();
    expect(calls.reserve).toBe(0);
  });
});
