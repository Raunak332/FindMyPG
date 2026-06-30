import { INestApplication } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { MediaModule } from '../media/media.module';

export function setupOpenApi(app: INestApplication): void {
  const config = new DocumentBuilder()
    .setTitle('FindMyPG Media API')
    .setDescription('Media upload endpoints (internal service spec)')
    .setVersion('1.0')
    .addBearerAuth()
    .build();

  const document = SwaggerModule.createDocument(app, config, {
    include: [MediaModule],
  });
  document.openapi = '3.1.0';

  SwaggerModule.setup('docs-json', app, document, {
    jsonDocumentUrl: 'docs-json',
    swaggerUiEnabled: false,
  });
}
