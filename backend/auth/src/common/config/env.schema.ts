import { z } from 'zod';
import { parseTestNumbers } from './test-numbers';

/** Treats `FOO=` (empty, as in .env.example) the same as unset. */
const optional = <T extends z.ZodTypeAny>(schema: T) =>
  z.preprocess((v) => (v === '' ? undefined : v), schema.optional());

export const envSchema = z.object({
  PORT: z.coerce.number().int().positive().default(8080),
  DATABASE_URL: z.string().min(1),
  DATABASE_URL_DIRECT: z.string().min(1).optional(),
  REDIS_URL: z.string().min(1).default('redis://localhost:6379'),
  INTERNAL_SERVICE_KEY: z.string().min(1),
  JWT_SECRET: z.string().min(32),
  OTP_HMAC_SECRET: z.string().min(32),
  /** Signs owner-dashboard tokens. Falls back to JWT_SECRET; set it separately in prod. */
  OWNER_JWT_SECRET: z.string().min(32).optional(),
  USER_SERVICE_URL: z.string().url().default('http://localhost:8082'),
  MEDIA_SERVICE_URL: z.string().url().default('http://localhost:8083'),
  PG_SERVICE_URL: z.string().url().default('http://localhost:8084'),
  /**
   * How login OTPs are delivered. `whatsapp` = Meta WhatsApp Cloud API.
   * `none` = send nothing: only OTP_TEST_NUMBERS can log in (use while the
   * real provider is being set up).
   */
  SMS_PROVIDER: z
    .enum(['mock', 'none', 'whatsapp', 'gupshup', 'msg91', 'twilio'])
    .default('mock'),
  /**
   * Fixed login codes for specific numbers, e.g. `9876543210:482913,...`.
   * Nothing is sent to these numbers and the given code always works, so keep
   * the list short and the codes secret (testing, Play Store review account).
   */
  OTP_TEST_NUMBERS: optional(z.string()),
  /** Permanent System User token with whatsapp_business_messaging permission. */
  WHATSAPP_ACCESS_TOKEN: z.string().optional(),
  /** The sending number's Phone number ID (not the phone number itself). */
  WHATSAPP_PHONE_NUMBER_ID: z.string().optional(),
  /** Approved AUTHENTICATION template with a copy-code button. */
  WHATSAPP_OTP_TEMPLATE_NAME: z.string().min(1).default('login_otp'),
  WHATSAPP_OTP_TEMPLATE_LANGUAGE: z.string().min(1).default('en'),
  WHATSAPP_API_VERSION: z.string().regex(/^v\d+\.\d+$/).default('v25.0'),
  CAPTCHA_PROVIDER: z
    .enum(['mock', 'turnstile', 'recaptcha-v3'])
    .default('mock'),
  TURNSTILE_SECRET_KEY: z.string().optional(),
  /**
   * Hard caps on login messages sent, across all numbers (each one costs
   * money with WhatsApp/SMS). Past a cap, logins pause until the hour/day
   * (UTC) rolls over. Raise them deliberately as real usage grows.
   */
  SMS_HOURLY_CAP: z.coerce.number().int().positive().default(100),
  SMS_DAILY_CAP: z.coerce.number().int().positive().default(500),
  TRUST_PROXY_HOPS: z.coerce.number().int().min(0).default(0),
  /**
   * Comma-separated browser origins allowed to call the API (owner dashboard,
   * public website). Native apps send no Origin and are unaffected. Unset in
   * development = any origin; unset in production = no browser origins.
   */
  CORS_ORIGINS: optional(z.string()),
  /** Production only: /metrics requires header `x-metrics-token` with this value. */
  METRICS_TOKEN: optional(z.string().min(16)),
  /** Serve Swagger UI at /docs. Defaults to on outside production. */
  ENABLE_API_DOCS: optional(z.enum(['true', 'false'])).transform((v) =>
    v === undefined ? undefined : v === 'true',
  ),
  LOG_LEVEL: z
    .enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'])
    .default('info'),
  NODE_ENV: z
    .enum(['development', 'production', 'test'])
    .default('development'),
}).superRefine((env, ctx) => {
  const fail = (path: string, message: string) =>
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: [path], message });

  if (env.NODE_ENV === 'production') {
    // Mock providers log OTPs and accept a fixed CAPTCHA token: never in prod.
    if (env.SMS_PROVIDER === 'mock') {
      fail('SMS_PROVIDER', 'SMS_PROVIDER=mock is not allowed in production');
    }
    if (env.CAPTCHA_PROVIDER !== 'turnstile') {
      fail('CAPTCHA_PROVIDER', 'CAPTCHA_PROVIDER must be turnstile in production');
    }
    if (env.CAPTCHA_PROVIDER === 'turnstile' && !env.TURNSTILE_SECRET_KEY) {
      fail('TURNSTILE_SECRET_KEY', 'TURNSTILE_SECRET_KEY is required in production');
    }
    if (!env.OWNER_JWT_SECRET || env.OWNER_JWT_SECRET === env.JWT_SECRET) {
      fail('OWNER_JWT_SECRET', 'OWNER_JWT_SECRET must be set and differ from JWT_SECRET in production');
    }
    if (env.INTERNAL_SERVICE_KEY.length < 32) {
      fail('INTERNAL_SERVICE_KEY', 'INTERNAL_SERVICE_KEY must be at least 32 characters in production');
    }
  }

  if (env.OTP_TEST_NUMBERS) {
    try {
      parseTestNumbers(env.OTP_TEST_NUMBERS);
    } catch (error) {
      fail('OTP_TEST_NUMBERS', (error as Error).message);
    }
  }

  if (env.SMS_PROVIDER !== 'whatsapp') return;
  for (const key of ['WHATSAPP_ACCESS_TOKEN', 'WHATSAPP_PHONE_NUMBER_ID'] as const) {
    if (!env[key]) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: [key],
        message: `${key} is required when SMS_PROVIDER=whatsapp`,
      });
    }
  }
});

export type Env = z.infer<typeof envSchema>;

let cachedEnv: Env | null = null;

export function getEnv(): Env {
  if (!cachedEnv) {
    cachedEnv = envSchema.parse(process.env);
  }
  return cachedEnv;
}

export function resetEnvCache(): void {
  cachedEnv = null;
}
