import { INestApplication } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { AuthModule } from '../auth/auth.module';
import { OpenApiAggregationService } from './openapi-aggregation.service';

export async function setupSwagger(app: INestApplication): Promise<void> {
  const config = new DocumentBuilder()
    .setTitle('FindMyPG API')
    .setDescription('All client-facing endpoints (auth + proxied routes)')
    .setVersion('1.0')
    .addBearerAuth()
    .build();

  const baseDocument = SwaggerModule.createDocument(app, config, {
    include: [AuthModule],
  });
  baseDocument.openapi = '3.1.0';

  const aggregation = app.get(OpenApiAggregationService);
  const document = await aggregation.buildMergedDocument(baseDocument);

  SwaggerModule.setup('docs', app, document, {
    jsonDocumentUrl: 'docs-json',
  });
}
