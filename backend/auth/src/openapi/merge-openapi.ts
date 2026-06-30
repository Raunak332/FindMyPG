import type {
  OpenAPIObject,
  SchemaObject,
} from '@nestjs/swagger/dist/interfaces/open-api-spec.interface';

export interface OpenApiFragment {
  prefix: string;
  doc: OpenAPIObject;
}

const EXCLUDED_PATH_PREFIXES = ['/internal', '/health', '/metrics'];

export function shouldIncludePath(path: string): boolean {
  if (EXCLUDED_PATH_PREFIXES.some((prefix) => path.startsWith(prefix))) {
    return false;
  }
  return true;
}

function mergeTags(
  base: OpenAPIObject['tags'],
  incoming: OpenAPIObject['tags'],
): OpenAPIObject['tags'] {
  const byName = new Map<string, NonNullable<OpenAPIObject['tags']>[number]>();
  for (const tag of base ?? []) {
    byName.set(tag.name, tag);
  }
  for (const tag of incoming ?? []) {
    if (!byName.has(tag.name)) {
      byName.set(tag.name, tag);
    }
  }
  return [...byName.values()];
}

function mergeSchemas(
  base: Record<string, SchemaObject>,
  incoming: Record<string, SchemaObject>,
): Record<string, SchemaObject> {
  return { ...base, ...incoming };
}

function prefixOperationIds(
  paths: OpenAPIObject['paths'],
  prefix: string,
): OpenAPIObject['paths'] {
  if (!paths) {
    return paths;
  }

  const result: OpenAPIObject['paths'] = {};
  for (const [path, pathItem] of Object.entries(paths)) {
    if (!pathItem) {
      continue;
    }
    const updated = { ...pathItem };
    for (const method of [
      'get',
      'post',
      'put',
      'patch',
      'delete',
      'options',
      'head',
    ] as const) {
      const operation = updated[method];
      if (operation && typeof operation === 'object') {
        updated[method] = {
          ...operation,
          operationId: operation.operationId
            ? `${prefix}_${operation.operationId}`
            : `${prefix}_${method}_${path.replace(/[^\w]+/g, '_')}`,
          security: [{ bearer: [] }],
        };
      }
    }
    result[path] = updated;
  }
  return result;
}

export function mergeOpenApiDocuments(
  base: OpenAPIObject,
  fragments: OpenApiFragment[],
): OpenAPIObject {
  const merged: OpenAPIObject = {
    ...base,
    paths: { ...(base.paths ?? {}) },
    components: {
      ...(base.components ?? {}),
      schemas: { ...(base.components?.schemas ?? {}) },
      securitySchemes: {
        ...(base.components?.securitySchemes ?? {}),
        bearer: base.components?.securitySchemes?.bearer ?? {
          type: 'http',
          scheme: 'bearer',
          bearerFormat: 'JWT',
        },
      },
    },
    tags: base.tags ?? [],
  };

  for (const fragment of fragments) {
    const filteredPaths: OpenAPIObject['paths'] = {};
    for (const [path, pathItem] of Object.entries(fragment.doc.paths ?? {})) {
      if (shouldIncludePath(path) && pathItem) {
        filteredPaths[path] = pathItem;
      }
    }

    merged.paths = {
      ...(merged.paths ?? {}),
      ...prefixOperationIds(filteredPaths, fragment.prefix),
    };

    merged.components = {
      ...merged.components,
      schemas: mergeSchemas(
        (merged.components?.schemas as Record<string, SchemaObject>) ?? {},
        (fragment.doc.components?.schemas as Record<string, SchemaObject>) ??
          {},
      ),
      securitySchemes: {
        ...(merged.components?.securitySchemes ?? {}),
        ...(fragment.doc.components?.securitySchemes ?? {}),
      },
    };

    merged.tags = mergeTags(merged.tags, fragment.doc.tags);
  }

  return merged;
}
