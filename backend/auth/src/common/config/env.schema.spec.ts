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

describe('envSchema production guards', () => {
  const PROD = {
    ...BASE,
    NODE_ENV: 'production',
    INTERNAL_SERVICE_KEY: 'i'.repeat(32),
    OWNER_JWT_SECRET: 'w'.repeat(32),
    SMS_PROVIDER: 'whatsapp',
    WHATSAPP_ACCESS_TOKEN: 't',
    WHATSAPP_PHONE_NUMBER_ID: '1',
    CAPTCHA_PROVIDER: 'turnstile',
    TURNSTILE_SECRET_KEY: 's',
  };

  it('accepts a complete production config', () => {
    expect(envSchema.safeParse(PROD).success).toBe(true);
  });

  it.each([
    ['mock SMS', { SMS_PROVIDER: 'mock' }],
    ['mock CAPTCHA', { CAPTCHA_PROVIDER: 'mock' }],
    ['unimplemented reCAPTCHA', { CAPTCHA_PROVIDER: 'recaptcha-v3' }],
    ['missing Turnstile secret', { TURNSTILE_SECRET_KEY: undefined }],
    ['missing owner secret', { OWNER_JWT_SECRET: undefined }],
    ['owner secret equal to JWT secret', { OWNER_JWT_SECRET: 'j'.repeat(32) }],
    ['short internal key', { INTERNAL_SERVICE_KEY: 'short' }],
  ])('rejects %s', (_name, override) => {
    expect(envSchema.safeParse({ ...PROD, ...override }).success).toBe(false);
  });
});
