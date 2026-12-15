import { z } from 'zod';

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
  /** How login OTPs are delivered. `whatsapp` = Meta WhatsApp Cloud API. */
  SMS_PROVIDER: z
    .enum(['mock', 'whatsapp', 'gupshup', 'msg91', 'twilio'])
    .default('mock'),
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
  SMS_HOURLY_CAP: z.coerce.number().int().positive().default(2000),
  SMS_DAILY_CAP: z.coerce.number().int().positive().default(20000),
  TRUST_PROXY_HOPS: z.coerce.number().int().min(0).default(0),
  LOG_LEVEL: z
    .enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'])
    .default('info'),
  NODE_ENV: z
    .enum(['development', 'production', 'test'])
    .default('development'),
}).superRefine((env, ctx) => {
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
