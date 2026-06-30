import { BadRequestException } from '@nestjs/common';
import { ErrorCode } from './error-codes';
import {
  INDIAN_PHONE_E164,
  INDIAN_PHONE_LOCAL,
} from './constants';

export function normalizeContactPhone(phone: string): string {
  const trimmed = phone.trim();
  if (INDIAN_PHONE_E164.test(trimmed)) {
    return trimmed;
  }
  if (INDIAN_PHONE_LOCAL.test(trimmed)) {
    return `+91${trimmed}`;
  }
  throw new BadRequestException({
    code: ErrorCode.VALIDATION_ERROR,
    message: 'contactPhone must be a valid Indian mobile number',
    details: [{ field: 'contactPhone', message: 'Invalid format' }],
  });
}
