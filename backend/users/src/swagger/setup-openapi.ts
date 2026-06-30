import { INestApplication } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { UsersModule } from '../users/users.module';

export function setupOpenApi(app: INestApplication): void {
  const config = new DocumentBuilder()
    .setTitle('FindMyPG User API')
    .setDescription('User profile endpoints (internal service spec)')
    .setVersion('1.0')
    .addBearerAuth()
    .build();

  const document = SwaggerModule.createDocument(app, config, {
    include: [UsersModule],
  });
  document.openapi = '3.1.0';

  SwaggerModule.setup('docs-json', app, document, {
    jsonDocumentUrl: 'docs-json',
    swaggerUiEnabled: false,
  });
}
