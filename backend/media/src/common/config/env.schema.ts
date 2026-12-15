import { z } from 'zod';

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
