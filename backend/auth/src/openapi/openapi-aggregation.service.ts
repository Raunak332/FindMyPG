import { Injectable, Logger } from '@nestjs/common';
import axios from 'axios';
import type { OpenAPIObject } from '@nestjs/swagger/dist/interfaces/open-api-spec.interface';
import { getEnv } from '../common/config/env.schema';
import { INTERNAL_SERVICE_KEY_HEADER } from '../common/constants';
import {
  mergeOpenApiDocuments,
  type OpenApiFragment,
} from './merge-openapi';

const DOWNSTREAM_TARGETS = [
  { envKey: 'USER_SERVICE_URL' as const, prefix: 'users' },
  { envKey: 'MEDIA_SERVICE_URL' as const, prefix: 'media' },
  { envKey: 'PG_SERVICE_URL' as const, prefix: 'pg' },
];

@Injectable()
export class OpenApiAggregationService {
  private readonly logger = new Logger(OpenApiAggregationService.name);
  private cachedDocument: OpenAPIObject | null = null;

  async buildMergedDocument(base: OpenAPIObject): Promise<OpenAPIObject> {
    if (this.cachedDocument) {
      return this.cachedDocument;
    }

    const fragments = await this.fetchDownstreamSpecs();
    this.cachedDocument = mergeOpenApiDocuments(base, fragments);
    return this.cachedDocument;
  }

  private async fetchDownstreamSpecs(): Promise<OpenApiFragment[]> {
    const env = getEnv();
    const fragments: OpenApiFragment[] = [];

    for (const target of DOWNSTREAM_TARGETS) {
      const baseUrl = env[target.envKey].replace(/\/$/, '');
      try {
        const response = await axios.get<OpenAPIObject>(`${baseUrl}/docs-json`, {
          headers: {
            [INTERNAL_SERVICE_KEY_HEADER]: env.INTERNAL_SERVICE_KEY,
          },
          timeout: 5_000,
        });
        fragments.push({ prefix: target.prefix, doc: response.data });
        this.logger.log(`Merged OpenAPI fragment from ${target.prefix}`);
      } catch (error) {
        const message =
          error instanceof Error ? error.message : 'Unknown fetch error';
        this.logger.warn(
          `OpenAPI fetch failed for ${target.prefix} (${baseUrl}/docs-json): ${message}`,
        );
      }
    }

    return fragments;
  }
}
