import { envSchema } from './env.schema';

const BASE = {
  DATABASE_URL: 'postgresql://x@localhost/x',
  INTERNAL_SERVICE_KEY: 'k',
  JWT_SECRET: 'j'.repeat(32),
  OTP_HMAC_SECRET: 'o'.repeat(32),
};

describe('envSchema WhatsApp settings', () => {
  it('requires the token and phone number ID when SMS_PROVIDER=whatsapp', () => {
    const result = envSchema.safeParse({ ...BASE, SMS_PROVIDER: 'whatsapp' });
    expect(result.success).toBe(false);
  });

  it('accepts empty WhatsApp vars when another provider is used', () => {
    const result = envSchema.safeParse({
      ...BASE,
      SMS_PROVIDER: 'mock',
      WHATSAPP_ACCESS_TOKEN: '',
      WHATSAPP_PHONE_NUMBER_ID: '',
    });
    expect(result.success).toBe(true);
  });
});
