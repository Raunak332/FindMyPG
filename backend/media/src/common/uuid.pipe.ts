import {
  ArgumentMetadata,
  BadRequestException,
  Injectable,
  PipeTransform,
} from '@nestjs/common';
import { ErrorCode } from './error-codes';

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

@Injectable()
export class UuidPipe implements PipeTransform<string, string> {
  transform(value: string, metadata: ArgumentMetadata): string {
    if (!UUID_REGEX.test(value)) {
      throw new BadRequestException({
        code: ErrorCode.VALIDATION_ERROR,
        message: `Invalid UUID for ${metadata.data ?? 'parameter'}`,
        details: [{ field: metadata.data ?? 'id', message: 'Must be a valid UUID' }],
      });
    }
    return value;
  }
}

export function isValidUuid(value: string): boolean {
  return UUID_REGEX.test(value);
}

export function parseUuidList(ids: string): string[] {
  if (!ids.trim()) {
    throw new BadRequestException({
      code: ErrorCode.VALIDATION_ERROR,
      message: 'ids query parameter is required',
    });
  }

  const parts = ids.split(',').map((p) => p.trim());
  if (parts.some((p) => !p)) {
    throw new BadRequestException({
      code: ErrorCode.VALIDATION_ERROR,
      message: 'ids must be comma-separated UUIDs without empty segments',
    });
  }

  for (const id of parts) {
    if (!isValidUuid(id)) {
      throw new BadRequestException({
        code: ErrorCode.VALIDATION_ERROR,
        message: `Invalid UUID in ids: ${id}`,
      });
    }
  }

  return parts;
}
