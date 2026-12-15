import { z } from 'zod';

const MB = 1024 * 1024;
const GB = 1024 * MB;

export const envSchema = z.object({
  PORT: z.coerce.number().int().positive().default(8083),
  DATABASE_URL: z.string().min(1),
  INTERNAL_SERVICE_KEY: z.string().min(1),
  S3_ENDPOINT: z.string().url(),
  S3_REGION: z.string().min(1).default('us-east-1'),
  S3_ACCESS_KEY_ID: z.string().min(1),
  S3_SECRET_ACCESS_KEY: z.string().min(1),
  S3_FORCE_PATH_STYLE: z
    .enum(['true', 'false'])
    .default('true')
    .transform((v) => v === 'true'),
  MEDIA_BUCKET: z.string().min(1),
  MEDIA_PUBLIC_BASE_URL: z.string().url(),
  // ─── Spending guards (Cloudflare R2 bills past its free tier) ────────────
  /** Kill switch: `false` refuses every upload with 503. */
  MEDIA_UPLOADS_ENABLED: z
    .enum(['true', 'false'])
    .default('true')
    .transform((v) => v === 'true'),
  /** Per user (admins exempt), rolling 24 hours. */
  MEDIA_USER_DAILY_UPLOADS: z.coerce.number().int().positive().default(30),
  MEDIA_USER_DAILY_BYTES: z.coerce.number().int().positive().default(150 * MB),
  /** Everyone together, rolling 24 hours. */
  MEDIA_GLOBAL_DAILY_UPLOADS: z.coerce.number().int().positive().default(1000),
  MEDIA_GLOBAL_DAILY_BYTES: z.coerce.number().int().positive().default(2 * GB),
  /**
   * Total size of every stored file. R2 is free up to 10 GB per account; the
   * default leaves room for database backups in a second bucket.
   */
  MEDIA_STORAGE_CAP_BYTES: z.coerce.number().int().positive().default(8 * GB),
  LOG_LEVEL: z
    .enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'])
    .default('info'),
  NODE_ENV: z
    .enum(['development', 'production', 'test'])
    .default('development'),
}).superRefine((env, ctx) => {
  if (env.NODE_ENV === 'production' && env.INTERNAL_SERVICE_KEY.length < 32) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['INTERNAL_SERVICE_KEY'],
      message: 'INTERNAL_SERVICE_KEY must be at least 32 characters in production',
    });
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
