import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import {
  FastifyAdapter,
  NestFastifyApplication,
} from '@nestjs/platform-fastify';
import cors from '@fastify/cors';
import multipart from '@fastify/multipart';
import { Logger } from 'nestjs-pino';
import { AppModule } from './app.module';
import { HttpExceptionFilter } from './common/http-exception.filter';
import { getEnv } from './common/config/env.schema';
import { MAX_FILE_SIZE_BYTES } from './common/constants';
import { setupSwagger } from './openapi/setup-swagger';

async function bootstrap(): Promise<void> {
  const env = getEnv();

  const app = await NestFactory.create<NestFastifyApplication>(
    AppModule,
    new FastifyAdapter({
      bodyLimit: MAX_FILE_SIZE_BYTES,
      trustProxy: env.TRUST_PROXY_HOPS > 0 ? env.TRUST_PROXY_HOPS : false,
    }),
    { bufferLogs: true },
  );

  await app.register(cors, {
    origin: corsOrigins(env.CORS_ORIGINS, env.NODE_ENV),
    // The API uses bearer tokens, never cookies.
    credentials: false,
  });

  const fastify = app.getHttpAdapter().getInstance();
  fastify.addHook('onSend', (request, reply, _payload, done) => {
    reply.header('X-Content-Type-Options', 'nosniff');
    reply.header('X-Frame-Options', 'DENY');
    reply.header('Referrer-Policy', 'no-referrer');
    if (env.NODE_ENV === 'production') {
      reply.header('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    }
    // Tokens and OTP responses must never be cached by proxies or browsers.
    if (request.url.startsWith('/v1/auth') || request.url.startsWith('/v1/owner-auth')) {
      reply.header('Cache-Control', 'no-store');
    }
    done();
  });

  await app.register(multipart, {
    limits: { fileSize: MAX_FILE_SIZE_BYTES },
  });

  app.useLogger(app.get(Logger));
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      forbidNonWhitelisted: true,
      transformOptions: { enableImplicitConversion: true },
    }),
  );
  app.useGlobalFilters(new HttpExceptionFilter());

  await app.init();
  if (env.ENABLE_API_DOCS ?? env.NODE_ENV !== 'production') {
    await setupSwagger(app);
  }

  await app.listen(env.PORT, '0.0.0.0');
}

/** Exact-match allowlist from CORS_ORIGINS; see env.schema.ts. */
function corsOrigins(
  raw: string | undefined,
  nodeEnv: string,
): string[] | boolean {
  const list = (raw ?? '')
    .split(',')
    .map((o) => o.trim().replace(/\/$/, ''))
    .filter(Boolean);
  if (list.length > 0) {
    return list;
  }
  return nodeEnv !== 'production';
}

void bootstrap();
