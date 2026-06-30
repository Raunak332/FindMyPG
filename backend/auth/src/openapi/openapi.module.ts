import { Module } from '@nestjs/common';
import { OpenApiAggregationService } from './openapi-aggregation.service';

@Module({
  providers: [OpenApiAggregationService],
  exports: [OpenApiAggregationService],
})
export class OpenApiModule {}
