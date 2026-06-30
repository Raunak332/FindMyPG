import { BadRequestException } from '@nestjs/common';
import { ErrorCode } from '../error-codes';

export const ADMIN_USER_LIST_SORT: Readonly<Record<string, string>> = {
  'createdAt,desc': 'createdAt,desc',
  'createdAt,asc': 'createdAt,asc',
  'fullName,asc': 'fullName,asc',
  'fullName,desc': 'fullName,desc',
};

export const ADMIN_USER_LIST_SORT_DEFAULT = 'createdAt,desc';

export function resolveSortKey(
  sort: string | undefined,
  whitelist: Readonly<Record<string, string>>,
  defaultKey: string,
): string {
  const key = (sort ?? defaultKey).trim();
  const clause = whitelist[key];
  if (!clause) {
    throw new BadRequestException({
      code: ErrorCode.VALIDATION_ERROR,
      message: `Invalid sort "${key}". Allowed: ${Object.keys(whitelist).join(', ')}`,
    });
  }
  return key;
}

export type AdminUserOrderBy =
  | { createdAt: 'asc' | 'desc' }
  | { fullName: 'asc' | 'desc' };

export function toAdminUserOrderBy(sortKey: string): AdminUserOrderBy {
  switch (sortKey) {
    case 'createdAt,desc':
      return { createdAt: 'desc' };
    case 'createdAt,asc':
      return { createdAt: 'asc' };
    case 'fullName,asc':
      return { fullName: 'asc' };
    case 'fullName,desc':
      return { fullName: 'desc' };
    default:
      return { createdAt: 'desc' };
  }
}
