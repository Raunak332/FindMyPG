import { BadRequestException } from '@nestjs/common';
import { INDIAN_PHONE_E164, INDIAN_PHONE_LOCAL } from './constants';
import { ErrorCode } from './error-codes';

export function validateLocalPhone(phoneNumber: string): void {
  if (!INDIAN_PHONE_LOCAL.test(phoneNumber)) {
    throw new BadRequestException({
      code: ErrorCode.INVALID_PHONE_NUMBER,
      message: 'Phone number must be a 10-digit Indian mobile number',
      details: [{ field: 'phoneNumber', message: 'Must match ^[6-9]\\d{9}$' }],
    });
  }
}

export function toE164(phoneNumber: string): string {
  return `+91${phoneNumber}`;
}

export function isValidE164(phone: string): boolean {
  return INDIAN_PHONE_E164.test(phone);
}
