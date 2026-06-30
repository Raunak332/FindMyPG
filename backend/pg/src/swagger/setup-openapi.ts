import { INestApplication } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { PgModule } from '../pg/pg.module';
import { ReferenceModule } from '../reference/reference.module';

export function setupOpenApi(app: INestApplication): void {
  const config = new DocumentBuilder()
    .setTitle('FindMyPG PG API')
    .setDescription('PG listing and reference endpoints (internal service spec)')
    .setVersion('1.0')
    .addBearerAuth()
    .build();

  const document = SwaggerModule.createDocument(app, config, {
    include: [PgModule, ReferenceModule],
  });
  document.openapi = '3.1.0';

  SwaggerModule.setup('docs-json', app, document, {
    jsonDocumentUrl: 'docs-json',
    swaggerUiEnabled: false,
  });
}
