import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import {
  FastifyAdapter,
  NestFastifyApplication,
} from '@nestjs/platform-fastify';
import multipart from '@fastify/multipart';
import { Logger } from 'nestjs-pino';
import { AppModule } from './app.module';
import { HttpExceptionFilter } from './common/http-exception.filter';
import { getEnv } from './common/config/env.schema';
import { MAX_FILE_SIZE_BYTES } from './common/constants';
import { setupOpenApi } from './swagger/setup-openapi';

async function bootstrap(): Promise<void> {
  const env = getEnv();

  const app = await NestFactory.create<NestFastifyApplication>(
    AppModule,
    new FastifyAdapter({ bodyLimit: MAX_FILE_SIZE_BYTES }),
    { bufferLogs: true },
  );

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
  setupOpenApi(app);

  await app.listen(env.PORT, '0.0.0.0');
}

void bootstrap();
