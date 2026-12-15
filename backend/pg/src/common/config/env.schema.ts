import { z } from 'zod';

export const envSchema = z.object({
  PORT: z.coerce.number().int().positive().default(8084),
  DATABASE_URL: z.string().min(1),
  INTERNAL_SERVICE_KEY: z.string().min(1),
  MEDIA_SERVICE_URL: z.string().url().default('http://localhost:8083'),
  REDIS_URL: z.string().min(1).default('redis://localhost:6379'),
  SEARCH_CACHE_TTL_SEC: z.coerce.number().int().positive().default(300),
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
